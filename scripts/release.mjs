// Cutting a release, the same way every time. Run through `just` (see the justfile):
//   just prepare-release 0.1.0-rc.1    a release/v0.1.0-rc.1 branch with the versions bumped, pushed, ready for a PR
//   just tag-release 0.1.0-rc.1        after that PR is merged: tag main and push the tag (this starts the release)
//
// Where the version lives: [workspace.package] in the root Cargo.toml is the source of truth (the app, the
// status bar and the update check read it); ui/package.json is kept equal to it. tauri.conf.json has none.
//
// The changelog is closed out only for a final release (dated heading, a fresh "Unreleased" above it, and the
// link definitions at the foot of the file updated). A pre-release (1.2.3-rc.1) leaves it open, so the
// final version collects everything the candidates did.
//
// Dependabot PRs touch no changelog. Every one of them used to get a commit inserting a line at the same
// spot in CHANGELOG.md, so merging one conflicted all the others. Instead, `prepare` adds one line for each
// bot PR merged since the last final release tag (see addBotEntries), once, on the release branch.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$/;
export const isPrerelease = (v) => v.includes('-');

/** Set `version` inside the [workspace.package] table of a Cargo.toml. */
export function setCargoVersion(text, version) {
  const crlf = text.includes('\r\n');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let inTable = false;
  let done = false;
  const out = lines.map((line) => {
    if (/^\[.*\]\s*$/.test(line)) inTable = /^\[workspace\.package\]\s*$/.test(line);
    if (inTable && !done && /^version\s*=/.test(line)) {
      done = true;
      return `version = "${version}"`;
    }
    return line;
  });
  if (!done) throw new Error('no version in [workspace.package] of Cargo.toml');
  return out.join(crlf ? '\r\n' : '\n');
}

export function cargoVersion(text) {
  const m = /\[workspace\.package\][^[]*?^version\s*=\s*"([^"]+)"/ms.exec(text.replace(/\r\n/g, '\n'));
  return m ? m[1] : null;
}

/**
 * Close out the changelog's open section for `version`, dated `date` (YYYY-MM-DD), and leave a fresh
 * empty "Unreleased" above it. The open section is "Unreleased" if it has entries, else a heading
 * already named for this version and marked "Not yet released" (how the first release is prepared).
 */
export function stampChangelog(text, version, date) {
  const crlf = text.includes('\r\n');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const heading = (i) => /^## /.test(lines[i] ?? '');
  const sectionEnd = (from) => {
    let i = from + 1;
    while (i < lines.length && !heading(i)) i++;
    return i;
  };
  const unreleased = lines.findIndex((l) => /^## \[Unreleased\]\s*$/i.test(l));
  const named = lines.findIndex((l) => new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - (Not yet released|Unreleased)\\s*$`, 'i').test(l));
  const hasEntries = (from) => lines.slice(from + 1, sectionEnd(from)).some((l) => l.trim() !== '');

  let out;
  if (unreleased !== -1 && hasEntries(unreleased)) {
    out = [...lines];
    out.splice(unreleased, 1, '## [Unreleased]', '', `## [${version}] - ${date}`);
  } else if (named !== -1) {
    out = [...lines];
    out[named] = `## [${version}] - ${date}`;
    if (unreleased === -1) out.splice(named, 0, '## [Unreleased]', '');
  } else {
    throw new Error('the changelog has nothing to release: add entries under "## [Unreleased]" first');
  }
  updateReleaseLinks(out, version);
  const text2 = out.join('\n').replace('First version, not yet tagged or published.', 'First public version.');
  return crlf ? text2.replace(/\n/g, '\r\n') : text2;
}

/**
 * Keep the link definitions at the foot of the changelog in step when `version` is released (edits `lines`):
 * "[Unreleased]: .../compare/vOLD...HEAD" becomes "...compare/v<version>...HEAD", and a
 * "[<version>]: .../compare/vOLD...v<version>" line is added under it. Left alone when the version already has
 * a definition (written by hand ahead of time) or when [Unreleased] is not a compare link.
 */
function updateReleaseLinks(lines, version) {
  const at = lines.findIndex((l) => /^\[Unreleased\]: /i.test(l));
  const m = at === -1 ? null : /^\[Unreleased\]: (https:\/\/\S+?)\/compare\/(\S+?)\.\.\.HEAD\s*$/i.exec(lines[at]);
  if (!m || lines.some((l) => l.startsWith(`[${version}]: `))) return;
  const [, repo, previous] = m;
  lines.splice(at, 1, `[Unreleased]: ${repo}/compare/v${version}...HEAD`, `[${version}]: ${repo}/compare/${previous}...v${version}`);
}

/**
 * The changelog text that goes into the GitHub release for `version`: its own dated section, else (for a
 * pre-release) the section of the version it leads up to, else what is still under "Unreleased".
 */
export function releaseNotes(text, version) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const base = version.split('-')[0];
  const esc = (v) => v.replace(/\./g, '\\.');
  const find = (re) => lines.findIndex((l) => re.test(l));
  let at = find(new RegExp(`^## \\[${esc(version)}\\]`));
  if (at === -1 && isPrerelease(version)) at = find(new RegExp(`^## \\[${esc(base)}\\]`));
  if (at === -1) at = find(/^## \[Unreleased\]/i);
  if (at === -1) return '';
  let end = at + 1;
  while (end < lines.length && !/^## /.test(lines[end])) end++;
  return lines.slice(at + 1, end).join('\n').trim();
}

const BOT_AUTHORS = new Set(['dependabot[bot]', 'renovate[bot]']);

/**
 * The bot PRs in `git log --first-parent --format=%an%x1f%s%x1e`, newest first, as { number, title }.
 * Only squash merges are recognised (the bot is the commit's author and the subject ends in " (#N)"),
 * which is how every bot PR in this repository has been merged.
 */
export function botMerges(log) {
  return log
    .split('\x1e')
    .map((record) => record.replace(/^\n+/, ''))
    .flatMap((record) => {
      const [author, subject = ''] = record.split('\x1f');
      const m = BOT_AUTHORS.has(author) ? /^(.*\S)\s+\(#(\d+)\)\s*$/.exec(subject) : null;
      return m ? [{ number: m[2], title: m[1] }] : [];
    });
}

/**
 * Add one "- title ([#N](url))" line per PR to the open section's "### Changed" list, after any hand-written
 * entries (which are never moved), creating the list or the whole "Unreleased" section when missing. A PR whose
 * "[#N](" is already in the file is skipped, so running this twice, or after a hand-written entry, adds nothing.
 * The repository address comes from the "[Unreleased]: .../compare/..." link at the foot of the changelog.
 * Returns the new text and the entries that were added.
 */
export function addBotEntries(text, prs) {
  const fresh = prs.filter((p) => !text.includes(`[#${p.number}](`));
  if (fresh.length === 0) return { text, added: [] };
  const repo = /^\[Unreleased\]: (https:\/\/\S+?)\/compare\//m.exec(text)?.[1];
  if (!repo) throw new Error('cannot work out the repository address: CHANGELOG.md has no "[Unreleased]: https://.../compare/..." link at the end');
  const entries = fresh.map((p) => `- ${p.title} ([#${p.number}](${repo}/pull/${p.number}))`);

  const crlf = text.includes('\r\n');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blank = (l) => (l ?? '').trim() === '';
  const open = lines.findIndex((l) => /^## \[Unreleased\]\s*$/i.test(l));

  if (open === -1) {
    let first = lines.findIndex((l) => /^## /.test(l));
    if (first === -1) first = lines.length;
    lines.splice(first, 0, '## [Unreleased]', '', '### Changed', '', ...entries, '');
  } else {
    let end = lines.findIndex((l, i) => i > open && /^## /.test(l));
    if (end === -1) end = lines.length;
    const inSection = (re) => lines.findIndex((l, i) => i > open && i < end && re.test(l));
    const changed = inSection(/^### Changed\s*$/);
    if (changed !== -1) {
      let stop = end;
      for (let i = changed + 1; i < end; i++) {
        if (/^### /.test(lines[i])) {
          stop = i;
          break;
        }
      }
      while (stop - 1 > changed && blank(lines[stop - 1])) stop--;
      lines.splice(stop, 0, ...(stop === changed + 1 ? [''] : []), ...entries);
    } else {
      // Keep a Changelog order: after "Added", before Fixed/Security/etc., else at the end of the section.
      let at = -1;
      for (let i = open + 1; i < end; i++) {
        if (/^### /.test(lines[i]) && !/^### Added\s*$/.test(lines[i])) {
          at = i;
          break;
        }
      }
      if (at === -1) {
        at = end;
        while (at - 1 > open && blank(lines[at - 1])) at--;
      }
      const block = ['### Changed', '', ...entries];
      lines.splice(at, 0, ...(blank(lines[at - 1]) ? [] : ['']), ...block, ...(blank(lines[at]) ? [] : ['']));
    }
  }
  const out = lines.join('\n');
  return { text: crlf ? out.replace(/\n/g, '\r\n') : out, added: entries };
}

// ---- the command line ------------------------------------------------------------------------

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';

function run(cmd, args, { quiet = false, allowFail = false } = {}) {
  // npm and cargo are .cmd/.exe shims on Windows and need a shell; the arguments here are fixed words and a version that passed SEMVER.
  const stdio = quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'pipe', 'inherit'];
  const r = win && cmd !== 'git' ? spawnSync([cmd, ...args].join(' '), { cwd: root, encoding: 'utf8', shell: true, stdio }) : spawnSync(cmd, args, { cwd: root, encoding: 'utf8', stdio });
  if (r.status !== 0 && !allowFail) throw new Error(`${cmd} ${args.join(' ')} failed${r.stderr ? `: ${r.stderr.trim()}` : ''}`);
  return (r.stdout ?? '').trim();
}
const git = (...args) => run('git', args, { quiet: true });
const read = (f) => readFileSync(join(root, f), 'utf8');
const write = (f, t) => writeFileSync(join(root, f), t);

function requireCleanMain({ pull }) {
  if (git('status', '--porcelain') !== '') throw new Error('the working tree has uncommitted changes: commit or stash them first');
  if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('run this from the main branch');
  if (pull) git('pull', '--ff-only', 'origin', 'main');
  else {
    git('fetch', 'origin', 'main');
    if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) throw new Error('local main is not the same as origin/main: pull (or push) first');
  }
}

/** Bot PRs merged since the newest final-release tag (release candidates do not count), or in all of history if there is none. */
function botMergesSinceLastRelease() {
  const since = run('git', ['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', '--exclude', '*-*', 'HEAD'], { quiet: true, allowFail: true });
  return botMerges(git('log', '--first-parent', '--format=%an%x1f%s%x1e', since ? `${since}..HEAD` : 'HEAD'));
}

function prepare(version, { filesOnly }) {
  if (!filesOnly) {
    requireCleanMain({ pull: true });
    if (git('branch', '--list', `release/v${version}`) !== '' || git('ls-remote', '--heads', 'origin', `release/v${version}`) !== '') {
      throw new Error(`release/v${version} already exists`);
    }
    if (git('tag', '--list', `v${version}`) !== '') throw new Error(`the tag v${version} already exists`);
    git('checkout', '-b', `release/v${version}`);
  }
  write('Cargo.toml', setCargoVersion(read('Cargo.toml'), version));
  // npm updates package-lock.json's matching fields in the same step.
  run('npm', ['--prefix', 'ui', 'version', version, '--no-git-tag-version', '--allow-same-version'], { quiet: true });
  // Cargo.lock lists the workspace crates with their versions.
  // Offline first (no network needed); a stale local registry cache can't satisfy the lockfile, so then go online.
  try {
    run('cargo', ['update', '--workspace', '--offline'], { quiet: true });
  } catch {
    run('cargo', ['update', '--workspace'], { quiet: true });
  }
  const files = ['Cargo.toml', 'Cargo.lock', 'ui/package.json', 'ui/package-lock.json'];
  const original = read('CHANGELOG.md');
  const { text: withBots, added } = addBotEntries(original, botMergesSinceLastRelease());
  if (added.length) console.log(`Added ${added.length} Dependabot/Renovate PR(s) to the changelog:\n${added.map((a) => `  ${a}`).join('\n')}`);
  let changelog = withBots;
  if (isPrerelease(version)) {
    console.log('Pre-release: the changelog is left open for the final version.');
  } else {
    const date = new Date().toISOString().slice(0, 10);
    changelog = stampChangelog(withBots, version, date);
  }
  if (changelog !== original) {
    write('CHANGELOG.md', changelog);
    files.push('CHANGELOG.md');
  }
  if (filesOnly) return console.log(`Updated ${files.join(', ')} (no branch, commit or push: --files-only).`);
  git('add', ...files);
  git('commit', '-m', `chore(release): prepare v${version}`);
  git('push', '-u', 'origin', `release/v${version}`);
  console.log(`
Release branch ready. Next:
  1. Open a PR: release/v${version} -> main, and let CI pass
  2. Merge it
  3. git checkout main && git pull && git branch -d release/v${version}
  4. just tag-release ${version}     (tags main and pushes the tag: the last step)`);
}

/** What the release workflow needs to know about the tag it was started by (it prints GitHub output lines). */
function verify(tagName) {
  const cargo = cargoVersion(read('Cargo.toml'));
  const ui = JSON.parse(read('ui/package.json')).version;
  if (cargo !== ui) throw new Error(`Cargo.toml says ${cargo} but ui/package.json says ${ui}`);
  if (tagName && tagName !== `v${cargo}`) throw new Error(`the tag is ${tagName} but the app version is ${cargo}`);
  console.log(`version=${cargo}`);
  console.log(`prerelease=${isPrerelease(cargo)}`);
}

function notes(version) {
  const body = releaseNotes(read('CHANGELOG.md'), version);
  const kind = isPrerelease(version) ? 'Release candidate' : 'Release';
  console.log(`${kind} ${version}.\n\n${body || 'See the changelog.'}`);
}

function tag(version) {
  requireCleanMain({ pull: false });
  const found = { 'Cargo.toml': cargoVersion(read('Cargo.toml')), 'ui/package.json': JSON.parse(read('ui/package.json')).version };
  for (const [file, v] of Object.entries(found)) {
    if (v !== version) throw new Error(`${file} says ${v}, not ${version}: has the release PR been merged?`);
  }
  if (!isPrerelease(version) && !new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}`, 'm').test(read('CHANGELOG.md'))) {
    throw new Error(`CHANGELOG.md has no dated "## [${version}]" section`);
  }
  if (git('tag', '--list', `v${version}`) !== '') throw new Error(`the tag v${version} already exists`);
  // Tag first, then push as its own step: if the push fails (offline, or the tag is already on the remote)
  // the annotated tag still exists locally and `git push origin vX` by hand is the whole fix. An existing
  // tag is never moved: a tag that has built and published a release must not be repointed.
  git('tag', '-a', `v${version}`, '-m', `Recording Fixer for Serato DJ ${version}`);
  try {
    git('push', 'origin', `v${version}`);
  } catch (e) {
    throw new Error(`${e.message}
The tag v${version} exists locally. Once the problem is fixed, finish with: git push origin v${version}`);
  }
  console.log(`Pushed v${version}. The release workflow starts from this tag.`);
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  const [command, version, ...flags] = process.argv.slice(2);
  try {
    if (command === 'verify') verify(version ?? '');
    else if (command === 'notes' && version && SEMVER.test(version)) notes(version);
    else if (!['prepare', 'tag'].includes(command) || !version || !SEMVER.test(version)) {
      throw new Error('usage: node scripts/release.mjs prepare|tag X.Y.Z[-rc.N] [--files-only] | verify [vX.Y.Z] | notes X.Y.Z');
    } else if (command === 'prepare') prepare(version, { filesOnly: flags.includes('--files-only') });
    else tag(version);
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
