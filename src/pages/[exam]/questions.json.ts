import { visibleExams } from '@/lib/exams';
import type { APIRoute, GetStaticPaths } from 'astro';
import { loadClientQuestions, type ExamPayload } from '@/lib/quiz-data';

export const getStaticPaths = (async () => {
  const exams = await visibleExams();
  return exams.map((exam) => ({ params: { exam: exam.id } }));
}) satisfies GetStaticPaths;

/** Static JSON file per exam: /<exam>/questions.json (excluded from search engines via robots.txt). */
export const GET: APIRoute = async ({ params }) => {
  const exam = params.exam as string;
  const payload: ExamPayload = {
    exam,
    generatedAt: new Date().toISOString(),
    questions: await loadClientQuestions(exam),
  };
  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
