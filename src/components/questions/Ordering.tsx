import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { DndArea, useSortableItem } from '@/lib/dnd';
import { moveItem } from '@/lib/prepare';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { ResultMark } from './ResultMark';
import type { QuestionProps } from './types';

/**
 * Ordering: sortable list with ↑/↓ buttons on every row (the no-drag alternative).
 * The order in the YAML file is the correct order; the engine provides a shuffled start.
 * Scored by exact position; after checking, each row shows whether it is in place.
 */
export function Ordering({ question, answer, onAnswer, showResult }: QuestionProps<'ordering'>) {
  const byId = Object.fromEntries(question.steps.map((s) => [s.id, s]));
  const order = answer?.order ?? question.steps.map((s) => s.id);
  const correctIndex = Object.fromEntries(question.steps.map((s, i) => [s.id, i]));

  const move = (from: number, to: number) => onAnswer({ type: 'ordering', order: moveItem(order, from, to) });

  // Moving a row re-orders DOM nodes, which can drop keyboard focus. Put it back on the
  // same row's button (or the other arrow when the row reached the top/bottom).
  const listRef = useRef<HTMLOListElement>(null);
  const [refocus, setRefocus] = useState<{ id: string; dir: 'up' | 'down' } | null>(null);
  useEffect(() => {
    if (!refocus || !listRef.current) return;
    const row = listRef.current.querySelector<HTMLElement>(`[data-step="${refocus.id}"]`);
    const want = row?.querySelector<HTMLButtonElement>(`button[data-dir="${refocus.dir}"]`);
    const other = row?.querySelector<HTMLButtonElement>(`button[data-dir="${refocus.dir === 'up' ? 'down' : 'up'}"]`);
    (want && !want.disabled ? want : other)?.focus();
    setRefocus(null);
  }, [refocus, order]);

  const moveByButton = (from: number, to: number) => {
    setRefocus({ id: order[from]!, dir: to < from ? 'up' : 'down' });
    move(from, to);
  };

  return (
    <div>
      <p className="mb-1 text-sm text-muted">{t('ord.instructions')}</p>
      {!showResult && <p className="mb-4 text-sm text-muted">{t('dnd.hint')}</p>}
      <DndArea disabled={showResult} onReorder={move}>
        <ol ref={listRef} className="flex flex-col gap-2">
          {order.map((id, index) => (
            <Row
              key={id}
              id={id}
              index={index}
              text={byId[id]?.text ?? id}
              last={index === order.length - 1}
              disabled={showResult}
              result={showResult ? { ok: correctIndex[id] === index, correctPos: (correctIndex[id] ?? 0) + 1 } : null}
              onMove={moveByButton}
            />
          ))}
        </ol>
      </DndArea>
    </div>
  );
}

function Row({
  id,
  index,
  text,
  last,
  disabled,
  result,
  onMove,
}: {
  id: string;
  index: number;
  text: string;
  last: boolean;
  disabled: boolean;
  result: { ok: boolean; correctPos: number } | null;
  onMove: (from: number, to: number) => void;
}) {
  const { ref, handleRef, isDragging } = useSortableItem(id, index, disabled);
  const btn =
    'grid size-8 place-items-center rounded-full border border-mist-200 bg-white/80 text-muted transition-colors duration-150 hover:bg-white hover:text-text active:scale-[0.97] disabled:opacity-30 disabled:hover:bg-white/80';

  return (
    <li
      ref={ref}
      data-step={id}
      className={cn(
        'flex items-center gap-2 rounded-card border bg-white/90 px-2.5 py-2 shadow-[var(--shadow-rest)]',
        isDragging ? 'border-sky-500 shadow-[var(--shadow-float)]' : 'border-white/80',
        result && (result.ok ? 'border-correct' : 'border-incorrect'),
      )}
    >
      <span className="w-6 shrink-0 text-center font-mono text-sm text-muted" aria-label={t('ord.position', { n: index + 1 })}>
        {index + 1}
      </span>
      {!disabled && (
        <button
          ref={handleRef}
          type="button"
          aria-label={t('dnd.handle', { item: text })}
          className="cursor-grab touch-manipulation rounded p-1 text-muted hover:bg-surface hover:text-text active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" size={16} strokeWidth={1.5} />
        </button>
      )}
      <span className="min-w-0 flex-1 text-[15px]">{text}</span>
      {result ? (
        <ResultMark ok={result.ok} label={result.ok ? undefined : t('ord.correctPosition', { n: result.correctPos })} />
      ) : (
        <span className="flex shrink-0 gap-1">
          <button type="button" data-dir="up" className={btn} disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={t('ord.up', { item: text })}>
            <ArrowUp aria-hidden="true" size={16} strokeWidth={1.5} />
          </button>
          <button type="button" data-dir="down" className={btn} disabled={last} onClick={() => onMove(index, index + 1)} aria-label={t('ord.down', { item: text })}>
            <ArrowDown aria-hidden="true" size={16} strokeWidth={1.5} />
          </button>
        </span>
      )}
    </li>
  );
}
