import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isMonthEnd, newestMonthEndTag } from './ffmpeg-pin.mjs';

describe('month-end builds', () => {
  it('recognises the last build of a month, including leap-year February', () => {
    assert.equal(isMonthEnd('autobuild-2026-11-30-12-45'), true);
    assert.equal(isMonthEnd('autobuild-2026-12-31-14-28'), true);
    assert.equal(isMonthEnd('autobuild-2026-02-28-12-59'), true);
    assert.equal(isMonthEnd('autobuild-2028-02-29-12-00'), true);
    assert.equal(isMonthEnd('autobuild-2028-02-28-12-00'), false);
  });

  it('rejects mid-month builds and anything that is not an autobuild tag', () => {
    assert.equal(isMonthEnd('autobuild-2026-12-16-13-58'), false);
    assert.equal(isMonthEnd('autobuild-2026-11-29-12-45'), false);
    assert.equal(isMonthEnd('latest'), false);
    assert.equal(isMonthEnd('autobuild-2026-11-30'), false);
  });

  it('picks the newest month-end tag and ignores the daily builds after it', () => {
    const tags = ['autobuild-2026-12-16-13-58', 'autobuild-2026-12-02-15-56', 'autobuild-2026-11-30-12-45', 'autobuild-2026-10-31-12-59'];
    assert.equal(newestMonthEndTag(tags), 'autobuild-2026-11-30-12-45');
    assert.equal(newestMonthEndTag(['autobuild-2026-12-16-13-58']), null);
    assert.equal(newestMonthEndTag([]), null);
  });
});
