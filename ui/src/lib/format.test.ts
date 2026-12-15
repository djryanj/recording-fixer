import { describe, expect, it } from 'vitest';
import { describeFormat, formatDuration, exportStep, formatEta, formatPrecise, formatRate, formatSize, imageType, meterPercent, parseTime } from './format';

describe('formatDuration', () => {
  it('uses m:ss under an hour and h:mm:ss above', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(1145)).toBe('19:05');
    expect(formatDuration(10800)).toBe('3:00:00');
    expect(formatDuration(3725.4)).toBe('1:02:05');
  });
  it('handles missing and zero', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(0)).toBe('0:00');
  });
});

describe('formatSize', () => {
  it('scales units', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(220_484_662)).toBe('210 MB');
    expect(formatSize(1_905_124_985)).toBe('1.77 GB');
  });
});

describe('formatRate / describeFormat', () => {
  it('prints kHz without trailing zeros', () => {
    expect(formatRate(44100)).toBe('44.1 kHz');
    expect(formatRate(48000)).toBe('48 kHz');
  });
  it('describes a whole format', () => {
    expect(describeFormat({ sample_rate: 44100, bits: 16, channels: 2 })).toBe('44.1 kHz · 16-bit · stereo');
    expect(describeFormat({ sample_rate: 48000, bits: 24, channels: 1 })).toBe('48 kHz · 24-bit · mono');
    expect(describeFormat({ sample_rate: null, bits: null, channels: null })).toBe('—');
  });
});

describe('meterPercent', () => {
  it('is 0 for silence and 100 at full scale', () => {
    expect(meterPercent(0)).toBe(0);
    expect(meterPercent(-1)).toBe(0);
    expect(meterPercent(NaN)).toBe(0);
    expect(meterPercent(1)).toBe(100);
    expect(meterPercent(5)).toBe(100);
  });
  it('is logarithmic: -6 dB is a bit under the top, -54 dB is empty', () => {
    expect(meterPercent(0.5)).toBeCloseTo(100 - 6.02 * (100 / 54), 1);
    expect(meterPercent(10 ** (-54 / 20))).toBeCloseTo(0, 5);
    expect(meterPercent(0.001)).toBe(0);
    expect(meterPercent(0.1)).toBeGreaterThan(meterPercent(0.05));
  });
});

describe('formatPrecise', () => {
  it('shows tenths for trim editing', () => {
    expect(formatPrecise(0)).toBe('0:00.0');
    expect(formatPrecise(65.34)).toBe('1:05.3');
    expect(formatPrecise(3725.96)).toBe('1:02:05.9');
  });
  it('round-trips through parseTime to within a tenth', () => {
    for (const s of [0, 12.3, 599.9, 4000.5]) expect(Math.abs((parseTime(formatPrecise(s)) ?? -1) - s)).toBeLessThan(0.1);
  });
});

describe('parseTime', () => {
  it('parses seconds, m:ss and h:mm:ss with fractions', () => {
    expect(parseTime('90')).toBe(90);
    expect(parseTime('1:30')).toBe(90);
    expect(parseTime('1:02:03.5')).toBe(3723.5);
    expect(parseTime(' 0:10 ')).toBe(10);
  });
  it('rejects junk and negatives', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('-5')).toBeNull();
    expect(parseTime('1:2:3:4')).toBeNull();
    expect(parseTime('1:75')).toBeNull();
  });
});

describe('formatEta', () => {
  it('says nothing until there is enough progress to estimate from', () => {
    expect(formatEta(0, 100, 5000)).toBe('');
    expect(formatEta(1, 100, 5000)).toBe('');
    expect(formatEta(50, 100, 500)).toBe('');
    expect(formatEta(100, 100, 9000)).toBe('');
    expect(formatEta(5, 0, 9000)).toBe('');
  });
  it('extrapolates from the speed so far', () => {
    expect(formatEta(50, 100, 10_000)).toBe('about 10 s left');
    expect(formatEta(10, 100, 60_000)).toBe('about 9 min left');
    expect(formatEta(1, 3, 60_000)).toBe('about 2 min left');
    expect(formatEta(10, 100, 3_600_000)).toBe('about 9 h 0 min left');
    expect(formatEta(99, 100, 9900)).toBe('a few seconds left');
  });
});

describe('imageType', () => {
  it('recognises JPEG and PNG by content and nothing else', () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('image/png');
    expect(imageType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
    expect(imageType(new Uint8Array([]))).toBeNull();
  });
});

describe('exportStep', () => {
  it('is a single step without loudness processing', () => {
    expect(exportStep('Exporting a.mp3', false)).toEqual({ step: 1, of: 1 });
  });
  it('is measuring, checking, then writing with it', () => {
    expect(exportStep('Measuring loudness of a', true)).toEqual({ step: 1, of: 3 });
    expect(exportStep('Checking the loudness result for a', true)).toEqual({ step: 2, of: 3 });
    expect(exportStep('Exporting a.mp3', true)).toEqual({ step: 3, of: 3 });
  });
});
