// Tests for the 6-band parametric EQ model in src/services/eq.ts.
import { describe, it, expect } from 'vitest';
import { defaultEqBands, bandsOf, EQ_BAND_COUNT } from '../src/services/eq';

describe('defaultEqBands', () => {
  it('returns six flat bands at the canonical frequencies', () => {
    const bands = defaultEqBands();
    expect(bands).toHaveLength(EQ_BAND_COUNT);
    expect(bands.map((b) => b.freq)).toEqual([80, 250, 800, 2500, 6000, 12000]);
    expect(bands.every((b) => b.gain === 0)).toBe(true);
  });
  it('returns a fresh array each call', () => {
    expect(defaultEqBands()).not.toBe(defaultEqBands());
  });
});

describe('bandsOf', () => {
  it('falls back to flat defaults for a bare clip', () => {
    expect(bandsOf({})).toEqual(defaultEqBands());
  });

  it('maps legacy 3-band values onto bands 1/3/5', () => {
    const out = bandsOf({ eqLow: 3, eqMid: -2, eqHigh: 5 });
    expect(out[0]).toEqual({ freq: 200, gain: 3, q: 0.7 });
    expect(out[2]).toEqual({ freq: 1000, gain: -2, q: 0.9 });
    expect(out[4]).toEqual({ freq: 4000, gain: 5, q: 0.7 });
    expect(out).toHaveLength(EQ_BAND_COUNT);
  });

  it('clamps stored bands into the safe ranges and pads short arrays', () => {
    const out = bandsOf({ eqBands: [{ freq: 5, gain: 99, q: 50 }] });
    expect(out).toHaveLength(EQ_BAND_COUNT);
    expect(out[0]).toEqual({ freq: 30, gain: 18, q: 10 });
    expect(out[1]).toEqual({ freq: 250, gain: 0, q: 0.9 });
  });

  it('prefers explicit eqBands over legacy fields', () => {
    const out = bandsOf({ eqLow: 9, eqBands: [{ freq: 100, gain: 1, q: 1 }] });
    expect(out[0]).toEqual({ freq: 100, gain: 1, q: 1 });
  });
});
