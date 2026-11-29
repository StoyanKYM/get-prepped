/**
 * Versioned progress storage in localStorage (spec section 4).
 * Key: "certquiz:v1". Every read/write is wrapped in try/catch: private browsing,
 * full quota or corrupted JSON must never break the quiz.
 */

import type { Answer } from './scoring';

export const STORAGE_KEY = 'certquiz:v1';
/** In-progress timed exam, so a reload neither loses answers nor stops the clock. */
export const ACTIVE_EXAM_KEY = 'certquiz:v1:active-exam';
export const CURRENT_VERSION = 1;

export interface DomainStats {
  answered: number;
  correct: number;
}

export interface Attempt {
  id: string;
  exam: string;
  mode: 'practice' | 'exam';
  seed: number;
  startedAt: string;
  finishedAt: string;
  questionIds: string[];
  /** Points earned 0…questionIds.length. */
  earned: number;
  /** Exam mode only: estimated score on the exam's scale. */
  scaled?: number;
  /** Exam mode only: the fixed test (Test 1, Test 2…) when one was chosen. */
  set?: number;
}

export interface Progress {
  version: typeof CURRENT_VERSION;
  attempts: Attempt[];
  /** Questions whose most recent answer was not fully correct. */
  wrongIds: string[];
  /** Key: "<examId>/<domainId>". */
  perDomain: Record<string, DomainStats>;
  /** The learner's most recent answer per question id, shown on the Review page. */
  lastAnswers: Record<string, Answer>;
}

/** Minimal Storage interface so tests can inject a fake. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const MAX_ATTEMPTS = 200;

export function emptyProgress(): Progress {
  return { version: CURRENT_VERSION, attempts: [], wrongIds: [], perDomain: {}, lastAnswers: {} };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function isDomainStats(v: unknown): v is DomainStats {
  return isObject(v) && typeof v.answered === 'number' && typeof v.correct === 'number';
}

const ANSWER_TYPES = new Set(['single', 'multiple', 'categorize', 'matching', 'ordering', 'hotspot']);

/** Shape check only: the renderers tolerate ids that no longer exist in the question. */
function isAnswer(v: unknown): v is Answer {
  return isObject(v) && typeof v.type === 'string' && ANSWER_TYPES.has(v.type);
}

function isAttempt(v: unknown): v is Attempt {
  return (
    isObject(v) &&
    typeof v.id === 'string' &&
    typeof v.exam === 'string' &&
    (v.mode === 'practice' || v.mode === 'exam') &&
    typeof v.seed === 'number' &&
    typeof v.startedAt === 'string' &&
    typeof v.finishedAt === 'string' &&
    isStringArray(v.questionIds) &&
    typeof v.earned === 'number' &&
    (v.scaled === undefined || typeof v.scaled === 'number') &&
    (v.set === undefined || typeof v.set === 'number')
  );
}

/**
 * Bring any stored shape up to the current version. Unknown or broken data becomes
 * empty progress rather than throwing. Add a `case` here for every future version bump.
 */
export function migrate(raw: unknown): Progress {
  if (!isObject(raw)) return emptyProgress();
  const version = typeof raw.version === 'number' ? raw.version : 0;

  // v0: pre-release shape without a version field: same fields, keep what is valid.
  if (version === 0 || version === 1) {
    const perDomain: Record<string, DomainStats> = {};
    if (isObject(raw.perDomain)) {
      for (const [k, v] of Object.entries(raw.perDomain)) if (isDomainStats(v)) perDomain[k] = v;
    }
    const lastAnswers: Record<string, Answer> = {};
    if (isObject(raw.lastAnswers)) {
      for (const [k, v] of Object.entries(raw.lastAnswers)) if (isAnswer(v)) lastAnswers[k] = v;
    }
    return {
      version: CURRENT_VERSION,
      attempts: Array.isArray(raw.attempts) ? raw.attempts.filter(isAttempt) : [],
      wrongIds: isStringArray(raw.wrongIds) ? [...new Set(raw.wrongIds)] : [],
      perDomain,
      lastAnswers,
    };
  }
  // Data from a newer app version we don't understand: don't destroy it, start fresh in memory.
  return emptyProgress();
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadProgress(storage: StorageLike | null = defaultStorage()): Progress {
  if (!storage) return emptyProgress();
  try {
    const text = storage.getItem(STORAGE_KEY);
    return text ? migrate(JSON.parse(text)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

/** Returns false when the write failed (quota, privacy mode…). */
export function saveProgress(progress: Progress, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    storage.removeItem(ACTIVE_EXAM_KEY);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------- updates */

export interface AnswerRecord {
  questionId: string;
  exam: string;
  domain: string;
  correct: boolean;
  /** What the learner answered; kept so the Review page can show it. */
  answer?: Answer;
}

/** Pure: returns new progress with one answered question applied. */
export function recordAnswer(progress: Progress, rec: AnswerRecord): Progress {
  const key = `${rec.exam}/${rec.domain}`;
  const prev = progress.perDomain[key] ?? { answered: 0, correct: 0 };
  const wrong = new Set(progress.wrongIds);
  if (rec.correct) wrong.delete(rec.questionId);
  else wrong.add(rec.questionId);
  return {
    ...progress,
    wrongIds: [...wrong],
    perDomain: {
      ...progress.perDomain,
      [key]: { answered: prev.answered + 1, correct: prev.correct + (rec.correct ? 1 : 0) },
    },
    lastAnswers: rec.answer ? { ...progress.lastAnswers, [rec.questionId]: rec.answer } : progress.lastAnswers,
  };
}

/** Pure: append a finished attempt, keeping only the newest MAX_ATTEMPTS. */
export function recordAttempt(progress: Progress, attempt: Attempt): Progress {
  return { ...progress, attempts: [...progress.attempts, attempt].slice(-MAX_ATTEMPTS) };
}

/* ------------------------------------------------------- active exam */

export interface ActiveExam {
  exam: string;
  seed: number;
  /** Question ids in the order shown. */
  questionIds: string[];
  answers: Record<string, Answer | null>;
  flagged: string[];
  index: number;
  /** Epoch ms. The clock keeps running while the tab is closed. */
  startedAt: number;
  durationMs: number;
  scoring: 'partial' | 'all-or-nothing';
  /** The fixed test (Test 1, Test 2…), if one was chosen instead of a random draw. */
  set?: number;
}

function isActiveExam(v: unknown): v is ActiveExam {
  return (
    isObject(v) &&
    typeof v.exam === 'string' &&
    typeof v.seed === 'number' &&
    isStringArray(v.questionIds) &&
    isObject(v.answers) &&
    isStringArray(v.flagged) &&
    typeof v.index === 'number' &&
    typeof v.startedAt === 'number' &&
    typeof v.durationMs === 'number' &&
    (v.scoring === 'partial' || v.scoring === 'all-or-nothing') &&
    (v.set === undefined || typeof v.set === 'number')
  );
}

/** The saved exam for `examId`, or null if there is none (or it is unreadable). */
export function loadActiveExam(examId: string, storage: StorageLike | null = defaultStorage()): ActiveExam | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(ACTIVE_EXAM_KEY);
    const raw: unknown = text ? JSON.parse(text) : null;
    return isActiveExam(raw) && raw.exam === examId ? raw : null;
  } catch {
    return null;
  }
}

export function saveActiveExam(active: ActiveExam, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ACTIVE_EXAM_KEY, JSON.stringify(active));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveExam(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(ACTIVE_EXAM_KEY);
  } catch {
    // ignore: nothing useful to do if storage refuses
  }
}
