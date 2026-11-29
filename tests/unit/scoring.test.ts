import { describe, expect, it } from 'vitest';
import {
  isAnswerComplete,
  isOptionCorrect,
  rawFraction,
  resultsByDomain,
  scaledScore,
  scoreQuestion,
  type Answer,
  type QuestionOutcome,
} from '@/lib/scoring';
import type { QuestionCore } from '@/lib/types';
import { categorize, hotspot, matching, multiple, ordering, single } from './fixtures';

describe('single choice', () => {
  it('scores the correct option as 1', () => {
    expect(scoreQuestion(single, { type: 'single', optionId: 'a' })).toEqual({ earned: 1, correct: true });
  });
  it('scores a wrong or missing option as 0', () => {
    expect(scoreQuestion(single, { type: 'single', optionId: 'b' })).toEqual({ earned: 0, correct: false });
    expect(scoreQuestion(single, { type: 'single', optionId: null })).toEqual({ earned: 0, correct: false });
  });
});

describe('multiple choice', () => {
  it('gives full credit for exactly the correct set', () => {
    expect(scoreQuestion(multiple, { type: 'multiple', optionIds: ['b', 'a'] })).toEqual({ earned: 1, correct: true });
  });
  it('gives partial credit: (hits − misses) / correct', () => {
    expect(rawFraction(multiple, { type: 'multiple', optionIds: ['a'] })).toBe(0.5);
    expect(rawFraction(multiple, { type: 'multiple', optionIds: ['a', 'b', 'c'] })).toBe(0.5);
  });
  it('never goes below 0', () => {
    expect(rawFraction(multiple, { type: 'multiple', optionIds: ['a', 'c', 'd'] })).toBe(0);
    expect(rawFraction(multiple, { type: 'multiple', optionIds: ['c', 'd'] })).toBe(0);
  });
  it('ignores duplicate picks', () => {
    expect(rawFraction(multiple, { type: 'multiple', optionIds: ['a', 'a'] })).toBe(0.5);
  });
  it('is all-or-nothing in exam mode', () => {
    expect(scoreQuestion(multiple, { type: 'multiple', optionIds: ['a'] }, 'all-or-nothing')).toEqual({
      earned: 0,
      correct: false,
    });
    expect(scoreQuestion(multiple, { type: 'multiple', optionIds: ['a', 'b'] }, 'all-or-nothing')).toEqual({
      earned: 1,
      correct: true,
    });
  });
});

describe('categorize', () => {
  it('scores the share of items in the right category', () => {
    expect(rawFraction(categorize, { type: 'categorize', placement: { vm: 'iaas', mail: 'saas' } })).toBe(1);
    expect(rawFraction(categorize, { type: 'categorize', placement: { vm: 'iaas', mail: null } })).toBe(0.5);
    expect(rawFraction(categorize, { type: 'categorize', placement: {} })).toBe(0);
  });
});

describe('matching', () => {
  it('scores the share of correct pairs', () => {
    expect(rawFraction(matching, { type: 'matching', pairs: { l1: 'r1', l2: 'r2' } })).toBe(1);
    expect(rawFraction(matching, { type: 'matching', pairs: { l1: 'r1', l2: 'r3' } })).toBe(0.5);
  });
});

describe('ordering', () => {
  it('scores exact positions only', () => {
    expect(rawFraction(ordering, { type: 'ordering', order: ['s1', 's2', 's3', 's4'] })).toBe(1);
    expect(rawFraction(ordering, { type: 'ordering', order: ['s1', 's3', 's2', 's4'] })).toBe(0.5);
    expect(rawFraction(ordering, { type: 'ordering', order: ['s4', 's1', 's2', 's3'] })).toBe(0);
  });
});

describe('hotspot', () => {
  it('works like multiple choice over zones', () => {
    expect(rawFraction(hotspot, { type: 'hotspot', zoneIds: ['z1', 'z2'] })).toBe(1);
    expect(rawFraction(hotspot, { type: 'hotspot', zoneIds: ['z1'] })).toBe(0.5);
    expect(rawFraction(hotspot, { type: 'hotspot', zoneIds: ['z1', 'z3'] })).toBe(0);
  });
});

it('scores 0 when the answer type does not match the question type', () => {
  expect(rawFraction(single, { type: 'multiple', optionIds: ['a'] })).toBe(0);
});

describe('isOptionCorrect', () => {
  it('handles single, multiple and hotspot', () => {
    expect(isOptionCorrect(single, 'a')).toBe(true);
    expect(isOptionCorrect(single, 'b')).toBe(false);
    expect(isOptionCorrect(multiple, 'b')).toBe(true);
    expect(isOptionCorrect(multiple, 'c')).toBe(false);
    expect(isOptionCorrect(hotspot, 'z2')).toBe(true);
  });
  it('returns false for types without options', () => {
    expect(isOptionCorrect(ordering, 's1')).toBe(false);
  });
});

describe('isAnswerComplete', () => {
  it('is false without an answer or with a mismatched type', () => {
    expect(isAnswerComplete(single, null)).toBe(false);
    expect(isAnswerComplete(single, { type: 'multiple', optionIds: ['a'] })).toBe(false);
  });
  it.each([
    [single, { type: 'single', optionId: null }, { type: 'single', optionId: 'a' }],
    [multiple, { type: 'multiple', optionIds: [] }, { type: 'multiple', optionIds: ['a'] }],
    [hotspot, { type: 'hotspot', zoneIds: [] }, { type: 'hotspot', zoneIds: ['z1'] }],
    [categorize, { type: 'categorize', placement: { vm: null } }, { type: 'categorize', placement: { vm: 'iaas' } }],
    [matching, { type: 'matching', pairs: { l1: null } }, { type: 'matching', pairs: { l1: 'r1' } }],
    [ordering, { type: 'ordering', order: [] }, { type: 'ordering', order: ['s1'] }],
  ] as [QuestionCore, Answer, Answer][])('%# empty vs filled', (q, empty, filled) => {
    expect(isAnswerComplete(q, empty)).toBe(false);
    expect(isAnswerComplete(q, filled)).toBe(true);
  });
});

describe('aggregation', () => {
  const outcomes: QuestionOutcome[] = [
    { questionId: '1', domain: 'concepts', earned: 1, correct: true },
    { questionId: '2', domain: 'concepts', earned: 0.5, correct: false },
    { questionId: '3', domain: 'governance', earned: 0, correct: false },
  ];

  it('groups results by domain in the given order, including empty domains', () => {
    const res = resultsByDomain(outcomes, ['concepts', 'architecture']);
    expect(res).toEqual([
      { domain: 'concepts', answered: 2, correct: 1, earned: 1.5, ratio: 0.75 },
      { domain: 'architecture', answered: 0, correct: 0, earned: 0, ratio: 0 },
      { domain: 'governance', answered: 1, correct: 0, earned: 0, ratio: 0 },
    ]);
  });

  it('works without a domain order', () => {
    expect(resultsByDomain(outcomes).map((r) => r.domain)).toEqual(['concepts', 'governance']);
  });

  it('scales to 0–1000', () => {
    expect(scaledScore(outcomes)).toBe(500);
    expect(scaledScore([])).toBe(0);
    // a 100–900 scale (CompTIA): half the points → 500, none → 100, all → 900
    expect(scaledScore(outcomes, 100, 900)).toBe(500);
    expect(scaledScore([], 100, 900)).toBe(100);
    expect(scaledScore([{ questionId: 'x', domain: 'd', earned: 1, correct: true }], 100, 900)).toBe(900);
  });
});
