// Tests for the frame maths + easing helpers in src/utils/time.ts.
import { describe, it, expect } from 'vitest';
import {
  qFrame, fmtTime, fmtElapsed, clamp,
  easeInCubic, easeOutCubic, easeInOutCubic, cubicBezierY, applyEase, DEFAULT_BEZIER,
} from '../src/utils/time';

describe('qFrame', () => {
  it('quantises to the nearest frame boundary', () => {
    expect(qFrame(1.04, 30)).toBeCloseTo(31 / 30, 10);
    expect(qFrame(2, 24)).toBe(2);
    expect(qFrame(0.5, 30)).toBe(0.5);
  });
});

describe('fmtTime', () => {
  it('formats mm:ss:ff', () => {
    expect(fmtTime(0, 30)).toBe('00:00:00');
    expect(fmtTime(61.5, 30)).toBe('01:01:15');
    expect(fmtTime(600, 24)).toBe('10:00:00');
  });
  it('keeps a negative sign outside the padded fields', () => {
    expect(fmtTime(-2, 24)).toBe('-00:02:00');
  });
});

describe('fmtElapsed', () => {
  const now = 1_700_000_000_000;
  it('formats seconds under a minute', () => {
    expect(fmtElapsed(now - 5_000, now)).toBe('5s');
    expect(fmtElapsed(now, now)).toBe('0s');
  });
  it('formats minutes with zero-padded seconds', () => {
    expect(fmtElapsed(now - 125_000, now)).toBe('2m 05s');
  });
  it('returns empty for unparseable input', () => {
    expect(fmtElapsed('not a date', now)).toBe('');
  });
});

describe('clamp', () => {
  it('bounds values to the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });
});

describe('easing', () => {
  it('cubic easings hit their endpoints and midpoints', () => {
    expect(easeInCubic(0)).toBe(0);
    expect(easeInCubic(1)).toBe(1);
    expect(easeInCubic(0.5)).toBe(0.125);
    expect(easeOutCubic(0.5)).toBe(0.875);
    expect(easeInOutCubic(0.5)).toBe(0.5);
  });
  it('the default bezier is symmetric through (0.5, 0.5)', () => {
    expect(cubicBezierY(0, DEFAULT_BEZIER)).toBeCloseTo(0, 3);
    expect(cubicBezierY(1, DEFAULT_BEZIER)).toBeCloseTo(1, 3);
    expect(cubicBezierY(0.5, DEFAULT_BEZIER)).toBeCloseTo(0.5, 3);
  });
  it('applyEase dispatches by kind and passes unknown kinds through', () => {
    expect(applyEase('easeIn', 0.5)).toBe(0.125);
    expect(applyEase('easeOut', 0.5)).toBe(0.875);
    expect(applyEase(undefined, 0.3)).toBe(0.3);
    expect(applyEase('something-else', 0.3)).toBe(0.3);
  });
});
