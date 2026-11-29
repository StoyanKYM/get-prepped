/**
 * Content validation for CI (spec section 3, "additional checks").
 *
 *   npm run validate
 *
 * Errors (exit code 1):
 *  - YAML syntax errors, schema violations (same Zod schema Astro uses)
 *  - `exam` not in exams.yaml, `domain` not in that exam's domains
 *  - duplicate question ids across all files
 *  - file not under questions/<exam>/<domain>/
 *  - hotspot diagram missing from public/ or without a viewBox
 * Warnings (exit code 0):
 *  - references outside the exam's `referenceHosts`
 *  - a fixed test (`set`) whose domain split differs from the weights
 *
 * Every message names the file and the field.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse, YAMLParseError } from 'yaml';
import { domainQuota } from '../src/lib/exam.ts';
import { examSchema, questionSchema, type Exam } from '../src/lib/schema.ts';

export interface Issue {
  file: string;
  field: string;
  message: string;
}

export interface ValidationReport {
  errors: Issue[];
  warnings: Issue[];
  questionCount: number;
  draftCount: number;
}

const fieldPath = (path: readonly PropertyKey[]) =>
  path.length ? path.map((p) => (typeof p === 'number' ? `[${p}]` : String(p))).join('.').replace(/\.\[/g, '[') : '(root)';

function readYaml(file: string, errors: Issue[], label: string): unknown {
  try {
    return parse(readFileSync(file, 'utf8'));
  } catch (err) {
    const where = err instanceof YAMLParseError && err.linePos ? `line ${err.linePos[0].line}` : '(file)';
    errors.push({ file: label, field: where, message: `YAML syntax error: ${(err as Error).message.split('\n')[0]}` });
    return undefined;
  }
}

export function validateContent(contentDir: string, publicDir = join(contentDir, '..', '..', 'public')): ValidationReport {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const rel = (f: string) => relative(process.cwd(), f).split(sep).join('/');

  /* exams.yaml */
  const examsFile = join(contentDir, 'exams.yaml');
  const exams = new Map<string, Exam>();
  const rawExams = readYaml(examsFile, errors, rel(examsFile));
  if (rawExams !== undefined) {
    if (!Array.isArray(rawExams)) {
      errors.push({ file: rel(examsFile), field: '(root)', message: 'Expected a list of exams' });
    } else {
      rawExams.forEach((raw, i) => {
        const res = examSchema.safeParse(raw);
        if (!res.success) {
          for (const iss of res.error.issues) {
            errors.push({ file: rel(examsFile), field: `[${i}].${fieldPath(iss.path)}`, message: iss.message });
          }
        } else if (exams.has(res.data.id)) {
          errors.push({ file: rel(examsFile), field: `[${i}].id`, message: `Duplicate exam id "${res.data.id}"` });
        } else {
          exams.set(res.data.id, res.data);
        }
      });
    }
  }

  /* questions */
  const questionsDir = join(contentDir, 'questions');
  let files: string[] = [];
  try {
    files = readdirSync(questionsDir, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
      .map((f) => join(questionsDir, f))
      .sort();
  } catch {
    // no questions folder yet: valid, just empty
  }

  const seenIds = new Map<string, string>();
  /** "<exam>#<set>" → domains of its published questions (fixed tests). */
  const sets = new Map<string, string[]>();
  let questionCount = 0;
  let draftCount = 0;

  for (const file of files) {
    const label = rel(file);
    if (file.endsWith('.yml')) {
      errors.push({ file: label, field: '(file)', message: 'Use the .yaml extension (the content loader ignores .yml)' });
      continue;
    }
    const raw = readYaml(file, errors, label);
    if (raw === undefined) continue;

    const res = questionSchema.safeParse(raw);
    if (!res.success) {
      for (const iss of res.error.issues) errors.push({ file: label, field: fieldPath(iss.path), message: iss.message });
      continue;
    }
    const q = res.data;
    questionCount++;
    if (q.status === 'draft') draftCount++;

    const prev = seenIds.get(q.id);
    if (prev) errors.push({ file: label, field: 'id', message: `Duplicate question id "${q.id}" (also in ${prev})` });
    else seenIds.set(q.id, label);

    const exam = exams.get(q.exam);
    if (!exam) {
      errors.push({ file: label, field: 'exam', message: `Unknown exam "${q.exam}" (not in exams.yaml)` });
    } else if (!exam.domains.some((d) => d.id === q.domain)) {
      errors.push({
        file: label,
        field: 'domain',
        message: `Unknown domain "${q.domain}" for ${q.exam}. Allowed: ${exam.domains.map((d) => d.id).join(', ')}`,
      });
    }

    const parts = relative(questionsDir, file).split(sep);
    if (parts.length !== 3 || parts[0] !== q.exam || parts[1] !== q.domain) {
      errors.push({
        file: label,
        field: '(location)',
        message: `File must be in questions/${q.exam}/${q.domain}/`,
      });
    }

    if (q.type === 'hotspot') {
      const svgPath = q.svg.replace(/^\//, '');
      const svgFile = join(publicDir, svgPath);
      if (!existsSync(svgFile)) {
        errors.push({ file: label, field: 'svg', message: `Diagram not found: public/${svgPath}` });
      } else if (!/<svg[^>]*\sviewBox\s*=/.test(readFileSync(svgFile, 'utf8'))) {
        errors.push({ file: label, field: 'svg', message: 'The diagram <svg> element needs a viewBox attribute' });
      }
    }

    const hosts = exam?.referenceHosts ?? [];
    q.references.forEach((r, i) => {
      const host = new URL(r.url).hostname;
      if (hosts.length && !hosts.includes(host)) {
        warnings.push({ file: label, field: `references[${i}].url`, message: `Not a ${hosts.join(' / ')} link: ${r.url}` });
      }
    });

    if (q.set !== undefined && q.status === 'published') {
      const key = `${q.exam}#${q.set}`;
      sets.set(key, [...(sets.get(key) ?? []), q.domain]);
    }
  }

  // A fixed test should follow the domain weights, like a random draw would.
  for (const [key, domains] of sets) {
    const [examId, n] = key.split('#') as [string, string];
    const exam = exams.get(examId);
    if (!exam) continue;
    const quota = domainQuota(exam.domains, domains.length);
    for (const d of exam.domains) {
      const have = domains.filter((x) => x === d.id).length;
      if (have !== quota[d.id]) {
        warnings.push({
          file: `questions/${examId}`,
          field: `set ${n}`,
          message: `Domain "${d.id}" has ${have} question(s); the weights suggest ${quota[d.id]} for a ${domains.length}-question test`,
        });
      }
    }
  }

  return { errors, warnings, questionCount, draftCount };
}

/* CLI entry point */
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = resolve(process.argv[2] ?? 'src/content');
  const { errors, warnings, questionCount, draftCount } = validateContent(dir);
  const fmt = (i: Issue) => `  ${i.file} › ${i.field}: ${i.message}`;

  if (warnings.length) console.warn(`⚠ ${warnings.length} warning(s):\n${warnings.map(fmt).join('\n')}\n`);
  if (errors.length) {
    console.error(`✕ ${errors.length} error(s):\n${errors.map(fmt).join('\n')}`);
    process.exit(1);
  }
  console.log(`✓ Content valid: ${questionCount} question(s), ${draftCount} draft(s).`);
}
