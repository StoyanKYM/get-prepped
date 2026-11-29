/**
 * Content schemas (spec section 3), shared by:
 *  - src/content.config.ts        (Astro content collections, build-time)
 *  - scripts/validate-content.ts  (CI, cross-file checks)
 *
 * Only `astro/zod` is imported here (no `astro:content`), so this file also runs in plain Node/tsx.
 */
import { z } from 'astro/zod';

const slugId = z.string().regex(/^[a-z0-9-]+$/, 'Use lowercase letters, digits and dashes only');

/* ------------------------------------------------------------------ exams */

export const examSchema = z
  .object({
    id: slugId,
    /** Short name shown in the header, breadcrumbs and titles. Default: the id in upper case. */
    code: z.string().min(2).optional(),
    title: z.string(),
    vendor: z.string(),
    /** Trademark sentence shown in the footer, e.g. "Azure and AZ-900 are trademarks of Microsoft Corporation." */
    trademarkNotice: z.string().min(10),
    skillsOutlineDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
    /** Score scale of the vendor (Microsoft 0–1000, CompTIA 100–900). The estimate maps onto it linearly. */
    scoreMin: z.number().int().min(0).default(0),
    scoreMax: z.number().int().positive().default(1000),
    passingScore: z.number().int().min(1).default(700),
    /** Allowed hosts for question references; others give a validator warning. Empty = no check. */
    referenceHosts: z.array(z.string()).default([]),
    examMinutes: z.number().int().positive(),
    /** Default number of questions in a mock exam. */
    examQuestions: z.number().int().positive().default(40),
    domains: z
      .array(
        z.object({
          id: slugId,
          title: z.string(),
          weightMin: z.number().min(0).max(100),
          weightMax: z.number().min(0).max(100),
        }),
      )
      .min(1),
  })
  .superRefine((exam, ctx) => {
    if (exam.scoreMin >= exam.scoreMax) {
      ctx.addIssue({ code: 'custom', path: ['scoreMin'], message: 'scoreMin must be lower than scoreMax' });
    }
    if (exam.passingScore <= exam.scoreMin || exam.passingScore > exam.scoreMax) {
      ctx.addIssue({ code: 'custom', path: ['passingScore'], message: `passingScore must be within ${exam.scoreMin}–${exam.scoreMax}` });
    }
    const seen = new Set<string>();
    exam.domains.forEach((d, i) => {
      if (seen.has(d.id)) {
        ctx.addIssue({ code: 'custom', path: ['domains', i, 'id'], message: `Duplicate domain id "${d.id}"` });
      }
      seen.add(d.id);
      if (d.weightMin > d.weightMax) {
        ctx.addIssue({ code: 'custom', path: ['domains', i, 'weightMin'], message: 'weightMin is greater than weightMax' });
      }
    });
  });

export type Exam = z.infer<typeof examSchema>;

/* -------------------------------------------------------------- questions */

const option = z.object({ id: slugId, text: z.string().min(1) });

/** The six question shapes (discriminated by `type`), parameterised by the `exam` field. */
function questionMembers<E extends z.ZodType>(examField: E) {
  const base = z.object({
    id: slugId,
    exam: examField,
    domain: z.string(),
    objective: z.string().optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    prompt: z.string().min(10), // Markdown
    explanation: z.string().min(20), // Markdown, required
    references: z.array(z.object({ title: z.string(), url: z.url() })).min(1),
    image: z.object({ src: z.string(), alt: z.string().min(5) }).optional(),
    tags: z.array(z.string()).default([]),
    /** Fixed mock exam this question belongs to (Test 1, Test 2, …). Optional. */
    set: z.number().int().min(1).max(20).optional(),
    status: z.enum(['draft', 'published']).default('published'),
  });

  return [
      base.extend({
        type: z.literal('single'),
        options: z.array(option).min(2),
        correct: z.string(),
      }),
      base.extend({
        type: z.literal('multiple'),
        options: z.array(option).min(3),
        correct: z.array(z.string()).min(2),
        selectCount: z.number().int().positive().optional(),
      }),
      base.extend({
        type: z.literal('categorize'),
        categories: z.array(option).min(2),
        items: z.array(option.extend({ category: z.string() })).min(2),
      }),
      base.extend({
        type: z.literal('matching'),
        left: z.array(option).min(2),
        right: z.array(option).min(2),
        pairs: z.array(z.tuple([z.string(), z.string()])).min(1),
      }),
      base.extend({
        type: z.literal('ordering'),
        steps: z.array(option).min(3), // file order = correct order
      }),
      base.extend({
        type: z.literal('hotspot'),
        svg: z.string().regex(/^\/?diagrams\/.+\.svg$/, 'Path under public/, e.g. diagrams/az-900/regions.svg'),
        zones: z
          .array(
            z.object({
              id: slugId,
              label: z.string().min(1), // read by screen readers
              shape: z.enum(['rect', 'circle', 'polygon']),
              coords: z.array(z.number().min(0).max(100)), // % of diagram width/height
            }),
          )
          .min(2),
        correct: z.array(z.string()).min(1),
      }),
    ] as const;
}

/** Concrete (non-generic) shape used to type the cross-field checks below. */
const refinable = z.discriminatedUnion('type', questionMembers(z.string()));
type Refinable = z.output<typeof refinable>;

interface IssueSink {
  addIssue: (issue: { code: 'custom'; path: (string | number)[]; message: string }) => void;
}

/** Checks Zod cannot express per field: ids referenced by correct/pairs/items exist, etc. */
function refineQuestion(q: Refinable, ctx: IssueSink): void {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: 'custom', path, message });

      const uniqueIds = (list: { id: string }[], field: string) => {
        const seen = new Set<string>();
        list.forEach((o, i) => {
          if (seen.has(o.id)) issue([field, i, 'id'], `Duplicate id "${o.id}" in ${field}`);
          seen.add(o.id);
        });
        return seen;
      };

      switch (q.type) {
        case 'single': {
          const ids = uniqueIds(q.options, 'options');
          if (!ids.has(q.correct)) issue(['correct'], `"${q.correct}" is not an option id`);
          break;
        }
        case 'multiple': {
          const ids = uniqueIds(q.options, 'options');
          q.correct.forEach((c, i) => {
            if (!ids.has(c)) issue(['correct', i], `"${c}" is not an option id`);
          });
          if (new Set(q.correct).size !== q.correct.length) issue(['correct'], 'Duplicate ids in correct');
          if (q.correct.length >= q.options.length) issue(['correct'], 'At least one option must be wrong');
          if (q.selectCount !== undefined && q.selectCount !== q.correct.length) {
            issue(['selectCount'], `selectCount (${q.selectCount}) must equal the number of correct answers (${q.correct.length})`);
          }
          break;
        }
        case 'categorize': {
          const cats = uniqueIds(q.categories, 'categories');
          uniqueIds(q.items, 'items');
          q.items.forEach((it, i) => {
            if (!cats.has(it.category)) issue(['items', i, 'category'], `"${it.category}" is not a category id`);
          });
          q.categories.forEach((c, i) => {
            if (!q.items.some((it) => it.category === c.id)) issue(['categories', i], `Category "${c.id}" has no items`);
          });
          break;
        }
        case 'matching': {
          const left = uniqueIds(q.left, 'left');
          const right = uniqueIds(q.right, 'right');
          const usedLeft = new Set<string>();
          const usedRight = new Set<string>();
          q.pairs.forEach(([l, r], i) => {
            if (!left.has(l)) issue(['pairs', i, 0], `"${l}" is not a left id`);
            if (!right.has(r)) issue(['pairs', i, 1], `"${r}" is not a right id`);
            if (usedLeft.has(l)) issue(['pairs', i, 0], `"${l}" is paired more than once`);
            if (usedRight.has(r)) issue(['pairs', i, 1], `"${r}" is paired more than once`);
            usedLeft.add(l);
            usedRight.add(r);
          });
          q.left.forEach((l, i) => {
            if (!usedLeft.has(l.id)) issue(['left', i], `"${l.id}" has no pair`);
          });
          break;
        }
        case 'ordering':
          uniqueIds(q.steps, 'steps');
          break;
        case 'hotspot': {
          const zones = uniqueIds(q.zones, 'zones');
          q.correct.forEach((c, i) => {
            if (!zones.has(c)) issue(['correct', i], `"${c}" is not a zone id`);
          });
          q.zones.forEach((zone, i) => {
            const n = zone.coords.length;
            const ok =
              (zone.shape === 'rect' && n === 4) ||
              (zone.shape === 'circle' && n === 3) ||
              (zone.shape === 'polygon' && n >= 6 && n % 2 === 0);
            if (!ok) issue(['zones', i, 'coords'], `${zone.shape} needs ${zone.shape === 'rect' ? '4 (x y w h)' : zone.shape === 'circle' ? '3 (cx cy r)' : 'an even number ≥ 6 of'} coords`);
          });
          break;
        }
      }
}

/**
 * Build the question schema. `examField` differs per caller:
 * Astro passes `reference('exams')`; the validator and the client types use `z.string()`.
 */
export function buildQuestionSchema<E extends z.ZodType>(examField: E) {
  return z
    .discriminatedUnion('type', questionMembers(examField))
    .superRefine((q, ctx) => refineQuestion(q as unknown as Refinable, ctx));
}

/** Question schema with a plain string `exam` (validator + client types). */
export const questionSchema = buildQuestionSchema(z.string());
export type Question = z.infer<typeof questionSchema>;
export type QuestionType = Question['type'];
export type Difficulty = Question['difficulty'];
