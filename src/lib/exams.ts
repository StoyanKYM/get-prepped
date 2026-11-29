import { getCollection } from 'astro:content';

/**
 * Exams the site shows: those with at least one question in this build (published ones in
 * production, drafts too in dev). An exam whose questions are all drafts stays hidden in
 * production: no pages, no header link, no footer notice. Build-time only (astro:content).
 */
export async function visibleExams() {
  const [exams, questions] = await Promise.all([
    getCollection('exams'),
    getCollection('questions', ({ data }) => import.meta.env.DEV || data.status === 'published'),
  ]);
  const withQuestions = new Set(questions.map((q) => q.data.exam.id));
  return exams.filter((e) => withQuestions.has(e.id));
}
