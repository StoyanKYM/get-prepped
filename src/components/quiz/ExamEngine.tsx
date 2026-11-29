import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Flag, RotateCcw, X } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Explanation } from '@/components/questions/Explanation';
import { QuestionRenderer } from './QuestionRenderer';
import { ResultsByDomain } from './ResultsByDomain';
import { Timer } from './Timer';
import { buildExam, domainQuota, formatClock, passed, remainingMs } from '@/lib/exam';
import { initialAnswer, prepareQuestion } from '@/lib/prepare';
import {
  isAnswerComplete,
  resultsByDomain,
  scaledScore,
  scoreQuestion,
  type Answer,
  type QuestionOutcome,
  type ScoreResult,
} from '@/lib/scoring';
import { newSeed } from '@/lib/shuffle';
import {
  clearActiveExam,
  loadActiveExam,
  loadProgress,
  recordAnswer,
  recordAttempt,
  saveActiveExam,
  saveProgress,
  type ActiveExam,
} from '@/lib/storage';
import type { ClientQuestion, ExamConfig, ExamPayload } from '@/lib/types';
import { withBase } from '@/lib/url';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface Props {
  exam: ExamConfig;
  dataUrl: string;
}

interface Results {
  items: ClientQuestion[];
  answers: Record<string, Answer | null>;
  /** The learner actually gave input (an untouched ordering question is "not answered"). */
  answered: Record<string, boolean>;
  scores: Record<string, ScoreResult>;
  scaled: number;
  usedMs: number;
  auto: boolean;
  set?: number;
}

const COUNT_OPTIONS = [10, 20, 40, 50];
const lengthOptions = (available: number, preferred: number) =>
  [...new Set([...COUNT_OPTIONS, preferred].filter((n) => n < available).concat(available))].sort((a, b) => a - b);

/** Questions of a saved exam, rebuilt deterministically from ids + seed. */
function itemsFor(active: ActiveExam, byId: Map<string, ClientQuestion>): ClientQuestion[] {
  return active.questionIds.flatMap((id) => {
    const q = byId.get(id);
    return q ? [prepareQuestion(q, active.seed)] : [];
  });
}

/** What the learner currently sees for a question (ordering starts pre-shuffled). */
const shownAnswer = (q: ClientQuestion, a: ActiveExam) => a.answers[q.id] ?? initialAnswer(q, a.seed);
/** Answered = the learner actually gave input. */
const isAnswered = (q: ClientQuestion, a: ActiveExam) => isAnswerComplete(q, a.answers[q.id] ?? null);

export function ExamEngine({ exam, dataUrl }: Props) {
  const [questions, setQuestions] = useState<ClientQuestion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [count, setCount] = useState(exam.examQuestions);
  const [scoring, setScoring] = useState<ActiveExam['scoring']>('all-or-nothing');
  /** Fixed test number, or null for a random draw from all questions. */
  const [testSet, setTestSet] = useState<number | null>(null);
  const [active, setActive] = useState<ActiveExam | null>(null);
  const [resumable, setResumable] = useState<ActiveExam | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  // Question map: open on wide screens, collapsed on phones so the question stays in view.
  const [navOpen, setNavOpen] = useState(true);
  useEffect(() => setNavOpen(window.matchMedia('(min-width: 640px)').matches), []);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const byId = useMemo(() => new Map((questions ?? []).map((q) => [q.id, q])), [questions]);
  /** Fixed tests present in the content (questions with `set: 1`, `set: 2`…), ascending. */
  const sets = useMemo(
    () => [...new Set((questions ?? []).flatMap((q) => (q.set ? [q.set] : [])))].sort((a, b) => a - b),
    [questions],
  );
  const pool = useMemo(
    () => (questions ?? []).filter((q) => testSet === null || q.set === testSet),
    [questions, testSet],
  );
  const domainTitles = useMemo(() => Object.fromEntries(exam.domains.map((d) => [d.id, d.title])), [exam.domains]);

  /* load questions and any saved exam */
  useEffect(() => {
    let cancelled = false;
    fetch(dataUrl)
      .then((r) => (r.ok ? (r.json() as Promise<ExamPayload>) : Promise.reject(new Error(String(r.status)))))
      .then((p) => {
        if (cancelled) return;
        setQuestions(p.questions);
        setCount((c) => Math.min(c, p.questions.length) || c);
        setResumable(loadActiveExam(exam.id));
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [dataUrl, exam.id]);

  const items = useMemo(() => (active ? itemsFor(active, byId) : []), [active, byId]);

  /* persist every change to the running exam */
  const update = useCallback((next: ActiveExam) => {
    setActive(next);
    saveActiveExam(next);
  }, []);

  /* focus the heading when the screen or the question changes */
  const focusKey = results ? 'results' : active ? `q${active.index}` : 'setup';
  useEffect(() => {
    if (focusKey !== 'setup') headingRef.current?.focus();
  }, [focusKey]);

  const submit = useCallback(
    (a: ActiveExam, auto: boolean) => {
      dialogRef.current?.close();
      const its = itemsFor(a, byId);
      const scores: Record<string, ScoreResult> = {};
      let progress = loadProgress();
      for (const q of its) {
        // An untouched question scores 0, even if its starting state (ordering) is partly right.
        const ans = shownAnswer(q, a);
        scores[q.id] = isAnswered(q, a) && ans ? scoreQuestion(q, ans, a.scoring) : { earned: 0, correct: false };
        progress = recordAnswer(progress, {
          questionId: q.id,
          exam: exam.id,
          domain: q.domain,
          correct: scores[q.id]!.correct,
          // only real input is kept: an untouched question has no answer to show later
          ...(isAnswered(q, a) && ans ? { answer: ans } : {}),
        });
      }
      const outcomes = its.map((q) => ({ questionId: q.id, domain: q.domain, ...scores[q.id]! }));
      const scaled = scaledScore(outcomes, exam.scoreMin, exam.scoreMax);
      const finishedAt = Math.min(Date.now(), a.startedAt + a.durationMs);
      progress = recordAttempt(progress, {
        id: `${new Date(a.startedAt).toISOString()}-${a.seed}`,
        exam: exam.id,
        mode: 'exam',
        seed: a.seed,
        startedAt: new Date(a.startedAt).toISOString(),
        finishedAt: new Date(finishedAt).toISOString(),
        questionIds: its.map((q) => q.id),
        earned: outcomes.reduce((s, o) => s + o.earned, 0),
        scaled,
        ...(a.set ? { set: a.set } : {}),
      });
      saveProgress(progress);
      clearActiveExam();
      setActive(null);
      setResumable(null);
      setResults({
        items: its,
        answers: Object.fromEntries(its.map((q) => [q.id, shownAnswer(q, a)])),
        answered: Object.fromEntries(its.map((q) => [q.id, isAnswered(q, a)])),
        scores,
        scaled,
        usedMs: finishedAt - a.startedAt,
        auto,
        ...(a.set ? { set: a.set } : {}),
      });
      window.scrollTo({ top: 0 });
    },
    [byId, exam.id, exam.scoreMin, exam.scoreMax],
  );

  /* results are a "moment": show the blue wallpaper while they are on screen */
  useEffect(() => {
    const backdrop = document.querySelector<HTMLElement>('.page-backdrop');
    if (!backdrop || !results) return;
    const previous = backdrop.dataset.variant;
    backdrop.dataset.variant = 'sky';
    return () => {
      if (previous) backdrop.dataset.variant = previous;
    };
  }, [results]);

  /* a running exam whose questions all disappeared (content changed) goes back to setup */
  useEffect(() => {
    if (active && questions && items.length === 0) {
      clearActiveExam();
      setActive(null);
    }
  }, [active, questions, items]);

  /* a saved exam whose questions no longer exist (content changed) can't be resumed */
  useEffect(() => {
    if (resumable && questions && itemsFor(resumable, byId).length === 0) {
      clearActiveExam();
      setResumable(null);
    }
  }, [resumable, questions, byId]);

  /* a saved exam whose time ran out while the page was closed is submitted right away */
  useEffect(() => {
    if (resumable && questions && remainingMs(resumable.startedAt, resumable.durationMs, Date.now()) === 0) {
      submit(resumable, true);
    }
  }, [resumable, questions, submit]);

  const start = () => {
    if (!questions) return;
    const seed = newSeed();
    // A fixed test always uses all of its questions; only the order changes.
    const pick = buildExam(pool, exam.domains, testSet === null ? count : pool.length, seed);
    const a: ActiveExam = {
      exam: exam.id,
      seed,
      questionIds: pick.questions.map((q) => q.id),
      answers: {},
      flagged: [],
      index: 0,
      startedAt: Date.now(),
      durationMs: exam.examMinutes * 60_000,
      scoring,
      ...(testSet === null ? {} : { set: testSet }),
    };
    setResults(null);
    update(a);
    window.scrollTo({ top: 0 });
  };

  /* ---------------------------------------------------------- states */

  if (loadError) return <p className="text-incorrect">{t('practice.loadError')}</p>;
  if (!questions) return <p className="text-muted">{t('practice.loading')}</p>;
  if (questions.length === 0) return <p className="text-muted">{t('examMode.empty')}</p>;

  /* -------------------------------------------------------- results */
  if (results) {
    const outcomes: QuestionOutcome[] = results.items.map((q) => ({
      questionId: q.id,
      domain: q.domain,
      ...results.scores[q.id]!,
    }));
    const ok = passed(results.scaled, exam.passingScore);
    const correct = outcomes.filter((o) => o.correct).length;
    return (
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="outline-none">
          {t('examMode.resultTitle')}
          {results.set && (
            <span className="text-muted">
              {' '}
              · {t('examMode.test')} {results.set}
            </span>
          )}
        </h2>
        {results.auto && (
          <p role="status" className="mt-4 rounded-card border border-white/80 bg-white/80 px-4 py-3">
            {t('examMode.timeUp')}
          </p>
        )}

        <section className="glass-solid mt-8 rounded-card p-6 sm:p-8" aria-labelledby="score-heading">
          <h3 id="score-heading" className="eyebrow">
            {t('examMode.score')}
          </h3>
          <p className="mt-2 text-7xl leading-none font-bold tracking-[-0.04em]" data-testid="scaled-score">
            {results.scaled}
            <span className="text-3xl text-muted"> / {exam.scoreMax}</span>
          </p>
          <p className={cn('mt-3 flex items-center gap-2 font-medium', ok ? 'text-correct' : 'text-incorrect')}>
            {ok ? (
              <Check aria-hidden="true" size={18} strokeWidth={2} />
            ) : (
              <X aria-hidden="true" size={18} strokeWidth={2} />
            )}
            {ok ? t('examMode.pass') : t('examMode.fail')}
            <span className="font-normal text-muted">· {t('examMode.passing', { n: exam.passingScore })}</span>
          </p>
          <p className="mt-2 text-[15px] text-muted">
            {t('examMode.summary', { correct, n: outcomes.length, time: formatClock(results.usedMs) })}
          </p>
          <p className="mt-4 text-sm text-muted">
            {t('examMode.estimateNote', { min: exam.scoreMin, max: exam.scoreMax })}
          </p>
        </section>

        <section className="mt-10" aria-labelledby="by-domain">
          <h3 id="by-domain" className="mb-4">
            {t('practice.byDomain')}
          </h3>
          <ResultsByDomain
            results={resultsByDomain(
              outcomes,
              exam.domains.map((d) => d.id),
            )}
            titles={domainTitles}
          />
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          {correct < outcomes.length && (
            <a href={withBase(`/${exam.id}/practice/?wrong=1`)} className={buttonVariants()}>
              <RotateCcw aria-hidden="true" strokeWidth={1.5} />
              {t('examMode.practiceWrong')}
            </a>
          )}
          <Button variant="secondary" onClick={() => setResults(null)}>
            {t('examMode.newExam')}
          </Button>
        </div>

        <section className="mt-12" aria-labelledby="answers-heading">
          <h3 id="answers-heading" className="mb-4">
            {t('examMode.answersHeading')}
          </h3>
          <ol className="flex flex-col gap-2">
            {results.items.map((q, i) => (
              <ReviewItem
                key={q.id}
                index={i}
                question={q}
                answer={results.answers[q.id] ?? null}
                score={results.scores[q.id]!}
                answered={results.answered[q.id] ?? false}
                domainTitle={domainTitles[q.domain] ?? q.domain}
              />
            ))}
          </ol>
        </section>
      </div>
    );
  }

  /* ---------------------------------------------------------- running */
  if (active) {
    // Content may have changed since the exam started: clamp the index, and if nothing is
    // left, fall back to the setup screen instead of rendering an empty page.
    const q = items[Math.min(active.index, items.length - 1)];
    if (!q) return null; // the effect above resets to the setup screen
    const total = items.length;
    const flagged = active.flagged.includes(q.id);
    const answeredCount = items.filter((it) => isAnswered(it, active)).length;
    const unanswered = total - answeredCount;
    const go = (index: number) => update({ ...active, index });

    return (
      <div data-question-id={q.id} data-question-type={q.type}>
        <div className="sticky top-[84px] z-30 -mx-5 -mt-5 flex items-center justify-between gap-2 sm:gap-4 rounded-t-card border-b border-white/70 bg-white/80 px-5 py-3 backdrop-blur-xl sm:-mx-8 sm:-mt-8 sm:px-8">
          <span className="text-sm whitespace-nowrap text-muted">
            {t('practice.counter', { i: active.index + 1, n: total })}
          </span>
          <Timer startedAt={active.startedAt} durationMs={active.durationMs} onExpire={() => submit(active, true)} />
          <Button size="sm" variant="secondary" onClick={() => dialogRef.current?.showModal()}>
            {t('examMode.submit')}
          </Button>
        </div>

        <details
          className="group mt-6"
          data-navigator
          open={navOpen}
          onToggle={(e) => setNavOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-muted [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden="true"
              size={16}
              strokeWidth={1.5}
              className="transition-transform duration-150 group-open:rotate-180"
            />
            {t('examMode.navigator')}
            <span className="font-mono text-xs">
              · {t('examMode.navSummary', { answered: answeredCount, n: total, flagged: active.flagged.length })}
            </span>
          </summary>
          <nav aria-label={t('examMode.navigator')} className="mt-3">
            <ol className="flex flex-wrap gap-1.5">
              {items.map((it, i) => {
                const ans = isAnswered(it, active);
                const fl = active.flagged.includes(it.id);
                const cur = i === active.index;
                const state = `${ans ? t('examMode.stateAnswered') : ''}${fl ? t('examMode.stateFlagged') : ''}${cur ? t('examMode.stateCurrent') : ''}`;
                return (
                  <li key={it.id}>
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-current={cur ? 'step' : undefined}
                      aria-label={t('examMode.navItem', { i: i + 1, state })}
                      className={cn(
                        'relative grid size-9 place-items-center rounded-control border font-mono text-sm transition-colors duration-150',
                        cur ? 'border-sky-500 ring-2 ring-sky-300' : 'border-white/80',
                        ans ? 'bg-primary-soft text-primary-hover' : 'bg-white/80 text-muted hover:bg-white',
                      )}
                    >
                      {i + 1}
                      {fl && (
                        <Flag
                          aria-hidden="true"
                          size={10}
                          strokeWidth={2}
                          className="absolute -top-1 -right-1 fill-primary text-primary"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 flex gap-4 text-xs text-muted" aria-hidden="true">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-[4px] border border-sky-200 bg-primary-soft" />
                {t('examMode.legendAnswered')}
              </span>
              <span className="flex items-center gap-1.5">
                <Flag size={10} strokeWidth={2} className="fill-primary text-primary" />
                {t('examMode.legendFlagged')}
              </span>
            </p>
          </nav>
        </details>

        <h2 ref={headingRef} tabIndex={-1} className="sr-only">
          {t('practice.counter', { i: active.index + 1, n: total })}
        </h2>
        <div className="prose-quiz prompt mt-8" dangerouslySetInnerHTML={{ __html: q.promptHtml }} />
        <div className="mt-6">
          <QuestionRenderer
            question={q}
            answer={shownAnswer(q, active)}
            onAnswer={(a) => update({ ...active, answers: { ...active.answers, [q.id]: a } })}
            mode="exam"
            showResult={false}
          />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="ghost"
            aria-pressed={flagged}
            onClick={() =>
              update({
                ...active,
                flagged: flagged ? active.flagged.filter((id) => id !== q.id) : [...active.flagged, q.id],
              })
            }
            className={cn(flagged && 'bg-primary-soft text-primary-hover hover:bg-primary-soft')}
          >
            <Flag aria-hidden="true" strokeWidth={1.5} className={cn(flagged && 'fill-primary text-primary')} />
            {flagged ? t('examMode.flagged') : t('examMode.flag')}
          </Button>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={active.index === 0} onClick={() => go(active.index - 1)}>
              <ArrowLeft aria-hidden="true" strokeWidth={1.5} />
              {t('examMode.prev')}
            </Button>
            {active.index < total - 1 ? (
              <Button onClick={() => go(active.index + 1)}>
                {t('examMode.next')}
                <ArrowRight aria-hidden="true" strokeWidth={1.5} />
              </Button>
            ) : (
              <Button onClick={() => dialogRef.current?.showModal()}>{t('examMode.submit')}</Button>
            )}
          </div>
        </div>

        <dialog
          ref={dialogRef}
          aria-labelledby="confirm-title"
          className="m-auto w-[min(92vw,440px)] rounded-dialog border border-white/80 bg-white/92 p-7 text-text shadow-[var(--glass-highlight),var(--shadow-float)] backdrop:bg-mist-900/25 backdrop:backdrop-blur-sm"
        >
          <h2 id="confirm-title" className="text-2xl font-bold tracking-[-0.03em]">
            {t('examMode.confirmTitle')}
          </h2>
          <ul className="mt-3 text-[15px] text-muted">
            <li>{t('examMode.confirmUnanswered', { n: unanswered })}</li>
            <li>{t('examMode.confirmFlagged', { n: active.flagged.length })}</li>
          </ul>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => dialogRef.current?.close()} autoFocus>
              {t('examMode.confirmNo')}
            </Button>
            <Button onClick={() => submit(active, false)}>{t('examMode.confirmYes')}</Button>
          </div>
        </dialog>
      </div>
    );
  }

  /* ------------------------------------------------------------ setup */
  const available = pool.length;
  const options = lengthOptions(available, exam.examQuestions);
  const effective = testSet === null ? Math.min(count, available) : available;
  const quota = domainQuota(exam.domains, effective);
  const preview = buildExam(pool, exam.domains, effective, 0).perDomain;
  const setSize = (n: number) => questions.filter((q) => q.set === n).length;

  return (
    <div className="flex flex-col gap-8">
      {resumable && remainingMs(resumable.startedAt, resumable.durationMs, Date.now()) > 0 && (
        <section className="rounded-card border border-sky-300 bg-sky-50/80 p-5 shadow-[var(--shadow-rest)]" aria-labelledby="resume-heading">
          <h2 id="resume-heading" className="text-lg">
            {t('examMode.resumeTitle')}
          </h2>
          <p className="mt-1 text-[15px] text-muted">
            {t('examMode.resumeText', {
              answered: itemsFor(resumable, byId).filter((q) => isAnswered(q, resumable)).length,
              n: resumable.questionIds.length,
              time: formatClock(remainingMs(resumable.startedAt, resumable.durationMs, Date.now())),
            })}
          </p>
          <div className="mt-4 flex gap-2">
            <Button
              onClick={() => {
                setActive(resumable);
                setResumable(null);
              }}
            >
              {t('examMode.resume')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                clearActiveExam();
                setResumable(null);
              }}
            >
              {t('examMode.discard')}
            </Button>
          </div>
        </section>
      )}

      <section aria-labelledby="setup-heading">
        <h2 id="setup-heading" className="text-xl">
          {t('examMode.setupHeading')}
        </h2>

        {sets.length > 0 && (
          <fieldset className="mt-6">
            <legend className="text-sm font-medium text-muted">{t('examMode.test')}</legend>
            <div className="mt-2 flex flex-col gap-2 text-[15px]">
              {[...sets, null].map((n) => (
                <label key={n ?? 'random'} className="flex cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="test-set"
                    className="size-4 accent-primary"
                    checked={testSet === n}
                    onChange={() => setTestSet(n)}
                    data-test-set={n ?? 'random'}
                  />
                  {n === null ? t('examMode.testRandom') : t('examMode.testFixed', { n, count: setSize(n) })}
                </label>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">{t('examMode.testHint')}</p>
          </fieldset>
        )}

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="exam-count" className="block text-sm font-medium text-muted">
              {t('examMode.count')}
            </label>
            <select
              id="exam-count"
              value={effective}
              onChange={(e) => setCount(Number(e.target.value))}
              disabled={testSet !== null}
              className="mt-2 h-10 w-full rounded-control border border-mist-200 bg-white px-3 shadow-[var(--shadow-rest)]"
            >
              {(testSet === null ? options : [available]).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <p className="mt-1 text-sm text-muted">{t('examMode.available', { n: available })}</p>
          </div>
          <div>
            <p className="text-sm font-medium text-muted">{t('examMode.time')}</p>
            <p className="mt-2 flex h-10 items-center font-mono">{t('examMode.minutes', { n: exam.examMinutes })}</p>
          </div>
        </div>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-muted">{t('examMode.scoring')}</legend>
          <div className="mt-2 flex flex-col gap-2 text-[15px]">
            {(['all-or-nothing', 'partial'] as const).map((s) => (
              <label key={s} className="flex cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="scoring"
                  className="size-4 accent-primary"
                  checked={scoring === s}
                  onChange={() => setScoring(s)}
                />
                {s === 'partial' ? t('examMode.partial') : t('examMode.allOrNothing')}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-6">
          <p className="text-sm font-medium text-muted">{t('examMode.distribution')}</p>
          <ul className="mt-2 divide-y divide-border rounded-card border border-border text-[15px]">
            {exam.domains.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-2.5" data-domain-count={d.id}>
                <span>
                  {d.title}
                  {preview[d.id]! < quota[d.id]! && (
                    <span className="block text-sm text-muted">{t('examMode.short')}</span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-sm">{preview[d.id]}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-6 text-[15px] text-muted">{t('examMode.rules')}</p>
        <Button size="lg" className="mt-6" onClick={start}>
          {t('examMode.start')}
          <ArrowRight aria-hidden="true" strokeWidth={1.5} />
        </Button>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ReviewItem({
  index,
  question: q,
  answer,
  score,
  answered,
  domainTitle,
}: {
  index: number;
  question: ClientQuestion;
  answer: Answer | null;
  score: ScoreResult;
  answered: boolean;
  domainTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const plain = q.promptHtml
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .trim();
  return (
    <li
      className={cn(
        'rounded-card border-2 bg-white/80',
        // colour mirrors the ✓ / ✕ / "Not answered" label (never the only cue)
        score.correct ? 'border-correct' : answered ? 'border-incorrect' : 'border-muted/40',
      )}
      data-review={q.id}
      data-review-state={score.correct ? 'correct' : answered ? 'incorrect' : 'unanswered'}
    >
      <div className="flex flex-wrap items-start gap-3 px-4 py-3">
        <span className="w-6 shrink-0 font-mono text-sm text-muted">{index + 1}</span>
        <span
          className={cn(
            'flex shrink-0 items-center gap-1 text-sm font-medium',
            score.correct ? 'text-correct' : answered ? 'text-incorrect' : 'text-muted',
          )}
        >
          {score.correct ? (
            <Check aria-hidden="true" size={16} strokeWidth={2} />
          ) : (
            <X aria-hidden="true" size={16} strokeWidth={2} />
          )}
          {score.correct ? t('result.correct') : answered ? t('result.incorrect') : t('examMode.unanswered')}
        </span>
        <span className="min-w-0 flex-1 text-[15px]">
          <span className="line-clamp-2">{plain}</span>
          <span className="mt-0.5 block text-xs text-muted">{domainTitle}</span>
        </span>
        <Button variant="ghost" size="sm" className="font-bold" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('examMode.hideAnswer') : t('examMode.showAnswer')}
        </Button>
      </div>
      {open && (
        <div className="border-t border-mist-200 px-4 py-4">
          <div className="prose-quiz prompt" dangerouslySetInnerHTML={{ __html: q.promptHtml }} />
          <div className="mt-4">
            <QuestionRenderer question={q} answer={answer} onAnswer={() => {}} mode="exam" showResult />
          </div>
          <Explanation html={q.explanationHtml} references={q.references} result={score} />
        </div>
      )}
    </li>
  );
}
