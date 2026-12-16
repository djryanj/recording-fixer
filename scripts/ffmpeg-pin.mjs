// Moves (or checks) the pin of the Windows ffmpeg in scripts/ffmpeg-pin.json.
//   node scripts/ffmpeg-pin.mjs check             the pinned file must still be downloadable (exit 1 if not)
//   node scripts/ffmpeg-pin.mjs update            pin the newest month-end build and say what changed
//   node scripts/ffmpeg-pin.mjs update --tag T    pin a specific release (e.g. for a security fix mid-month)
//
// Why month-end builds: FFmpeg-Builds keeps a build for every day of the current month, then deletes all but the last
// one of each month. A pin on a mid-month build would start to 404 within weeks; a month-end build stays.
//
// `update` downloads the archive, hashes it and checks the hash against the checksums.sha256 published with that
// release, so the pin is what we actually saw, cross-checked once. A person reviews the resulting change; nothing
// here ships anything. The ffmpeg-pin workflow runs this monthly and opens that pull request.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { archiveUrl, checksumFor, newestWindowsArchive, PIN_FILE, readPin, sha256, validatePin, WINDOWS } from './fetch-ffmpeg.mjs';

const TAG = /^autobuild-(\d{4})-(\d{2})-(\d{2})-\d{2}-\d{2}$/;

/** True for the last build of a calendar month, the only kind upstream keeps for long. */
export function isMonthEnd(tag) {
  const m = TAG.exec(tag);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return new Date(Date.UTC(y, mo - 1, d + 1)).getUTCMonth() !== mo - 1;
}

/** The newest month-end release tag in a list of tags, or null. Tags sort by date as text. */
export function newestMonthEndTag(tags) {
  return tags.filter(isMonthEnd).sort().at(-1) ?? null;
}

const headers = () => (process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {});

async function releaseTags() {
  const tags = [];
  for (let page = 1; page <= 5; page++) {
    const r = await fetch(`https://api.github.com/repos/FFmpeg-Builds/FFmpeg-Builds/releases?per_page=100&page=${page}`, { headers: headers() });
    if (!r.ok) throw new Error(`could not list FFmpeg-Builds releases (HTTP ${r.status})`);
    const list = await r.json();
    tags.push(...list.map((x) => x.tag_name));
    if (list.length < 100) break;
  }
  return tags;
}

async function check() {
  const pin = readPin();
  const url = archiveUrl(pin);
  const r = await fetch(url, { method: 'HEAD', redirect: 'follow' });
  if (!r.ok) throw new Error(`the pinned ffmpeg is gone (HTTP ${r.status}): ${url}. Run: node scripts/ffmpeg-pin.mjs update`);
  console.log(`Pinned ffmpeg is available: ${pin.archive} (${pin.tag})`);
}

async function update(tagArg) {
  const old = readPin();
  const tag = tagArg ?? newestMonthEndTag(await releaseTags());
  if (!tag) throw new Error('no month-end FFmpeg-Builds release found');
  if (!isMonthEnd(tag)) console.warn(`Warning: ${tag} is not a month-end build; upstream deletes it when the month ends, so this pin will break then.`);
  const base = `${WINDOWS.repo}/releases/download/${tag}/`;
  const sumsResponse = await fetch(base + 'checksums.sha256', { redirect: 'follow' });
  if (!sumsResponse.ok) throw new Error(`could not read ${base}checksums.sha256 (HTTP ${sumsResponse.status})`);
  const sums = await sumsResponse.text();
  const archive = newestWindowsArchive(sums);
  if (!archive) throw new Error(`${tag} has no static LGPL win64 ffmpeg archive`);
  const listed = checksumFor(sums, archive);
  const work = mkdtempSync(join(tmpdir(), 'srf-pin-'));
  try {
    const zip = join(work, archive);
    const res = await fetch(base + archive, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`download failed (${res.status}): ${base + archive}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
    const got = await sha256(zip);
    if (got !== listed) throw new Error(`${archive}: downloaded ${got} but the release lists ${listed}`);
    const pin = validatePin({ tag, archive, sha256: got });
    if (pin.tag === old.tag && pin.archive === old.archive && pin.sha256 === old.sha256) {
      console.log(`Already pinned to ${tag} (${archive}).`);
      return false;
    }
    writeFileSync(PIN_FILE, JSON.stringify(pin, null, 2) + '\n');
    console.log(`Pin moved:\n  from ${old.tag}  ${old.archive}\n  to   ${pin.tag}  ${pin.archive}\n  sha256 ${pin.sha256}`);
    return true;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  try {
    if (args[0] === 'check') await check();
    else if (args[0] === 'update') await update(args.includes('--tag') ? args[args.indexOf('--tag') + 1] : null);
    else throw new Error('usage: node scripts/ffmpeg-pin.mjs check | update [--tag autobuild-YYYY-MM-DD-HH-MM]');
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
