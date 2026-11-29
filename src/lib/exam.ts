/**
 * Exam Mode logic (spec section 4): pure functions, fully unit-tested.
 *
 * Domain distribution: the midpoint of each domain's weight range, normalised to 100%
 * (AZ-900 midpoints add up to 97.5%), then rounded with the largest-remainder method so the
 * counts always add up to the requested total and stay within ±1 of the exact share.
 */
import { deriveSeed, shuffle } from './shuffle';

export interface WeightedDomain {
  id: string;
  weightMin: number;
  weightMax: number;
}

/** Largest-remainder apportionment of `total` seats by `weights`. Ties go to the earlier entry. */
export function apportion(weights: readonly number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (w / sum) * total);
  const counts = exact.map(Math.floor);
  let left = total - counts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((e, i) => ({ i, rem: e - Math.floor(e) }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left === 0) break;
    counts[i]!++;
    left--;
  }
  return counts;
}

/** Target number of questions per domain for an exam of `total` questions. */
export function domainQuota(domains: readonly WeightedDomain[], total: number): Record<string, number> {
  const counts = apportion(
    domains.map((d) => (d.weightMin + d.weightMax) / 2),
    total,
  );
  return Object.fromEntries(domains.map((d, i) => [d.id, counts[i]!]));
}

export interface ExamPick<Q> {
  questions: Q[];
  /** Questions actually drawn per domain (may differ from the quota if a domain ran short). */
  perDomain: Record<string, number>;
  /** Domains that had fewer questions than their quota. */
  shortDomains: string[];
}

/**
 * Draw an exam: per-domain quotas, random (seeded) questions within each domain, and a final
 * seeded shuffle. If a domain has too few questions, the missing seats are re-apportioned to
 * domains that still have questions left, so the exam keeps the requested length when possible.
 */
export function buildExam<Q extends { id: string; domain: string }>(
  pool: readonly Q[],
  domains: readonly WeightedDomain[],
  total: number,
  seed: number,
): ExamPick<Q> {
  const byDomain = new Map<string, Q[]>(
    domains.map((d) => [d.id, shuffle(pool.filter((q) => q.domain === d.id), deriveSeed(seed, d.id))]),
  );
  const quota = domainQuota(domains, Math.min(total, pool.length));
  const take: Record<string, number> = {};
  const shortDomains: string[] = [];
  let missing = 0;

  for (const d of domains) {
    const available = byDomain.get(d.id)!.length;
    take[d.id] = Math.min(quota[d.id]!, available);
    if (available < quota[d.id]!) {
      shortDomains.push(d.id);
      missing += quota[d.id]! - available;
    }
  }

  // Re-apportion missing seats to domains with spare questions, by weight, until filled.
  while (missing > 0) {
    const spare = domains.filter((d) => byDomain.get(d.id)!.length > take[d.id]!);
    // Unreachable: the total is capped at the pool size, so seats never outnumber questions.
    // Kept as a guard against an infinite loop if that invariant ever changes.
    /* v8 ignore next */
    if (spare.length === 0) break;
    const extra = apportion(
      spare.map((d) => (d.weightMin + d.weightMax) / 2),
      missing,
    );
    let added = 0;
    spare.forEach((d, i) => {
      const room = byDomain.get(d.id)!.length - take[d.id]!;
      const n = Math.min(extra[i]!, room);
      take[d.id]! += n;
      added += n;
    });
    if (added === 0) {
      // Every share rounded to 0: give one seat to the first domain with room.
      take[spare[0]!.id]!++;
      added = 1;
    }
    missing -= added;
  }

  const picked = domains.flatMap((d) => byDomain.get(d.id)!.slice(0, take[d.id]));
  return { questions: shuffle(picked, seed), perDomain: take, shortDomains };
}

/* ---------------------------------------------------------------- timer */

/** Milliseconds left, never negative. */
export function remainingMs(startedAt: number, durationMs: number, now: number): number {
  return Math.max(0, startedAt + durationMs - now);
}

/** "mm:ss", or "h:mm:ss" for an hour or more. Rounds up so 0:00 means time is really up. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Linear pass/fail estimate on the exam's scale. */
export function passed(scaled: number, passingScore: number): boolean {
  return scaled >= passingScore;
}
