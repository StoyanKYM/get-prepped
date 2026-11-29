import { describe, expect, it } from 'vitest';
import { apportion, buildExam, domainQuota, formatClock, passed, remainingMs } from '@/lib/exam';

const AZ900 = [
  { id: 'concepts', weightMin: 25, weightMax: 30 },
  { id: 'architecture', weightMin: 35, weightMax: 40 },
  { id: 'governance', weightMin: 30, weightMax: 35 },
];

describe('apportion', () => {
  it('always sums to the total', () => {
    for (let total = 0; total <= 100; total++) {
      expect(apportion([27.5, 37.5, 32.5], total).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
  it('gives leftover seats to the largest remainders, ties to the earlier entry', () => {
    expect(apportion([1, 1, 1], 4)).toEqual([2, 1, 1]);
    expect(apportion([1, 2], 3)).toEqual([1, 2]);
  });
  it('returns zeros for an empty total or zero weights', () => {
    expect(apportion([1, 2], 0)).toEqual([0, 0]);
    expect(apportion([0, 0], 5)).toEqual([0, 0]);
  });
});

describe('domainQuota', () => {
  it('follows the normalised midpoints within ±1 question (acceptance criterion)', () => {
    const mids = AZ900.map((d) => (d.weightMin + d.weightMax) / 2);
    const sum = mids.reduce((a, b) => a + b, 0);
    for (const total of [10, 20, 40, 50, 60]) {
      const q = domainQuota(AZ900, total);
      expect(Object.values(q).reduce((a, b) => a + b, 0)).toBe(total);
      AZ900.forEach((d, i) => {
        const exact = (mids[i]! / sum) * total;
        expect(Math.abs(q[d.id]! - exact)).toBeLessThanOrEqual(1);
      });
    }
  });
  it('produces the expected split for a 40-question exam', () => {
    // 27.5 / 37.5 / 32.5 of 97.5 → 11.28 / 15.38 / 13.33 → 11 / 16 / 13
    expect(domainQuota(AZ900, 40)).toEqual({ concepts: 11, architecture: 16, governance: 13 });
  });
});

describe('buildExam', () => {
  const pool = [
    ...Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, domain: 'concepts' })),
    ...Array.from({ length: 30 }, (_, i) => ({ id: `a${i}`, domain: 'architecture' })),
    ...Array.from({ length: 30 }, (_, i) => ({ id: `g${i}`, domain: 'governance' })),
  ];

  it('draws exactly the quota per domain when there are enough questions', () => {
    const exam = buildExam(pool, AZ900, 40, 1);
    expect(exam.questions).toHaveLength(40);
    expect(exam.perDomain).toEqual(domainQuota(AZ900, 40));
    expect(exam.shortDomains).toEqual([]);
    expect(new Set(exam.questions.map((q) => q.id)).size).toBe(40);
  });

  it('is reproducible from the seed and varies between seeds', () => {
    expect(buildExam(pool, AZ900, 20, 7)).toEqual(buildExam(pool, AZ900, 20, 7));
    expect(buildExam(pool, AZ900, 20, 7).questions).not.toEqual(buildExam(pool, AZ900, 20, 8).questions);
  });

  it('fills a short domain from the others and reports it', () => {
    const small = [...pool.filter((q) => q.domain !== 'governance'), { id: 'g0', domain: 'governance' }];
    const exam = buildExam(small, AZ900, 40, 3);
    expect(exam.questions).toHaveLength(40);
    expect(exam.perDomain.governance).toBe(1);
    expect(exam.shortDomains).toEqual(['governance']);
    expect(exam.perDomain.concepts! + exam.perDomain.architecture!).toBe(39);
  });

  it('caps the exam at the pool size', () => {
    const tiny = pool.slice(0, 2).concat(pool.slice(30, 31));
    const exam = buildExam(tiny, AZ900, 40, 1);
    expect(exam.questions).toHaveLength(3);
    expect(exam.perDomain).toEqual({ concepts: 2, architecture: 1, governance: 0 });
  });

  it('hands out single leftover seats when weighted shares round to zero', () => {
    // governance is empty; 1 missing seat split across 2 domains with room rounds fine,
    // but with a single tiny-weight domain left, the fallback seat is still placed.
    const doms = [
      { id: 'big', weightMin: 99, weightMax: 99 },
      { id: 'tiny', weightMin: 0, weightMax: 0 },
    ];
    const qs = [{ id: 'b1', domain: 'big' }, ...Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, domain: 'tiny' }))];
    const exam = buildExam(qs, doms, 4, 1);
    expect(exam.questions).toHaveLength(4);
    expect(exam.perDomain).toEqual({ big: 1, tiny: 3 });
  });

  it('returns an empty exam for an empty pool', () => {
    expect(buildExam([], AZ900, 10, 1)).toEqual({
      questions: [],
      perDomain: { concepts: 0, architecture: 0, governance: 0 },
      shortDomains: [],
    });
  });
});

describe('timer helpers', () => {
  it('computes remaining time, never below zero', () => {
    expect(remainingMs(1000, 60_000, 31_000)).toBe(30_000);
    expect(remainingMs(1000, 60_000, 99_000)).toBe(0);
  });
  it('formats mm:ss and h:mm:ss, rounding up', () => {
    expect(formatClock(45 * 60_000)).toBe('45:00');
    expect(formatClock(61_000)).toBe('1:01');
    expect(formatClock(500)).toBe('0:01');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
    expect(formatClock(3_661_000)).toBe('1:01:01');
  });
  it('compares against the passing score', () => {
    expect(passed(700, 700)).toBe(true);
    expect(passed(699, 700)).toBe(false);
  });
});
