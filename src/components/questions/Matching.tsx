import { useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { ResultMark } from './ResultMark';
import type { QuestionProps } from './types';

/**
 * Matching: two columns; select a left item, then a right item, to create a pair
 * (either order works). No dragging needed, so it is keyboard- and touch-friendly by design.
 * Pairs are shown by a shared NUMBER on both sides, not by colour alone (spec section 4).
 */
export function Matching({ question, answer, onAnswer, showResult }: QuestionProps<'matching'>) {
  const pairs = answer?.pairs ?? {};
  const [pendingLeft, setPendingLeft] = useState<string | null>(null);
  const [pendingRight, setPendingRight] = useState<string | null>(null);

  const leftText = Object.fromEntries(question.left.map((l) => [l.id, l.text]));
  const rightText = Object.fromEntries(question.right.map((r) => [r.id, r.text]));
  const expected = Object.fromEntries(question.pairs.map(([l, r]) => [l, r]));

  /** Pair numbers follow the order of the left column. */
  const numberOf: Record<string, number> = {};
  let n = 0;
  for (const l of question.left) if (pairs[l.id]) numberOf[l.id] = ++n;
  const leftForRight = Object.fromEntries(Object.entries(pairs).filter(([, r]) => r).map(([l, r]) => [r!, l]));

  const link = (l: string, r: string) => {
    const next: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(pairs)) next[k] = v === r ? null : v; // a right item has one partner
    next[l] = pairs[l] === r ? null : r; // selecting an existing pair again removes it
    onAnswer({ type: 'matching', pairs: next });
    setPendingLeft(null);
    setPendingRight(null);
  };

  const clickLeft = (id: string) => {
    if (pendingRight) return link(id, pendingRight);
    setPendingLeft(pendingLeft === id ? null : id);
  };
  const clickRight = (id: string) => {
    if (pendingLeft) return link(pendingLeft, id);
    setPendingRight(pendingRight === id ? null : id);
  };

  const card = (selected: boolean, paired: boolean) =>
    cn(
      'flex w-full items-center gap-3 rounded-card border px-3.5 py-3 text-left text-[15px] shadow-[var(--shadow-rest)] transition-[background-color,border-color,box-shadow,transform] duration-200 ease-(--ease-out)',
      selected
        ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-300'
        : paired
          ? 'border-sky-300 bg-white/90'
          : 'border-white/80 bg-white/85 hover:-translate-y-0.5 hover:bg-white hover:shadow-[var(--shadow-hover)]',
      'disabled:cursor-default',
    );

  const Badge = ({ num }: { num?: number }) => (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full font-mono text-xs',
        num ? 'bg-primary text-white' : 'border border-dashed border-border text-transparent',
      )}
    >
      {num ?? '·'}
    </span>
  );

  return (
    <div>
      <p className="mb-4 text-sm text-muted">{t('match.instructions')}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <ul className="flex flex-col gap-2" aria-label="Left column">
          {question.left.map((l) => {
            const num = numberOf[l.id];
            const selected = pendingLeft === l.id;
            return (
              <li key={l.id}>
                <button
                  type="button"
                  data-left={l.id}
                  disabled={showResult}
                  aria-pressed={selected}
                  onClick={() => clickLeft(l.id)}
                  className={card(selected, !!num)}
                >
                  <Badge num={num} />
                  <span className="flex-1">{l.text}</span>
                  <span className="sr-only">
                    {num ? `, ${t('match.pairNumber', { n: num })}` : ''}
                    {selected ? `, ${t('match.selected')}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="flex flex-col gap-2" aria-label="Right column">
          {question.right.map((r) => {
            const l = leftForRight[r.id];
            const num = l ? numberOf[l] : undefined;
            const selected = pendingRight === r.id;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  data-right={r.id}
                  disabled={showResult}
                  aria-pressed={selected}
                  onClick={() => clickRight(r.id)}
                  className={card(selected, !!num)}
                >
                  <Badge num={num} />
                  <span className="flex-1">{r.text}</span>
                  {num && <span className="sr-only">, {t('match.pairNumber', { n: num })}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <section className="mt-6" aria-labelledby="pairs-heading">
        <h3 id="pairs-heading" className="mb-2 text-sm font-semibold">
          {t('match.pairsHeading')}
        </h3>
        {Object.keys(numberOf).length === 0 && !showResult ? (
          <p className="text-sm text-muted">{t('match.noPairs')}</p>
        ) : (
          <ol className="flex flex-col gap-2 text-[15px]" aria-live="polite">
            {question.left.map((l) => {
              const r = pairs[l.id];
              const num = numberOf[l.id];
              if (!showResult && !r) return null;
              const ok = r === expected[l.id];
              return (
                <li key={l.id} data-pair={l.id} className="flex flex-wrap items-center gap-2 rounded-card border border-white/80 bg-white/70 px-3.5 py-2.5">
                  <Badge num={num} />
                  <span>{leftText[l.id]}</span>
                  <span aria-hidden="true" className="text-muted">→</span>
                  <span className="sr-only">matched with</span>
                  <span className={cn(!r && 'text-muted')}>{r ? rightText[r] : '—'}</span>
                  <span className="ml-auto flex items-center gap-2">
                    {showResult ? (
                      <ResultMark
                        ok={ok}
                        label={ok ? undefined : t('match.shouldBe', { item: rightText[expected[l.id] ?? ''] ?? '' })}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => link(l.id, r!)}
                        aria-label={t('match.remove', { n: num ?? 0 })}
                        className="grid size-7 place-items-center rounded-full text-muted hover:bg-white hover:text-text"
                      >
                        <X aria-hidden="true" size={16} strokeWidth={1.5} />
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
