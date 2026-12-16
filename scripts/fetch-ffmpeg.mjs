// Puts the ffmpeg that ships with the app where Tauri expects a sidecar: src-tauri/binaries/ffmpeg-<target triple>[.exe].
//   node scripts/fetch-ffmpeg.mjs --target x86_64-pc-windows-msvc      download the FFmpeg-Builds LGPL build and verify it
//   node scripts/fetch-ffmpeg.mjs --target universal-apple-darwin      build LGPL ffmpeg from source (macOS only)
//   node scripts/fetch-ffmpeg.mjs --target <triple> --local PATH       use a binary you already have (test builds ONLY)
//
// Only release builds need this (src-tauri/tauri.release.conf.json lists the sidecar); development and CI builds do not.
//
// Windows: the LGPL variant of FFmpeg-Builds (https://github.com/FFmpeg-Builds/FFmpeg-Builds), pinned in
// scripts/ffmpeg-pin.json (release tag, archive name and SHA-256). The download must hash to the pinned value, so
// upstream cannot change what we ship without a reviewed change to that file. scripts/ffmpeg-pin.mjs moves the pin
// (the ffmpeg-pin workflow runs it monthly and opens a PR). What was used is written to FFMPEG-BUILD.txt.
// macOS: built from source by scripts/build-ffmpeg-macos.sh (pinned versions and checksums), LGPL only.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'src-tauri', 'binaries');

export const PIN_FILE = join(root, 'scripts', 'ffmpeg-pin.json');

export const WINDOWS = {
  triple: 'x86_64-pc-windows-msvc',
  // The project moved from BtbN/ to its own organisation (the old address redirects), and it no longer has a
  // fixed "latest" tag: every build is a dated "autobuild-..." release and the newest is GitHub's Latest.
  repo: 'https://github.com/FFmpeg-Builds/FFmpeg-Builds',
  // Archive names carry a version, so a fixed one 404s after a rotation (n9.0 became n9.1 between rc.2 and
  // 0.1.0). The name is chosen from the release's checksum list instead. Older builds were named
  // ffmpeg-n9.1-latest-win64-lgpl-9.1.zip, newer ones ffmpeg-n9.1-53-gc00b149001-win64-lgpl-9.1.zip.
  archive: /^ffmpeg-n(\d+)\.(\d+)(?:-latest|-\d+-g[0-9a-f]+)-win64-lgpl-\1\.\2\.zip$/,
};

/** Throws unless `pin` is a complete, well-formed pin. */
export function validatePin(pin) {
  const bad = (why) => {
    throw new Error(`scripts/ffmpeg-pin.json: ${why}`);
  };
  if (!pin || typeof pin !== 'object') bad('not an object');
  if (!/^autobuild-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}$/.test(pin.tag ?? '')) bad('"tag" must be an autobuild-YYYY-MM-DD-HH-MM release');
  if (!WINDOWS.archive.test(pin.archive ?? '')) bad('"archive" must be a static LGPL win64 zip');
  if (!/^[0-9a-f]{64}$/.test(pin.sha256 ?? '')) bad('"sha256" must be 64 lowercase hex digits');
  return pin;
}

export function readPin(file = PIN_FILE) {
  return validatePin(JSON.parse(readFileSync(file, 'utf8')));
}

export const archiveUrl = (pin) => `${WINDOWS.repo}/releases/download/${pin.tag}/${pin.archive}`;

/** The newest static LGPL Windows archive named in a checksum file, or null. */
export function newestWindowsArchive(text) {
  let best = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^[0-9a-fA-F]{64}\s+\*?(.+?)\s*$/.exec(line);
    const v = m && WINDOWS.archive.exec(m[1]);
    if (!v) continue;
    const major = Number(v[1]);
    const minor = Number(v[2]);
    if (!best || major > best.major || (major === best.major && minor > best.minor)) best = { name: m[1], major, minor };
  }
  return best && best.name;
}

/** The hash listed for `name` in a `sha256sum`-style file ("<hex>  <name>" or "<hex> *<name>"). */
export function checksumFor(text, name) {
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line);
    if (m && m[2] === name) return m[1].toLowerCase();
  }
  return null;
}

export async function sha256(file) {
  const h = createHash('sha256');
  await pipeline(createReadStream(file), h);
  return h.digest('hex');
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`download failed (${res.status}): ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

function findFile(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(p, name);
      if (hit) return hit;
    } else if (entry.name === name) return p;
  }
  return null;
}

async function windows() {
  const work = mkdtempSync(join(tmpdir(), 'srf-ffmpeg-'));
  try {
    const pin = readPin();
    const zip = join(work, pin.archive);
    console.log(`Downloading ${pin.archive} (pinned, release ${pin.tag}) ...`);
    await download(archiveUrl(pin), zip);
    const got = await sha256(zip);
    if (got !== pin.sha256) {
      throw new Error(`${pin.archive} does not match the pinned checksum: expected ${pin.sha256}, got ${got}. Upstream changed the file or something is intercepting the download; do not ship it. To accept a new build deliberately: node scripts/ffmpeg-pin.mjs update`);
    }
    console.log(`Checksum matches the pin (${got}).`);
    // bsdtar (built into Windows 10+ and macOS) reads zip files.
    const x = spawnSync('tar', ['-xf', zip, '-C', work], { stdio: 'inherit' });
    if (x.status !== 0) throw new Error('could not unpack the archive');
    const exe = findFile(work, 'ffmpeg.exe');
    if (!exe) throw new Error('ffmpeg.exe is not in the archive');
    mkdirSync(outDir, { recursive: true });
    copyFileSync(exe, join(outDir, `ffmpeg-${WINDOWS.triple}.exe`));
    writeFileSync(
      join(outDir, 'FFMPEG-BUILD.txt'),
      `ffmpeg for Windows (x86_64), LGPL variant, from FFmpeg-Builds\n${archiveUrl(pin)}\nsha256 ${got} (pinned in scripts/ffmpeg-pin.json)\nretrieved ${new Date().toISOString()}\nSource and build scripts: ${WINDOWS.repo} (ffmpeg source: https://ffmpeg.org/)\n`,
    );
    console.log(`Wrote src-tauri/binaries/ffmpeg-${WINDOWS.triple}.exe`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function macos(target) {
  if (process.platform !== 'darwin') throw new Error('the macOS ffmpeg can only be built on macOS');
  const arch = target.startsWith('aarch64') ? 'arm64' : target.startsWith('x86_64') ? 'x86_64' : 'universal';
  const r = spawnSync('bash', [join(root, 'scripts', 'build-ffmpeg-macos.sh'), arch], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('building ffmpeg failed');
}

function useLocal(target, path) {
  if (!existsSync(path)) throw new Error(`no such file: ${path}`);
  mkdirSync(outDir, { recursive: true });
  const dest = join(outDir, `ffmpeg-${target}${target.includes('windows') ? '.exe' : ''}`);
  copyFileSync(path, dest);
  writeFileSync(join(outDir, 'FFMPEG-BUILD.txt'), `TEST BUILD ONLY: ffmpeg copied from ${path} (${statSync(path).size} bytes). Not the LGPL build a release ships.\n`);
  console.warn(`Copied ${path} -> ${dest}\nThis is for a test build only: it is whatever ffmpeg you had, not the pinned LGPL build.`);
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const flag = (n) => args[args.indexOf(n) + 1];
  const target = args.includes('--target') ? flag('--target') : null;
  try {
    if (!target) throw new Error('usage: node scripts/fetch-ffmpeg.mjs --target <triple> [--local PATH]');
    if (args.includes('--local')) useLocal(target, flag('--local'));
    else if (target === WINDOWS.triple) await windows();
    else if (target.endsWith('apple-darwin')) macos(target);
    else throw new Error(`no bundled ffmpeg is defined for ${target}`);
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
