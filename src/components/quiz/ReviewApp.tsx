import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Explanation } from '@/components/questions/Explanation';
import { ProgressPanel } from './ProgressPanel';
import { QuestionBadges, QuestionRenderer } from './QuestionRenderer';
import { prepareQuestion } from '@/lib/prepare';
import { scoreQuestion } from '@/lib/scoring';
import { clearProgress, emptyProgress, loadProgress, type Progress } from '@/lib/storage';
import type { ClientQuestion, ExamInfo, ExamPayload } from '@/lib/types';
import { withBase } from '@/lib/url';
import { t } from '@/i18n';

interface Props {
  exam: ExamInfo;
  dataUrl: string;
}

/**
 * Review page (spec section 4): questions whose latest answer was wrong, with the
 * explanation on demand, a "Practice wrong answers" button and the recent attempts.
 * Everything comes from this browser's localStorage.
 */
export function ReviewApp({ exam, dataUrl }: Props) {
  const [questions, setQuestions] = useState<ClientQuestion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState<Progress>(emptyProgress);

  useEffect(() => {
    setProgress(loadProgress());
    fetch(dataUrl)
      .then((r) => (r.ok ? (r.json() as Promise<ExamPayload>) : Promise.reject(new Error(String(r.status)))))
      .then((p) => setQuestions(p.questions))
      .catch(() => setLoadError(true));
  }, [dataUrl]);

  const domainTitles = useMemo(() => Object.fromEntries(exam.domains.map((d) => [d.id, d.title])), [exam.domains]);
  const wrong = useMemo(() => {
    const ids = new Set(progress.wrongIds);
    return (questions ?? []).filter((q) => ids.has(q.id));
  }, [questions, progress.wrongIds]);
  const attempts = progress.attempts.filter((a) => a.exam === exam.id).slice(-10).reverse();

  if (loadError) return <p className="text-incorrect">{t('practice.loadError')}</p>;
  if (!questions) return <p className="text-muted">{t('practice.loading')}</p>;

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-12">
      <section aria-labelledby="wrong-heading">
        <h2 id="wrong-heading" className="text-xl">
          {t('review.wrongHeading')} <span className="font-mono text-base text-muted">({wrong.length})</span>
        </h2>
        <p className="mt-2 text-[15px] text-muted">{t('review.wrongIntro')}</p>

        {wrong.length === 0 ? (
          <p className="mt-6 rounded-card border border-white/80 bg-white/75 px-5 py-4 text-muted">{t('review.none')}</p>
        ) : (
          <>
            <a href={withBase(`/${exam.id}/practice/?wrong=1`)} className={`${buttonVariants()} mt-6`}>
              <RotateCcw aria-hidden="true" strokeWidth={1.5} />
              {t('review.practice', { n: wrong.length })}
            </a>
            <ul className="mt-6 flex flex-col gap-3">
              {wrong.map((q) => (
                <li key={q.id} className="rounded-card border border-white/80 bg-white/80 shadow-[var(--shadow-rest)]" data-review={q.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-col gap-2 px-5 py-4 [&::-webkit-details-marker]:hidden">
                      <QuestionBadges question={q} domainTitle={domainTitles[q.domain] ?? q.domain} />
                      <span className="prose-quiz text-[15px]" dangerouslySetInnerHTML={{ __html: q.promptHtml }} />
                      <span className="text-sm font-medium text-primary group-open:hidden">{t('examMode.showAnswer')}</span>
                      <span className="hidden text-sm font-medium text-primary group-open:inline">{t('examMode.hideAnswer')}</span>
                    </summary>
                    <div className="border-t border-mist-200 px-5 pb-5">
                      <YourAnswer question={q} progress={progress} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-xl">
          {t('review.historyHeading')}
        </h2>
        {attempts.length === 0 ? (
          <p className="mt-4 text-muted">{t('review.historyEmpty')}</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-card border border-white/80 bg-white/80 shadow-[var(--shadow-rest)]">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-mist-100/80 text-sm text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('review.colDate')}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('review.colMode')}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('review.colQuestions')}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('review.colResult')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-200">
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5">{fmtDate(a.finishedAt)}</td>
                    <td className="px-4 py-2.5">{a.mode === 'exam' ? t('review.modeExam') : t('review.modePractice')}
                      {a.set ? ` · ${t('examMode.test')} ${a.set}` : ''}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-sm">{a.questionIds.length}</td>
                    <td className="px-4 py-2.5 font-mono text-sm">
                      {a.scaled !== undefined ? `${a.scaled} / ${exam.scoreMax}` : `${Math.round((a.earned / a.questionIds.length) * 100)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ProgressPanel
        exam={exam}
        progress={progress}
        wrongCount={wrong.length}
        onClear={() => {
          clearProgress();
          setProgress(emptyProgress());
        }}
      />
    </div>
  );
}

/** The learner's last answer (marked right/wrong, with the correct answer shown), then the explanation. */
function YourAnswer({ question, progress }: { question: ClientQuestion; progress: Progress }) {
  const answer = progress.lastAnswers[question.id] ?? null;
  // Fixed seed: the answer refers to ids, so any option order shows it correctly.
  const q = useMemo(() => prepareQuestion(question, 0), [question]);
  const result = answer && answer.type === q.type ? scoreQuestion(q, answer, 'partial') : { earned: 0, correct: false };
  return (
    <>
      <h3 className="mt-5 text-sm font-medium text-muted">{t('review.yourAnswer')}</h3>
      {answer && answer.type === q.type ? (
        <div className="mt-3" data-your-answer>
          <QuestionRenderer question={q} answer={answer} onAnswer={() => {}} mode="exam" showResult />
        </div>
      ) : (
        <p className="mt-2 text-[15px] text-muted">{t('review.answerUnknown')}</p>
      )}
      <Explanation html={q.explanationHtml} references={q.references} result={result} />
    </>
  );
}
