import { api, type UpdateInfo } from './api';

export const UPDATE_KEY = 'updateCheck.v1';
/** At most one automatic check a day: the answer rarely changes, and every check is a request to GitHub. */
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface Saved {
  enabled?: boolean;
  lastChecked?: number;
  /** The last answer, so a newer version is still announced on the next start within the day. */
  last?: UpdateInfo;
  /** A version the user chose to ignore. A later release is announced again. */
  skipped?: string;
  /** Do not announce again before this time (ms since the epoch): "remind me tomorrow". */
  remindAfter?: number;
}

function read(): Saved {
  try {
    return JSON.parse(localStorage.getItem(UPDATE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function write(patch: Saved) {
  try {
    localStorage.setItem(UPDATE_KEY, JSON.stringify({ ...read(), ...patch }));
  } catch {
    /* the choice just won't be remembered */
  }
}

/** On unless the user switched it off. */
export const updateChecksEnabled = () => read().enabled !== false;
export const setUpdateChecks = (enabled: boolean) => write({ enabled });

/** True when the automatic check is on and has not run within the last day. */
export function checkIsDue(now = Date.now()): boolean {
  const s = read();
  if (s.enabled === false) return false;
  return !(typeof s.lastChecked === 'number' && now - s.lastChecked >= 0 && now - s.lastChecked < CHECK_INTERVAL_MS);
}

/** Ask for the latest release and remember when we asked (not what the answer was). */
export async function checkForUpdate(): Promise<UpdateInfo> {
  const info = await api.checkForUpdate();
  write({ lastChecked: Date.now(), last: info });
  return info;
}

/** How long "Remind me tomorrow" waits. */
export const SNOOZE_MS = 24 * 60 * 60 * 1000;

/**
 * The newer version found by an earlier check, while this is still the version that was running then.
 * (After the app is updated the saved answer is stale, so it is ignored.)
 */
export function cachedUpdate(runningVersion: string): UpdateInfo | null {
  const last = read().last;
  return last?.newer && last.current === runningVersion ? last : null;
}

/** Should the "update available" dialog open for `info`? Skipping and snoozing both quiet it. */
export function shouldPrompt(info: UpdateInfo | null, now = Date.now()): boolean {
  if (!info?.newer || !info.latest) return false;
  const s = read();
  if (s.skipped === info.latest) return false;
  return !(typeof s.remindAfter === 'number' && now < s.remindAfter);
}

export const skipVersion = (version: string) => write({ skipped: version });
export const skippedVersion = (): string | null => read().skipped ?? null;
export const remindLater = (now = Date.now()) => write({ remindAfter: now + SNOOZE_MS });
/** Forget skipping and snoozing, e.g. when the user asks to check by hand. */
export const forgetDismissals = () => write({ skipped: undefined, remindAfter: undefined });

/**
 * A release's notes as plain text for the dialog: only the changelog part (not the install
 * boilerplate after it), headings and bullets tidied, links reduced to their words, and the
 * "(#123)" pull-request references dropped.
 */
export function plainNotes(markdown: string | null | undefined): string {
  if (!markdown) return '';
  const cut = markdown.replace(/\r\n/g, '\n').split(/^#{1,6}\s+Installing\b/m)[0];
  return cut
    .split('\n')
    .map((line) =>
      line
        .replace(/\s*\(\[#\d+\]\([^)]*\)\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/`/g, '')
        .replace(/^#{1,6}\s+/, '')
        .replace(/^[-*]\s+/, '• ')
        .trimEnd(),
    )
    .join('\n')
    .replace(/^Release [^\n]*\n+/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
