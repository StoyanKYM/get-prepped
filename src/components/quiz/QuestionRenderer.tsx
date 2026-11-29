import { lazy, Suspense } from 'react';
import { MultipleChoice } from '@/components/questions/MultipleChoice';
import { SingleChoice } from '@/components/questions/SingleChoice';
import type { Answer } from '@/lib/scoring';
import type { ClientQuestion, QuizMode } from '@/lib/types';
import { t } from '@/i18n';

/* PBQ components (and the drag-and-drop library) load only when such a question is shown. */
const Categorize = lazy(() => import('@/components/questions/Categorize').then((m) => ({ default: m.Categorize })));
const Ordering = lazy(() => import('@/components/questions/Ordering').then((m) => ({ default: m.Ordering })));
const Matching = lazy(() => import('@/components/questions/Matching').then((m) => ({ default: m.Matching })));
const Hotspot = lazy(() => import('@/components/questions/Hotspot').then((m) => ({ default: m.Hotspot })));

interface Props {
  question: ClientQuestion;
  answer: Answer | null;
  onAnswer: (answer: Answer) => void;
  mode: QuizMode;
  showResult: boolean;
}

/** Picks the component for a question's type. Shared by Practice, Exam and Review. */
export function QuestionRenderer({ question: q, answer, onAnswer, mode, showResult }: Props) {
  const p = { answer: answer as never, onAnswer, mode, showResult };
  return (
    <Suspense fallback={<p className="text-muted">{t('practice.loading')}</p>}>
      {q.type === 'single' && <SingleChoice key={q.id} question={q} {...p} />}
      {q.type === 'multiple' && <MultipleChoice key={q.id} question={q} {...p} />}
      {q.type === 'categorize' && <Categorize key={q.id} question={q} {...p} />}
      {q.type === 'ordering' && <Ordering key={q.id} question={q} {...p} />}
      {q.type === 'matching' && <Matching key={q.id} question={q} {...p} />}
      {q.type === 'hotspot' && <Hotspot key={q.id} question={q} {...p} />}
    </Suspense>
  );
}

/** Domain / difficulty / draft badges shown above a question. */
export function QuestionBadges({ question: q, domainTitle }: { question: ClientQuestion; domainTitle: string }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs font-medium">
      <span className="rounded-full bg-primary-soft px-2.5 py-1 text-primary-hover">{domainTitle}</span>
      <span className="rounded-full border border-mist-200 bg-white/70 px-2.5 py-1 text-muted">{t(`difficulty.${q.difficulty}`)}</span>
      {q.status === 'draft' && (
        <span className="rounded-full border border-dashed border-border px-2.5 py-1 text-muted">{t('practice.draft')}</span>
      )}
    </div>
  );
}
