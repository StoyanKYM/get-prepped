import { useId } from 'react';
import { isOptionCorrect } from '@/lib/scoring';
import { t } from '@/i18n';
import { ChoiceOption } from './ChoiceOption';
import type { QuestionProps } from './types';

export function SingleChoice({ question, answer, onAnswer, showResult }: QuestionProps<'single'>) {
  const name = useId();
  const selected = answer?.optionId ?? null;

  return (
    <fieldset>
      <legend className="mb-3 text-sm text-muted">{t('q.selectOne')}</legend>
      <ul className="flex flex-col gap-2">
        {question.options.map((o) => (
          <ChoiceOption
            key={o.id}
            kind="radio"
            name={name}
            id={`${name}-${o.id}`}
            text={o.text}
            checked={selected === o.id}
            disabled={showResult}
            isCorrect={isOptionCorrect(question, o.id)}
            showResult={showResult}
            onChange={() => onAnswer({ type: 'single', optionId: o.id })}
          />
        ))}
      </ul>
    </fieldset>
  );
}
