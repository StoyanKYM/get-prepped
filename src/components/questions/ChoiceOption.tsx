import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface Props {
  kind: 'radio' | 'checkbox';
  name: string;
  id: string;
  text: string;
  checked: boolean;
  disabled: boolean;
  /** After checking: is this option part of the correct answer? */
  isCorrect: boolean;
  showResult: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * One answer row (radio or checkbox). Native inputs give keyboard and screen-reader
 * support for free; result colours are always paired with an icon and text.
 */
export function ChoiceOption({ kind, name, id, text, checked, disabled, isCorrect, showResult, onChange }: Props) {
  const right = showResult && isCorrect;
  const wrong = showResult && checked && !isCorrect;

  return (
    <li>
      <label
        htmlFor={id}
        className={cn(
          'flex cursor-pointer items-start gap-3 rounded-card border bg-white/85 px-4 py-3.5 shadow-[var(--shadow-rest)] transition-[background-color,border-color,box-shadow,transform] duration-200 ease-(--ease-out)',
          'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
          !showResult &&
            (checked
              ? 'border-sky-500 bg-sky-50 ring-1 ring-sky-300'
              : 'border-white/80 hover:-translate-y-0.5 hover:bg-white hover:shadow-[var(--shadow-hover)]'),
          right && 'border-correct',
          wrong && 'border-incorrect',
          showResult && !right && !wrong && 'border-white/80',
          disabled && 'cursor-default',
        )}
      >
        <input
          id={id}
          type={kind}
          name={name}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline-none"
        />
        <span className="flex-1">{text}</span>
        {right && (
          <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-correct">
            <Check aria-hidden="true" size={18} strokeWidth={2} />
            <span className="sr-only sm:not-sr-only">{checked ? t('q.yourAnswerCorrect') : t('q.missedAnswer')}</span>
          </span>
        )}
        {wrong && (
          <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-incorrect">
            <X aria-hidden="true" size={18} strokeWidth={2} />
            <span className="sr-only sm:not-sr-only">{t('q.yourAnswer')}</span>
          </span>
        )}
      </label>
    </li>
  );
}
