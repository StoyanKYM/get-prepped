/**
 * All scoring lives here as pure functions (spec section 4). Components never compute points.
 *
 * Partial credit (default in Practice Mode):
 *  - multiple / hotspot: (correct picks − wrong picks) / number of correct answers, floored at 0
 *  - categorize:         items in the right category / all items
 *  - matching:           correct pairs / all expected pairs
 *  - ordering:           steps in the exact right position / all steps
 * All-or-nothing (default in Exam Mode): 1 only when the answer is fully correct.
 */
import type { QuestionCore as Question } from './types';

export type Answer =
  | { type: 'single'; optionId: string | null }
  | { type: 'multiple'; optionIds: string[] }
  | { type: 'categorize'; placement: Record<string, string | null> }
  | { type: 'matching'; pairs: Record<string, string | null> }
  | { type: 'ordering'; order: string[] }
  | { type: 'hotspot'; zoneIds: string[] };

export type ScoringMode = 'partial' | 'all-or-nothing';

export interface ScoreResult {
  /** Points earned for this question, 0…1. */
  earned: number;
  /** True only when the answer is fully correct. */
  correct: boolean;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Fraction 0…1 of the answer that is right, before applying the scoring mode. */
export function rawFraction(question: Question, answer: Answer): number {
  if (question.type !== answer.type) return 0;

  switch (question.type) {
    case 'single': {
      const a = answer as Extract<Answer, { type: 'single' }>;
      return a.optionId === question.correct ? 1 : 0;
    }
    case 'multiple':
      return pickFraction(question.correct, (answer as Extract<Answer, { type: 'multiple' }>).optionIds);
    case 'hotspot':
      return pickFraction(question.correct, (answer as Extract<Answer, { type: 'hotspot' }>).zoneIds);
    case 'categorize': {
      const { placement } = answer as Extract<Answer, { type: 'categorize' }>;
      const right = question.items.filter((it) => placement[it.id] === it.category).length;
      return right / question.items.length;
    }
    case 'matching': {
      const { pairs } = answer as Extract<Answer, { type: 'matching' }>;
      const right = question.pairs.filter(([l, r]) => pairs[l] === r).length;
      return right / question.pairs.length;
    }
    case 'ordering': {
      const { order } = answer as Extract<Answer, { type: 'ordering' }>;
      const right = question.steps.filter((s, i) => order[i] === s.id).length;
      return right / question.steps.length;
    }
  }
}

function pickFraction(correct: readonly string[], picked: readonly string[]): number {
  const unique = new Set(picked);
  let hits = 0;
  let misses = 0;
  for (const id of unique) {
    if (correct.includes(id)) hits++;
    else misses++;
  }
  return clamp01((hits - misses) / correct.length);
}

export function scoreQuestion(question: Question, answer: Answer, mode: ScoringMode = 'partial'): ScoreResult {
  const fraction = rawFraction(question, answer);
  const correct = fraction === 1;
  return { earned: mode === 'partial' ? fraction : correct ? 1 : 0, correct };
}

/** Per-item feedback used to mark options as right/wrong after answering. */
export function isOptionCorrect(question: Question, optionId: string): boolean {
  switch (question.type) {
    case 'single':
      return question.correct === optionId;
    case 'multiple':
    case 'hotspot':
      return question.correct.includes(optionId);
    default:
      return false;
  }
}

/** True once the learner has given enough input to submit (enables the Check button). */
export function isAnswerComplete(question: Question, answer: Answer | null): boolean {
  if (!answer || answer.type !== question.type) return false;
  switch (answer.type) {
    case 'single':
      return answer.optionId !== null;
    case 'multiple':
      return answer.optionIds.length > 0;
    case 'hotspot':
      return answer.zoneIds.length > 0;
    case 'categorize':
      return Object.values(answer.placement).some((v) => v !== null);
    case 'matching':
      return Object.values(answer.pairs).some((v) => v !== null);
    case 'ordering':
      return answer.order.length > 0;
  }
}

/* ----------------------------------------------------------- aggregation */

export interface QuestionOutcome {
  questionId: string;
  domain: string;
  earned: number;
  correct: boolean;
}

export interface DomainResult {
  domain: string;
  answered: number;
  correct: number;
  earned: number;
  /** earned / answered, 0…1 (0 when nothing answered). */
  ratio: number;
}

export function resultsByDomain(outcomes: readonly QuestionOutcome[], domainOrder: readonly string[] = []): DomainResult[] {
  const map = new Map<string, DomainResult>();
  for (const d of domainOrder) map.set(d, { domain: d, answered: 0, correct: 0, earned: 0, ratio: 0 });
  for (const o of outcomes) {
    const r = map.get(o.domain) ?? { domain: o.domain, answered: 0, correct: 0, earned: 0, ratio: 0 };
    r.answered++;
    r.earned += o.earned;
    if (o.correct) r.correct++;
    map.set(o.domain, r);
  }
  return [...map.values()].map((r) => ({ ...r, ratio: r.answered ? r.earned / r.answered : 0 }));
}

/**
 * Linear mapping of the share of points onto the exam's scale (default 0–1000).
 * This is an estimate only: real exams use a non-linear scaled score.
 */
export function scaledScore(outcomes: readonly QuestionOutcome[], min = 0, max = 1000): number {
  if (outcomes.length === 0) return min;
  const earned = outcomes.reduce((sum, o) => sum + o.earned, 0);
  return Math.round(min + (earned / outcomes.length) * (max - min));
}
