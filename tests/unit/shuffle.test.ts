import { describe, expect, it } from 'vitest';
import { createRng, deriveSeed, newSeed, shuffle } from '@/lib/shuffle';

describe('createRng', () => {
  it('is deterministic for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('returns values in [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('shuffle', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it('returns the same order for the same seed (reproducible attempts)', () => {
    expect(shuffle(items, 123)).toEqual(shuffle(items, 123));
  });
  it('returns a different order for a different seed', () => {
    expect(shuffle(items, 1)).not.toEqual(shuffle(items, 2));
  });
  it('keeps every element exactly once and does not mutate the input', () => {
    const copy = items.slice();
    const out = shuffle(items, 99);
    expect(out).not.toBe(items);
    expect([...out].sort((x, y) => x - y)).toEqual(items);
    expect(items).toEqual(copy);
  });
  it('handles empty and single-element arrays', () => {
    expect(shuffle([], 5)).toEqual([]);
    expect(shuffle(['x'], 5)).toEqual(['x']);
  });
  it('is roughly uniform', () => {
    // Position of element 0 across many seeds should be spread over all 4 slots.
    const counts = [0, 0, 0, 0];
    for (let s = 0; s < 4000; s++) counts[shuffle([0, 1, 2, 3], s).indexOf(0)]!++;
    for (const c of counts) expect(c).toBeGreaterThan(850);
  });
});

describe('deriveSeed', () => {
  it('is stable and depends on both seed and key', () => {
    expect(deriveSeed(1, 'q1')).toBe(deriveSeed(1, 'q1'));
    expect(deriveSeed(1, 'q1')).not.toBe(deriveSeed(1, 'q2'));
    expect(deriveSeed(1, 'q1')).not.toBe(deriveSeed(2, 'q1'));
  });
});

describe('newSeed', () => {
  it('maps the random source to a 32-bit unsigned integer', () => {
    expect(newSeed(() => 0)).toBe(0);
    expect(newSeed(() => 0.5)).toBe(2147483648);
  });
  it('uses Math.random by default', () => {
    const s = newSeed();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(4294967296);
  });
});
