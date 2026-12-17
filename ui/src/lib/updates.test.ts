// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: h.invoke }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

import {
  cachedUpdate,
  CHECK_INTERVAL_MS,
  checkForUpdate,
  checkIsDue,
  forgetDismissals,
  plainNotes,
  remindLater,
  setUpdateChecks,
  shouldPrompt,
  skippedVersion,
  skipVersion,
  SNOOZE_MS,
  UPDATE_KEY,
  updateChecksEnabled,
} from './updates';

beforeEach(() => {
  localStorage.clear();
  h.invoke.mockReset();
});

describe('update check preference', () => {
  it('is on by default and can be switched off and on', () => {
    expect(updateChecksEnabled()).toBe(true);
    setUpdateChecks(false);
    expect(updateChecksEnabled()).toBe(false);
    setUpdateChecks(true);
    expect(updateChecksEnabled()).toBe(true);
  });

  it('is due on first run, then not for a day, then due again', async () => {
    expect(checkIsDue()).toBe(true);
    h.invoke.mockResolvedValue({ current: '0.1.0', latest: '0.1.0', url: null, newer: false });
    await checkForUpdate();
    expect(checkIsDue()).toBe(false);
    expect(checkIsDue(Date.now() + CHECK_INTERVAL_MS + 1000)).toBe(true);
  });

  it('is never due automatically when switched off', () => {
    setUpdateChecks(false);
    expect(checkIsDue()).toBe(false);
  });

  it('keeps the last answer on this computer, and nothing else about the user', async () => {
    h.invoke.mockResolvedValue({ current: '0.1.0', latest: '9.9.9', url: 'https://github.com/x', newer: true });
    await checkForUpdate();
    expect(Object.keys(JSON.parse(localStorage.getItem(UPDATE_KEY)!)).sort()).toEqual(['last', 'lastChecked']);
  });

  it('does not count a failed check as done, so it is tried again', async () => {
    h.invoke.mockRejectedValue('offline');
    await expect(checkForUpdate()).rejects.toBe('offline');
    expect(checkIsDue()).toBe(true);
  });
});

const newer = { current: '0.2.0', latest: '0.2.1', url: 'https://github.com/x/releases/tag/v0.2.1', newer: true, notes: 'n' };

describe('when to announce a newer version', () => {
  it('announces a newer version, and nothing when up to date or unknown', () => {
    expect(shouldPrompt(newer)).toBe(true);
    expect(shouldPrompt({ ...newer, newer: false })).toBe(false);
    expect(shouldPrompt({ ...newer, latest: null })).toBe(false);
    expect(shouldPrompt(null)).toBe(false);
  });

  it('skipping a version quiets exactly that version; a later one is announced again', () => {
    skipVersion('0.2.1');
    expect(skippedVersion()).toBe('0.2.1');
    expect(shouldPrompt(newer)).toBe(false);
    expect(shouldPrompt({ ...newer, latest: '0.2.2' })).toBe(true);
  });

  it('"remind me tomorrow" waits a day and then announces again', () => {
    const t = 1_000_000;
    remindLater(t);
    expect(shouldPrompt(newer, t + 1000)).toBe(false);
    expect(shouldPrompt(newer, t + SNOOZE_MS - 1)).toBe(false);
    expect(shouldPrompt(newer, t + SNOOZE_MS)).toBe(true);
  });

  it('forgetting dismissals brings the announcement back', () => {
    skipVersion('0.2.1');
    remindLater();
    forgetDismissals();
    expect(skippedVersion()).toBeNull();
    expect(shouldPrompt(newer)).toBe(true);
  });

  it('dismissals do not touch the on/off switch or the check time', async () => {
    h.invoke.mockResolvedValue(newer);
    await checkForUpdate();
    skipVersion('0.2.1');
    forgetDismissals();
    expect(checkIsDue()).toBe(false);
    expect(updateChecksEnabled()).toBe(true);
  });
});

describe('remembering the last answer between starts', () => {
  it('returns a newer version found earlier, for the version that was running then', async () => {
    h.invoke.mockResolvedValue(newer);
    await checkForUpdate();
    expect(cachedUpdate('0.2.0')).toEqual(newer);
  });

  it('ignores it once the app has been updated, and when the last answer was "up to date"', async () => {
    h.invoke.mockResolvedValue(newer);
    await checkForUpdate();
    expect(cachedUpdate('0.2.1')).toBeNull();
    h.invoke.mockResolvedValue({ ...newer, newer: false, latest: '0.2.0' });
    await checkForUpdate();
    expect(cachedUpdate('0.2.0')).toBeNull();
    localStorage.clear();
    expect(cachedUpdate('0.2.0')).toBeNull();
  });
});

describe('release notes for the dialog', () => {
  const body = [
    'Release 0.2.1.',
    '',
    '### Added',
    '',
    '- A **popup** for new versions with `no-ffmpeg` words ([#60](https://github.com/x/pull/60)).',
    '- See [the guide](https://example.org/guide) for more.',
    '',
    '### Fixed',
    '',
    '- Something.',
    '',
    '### Installing',
    '',
    'Windows: run the setup.',
  ].join('\n');

  it('keeps the changelog, tidies it, and drops the install boilerplate', () => {
    expect(plainNotes(body)).toBe(
      ['Added', '', '• A **popup** for new versions with no-ffmpeg words.', '• See the guide for more.', '', 'Fixed', '', '• Something.'].join('\n'),
    );
  });

  it('copes with nothing, and with notes that have no install section', () => {
    expect(plainNotes(null)).toBe('');
    expect(plainNotes('')).toBe('');
    expect(plainNotes('Just a line.')).toBe('Just a line.');
  });
});
