import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { buildQuestionSchema, examSchema } from '@/lib/schema';

/**
 * Content collections (spec section 3). Schemas live in src/lib/schema.ts so that
 * scripts/validate-content.ts can run the same checks outside Astro.
 */
const exams = defineCollection({
  loader: file('src/content/exams.yaml'),
  schema: examSchema,
});

const questions = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/questions' }),
  schema: buildQuestionSchema(reference('exams')),
});

export const collections = { exams, questions };
