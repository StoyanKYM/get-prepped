import { describe, expect, it } from 'vitest';
import {
  ACTIVE_EXAM_KEY,
  clearActiveExam,
  clearProgress,
  loadActiveExam,
  saveActiveExam,
  emptyProgress,
  loadProgress,
  MAX_ATTEMPTS,
  migrate,
  recordAnswer,
  recordAttempt,
  saveProgress,
  STORAGE_KEY,
  type Attempt,
  type StorageLike,
} from '@/lib/storage';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k]! : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

const attempt = (id: string): Attempt => ({
  id,
  exam: 'az-900',
  mode: 'practice',
  seed: 1,
  startedAt: '2026-01-01T00:00:00Z',
  finishedAt: '2026-01-01T00:10:00Z',
  questionIds: ['q1'],
  earned: 1,
});

describe('load / save / clear', () => {
  it('round-trips progress under the versioned key', () => {
    const s = memoryStorage();
    const p = recordAnswer(emptyProgress(), { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: false });
    expect(saveProgress(p, s)).toBe(true);
    expect(Object.keys(s.data)).toEqual([STORAGE_KEY]);
    expect(loadProgress(s)).toEqual(p);
  });

  it('returns empty progress when nothing is stored, storage is missing, or JSON is corrupt', () => {
    expect(loadProgress(memoryStorage())).toEqual(emptyProgress());
    expect(loadProgress(null)).toEqual(emptyProgress());
    expect(loadProgress(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual(emptyProgress());
  });

  it('never throws when storage throws', () => {
    expect(loadProgress(throwing)).toEqual(emptyProgress());
    expect(saveProgress(emptyProgress(), throwing)).toBe(false);
    expect(clearProgress(throwing)).toBe(false);
  });

  it('reports failure when there is no storage', () => {
    expect(saveProgress(emptyProgress(), null)).toBe(false);
    expect(clearProgress(null)).toBe(false);
  });

  it('clears the key', () => {
    const s = memoryStorage({ [STORAGE_KEY]: '{}' });
    expect(clearProgress(s)).toBe(true);
    expect(s.data).toEqual({});
  });

  it('falls back to empty progress outside the browser (no window)', () => {
    expect(loadProgress()).toEqual(emptyProgress());
  });
});

describe('migrate', () => {
  it('upgrades a v0 (unversioned) object and drops invalid entries', () => {
    const out = migrate({
      attempts: [attempt('a1'), { broken: true }],
      wrongIds: ['q1', 'q1', 'q2'],
      perDomain: { 'az-900/concepts': { answered: 3, correct: 1 }, bad: { answered: 'x' } },
    });
    expect(out).toEqual({
      version: 1,
      attempts: [attempt('a1')],
      wrongIds: ['q1', 'q2'],
      perDomain: { 'az-900/concepts': { answered: 3, correct: 1 } },
      lastAnswers: {},
    });
  });

  it('returns empty progress for garbage and unknown future versions', () => {
    expect(migrate(null)).toEqual(emptyProgress());
    expect(migrate([1, 2])).toEqual(emptyProgress());
    expect(migrate({ version: 1, attempts: 'x', wrongIds: 5, perDomain: [] })).toEqual(emptyProgress());
    expect(migrate({ version: 99, wrongIds: ['q1'] })).toEqual(emptyProgress());
  });
});

describe('recordAnswer', () => {
  it('counts answers per exam/domain and tracks wrong ids', () => {
    let p = emptyProgress();
    p = recordAnswer(p, { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: false });
    p = recordAnswer(p, { questionId: 'q2', exam: 'az-900', domain: 'concepts', correct: true });
    expect(p.perDomain['az-900/concepts']).toEqual({ answered: 2, correct: 1 });
    expect(p.wrongIds).toEqual(['q1']);

    // answering q1 correctly later removes it from the wrong list
    p = recordAnswer(p, { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: true });
    expect(p.wrongIds).toEqual([]);
  });

  it('does not mutate the input', () => {
    const p = emptyProgress();
    recordAnswer(p, { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: false });
    expect(p).toEqual(emptyProgress());
  });
});

describe('recordAttempt', () => {
  it(`keeps at most ${MAX_ATTEMPTS} attempts, newest last`, () => {
    let p = emptyProgress();
    for (let i = 0; i < MAX_ATTEMPTS + 5; i++) p = recordAttempt(p, attempt(`a${i}`));
    expect(p.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(p.attempts.at(-1)!.id).toBe(`a${MAX_ATTEMPTS + 4}`);
    expect(p.attempts[0]!.id).toBe('a5');
  });
});

describe('last answers', () => {
  const answer = { type: 'single' as const, optionId: 'b' };

  it('keeps the latest answer per question for the Review page', () => {
    let p = recordAnswer(emptyProgress(), { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: false, answer });
    expect(p.lastAnswers).toEqual({ q1: answer });
    const next = { type: 'single' as const, optionId: 'a' };
    p = recordAnswer(p, { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: true, answer: next });
    expect(p.lastAnswers.q1).toEqual(next);
    // without an answer (untouched exam question), the previous one stays
    p = recordAnswer(p, { questionId: 'q1', exam: 'az-900', domain: 'concepts', correct: false });
    expect(p.lastAnswers.q1).toEqual(next);
  });

  it('migrates old data without answers and drops malformed ones', () => {
    expect(migrate({ wrongIds: ['q1'] }).lastAnswers).toEqual({});
    expect(migrate({ lastAnswers: { q1: answer, q2: { type: 'nope' }, q3: 'x' } }).lastAnswers).toEqual({ q1: answer });
    expect(migrate({ lastAnswers: ['bad'] }).lastAnswers).toEqual({});
  });
});

describe('active exam', () => {
  const active = {
    exam: 'az-900',
    seed: 5,
    questionIds: ['q1', 'q2'],
    answers: { q1: { type: 'single' as const, optionId: 'a' }, q2: null },
    flagged: ['q2'],
    index: 1,
    startedAt: 1_000,
    durationMs: 45 * 60_000,
    scoring: 'all-or-nothing' as const,
  };

  it('saves, loads and clears the in-progress exam for one exam id', () => {
    const s = memoryStorage();
    expect(saveActiveExam(active, s)).toBe(true);
    expect(loadActiveExam('az-900', s)).toEqual(active);
    expect(loadActiveExam('other-exam', s)).toBeNull();
    clearActiveExam(s);
    expect(loadActiveExam('az-900', s)).toBeNull();
  });

  it('keeps the chosen fixed test and rejects a malformed one', () => {
    const s = memoryStorage();
    saveActiveExam({ ...active, set: 2 }, s);
    expect(loadActiveExam('az-900', s)?.set).toBe(2);
    s.setItem(ACTIVE_EXAM_KEY, JSON.stringify({ ...active, set: 'two' }));
    expect(loadActiveExam('az-900', s)).toBeNull();
  });

  it('ignores corrupt or foreign data and never throws', () => {
    expect(loadActiveExam('az-900', memoryStorage({ [ACTIVE_EXAM_KEY]: '{bad' }))).toBeNull();
    expect(loadActiveExam('az-900', memoryStorage({ [ACTIVE_EXAM_KEY]: '{"exam":"az-900"}' }))).toBeNull();
    expect(loadActiveExam('az-900', throwing)).toBeNull();
    expect(loadActiveExam('az-900', null)).toBeNull();
    expect(saveActiveExam(active, throwing)).toBe(false);
    expect(saveActiveExam(active, null)).toBe(false);
    expect(() => clearActiveExam(throwing)).not.toThrow();
    expect(() => clearActiveExam(null)).not.toThrow();
  });

  it('is removed by "Clear progress"', () => {
    const s = memoryStorage();
    saveActiveExam(active, s);
    clearProgress(s);
    expect(s.data).toEqual({});
  });

  it('keeps the optional scaled score on attempts', () => {
    const a = { ...attempt('x'), mode: 'exam' as const, scaled: 720 };
    expect(migrate({ attempts: [a, { ...a, scaled: 'bad' }] }).attempts).toEqual([a]);
  });

  it('keeps the optional fixed-test number on attempts', () => {
    const a = { ...attempt('x'), mode: 'exam' as const, scaled: 500, set: 1 };
    expect(migrate({ attempts: [a, { ...a, set: 'one' }] }).attempts).toEqual([a]);
  });
});
