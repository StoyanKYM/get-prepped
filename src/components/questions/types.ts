import type { Answer } from '@/lib/scoring';
import type { ClientQuestion, QuizMode } from '@/lib/types';

/**
 * Shared contract for every question component (spec section 4):
 * { question, mode, onAnswer(answer), showResult }, plus the current `answer`
 * so the engine owns state and components stay simple and controlled.
 * Components never compute scores; they only render and report input.
 */
export interface QuestionProps<T extends ClientQuestion['type']> {
  question: Extract<ClientQuestion, { type: T }>;
  mode: QuizMode;
  answer: Extract<Answer, { type: T }> | null;
  onAnswer: (answer: Extract<Answer, { type: T }>) => void;
  showResult: boolean;
}
