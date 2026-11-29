import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Explanation } from '@/components/questions/Explanation';
import { ProgressPanel } from './ProgressPanel';
import { QuestionBadges, QuestionRenderer } from './QuestionRenderer';
import { ResultsByDomain } from './ResultsByDomain';
import {
  isAnswerComplete,
  resultsByDomain,
  scoreQuestion,
  type Answer,
  type QuestionOutcome,
  type ScoreResult,
} from '@/lib/scoring';
import { initialAnswer, prepareQuestion } from '@/lib/prepare';
import { newSeed, shuffle } from '@/lib/shuffle';
import {
  clearProgress,
  emptyProgress,
  loadProgress,
  recordAnswer,
  recordAttempt,
  saveProgress,
  type Progress,
} from '@/lib/storage';
import type { Difficulty, QuestionType } from '@/lib/schema';
import type { ClientQuestion, ExamInfo, ExamPayload, QuizMode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** Question types with a UI component, in the order shown in the filters. */
const SUPPORTED_TYPES: readonly QuestionType[] = [
  'single',
  'multiple',
  'categorize',
  'ordering',
  'matching',
  'hotspot',
];
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

interface Props {
  exam: ExamInfo;
  /** URL of /<exam>/questions.json (already prefixed with the site base). */
  dataUrl: string;
  mode?: QuizMode;
}

interface Filters {
  domains: string[];
  difficulties: Difficulty[];
  types: QuestionType[];
  onlyWrong: boolean;
}

interface Session {
  seed: number;
  startedAt: string;
  items: ClientQuestion[];
  index: number;
  answers: Record<string, Answer | null>;
  results: Record<string, ScoreResult>;
  done: boolean;
}

export function QuizEngine({ exam, dataUrl, mode = 'practice' }: Props) {
  const [questions, setQuestions] = useState<ClientQuestion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [saveFailed, setSaveFailed] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    domains: exam.domains.map((d) => d.id),
    difficulties: [...DIFFICULTIES],
    types: [...SUPPORTED_TYPES],
    onlyWrong: false,
  });
  const [session, setSession] = useState<Session | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  /* load questions + saved progress (browser only) */
  useEffect(() => {
    let cancelled = false;
    fetch(dataUrl)
      .then((r) => (r.ok ? (r.json() as Promise<ExamPayload>) : Promise.reject(new Error(String(r.status)))))
      .then((p) => !cancelled && setQuestions(p.questions.filter((q) => SUPPORTED_TYPES.includes(q.type))))
      .catch(() => !cancelled && setLoadError(true));

    setProgress(loadProgress());
    const params = new URLSearchParams(window.location.search);
    const domain = params.get('domain');
    setFilters((f) => ({
      ...f,
      onlyWrong: params.get('wrong') === '1',
      domains: domain && exam.domains.some((d) => d.id === domain) ? [domain] : f.domains,
    }));
    return () => {
      cancelled = true;
    };
  }, [dataUrl, exam.domains]);

  const persist = useCallback((next: Progress) => {
    setProgress(next);
    setSaveFailed(!saveProgress(next));
  }, []);

  const wrongSet = useMemo(() => new Set(progress.wrongIds), [progress.wrongIds]);
  const examWrongCount = useMemo(
    () => (questions ?? []).filter((q) => wrongSet.has(q.id)).length,
    [questions, wrongSet],
  );

  const filtered = useMemo(
    () =>
      (questions ?? []).filter(
        (q) =>
          filters.domains.includes(q.domain) &&
          filters.difficulties.includes(q.difficulty) &&
          filters.types.includes(q.type) &&
          (!filters.onlyWrong || wrongSet.has(q.id)),
      ),
    [questions, filters, wrongSet],
  );

  const domainTitles = useMemo(() => Object.fromEntries(exam.domains.map((d) => [d.id, d.title])), [exam.domains]);

  /* move focus to the heading when the question changes or results appear (screen readers + scroll) */
  const sessionKey = session ? `${session.seed}:${session.index}:${session.done}` : null;
  useEffect(() => {
    if (sessionKey) headingRef.current?.focus();
  }, [sessionKey]);

  const start = (pool: ClientQuestion[]) => {
    const seed = newSeed();
    const items = shuffle(pool, seed).map((q) => prepareQuestion(q, seed));
    setSession({
      seed,
      startedAt: new Date().toISOString(),
      items,
      index: 0,
      answers: Object.fromEntries(items.map((q) => [q.id, initialAnswer(q, seed)])),
      results: {},
      done: false,
    });
    window.scrollTo({ top: 0 });
  };

  const finish = (s: Session) => {
    const answered = s.items.filter((q) => s.results[q.id]);
    if (answered.length > 0) {
      persist(
        recordAttempt(progress, {
          id: `${s.startedAt}-${s.seed}`,
          exam: exam.id,
          mode,
          seed: s.seed,
          startedAt: s.startedAt,
          finishedAt: new Date().toISOString(),
          questionIds: answered.map((q) => q.id),
          earned: answered.reduce((sum, q) => sum + (s.results[q.id]?.earned ?? 0), 0),
        }),
      );
    }
    setSession({ ...s, done: true });
    window.scrollTo({ top: 0 });
  };

  /* ------------------------------------------------------------ states */

  if (loadError) return <p className="text-incorrect">{t('practice.loadError')}</p>;
  if (!questions) return <p className="text-muted">{t('practice.loading')}</p>;

  /* -------------------------------------------------------- results view */
  if (session?.done) {
    const outcomes: QuestionOutcome[] = session.items
      .filter((q) => session.results[q.id])
      .map((q) => ({
        questionId: q.id,
        domain: q.domain,
        ...session.results[q.id]!,
      }));
    const n = outcomes.length;
    const correct = outcomes.filter((o) => o.correct).length;
    const pct = n ? Math.round((outcomes.reduce((s, o) => s + o.earned, 0) / n) * 100) : 0;
    const sessionDomains = exam.domains.map((d) => d.id).filter((d) => outcomes.some((o) => o.domain === d));
    const wrongPool = questions.filter((q) => wrongSet.has(q.id));

    return (
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="outline-none">
          {t('practice.doneTitle')}
        </h2>
        <p className="mt-3 text-lg text-muted">{t('practice.doneSummary', { correct, n, pct })}</p>

        {n > 0 && (
          <section className="mt-10" aria-labelledby="by-domain">
            <h3 id="by-domain" className="mb-4">
              {t('practice.byDomain')}
            </h3>
            <ResultsByDomain results={resultsByDomain(outcomes, sessionDomains)} titles={domainTitles} />
          </section>
        )}

        <div className="mt-10 flex flex-wrap gap-3">
          {wrongPool.length > 0 && (
            <Button onClick={() => start(wrongPool)}>
              <RotateCcw aria-hidden="true" strokeWidth={1.5} />
              {t('practice.practiceWrong', { n: wrongPool.length })}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setSession(null)}>
            {t('practice.again')}
          </Button>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------- question view */
  if (session) {
    const q = session.items[session.index]!;
    const answer = session.answers[q.id] ?? null;
    const result = session.results[q.id];
    const isLast = session.index === session.items.length - 1;
    const total = session.items.length;

    const setAnswer = (a: Answer) => setSession({ ...session, answers: { ...session.answers, [q.id]: a } });

    const check = () => {
      if (!answer) return;
      const r = scoreQuestion(q, answer, 'partial');
      setSession({ ...session, results: { ...session.results, [q.id]: r } });
      persist(
        recordAnswer(progress, {
          questionId: q.id,
          exam: exam.id,
          domain: q.domain,
          correct: r.correct,
          answer,
        }),
      );
    };

    const next = () => (isLast ? finish(session) : setSession({ ...session, index: session.index + 1 }));


    return (
      <div data-question-id={q.id} data-question-type={q.type}>
        <div className="flex items-center justify-between gap-4 text-sm text-muted">
          <span>{t('practice.counter', { i: session.index + 1, n: total })}</span>
          <button
            type="button"
            onClick={() => finish(session)}
            className="rounded-full px-3 py-1 text-muted hover:bg-white/70 hover:text-text"
          >
            {t('practice.end')}
          </button>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/70"
          role="progressbar"
          aria-label={t('practice.counter', { i: session.index + 1, n: total })}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={session.index + (result ? 1 : 0)}
        >
          <div
            className="h-full rounded-full bg-linear-to-r from-sky-500 to-sky-700 transition-[width] duration-200"
            style={{
              width: `${((session.index + (result ? 1 : 0)) / total) * 100}%`,
            }}
          />
        </div>

        <QuestionBadges question={q} domainTitle={domainTitles[q.domain] ?? q.domain} />

        <h2 ref={headingRef} tabIndex={-1} className="sr-only">
          {t('practice.counter', { i: session.index + 1, n: total })}
        </h2>
        <div className="prose-quiz prompt mt-4" dangerouslySetInnerHTML={{ __html: q.promptHtml }} />

        <div className="mt-6">
          <QuestionRenderer question={q} answer={answer} onAnswer={setAnswer} mode={mode} showResult={Boolean(result)} />
        </div>

        {result && <Explanation html={q.explanationHtml} references={q.references} result={result} />}

        <div className="mt-8 flex justify-end">
          {result ? (
            <Button onClick={next}>
              {isLast ? t('practice.finish') : t('practice.next')}
              <ArrowRight aria-hidden="true" strokeWidth={1.5} />
            </Button>
          ) : (
            <Button onClick={check} disabled={!isAnswerComplete(q, answer)}>
              {t('practice.check')}
            </Button>
          )}
        </div>

        {saveFailed && <p className="mt-4 text-sm text-muted">{t('progress.saveFailed')}</p>}
      </div>
    );
  }

  /* ----------------------------------------------------------- setup view */
  const availableTypes = SUPPORTED_TYPES.filter((ty) => questions.some((q) => q.type === ty));
  const count = <K extends 'domain' | 'difficulty' | 'type'>(key: K, value: string) =>
    questions.filter((q) => q[key] === value).length;

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="filters-heading">
        <h2 id="filters-heading" className="text-xl">
          {t('practice.filters')}
        </h2>

        <FilterGroup
          legend={t('practice.domains')}
          options={exam.domains.map((d) => ({
            value: d.id,
            label: d.title,
            count: count('domain', d.id),
          }))}
          selected={filters.domains}
          onChange={(domains) => setFilters({ ...filters, domains })}
        />
        <FilterGroup
          legend={t('practice.difficulty')}
          options={DIFFICULTIES.map((d) => ({
            value: d,
            label: t(`difficulty.${d}`),
            count: count('difficulty', d),
          }))}
          selected={filters.difficulties}
          onChange={(difficulties) =>
            setFilters({
              ...filters,
              difficulties: difficulties as Difficulty[],
            })
          }
        />
        <FilterGroup
          legend={t('practice.types')}
          options={availableTypes.map((ty) => ({
            value: ty,
            label: t(`type.${ty}`),
            count: count('type', ty),
          }))}
          selected={filters.types}
          onChange={(types) => setFilters({ ...filters, types: types as QuestionType[] })}
        />

        <label className="mt-6 flex cursor-pointer items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={filters.onlyWrong}
            disabled={examWrongCount === 0 && !filters.onlyWrong}
            onChange={(e) => setFilters({ ...filters, onlyWrong: e.target.checked })}
          />
          <span className={cn(examWrongCount === 0 && 'text-muted')}>
            {t('practice.onlyWrong', { n: examWrongCount })}
          </span>
        </label>

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button size="lg" disabled={filtered.length === 0} onClick={() => start(filtered)}>
            {t('practice.start', { n: filtered.length })}
            <ArrowRight aria-hidden="true" strokeWidth={1.5} />
          </Button>
          <span role="status" className="text-sm text-muted">
            {filtered.length === 0 ? t('practice.noMatch') : t('practice.matching', { n: filtered.length })}
          </span>
        </div>
      </section>

      <ProgressPanel
        exam={exam}
        progress={progress}
        wrongCount={examWrongCount}
        onClear={() => {
          clearProgress();
          setProgress(emptyProgress());
          setFilters((f) => ({ ...f, onlyWrong: false }));
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface FilterGroupProps {
  legend: string;
  options: { value: string; label: string; count: number }[];
  selected: string[];
  onChange: (next: string[]) => void;
}

function FilterGroup({ legend, options, selected, onChange }: FilterGroupProps) {
  return (
    <fieldset className="mt-6">
      <legend className="mb-2 text-sm font-medium text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = selected.includes(o.value);
          return (
            <label
              key={o.value}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-[15px] shadow-[var(--shadow-rest)] transition-colors duration-150',
                'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
                checked ? 'border-sky-300 bg-sky-50' : 'border-white/80 bg-white/75 hover:bg-white',
              )}
            >
              <input
                type="checkbox"
                className="size-4 accent-primary focus-visible:outline-none"
                checked={checked}
                onChange={(e) =>
                  onChange(e.target.checked ? [...selected, o.value] : selected.filter((s) => s !== o.value))
                }
              />
              {o.label}
              <span className={cn('font-mono text-xs', checked ? 'text-primary-hover' : 'text-muted')}>{o.count}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
