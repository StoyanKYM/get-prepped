import { useId } from 'react';
import { isOptionCorrect } from '@/lib/scoring';
import { t } from '@/i18n';
import { ChoiceOption } from './ChoiceOption';
import type { QuestionProps } from './types';

export function MultipleChoice({ question, answer, onAnswer, showResult }: QuestionProps<'multiple'>) {
  const name = useId();
  const selected = answer?.optionIds ?? [];
  const limit = question.selectCount;
  const atLimit = limit !== undefined && selected.length >= limit;

  const toggle = (id: string, checked: boolean) => {
    const next = checked ? [...selected, id] : selected.filter((s) => s !== id);
    onAnswer({ type: 'multiple', optionIds: next });
  };

  return (
    <fieldset>
      <legend className="mb-3 text-sm text-muted">
        {limit !== undefined ? t('q.selectN', { n: limit }) : t('q.selectAll')}
      </legend>
      <ul className="flex flex-col gap-2">
        {question.options.map((o) => {
          const checked = selected.includes(o.id);
          return (
            <ChoiceOption
              key={o.id}
              kind="checkbox"
              name={name}
              id={`${name}-${o.id}`}
              text={o.text}
              checked={checked}
              // With "Select N", block extra picks once N are chosen (like the real exam UI).
              disabled={showResult || (atLimit && !checked)}
              isCorrect={isOptionCorrect(question, o.id)}
              showResult={showResult}
              onChange={(c) => toggle(o.id, c)}
            />
          );
        })}
      </ul>
    </fieldset>
  );
}
