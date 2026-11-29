import { useEffect, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { ResultMark } from './ResultMark';
import type { QuestionProps } from './types';

type Zone = { id: string; label: string; shape: 'rect' | 'circle' | 'polygon'; coords: number[] };

/**
 * Hotspot: click areas of a diagram (spec section 4). No library.
 * The diagram SVG is inlined; zones are drawn on an overlay SVG with the SAME viewBox,
 * converting % coordinates to viewBox units, so zones stay aligned at every screen size
 * without distorting circles.
 *
 * - rect:    [x, y, width, height]   (% of width / % of height)
 * - circle:  [cx, cy, r]             (r is % of width)
 * - polygon: [x1, y1, x2, y2, …]
 *
 * Each zone is role="button", focusable, with an aria-label; Enter / Space toggles it.
 * Add ?debug=1 to the page URL to outline every zone with its id while calibrating.
 */
export function Hotspot({ question, answer, onAnswer, showResult }: QuestionProps<'hotspot'>) {
  const [w, h] = question.viewBox;
  const selected = answer?.zoneIds ?? [];
  const max = question.correct.length;
  const [debug, setDebug] = useState(false);

  useEffect(() => {
    setDebug(new URLSearchParams(window.location.search).get('debug') === '1');
  }, []);

  const toggle = (id: string) => {
    if (showResult) return;
    let next: string[];
    if (selected.includes(id)) next = selected.filter((z) => z !== id);
    else if (max === 1) next = [id]; // single answer: behaves like a radio group
    else if (selected.length >= max) return; // "Select N": block extra picks
    else next = [...selected, id];
    onAnswer({ type: 'hotspot', zoneIds: next });
  };

  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(id);
    }
  };

  const px = (v: number) => (v / 100) * w;
  const py = (v: number) => (v / 100) * h;

  const shapeProps = (z: Zone) => {
    const c = z.coords;
    if (z.shape === 'rect') return { tag: 'rect' as const, x: px(c[0]!), y: py(c[1]!), width: px(c[2]!), height: py(c[3]!), rx: 6 };
    if (z.shape === 'circle') return { tag: 'circle' as const, cx: px(c[0]!), cy: py(c[1]!), r: px(c[2]!) };
    const points = [];
    for (let i = 0; i < c.length; i += 2) points.push(`${px(c[i]!)},${py(c[i + 1]!)}`);
    return { tag: 'polygon' as const, points: points.join(' ') };
  };

  const zoneState = (id: string) => {
    const isSel = selected.includes(id);
    const isCorrect = question.correct.includes(id);
    if (!showResult) return isSel ? 'selected' : 'idle';
    if (isSel) return isCorrect ? 'right' : 'wrong';
    return isCorrect ? 'missed' : 'idle';
  };

  const zoneText = Object.fromEntries(question.zones.map((z) => [z.id, z.label]));

  return (
    <div>
      <p className="mb-3 text-sm text-muted">{max === 1 ? t('hot.selectOne') : t('hot.selectN', { n: max })}</p>
      {debug && <p className="mb-2 font-mono text-xs text-primary-hover">{t('hot.debug')}</p>}

      <div className="relative overflow-hidden rounded-card border border-white/80 bg-white shadow-[var(--shadow-rest)]">
        <div
          role="img"
          aria-label={question.image?.alt ?? t('hot.diagram')}
          className="block w-full [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: question.svgMarkup }}
        />
        <svg
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 h-full w-full"
          role="group"
          aria-label={max === 1 ? t('hot.selectOne') : t('hot.selectN', { n: max })}
        >
          {question.zones.map((z) => {
            const { tag: Tag, ...geom } = shapeProps(z);
            const state = zoneState(z.id);
            return (
              <g key={z.id}>
                <Tag
                  {...geom}
                  role="button"
                  tabIndex={showResult ? -1 : 0}
                  aria-label={z.label}
                  aria-pressed={selected.includes(z.id)}
                  aria-disabled={showResult || undefined}
                  data-zone={z.id}
                  onClick={() => toggle(z.id)}
                  onKeyDown={(e) => onKey(e, z.id)}
                  className={cn(
                    'hotspot-zone',
                    showResult ? 'cursor-default' : 'cursor-pointer',
                    debug && 'hotspot-debug',
                    `hotspot-${state}`,
                  )}
                />
                {debug && (
                  <text
                    x={px(z.coords[0]!) + (z.shape === 'rect' ? 4 : 0)}
                    y={py(z.coords[1]!) + (z.shape === 'rect' ? 14 : 0)}
                    className="pointer-events-none fill-primary-hover font-mono text-[12px]"
                  >
                    {z.id}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {showResult && (
        <ul className="mt-4 flex flex-col gap-1 text-[15px]" aria-label={t('hot.yourAreas')}>
          {selected.length === 0 && <li className="text-muted">{t('hot.none')}</li>}
          {selected.map((id) => (
            <li key={id} className="flex items-center gap-2">
              <ResultMark ok={question.correct.includes(id)} />
              <span>{zoneText[id]}</span>
            </li>
          ))}
          {question.correct
            .filter((id) => !selected.includes(id))
            .map((id) => (
              <li key={id} className="flex items-center gap-2">
                <ResultMark ok label={t('q.missedAnswer')} />
                <span>{zoneText[id]}</span>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
