import { useId } from 'react';
import { Check, CircleDot, ExternalLink, X } from 'lucide-react';
import type { ScoreResult } from '@/lib/scoring';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface Props {
  html: string;
  references: { title: string; url: string }[];
  result: ScoreResult;
}

/** Feedback banner + Markdown explanation + links to documentation (spec section 4). */
export function Explanation({ html, references, result }: Props) {
  const headingId = useId();
  const pct = Math.round(result.earned * 100);
  const state = result.correct ? 'correct' : result.earned > 0 ? 'partial' : 'incorrect';

  return (
    <section aria-labelledby={headingId} className="mt-6">
      <p
        role="status"
        className={cn(
          'flex items-center gap-2 rounded-full border bg-white/85 px-4 py-2.5 font-medium shadow-[var(--shadow-rest)]',
          state === 'correct' && 'border-correct text-correct',
          state === 'incorrect' && 'border-incorrect text-incorrect',
          state === 'partial' && 'border-mist-300 text-text',
        )}
      >
        {state === 'correct' && <Check aria-hidden="true" size={20} strokeWidth={2} />}
        {state === 'incorrect' && <X aria-hidden="true" size={20} strokeWidth={2} />}
        {state === 'partial' && <CircleDot aria-hidden="true" size={20} strokeWidth={1.5} />}
        {state === 'correct' ? t('result.correct') : state === 'incorrect' ? t('result.incorrect') : t('result.partial', { pct })}
      </p>

      <div className="glass-solid mt-4 rounded-card px-5 py-5">
        <h3 id={headingId} className="text-base">
          {t('result.explanation')}
        </h3>
        <div className="prose-quiz mt-2" dangerouslySetInnerHTML={{ __html: html }} />
        {references.length > 0 && (
          <>
            <h4 className="mt-5 text-sm font-semibold text-muted">{t('result.learnMore')}</h4>
            <ul className="mt-2 flex flex-col gap-1 text-[15px]">
              {references.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1">
                    {r.title}
                    <ExternalLink aria-hidden="true" size={14} strokeWidth={1.5} />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
