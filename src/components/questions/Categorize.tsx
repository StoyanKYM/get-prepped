import { useEffect, useId, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import { DndArea, useDragItem, useDropZone } from '@/lib/dnd';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { ResultMark } from './ResultMark';
import type { QuestionProps } from './types';

const POOL = '__pool';

type Item = { id: string; text: string; category: string };

/**
 * Categorize: columns = categories, unsorted pile = items (spec section 4).
 * Drag with mouse / touch (≈250 ms press) / keyboard, OR use the "Move to…" select next to
 * every item: the select is the no-drag alternative required by WCAG 2.2 SC 2.5.7.
 */
export function Categorize({ question, answer, onAnswer, showResult }: QuestionProps<'categorize'>) {
  const placement = answer?.placement ?? {};
  const categoryText = Object.fromEntries(question.categories.map((c) => [c.id, c.text]));

  const move = (itemId: string, target: string) => {
    onAnswer({ type: 'categorize', placement: { ...placement, [itemId]: target === POOL ? null : target } });
  };

  // Moving an item re-renders it in another column (a new DOM node), which drops keyboard
  // focus. After a move made with the select, put focus back on that item's select.
  const rootRef = useRef<HTMLDivElement>(null);
  const [refocus, setRefocus] = useState<string | null>(null);
  useEffect(() => {
    if (!refocus) return;
    rootRef.current?.querySelector<HTMLSelectElement>(`[data-item="${refocus}"] select`)?.focus();
    setRefocus(null);
  }, [refocus, placement]);

  const moveBySelect = (itemId: string, target: string) => {
    setRefocus(itemId);
    move(itemId, target);
  };

  const itemsIn = (zone: string) =>
    question.items.filter((it) => (placement[it.id] ?? null) === (zone === POOL ? null : zone));

  const renderItem = (it: Item) => (
    <ItemCard
      key={it.id}
      item={it}
      current={placement[it.id] ?? POOL}
      categories={question.categories}
      disabled={showResult}
      result={showResult ? { ok: placement[it.id] === it.category, correctText: categoryText[it.category]! } : null}
      onMove={(target) => moveBySelect(it.id, target)}
    />
  );

  return (
    <div ref={rootRef}>
      <p className="mb-1 text-sm text-muted">{t('cat.instructions')}</p>
      {!showResult && <p className="mb-4 text-sm text-muted">{t('dnd.hint')}</p>}
      <DndArea disabled={showResult} onDrop={(itemId, zoneId) => move(itemId, zoneId)}>
        <Zone id={POOL} title={t('cat.unsorted')} disabled={showResult} hideWhenEmpty={showResult}>
          {itemsIn(POOL).map(renderItem)}
        </Zone>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {question.categories.map((c) => (
            <Zone key={c.id} id={c.id} title={c.text} disabled={showResult}>
              {itemsIn(c.id).map(renderItem)}
            </Zone>
          ))}
        </div>
      </DndArea>
    </div>
  );
}

function Zone({
  id,
  title,
  disabled,
  hideWhenEmpty = false,
  children,
}: {
  id: string;
  title: string;
  disabled: boolean;
  hideWhenEmpty?: boolean;
  children: React.ReactNode[];
}) {
  const { ref, isOver } = useDropZone(id, disabled);
  const headingId = useId();
  if (hideWhenEmpty && children.length === 0) return null;
  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      data-zone={id}
      className={cn(
        'rounded-card border border-dashed p-3 transition-colors duration-150',
        isOver ? 'border-sky-500 bg-sky-50' : 'border-mist-300 bg-white/45',
      )}
    >
      <h3 id={headingId} className="mb-2 px-1 text-sm font-semibold">
        {title}
      </h3>
      <ul className="flex min-h-12 flex-col gap-2">
        {children.length ? children : <li className="px-1 py-2 text-sm text-muted">{t('cat.empty')}</li>}
      </ul>
    </section>
  );
}

function ItemCard({
  item,
  current,
  categories,
  disabled,
  result,
  onMove,
}: {
  item: Item;
  current: string;
  categories: { id: string; text: string }[];
  disabled: boolean;
  result: { ok: boolean; correctText: string } | null;
  onMove: (target: string) => void;
}) {
  const { ref, handleRef, isDragging } = useDragItem(item.id, disabled);
  const selectId = useId();

  return (
    <li
      ref={ref}
      data-item={item.id}
      className={cn(
        'flex flex-col gap-2 rounded-card border bg-white/90 px-2 py-2 shadow-[var(--shadow-rest)]',
        isDragging ? 'border-sky-500 shadow-[var(--shadow-float)]' : 'border-white/80',
        result && (result.ok ? 'border-correct' : 'border-incorrect'),
      )}
    >
      <div className="flex items-start gap-2">
        {!disabled && (
          <button
            ref={handleRef}
            type="button"
            aria-label={t('dnd.handle', { item: item.text })}
            className="-my-0.5 cursor-grab touch-manipulation rounded p-1 text-muted hover:bg-surface hover:text-text active:cursor-grabbing"
          >
            <GripVertical aria-hidden="true" size={16} strokeWidth={1.5} />
          </button>
        )}
        <span className="min-w-0 flex-1 px-1 text-[15px] leading-snug">{item.text}</span>
      </div>
      {result ? (
        <div className="px-1">
          <ResultMark ok={result.ok} label={result.ok ? undefined : t('cat.belongsIn', { category: result.correctText })} />
        </div>
      ) : (
        <>
          <label htmlFor={selectId} className="sr-only">
            {t('cat.moveLabel', { item: item.text })}
          </label>
          <select
            id={selectId}
            value={current}
            disabled={disabled}
            onChange={(e) => onMove(e.target.value)}
            className="h-8 w-full rounded-[10px] border border-mist-200 bg-white px-2 text-sm"
          >
            <option value={POOL}>{current === POOL ? t('cat.moveTo') : t('cat.unsorted')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.text}
              </option>
            ))}
          </select>
        </>
      )}
    </li>
  );
}
