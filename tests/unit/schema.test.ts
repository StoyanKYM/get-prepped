import { describe, expect, it } from 'vitest';
import { questionSchema } from '@/lib/schema';
import { examCode } from '@/lib/exam-code';
import { categorize, hotspot, matching, multiple, ordering, single } from './fixtures';

const withText = <T extends object>(q: T) => ({
  ...q,
  prompt: 'A long enough prompt?',
  explanation: 'A long enough explanation text.',
});

/** Paths of all issues, e.g. ["correct", "items.0.category"]. */
function issues(input: unknown): string[] {
  const res = questionSchema.safeParse(input);
  return res.success ? [] : res.error.issues.map((i) => i.path.join('.'));
}

describe('question schema', () => {
  it('accepts every valid fixture type', () => {
    for (const q of [single, multiple, categorize, matching, ordering, hotspot]) {
      expect(issues(withText(q))).toEqual([]);
    }
  });

  it('requires an explanation and a valid id', () => {
    expect(issues({ ...withText(single), explanation: 'short' })).toEqual(['explanation']);
    expect(issues({ ...withText(single), id: 'Bad Id' })).toEqual(['id']);
  });

  it('single: correct must be an option; option ids unique', () => {
    expect(issues({ ...withText(single), correct: 'z' })).toEqual(['correct']);
    expect(issues({ ...withText(single), options: [{ id: 'a', text: 'A' }, { id: 'a', text: 'A2' }] })).toEqual([
      'options.1.id',
    ]);
  });

  it('multiple: valid ids, no duplicates, one wrong option, selectCount matches', () => {
    expect(issues({ ...withText(multiple), correct: ['a', 'z'] })).toEqual(['correct.1']);
    expect(issues({ ...withText(multiple), correct: ['a', 'a'], selectCount: undefined })).toEqual(['correct']);
    expect(issues({ ...withText(multiple), correct: ['a', 'b', 'c', 'd'], selectCount: 4 })).toEqual(['correct']);
    expect(issues({ ...withText(multiple), selectCount: 3 })).toEqual(['selectCount']);
  });

  it('categorize: item categories exist and every category has an item', () => {
    const items = [
      { id: 'vm', text: 'VM', category: 'iaas' },
      { id: 'x', text: 'X', category: 'nope' },
    ];
    expect(issues({ ...withText(categorize), items })).toEqual(['items.1.category', 'categories.1']);
  });

  it('matching: ids exist, pairs are one-to-one, every left item is paired', () => {
    expect(issues({ ...withText(matching), pairs: [['l1', 'r9'], ['zz', 'r2']] })).toEqual([
      'pairs.0.1',
      'pairs.1.0',
      'left.1',
    ]);
    expect(issues({ ...withText(matching), pairs: [['l1', 'r1'], ['l1', 'r1'], ['l2', 'r2']] })).toEqual([
      'pairs.1.0',
      'pairs.1.1',
    ]);
  });

  it('ordering: step ids unique', () => {
    const steps = [...ordering.steps.slice(0, 3), { id: 's1', text: 'dup' }];
    expect(issues({ ...withText(ordering), steps })).toEqual(['steps.3.id']);
  });

  it('hotspot: correct zones exist, coords match the shape, svg path is under diagrams/', () => {
    expect(issues({ ...withText(hotspot), correct: ['z9'] })).toEqual(['correct.0']);
    const zones = [
      { id: 'r', label: 'R', shape: 'rect', coords: [1, 2, 3] },
      { id: 'c', label: 'C', shape: 'circle', coords: [1, 2] },
      { id: 'p', label: 'P', shape: 'polygon', coords: [1, 2, 3, 4, 5] },
    ];
    expect(issues({ ...withText(hotspot), zones, correct: ['r'] })).toEqual([
      'zones.0.coords',
      'zones.1.coords',
      'zones.2.coords',
    ]);
    expect(issues({ ...withText(hotspot), svg: 'https://evil.example/x.svg' })).toEqual(['svg']);
  });

  it('set: optional positive whole number', () => {
    expect(issues({ ...withText(single), set: 2 })).toEqual([]);
    expect(issues({ ...withText(single), set: 0 })).toEqual(['set']);
    expect(issues({ ...withText(single), set: 1.5 })).toEqual(['set']);
  });
});

describe('examCode', () => {
  it('uses the code from exams.yaml, else the id in upper case', () => {
    expect(examCode({ id: 'a-plus-core-1', code: 'A+ Core 1' })).toBe('A+ Core 1');
    expect(examCode({ id: 'az-900' })).toBe('AZ-900');
  });
});
