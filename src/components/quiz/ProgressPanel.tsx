import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Progress } from '@/lib/storage';
import type { ExamInfo } from '@/lib/types';
import { t } from '@/i18n';

interface Props {
  exam: ExamInfo;
  progress: Progress;
  wrongCount: number;
  onClear: () => void;
}

/** Saved progress for this exam, with a button to clear it (spec section 4, Storage). */
export function ProgressPanel({ exam, progress, wrongCount, onClear }: Props) {
  const [message, setMessage] = useState<string | null>(null);

  const rows = exam.domains
    .map((d) => ({ ...d, stats: progress.perDomain[`${exam.id}/${d.id}`] }))
    .filter((d) => d.stats && d.stats.answered > 0);

  const clear = () => {
    if (window.confirm(t('progress.clearConfirm'))) {
      onClear();
      setMessage(t('progress.cleared'));
    }
  };

  return (
    <section aria-labelledby="progress-heading" className="rounded-card border border-white/80 bg-white/75 p-5 shadow-[var(--shadow-rest)]">
      <h2 id="progress-heading" className="text-lg">
        {t('progress.title')}
      </h2>

      {rows.length === 0 ? (
        <p className="mt-2 text-[15px] text-muted">{t('progress.empty')}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1 text-[15px]">
          {rows.map((d) => (
            <li key={d.id} className="flex justify-between gap-4">
              <span>{d.title}</span>
              <span className="shrink-0 font-mono text-sm text-muted">
                {t('progress.answered', { correct: d.stats!.correct, answered: d.stats!.answered })}
              </span>
            </li>
          ))}
          {wrongCount > 0 && <li className="mt-1 text-muted">{t('practice.onlyWrong', { n: wrongCount })}</li>}
        </ul>
      )}

      <div className="mt-4">
        <Button variant="ghost" size="sm" onClick={clear}>
          <Trash2 aria-hidden="true" strokeWidth={1.5} />
          {t('progress.clear')}
        </Button>
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {message}
      </p>
    </section>
  );
}
