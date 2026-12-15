import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addBotEntries, botMerges, cargoVersion, isPrerelease, releaseNotes, SEMVER, setCargoVersion, stampChangelog } from './release.mjs';

const CARGO = `[workspace]
members = ["a"]

[workspace.package]
version = "0.1.0"
edition = "2021"

[workspace.dependencies]
serde = { version = "1" }
`;

describe('versions', () => {
  it('accepts releases and pre-releases, nothing else', () => {
    for (const v of ['0.1.0', '1.20.3', '0.1.0-rc.1', '2.0.0-beta.2', '1.0.0-alpha']) assert.ok(SEMVER.test(v), v);
    for (const v of ['1', '1.0', 'v1.0.0', '1.0.0-', '1.0.0-rc..1', '1.0.0+build', 'x.y.z', '']) assert.ok(!SEMVER.test(v), v);
    assert.ok(isPrerelease('1.0.0-rc.1') && !isPrerelease('1.0.0'));
  });

  it('changes only the workspace package version', () => {
    const out = setCargoVersion(CARGO, '0.1.0-rc.1');
    assert.equal(cargoVersion(out), '0.1.0-rc.1');
    assert.ok(out.includes('serde = { version = "1" }'));
    assert.equal(out.replace('0.1.0-rc.1', '0.1.0'), CARGO);
  });

  it('keeps Windows line endings', () => {
    const out = setCargoVersion(CARGO.replace(/\n/g, '\r\n'), '0.2.0');
    assert.ok(out.includes('\r\n') && !/[^\r]\n/.test(out));
  });

  it('refuses a Cargo.toml without one', () => {
    assert.throws(() => setCargoVersion('[workspace]\nmembers = []\n', '1.0.0'), /no version/);
  });
});

describe('closing the changelog', () => {
  const entries = `# Changelog

## [Unreleased]

### Added

- A thing.

## [0.1.0] - 2026-01-01

- Old.
`;

  it('dates the open section and opens a new Unreleased above it', () => {
    const out = stampChangelog(entries, '0.2.0', '2026-10-30');
    assert.match(out, /## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-10-30\n\n### Added\n\n- A thing\./);
    assert.ok(out.includes('## [0.1.0] - 2026-01-01'));
    assert.equal(out.match(/## \[Unreleased\]/g).length, 1);
  });

  it('turns a "Not yet released" section named for the version into the release (the first one)', () => {
    const first = `# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - Not yet released\n\nFirst version, not yet tagged or published.\n\n### Added\n\n- Everything.\n`;
    const out = stampChangelog(first, '0.1.0', '2026-10-30');
    assert.match(out, /## \[Unreleased\]\n\n## \[0\.1\.0\] - 2026-10-30\n\nFirst public version\./);
    assert.equal(out.match(/## \[Unreleased\]/g).length, 1);
  });

  it('adds the Unreleased heading when there was none', () => {
    const out = stampChangelog(`# Changelog\n\n## [0.1.0] - Not yet released\n\n- x\n`, '0.1.0', '2026-10-30');
    assert.match(out, /## \[Unreleased\]\n\n## \[0\.1\.0\] - 2026-10-30/);
  });

  it('refuses to release nothing', () => {
    assert.throws(() => stampChangelog(`# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n`, '0.2.0', '2026-10-30'), /nothing to release/);
  });

  it('keeps Windows line endings', () => {
    const out = stampChangelog(entries.replace(/\n/g, '\r\n'), '0.2.0', '2026-10-30');
    assert.ok(out.includes('\r\n') && !/[^\r]\n/.test(out));
  });
});

describe('link definitions at the foot of the changelog', () => {
  const URL = 'https://github.com/o/r';
  const body = `# Changelog\n\n## [Unreleased]\n\n### Added\n\n- A thing.\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n`;
  const footer = `\n[Unreleased]: ${URL}/compare/v0.1.0...HEAD\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`;

  it('moves [Unreleased] to the new version and adds a compare link from the previous one', () => {
    const out = stampChangelog(body + footer, '0.2.0', '2026-10-30');
    assert.ok(out.endsWith(`[Unreleased]: ${URL}/compare/v0.2.0...HEAD\n[0.2.0]: ${URL}/compare/v0.1.0...v0.2.0\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`), out);
    assert.equal(out.match(/^\[Unreleased\]: /gm).length, 1);
  });

  it('leaves the links alone when the version already has one (links written by hand ahead of time)', () => {
    const named = `# Changelog\n\n## [Unreleased]\n\n## [0.2.0] - Not yet released\n\n- x\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n`;
    const links = `\n[Unreleased]: ${URL}/compare/v0.2.0...HEAD\n[0.2.0]: ${URL}/compare/v0.1.0...v0.2.0\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`;
    const out = stampChangelog(named + links, '0.2.0', '2026-10-30');
    assert.ok(out.endsWith(links), out);
  });

  it('does nothing to a changelog that has no links', () => {
    const out = stampChangelog(body, '0.2.0', '2026-10-30');
    assert.ok(!/^\[[^\]]+\]: /m.test(out));
  });

  it('keeps Windows line endings in the links', () => {
    const out = stampChangelog((body + footer).replace(/\n/g, '\r\n'), '0.2.0', '2026-10-30');
    assert.ok(out.includes(`[0.2.0]: ${URL}/compare/v0.1.0...v0.2.0\r\n`));
    assert.ok(!/[^\r]\n/.test(out));
  });

  it('does not invent a link when [Unreleased] is not a compare link', () => {
    const odd = `${body}\n[Unreleased]: ${URL}/commits/main\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`;
    assert.ok(stampChangelog(odd, '0.2.0', '2026-10-30').endsWith(`[Unreleased]: ${URL}/commits/main\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`));
  });
});

describe('release notes', () => {
  const log = `# Changelog

## [Unreleased]

- Pending.

## [0.2.0] - 2026-02-02

- Two.

## [0.1.0] - 2026-01-01

- One.
`;

  it("is the version's own section", () => {
    assert.equal(releaseNotes(log, '0.2.0'), '- Two.');
    assert.equal(releaseNotes(log, '0.1.0'), '- One.');
  });

  it('for a release candidate, is the section of the version it leads to, else what is unreleased', () => {
    assert.equal(releaseNotes(log, '0.2.0-rc.1'), '- Two.');
    assert.equal(releaseNotes(log, '0.3.0-rc.1'), '- Pending.');
  });

  it('is empty rather than wrong when there is no changelog section', () => {
    assert.equal(releaseNotes('# Changelog\n', '1.0.0'), '');
  });
});

describe('bot merges in the git log', () => {
  const rec = (author, subject) => `${author}\x1f${subject}\x1e\n`;

  it('picks squash merges authored by a bot, newest first, with the PR number split off the title', () => {
    const log =
      rec('dependabot[bot]', 'chore(deps): bump ringbuf from 0.5.3 to 0.6.0 (#21)') +
      rec('djryanj', 'fix(ci): a human change (#33)') +
      rec('dependabot[bot]', 'chore(deps): bump the actions group across 1 directory with 2 updates (#29)');
    assert.deepEqual(botMerges(log), [
      { number: '21', title: 'chore(deps): bump ringbuf from 0.5.3 to 0.6.0' },
      { number: '29', title: 'chore(deps): bump the actions group across 1 directory with 2 updates' },
    ]);
  });

  it('ignores a bot commit with no PR number, and an empty log', () => {
    assert.deepEqual(botMerges(rec('dependabot[bot]', 'chore(deps): direct push')), []);
    assert.deepEqual(botMerges(''), []);
  });
});

describe('adding bot entries to the changelog', () => {
  const URL = 'https://github.com/o/r';
  const footer = `\n[Unreleased]: ${URL}/compare/v0.1.0...HEAD\n[0.1.0]: ${URL}/releases/tag/v0.1.0\n`;
  const prs = [
    { number: '41', title: 'chore(deps): bump a' },
    { number: '40', title: 'chore(deps): bump b' },
  ];
  const line = (n, t) => `- ${t} ([#${n}](${URL}/pull/${n}))`;
  const both = `${line(41, 'chore(deps): bump a')}\n${line(40, 'chore(deps): bump b')}`;

  it('fills an empty Unreleased section with a Changed list', () => {
    const { text, added } = addBotEntries(`# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n${footer}`, prs);
    assert.ok(text.includes(`## [Unreleased]\n\n### Changed\n\n${both}\n\n## [0.1.0] - 2026-01-01`), text);
    assert.equal(added.length, 2);
  });

  it('appends after hand-written Changed entries, including multi-line bullets, and never moves them', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Changed\n\n- Hand written\n  continued here.\n\n### Fixed\n\n- A fix.\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    const { text } = addBotEntries(src, prs);
    assert.ok(text.includes(`- Hand written\n  continued here.\n${both}\n\n### Fixed\n\n- A fix.\n\n## [0.1.0]`), text);
  });

  it('creates Changed after Added and before Fixed, in Keep a Changelog order', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Added\n\n- New.\n\n### Fixed\n\n- A fix.\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    const { text } = addBotEntries(src, prs);
    assert.ok(text.includes(`### Added\n\n- New.\n\n### Changed\n\n${both}\n\n### Fixed\n\n- A fix.`), text);
  });

  it('puts Changed at the end of a section that only has Added', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Added\n\n- New.\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    const { text } = addBotEntries(src, prs);
    assert.ok(text.includes(`### Added\n\n- New.\n\n### Changed\n\n${both}\n\n## [0.1.0]`), text);
  });

  it('opens an Unreleased section when there is none', () => {
    const { text } = addBotEntries(`# Changelog\n\nIntro.\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n${footer}`, prs);
    assert.ok(text.includes(`Intro.\n\n## [Unreleased]\n\n### Changed\n\n${both}\n\n## [0.1.0]`), text);
  });

  it('skips PRs that are already listed (so a re-run, or an entry written by hand, is not doubled)', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Changed\n\n${line(40, 'worded differently')}\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    const { text, added } = addBotEntries(src, prs);
    assert.equal(added.length, 1);
    assert.equal(text.match(/\[#40\]\(/g).length, 1);
    assert.equal(addBotEntries(text, prs).text, text);
  });

  it('does not mistake #4 for #40', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Changed\n\n${line(4, 'other')}\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    assert.equal(addBotEntries(src, prs).added.length, 2);
  });

  it('changes nothing when there is nothing to add', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    assert.equal(addBotEntries(src, []).text, src);
  });

  it('keeps Windows line endings', () => {
    const src = `# Changelog\n\n## [Unreleased]\n\n### Added\n\n- New.\n\n## [0.1.0] - 2026-01-01\n${footer}`;
    const { text } = addBotEntries(src.replace(/\n/g, '\r\n'), prs);
    assert.ok(text.includes('\r\n') && !/[^\r]\n/.test(text));
  });

  it('refuses to guess the repository address', () => {
    assert.throws(() => addBotEntries('# Changelog\n\n## [Unreleased]\n', prs), /repository/);
  });

  it('leaves something for stampChangelog to release', () => {
    const { text } = addBotEntries(`# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n- Old.\n${footer}`, prs);
    assert.match(stampChangelog(text, '0.2.0', '2026-12-14'), /## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-12-14\n\n### Changed/);
  });
});
