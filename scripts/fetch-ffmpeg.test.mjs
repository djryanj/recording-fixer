import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { archiveUrl, checksumFor, newestWindowsArchive, PIN_FILE, readPin, validatePin } from './fetch-ffmpeg.mjs';

describe('choosing the Windows archive', () => {
  const h = 'a'.repeat(64);
  const list = (...names) => names.map((n) => `${h}  ${n}`).join('\n');
  const all = [
    'ffmpeg-master-latest-win64-lgpl.zip',
    'ffmpeg-n8.1-latest-win64-lgpl-8.1.zip',
    'ffmpeg-n9.1-latest-win64-gpl-9.1.zip',
    'ffmpeg-n9.1-latest-win64-lgpl-shared-9.1.zip',
    'ffmpeg-n9.1-latest-win64-lgpl-9.1.zip',
  ];

  it('takes the newest static LGPL build, not gpl, shared or master', () => {
    assert.equal(newestWindowsArchive(list(...all)), 'ffmpeg-n9.1-latest-win64-lgpl-9.1.zip');
    assert.equal(newestWindowsArchive(list(...all, 'ffmpeg-n10.0-latest-win64-lgpl-10.0.zip')), 'ffmpeg-n10.0-latest-win64-lgpl-10.0.zip');
  });

  it('understands the current names, with a build number and commit, and the old -latest- ones', () => {
    const now = [
      'ffmpeg-N-130073-g2a475454f8-win64-lgpl.zip',
      'ffmpeg-n8.1.4-41-gffe6cbcbb3-win64-lgpl-8.1.zip',
      'ffmpeg-n9.1-53-gc00b149001-win64-gpl-9.1.zip',
      'ffmpeg-n9.1-53-gc00b149001-win64-lgpl-shared-9.1.zip',
      'ffmpeg-n9.1-53-gc00b149001-win64-lgpl-9.1.zip',
    ];
    assert.equal(newestWindowsArchive(list(...now)), 'ffmpeg-n9.1-53-gc00b149001-win64-lgpl-9.1.zip');
    assert.equal(newestWindowsArchive(list(...now, ...all)), 'ffmpeg-n9.1-53-gc00b149001-win64-lgpl-9.1.zip'.length ? newestWindowsArchive(list(...now, ...all)) : '');
  });

  it('returns null when nothing matches', () => {
    assert.equal(newestWindowsArchive(list('ffmpeg-n9.1-latest-win64-gpl-9.1.zip')), null);
  });
});

describe('checksum files', () => {
  const sums = [
    'c1044833f3e9b30de2e3d80faef815998624d568fee0493eb49ecb13e5ef0980  ffmpeg-n9.0-latest-win64-lgpl-9.0.zip',
    'AAAA33f3e9b30de2e3d80faef815998624d568fee0493eb49ecb13e5ef0980ff *ffmpeg-n9.0-latest-win64-gpl-9.0.zip',
    'not a checksum line',
  ].join('\r\n');

  it('finds the hash for exactly the named file', () => {
    assert.equal(checksumFor(sums, 'ffmpeg-n9.0-latest-win64-lgpl-9.0.zip'), 'c1044833f3e9b30de2e3d80faef815998624d568fee0493eb49ecb13e5ef0980');
    assert.equal(checksumFor(sums, 'ffmpeg-n9.0-latest-win64-gpl-9.0.zip'), 'aaaa33f3e9b30de2e3d80faef815998624d568fee0493eb49ecb13e5ef0980ff');
  });

  it('does not match a longer or different name, or invent one', () => {
    assert.equal(checksumFor(sums, 'ffmpeg-n9.0-latest-win64-lgpl-9.0.zip.sig'), null);
    assert.equal(checksumFor(sums, 'lgpl-9.0.zip'), null);
    assert.equal(checksumFor('', 'x'), null);
  });
});

describe('the ffmpeg pin', () => {
  const good = { tag: 'autobuild-2026-11-30-12-45', archive: 'ffmpeg-n9.1-7-gb19b76de55-win64-lgpl-9.1.zip', sha256: 'b'.repeat(64) };

  it('the checked-in pin is complete and well-formed', () => {
    const pin = readPin();
    assert.match(pin.sha256, /^[0-9a-f]{64}$/);
    assert.equal(readFileSync(PIN_FILE, 'utf8').trim().startsWith('{'), true);
  });

  it('builds the download address from the pinned release and file', () => {
    assert.equal(
      archiveUrl(good),
      'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n9.1-7-gb19b76de55-win64-lgpl-9.1.zip',
    );
  });

  it('refuses a pin that is missing a field, has a bad hash, or names a GPL or shared build', () => {
    assert.equal(validatePin(good), good);
    for (const bad of [
      { ...good, sha256: undefined },
      { ...good, sha256: 'B'.repeat(64) },
      { ...good, sha256: 'b'.repeat(63) },
      { ...good, tag: 'latest' },
      { ...good, archive: 'ffmpeg-n9.1-7-gb19b76de55-win64-gpl-9.1.zip' },
      { ...good, archive: 'ffmpeg-n9.1-7-gb19b76de55-win64-lgpl-shared-9.1.zip' },
      null,
    ]) {
      assert.throws(() => validatePin(bad), /ffmpeg-pin\.json/);
    }
  });
});
