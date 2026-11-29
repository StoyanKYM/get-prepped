import type { DomainResult } from '@/lib/scoring';

interface Props {
  results: DomainResult[];
  titles: Record<string, string>;
}

/** Horizontal bars in --primary with the percentage next to them; no chart library (spec section 5). */
export function ResultsByDomain({ results, titles }: Props) {
  return (
    <ul className="flex flex-col gap-4">
      {results.map((r) => {
        const pct = Math.round(r.ratio * 100);
        const title = titles[r.domain] ?? r.domain;
        return (
          <li key={r.domain}>
            <div className="flex items-baseline justify-between gap-4 text-[15px]">
              <span>{title}</span>
              <span className="shrink-0 font-mono text-sm text-muted">
                {r.answered === 0 ? '–' : `${pct}%`}
                <span className="sr-only"> ({r.correct} of {r.answered} fully correct)</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/70 shadow-[inset_0_1px_2px_rgb(30_52_92/0.08)]" aria-hidden="true">
              <div className="h-full rounded-full bg-linear-to-r from-sky-500 to-sky-700" style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
