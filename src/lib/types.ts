/** Types shared by build-time code and browser islands (no runtime imports). */
import type { Question } from './schema';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** The answer-relevant part of a question, shared by source and client shapes. */
export type QuestionCore = DistributiveOmit<Question, 'prompt' | 'explanation'>;

/** Extra build-time data for hotspot questions: the diagram is inlined, not fetched. */
export interface HotspotDiagram {
  /** Inline SVG markup of the diagram (author content from public/diagrams). */
  svgMarkup: string;
  /** Width and height of the diagram's viewBox; zone % coordinates map onto it. */
  viewBox: [number, number];
}

type WithDiagram<Q> = Q extends { type: 'hotspot' } ? Q & HotspotDiagram : Q;

/** Question as sent to the browser: Markdown already rendered to HTML. */
export type ClientQuestion = WithDiagram<QuestionCore> & {
  promptHtml: string;
  explanationHtml: string;
};

export interface ExamPayload {
  exam: string;
  generatedAt: string;
  questions: ClientQuestion[];
}

/** Minimal exam info passed from the Astro page to the quiz island. */
export interface ExamInfo {
  id: string;
  /** Display name, e.g. "AZ-900" or "A+ Core 1". */
  code: string;
  title: string;
  /** Upper end of the score scale (shown as "/ 1000"). */
  scoreMax: number;
  domains: { id: string; title: string }[];
}

/** Exam info plus what Exam Mode needs: duration, passing score and domain weights. */
export interface ExamConfig extends ExamInfo {
  examMinutes: number;
  examQuestions: number;
  scoreMin: number;
  passingScore: number;
  domains: { id: string; title: string; weightMin: number; weightMax: number }[];
}

export type QuizMode = 'practice' | 'exam';
