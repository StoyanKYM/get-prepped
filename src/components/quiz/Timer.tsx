import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatClock, remainingMs } from '@/lib/exam';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface Props {
  startedAt: number;
  durationMs: number;
  /** Called once when the time is up. */
  onExpire: () => void;
}

const WARN_MS = 5 * 60_000;

/**
 * Countdown in Geist Mono (spec section 5). Computed from the wall clock on every tick, so it
 * stays correct after a reload or while the tab sleeps. Screen readers are told once when
 * 5 minutes are left, not every second.
 */
export function Timer({ startedAt, durationMs, onExpire }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  const left = remainingMs(startedAt, durationMs, now);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
  }, [left, onExpire]);

  const warn = left <= WARN_MS;
  return (
    <div className="flex items-center gap-2 rounded-full border border-white/80 bg-white/85 px-2.5 py-1 sm:px-3 shadow-[var(--shadow-rest)]">
      <Clock aria-hidden="true" size={16} strokeWidth={1.5} className="text-muted" />
      <span className="sr-only">{t('examMode.timeLeft')}:</span>
      <span
        role="timer"
        aria-live="off"
        data-testid="timer"
        className={cn('font-mono text-[15px] tabular-nums', warn ? 'font-semibold text-incorrect' : 'text-text')}
      >
        {formatClock(left)}
      </span>
      <span className="sr-only" aria-live="assertive">
        {warn && left > 0 ? t('examMode.timeWarning') : ''}
      </span>
    </div>
  );
}
