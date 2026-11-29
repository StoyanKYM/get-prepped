/**
 * Prepare a question for display in a session: reproducible shuffling from the session seed.
 * Pure functions; scoring never depends on display order (it uses ids from the source file).
 */
import type { Answer } from './scoring';
import { deriveSeed, shuffle } from './shuffle';
import type { QuestionCore } from './types';

/** Shuffle what the learner sees: options, items, right-hand column. */
export function prepareQuestion<Q extends QuestionCore>(q: Q, sessionSeed: number): Q {
  const seed = deriveSeed(sessionSeed, q.id);
  switch (q.type) {
    case 'single':
    case 'multiple':
      return { ...q, options: shuffle(q.options, seed) };
    case 'categorize':
      return { ...q, items: shuffle(q.items, seed) };
    case 'matching':
      return { ...q, left: shuffle(q.left, seed), right: shuffle(q.right, seed + 1) };
    default:
      // ordering: the file order IS the answer, so it stays intact here; the starting
      //           order is provided by initialAnswer() instead.
      // hotspot:  zones are positional; nothing to shuffle.
      return q;
  }
}

/**
 * Starting answer shown before the learner does anything. Only ordering needs one:
 * the steps start shuffled and never in the correct order.
 */
export function initialAnswer(q: QuestionCore, sessionSeed: number): Answer | null {
  if (q.type !== 'ordering') return null;
  const ids = q.steps.map((s) => s.id);
  let order = shuffle(ids, deriveSeed(sessionSeed, q.id));
  if (order.every((id, i) => id === ids[i])) order = [...order.slice(1), order[0]!];
  return { type: 'ordering', order };
}

/** Move one element of a list to a new index (used by ordering: ↑/↓ buttons and drag). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list.slice();
  const out = list.slice();
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item as T);
  return out;
}
