/**
 * Build-time helpers that turn content-collection entries into the JSON the quiz island loads.
 * Questions are served as a separate JSON file (not rendered into page HTML), so correct
 * answers are not part of the indexed page text.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getCollection } from 'astro:content';
import { marked } from 'marked';
import type { ClientQuestion, HotspotDiagram } from './types';

export type { ClientQuestion, ExamPayload } from './types';

/** Content is written only by the site author, so the rendered HTML is trusted. */
const md = (text: string) => marked.parse(text, { async: false, gfm: true });

/**
 * Read a diagram from public/ so hotspot zones can be drawn over an inline SVG.
 * Zone coordinates are % of the viewBox width/height.
 */
export async function loadDiagram(svgPath: string): Promise<HotspotDiagram> {
  const file = join(process.cwd(), 'public', svgPath.replace(/^\//, ''));
  const raw = await readFile(file, 'utf8');
  const svgMarkup = raw.replace(/<\?xml[^>]*\?>\s*/, '').replace(/<!--[\s\S]*?-->\s*/g, '').trim();
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/.exec(svgMarkup);
  if (!vb) throw new Error(`${svgPath}: the <svg> element needs a viewBox attribute`);
  return { svgMarkup, viewBox: [Number(vb[1]), Number(vb[2])] };
}

/**
 * Drafts are included in `astro dev` (so the author can review them) and excluded
 * from production builds (spec: "status: draft is not shown in production").
 */
export async function loadClientQuestions(examId: string, includeDrafts = import.meta.env.DEV): Promise<ClientQuestion[]> {
  const entries = await getCollection(
    'questions',
    ({ data }) => data.exam.id === examId && (includeDrafts || data.status === 'published'),
  );

  const questions = await Promise.all(
    entries.map(async ({ data }) => {
      const { prompt, explanation, exam, ...rest } = data;
      const diagram = rest.type === 'hotspot' ? await loadDiagram(rest.svg) : {};
      return {
        ...rest,
        ...diagram,
        exam: exam.id,
        promptHtml: md(prompt),
        explanationHtml: md(explanation),
      } as ClientQuestion;
    }),
  );
  return questions.sort((a, b) => a.id.localeCompare(b.id));
}
