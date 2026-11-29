import { describe, expect, it } from 'vitest';
import { initialAnswer, moveItem, prepareQuestion } from '@/lib/prepare';
import { rawFraction } from '@/lib/scoring';
import { categorize, hotspot, matching, multiple, ordering, single } from './fixtures';

const ids = (list: { id: string }[]) => list.map((x) => x.id);
const sorted = (a: string[]) => [...a].sort();

describe('prepareQuestion', () => {
  it('shuffles options, items and the matching columns reproducibly without losing any', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = prepareQuestion(single, seed);
      const m = prepareQuestion(multiple, seed);
      const c = prepareQuestion(categorize, seed);
      const x = prepareQuestion(matching, seed);
      expect(sorted(ids(s.options))).toEqual(sorted(ids(single.options)));
      expect(sorted(ids(m.options))).toEqual(sorted(ids(multiple.options)));
      expect(sorted(ids(c.items))).toEqual(sorted(ids(categorize.items)));
      expect(sorted(ids(x.left))).toEqual(sorted(ids(matching.left)));
      expect(sorted(ids(x.right))).toEqual(sorted(ids(matching.right)));
      expect(prepareQuestion(multiple, seed)).toEqual(m);
    }
  });

  it('changes the display order for at least some seeds', () => {
    const orders = new Set(Array.from({ length: 20 }, (_, s) => ids(prepareQuestion(multiple, s).options).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('leaves ordering and hotspot questions untouched (their file order is meaningful)', () => {
    expect(prepareQuestion(ordering, 3)).toBe(ordering);
    expect(prepareQuestion(hotspot, 3)).toBe(hotspot);
  });

  it('does not change how answers are scored', () => {
    const shown = prepareQuestion(categorize, 7);
    expect(rawFraction(shown, { type: 'categorize', placement: { vm: 'iaas', mail: 'saas' } })).toBe(1);
  });
});

describe('initialAnswer', () => {
  it('starts ordering questions shuffled and never already correct', () => {
    const correct = ids(ordering.steps);
    for (let seed = 0; seed < 200; seed++) {
      const a = initialAnswer(ordering, seed);
      expect(a?.type).toBe('ordering');
      if (a?.type !== 'ordering') return;
      expect(sorted(a.order)).toEqual(sorted(correct));
      expect(a.order).not.toEqual(correct);
    }
  });

  it('is reproducible for the same seed', () => {
    expect(initialAnswer(ordering, 42)).toEqual(initialAnswer(ordering, 42));
  });

  it('returns null for every other type', () => {
    for (const q of [single, multiple, categorize, matching, hotspot]) expect(initialAnswer(q, 1)).toBeNull();
  });
});

describe('moveItem', () => {
  const list = ['a', 'b', 'c', 'd'];
  it('moves an element up and down', () => {
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b', 'd']);
    expect(moveItem(list, 0, 3)).toEqual(['b', 'c', 'd', 'a']);
    expect(moveItem(list, 1, 2)).toEqual(['a', 'c', 'b', 'd']);
  });
  it('returns an unchanged copy for no-op or out-of-range moves', () => {
    for (const [from, to] of [
      [1, 1],
      [-1, 0],
      [0, -1],
      [4, 0],
      [0, 4],
    ] as const) {
      const out = moveItem(list, from, to);
      expect(out).toEqual(list);
      expect(out).not.toBe(list);
    }
  });
});
