import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateContent } from '../../scripts/validate-content';

const EXAMS = `
- id: az-900
  title: Test exam
  vendor: Test
  trademarkNotice: TEST-1 is a trademark of Test.
  skillsOutlineDate: '2026-01-01'
  examMinutes: 45
  referenceHosts: [learn.microsoft.com]
  domains:
    - { id: concepts, title: Concepts, weightMin: 25, weightMax: 30 }
`;

const VALID = `
id: q-001
exam: az-900
domain: concepts
difficulty: easy
type: single
prompt: A valid question prompt?
options: [{ id: a, text: A }, { id: b, text: B }]
correct: a
explanation: This explanation is long enough.
references: [{ title: Docs, url: "https://learn.microsoft.com/x" }]
`;

let dir: string;
function setup(files: Record<string, string>) {
  dir = mkdtempSync(join(tmpdir(), 'content-'));
  for (const [path, body] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, body);
  }
  return dir;
}
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const fields = (issues: { file: string; field: string }[]) => issues.map((i) => `${i.file.split('/').pop()}:${i.field}`);

describe('validateContent', () => {
  it('accepts valid content and counts drafts', () => {
    const report = validateContent(
      setup({
        'exams.yaml': EXAMS,
        'questions/az-900/concepts/q1.yaml': VALID,
        'questions/az-900/concepts/q2.yaml': VALID.replace('q-001', 'q-002') + 'status: draft\n',
      }),
    );
    expect(report.errors).toEqual([]);
    expect(report).toMatchObject({ questionCount: 2, draftCount: 1 });
  });

  it('accepts an exam with no questions folder yet', () => {
    expect(validateContent(setup({ 'exams.yaml': EXAMS })).errors).toEqual([]);
  });

  it('reports a missing explanation with file and field', () => {
    const bad = VALID.replace(/explanation:.*\n/, '');
    const { errors } = validateContent(setup({ 'exams.yaml': EXAMS, 'questions/az-900/concepts/bad.yaml': bad }));
    expect(fields(errors)).toEqual(['bad.yaml:explanation']);
  });

  it('reports a wrong `correct` id with file and field', () => {
    const bad = VALID.replace('correct: a', 'correct: z');
    const { errors } = validateContent(setup({ 'exams.yaml': EXAMS, 'questions/az-900/concepts/bad.yaml': bad }));
    expect(fields(errors)).toEqual(['bad.yaml:correct']);
    expect(errors[0]!.message).toContain('"z"');
  });

  it('reports unknown exam, unknown domain, wrong folder and duplicate ids', () => {
    const { errors } = validateContent(
      setup({
        'exams.yaml': EXAMS,
        'questions/az-900/concepts/a.yaml': VALID,
        'questions/az-900/concepts/b.yaml': VALID, // duplicate id
        'questions/az-900/concepts/c.yaml': VALID.replace('q-001', 'q-003').replace('domain: concepts', 'domain: nope'),
        'questions/az-900/concepts/d.yaml': VALID.replace('q-001', 'q-004').replace('exam: az-900', 'exam: zz-999'),
        'questions/az-900/e.yaml': VALID.replace('q-001', 'q-005'), // not in a domain folder
      }),
    );
    expect(fields(errors)).toEqual([
      'b.yaml:id',
      'c.yaml:domain',
      'c.yaml:(location)',
      'd.yaml:exam',
      'd.yaml:(location)',
      'e.yaml:(location)',
    ]);
  });

  it('reports YAML syntax errors with a line number and rejects .yml', () => {
    const { errors } = validateContent(
      setup({
        'exams.yaml': EXAMS,
        'questions/az-900/concepts/broken.yaml': 'id: [unclosed\n',
        'questions/az-900/concepts/x.yml': VALID,
      }),
    );
    const got = fields(errors);
    expect(got).toHaveLength(2);
    expect(got[0]).toMatch(/^broken\.yaml:line \d+$/);
    expect(got[1]).toBe('x.yml:(file)');
  });

  it('validates exams.yaml itself', () => {
    expect(fields(validateContent(setup({ 'exams.yaml': 'id: not-a-list' })).errors)).toEqual(['exams.yaml:(root)']);
    const dup = EXAMS + EXAMS.replace(/^-/m, '-');
    expect(fields(validateContent(setup({ 'exams.yaml': dup })).errors)).toEqual(['exams.yaml:[1].id']);
    const badWeight = EXAMS.replace('weightMin: 25', 'weightMin: 50');
    expect(fields(validateContent(setup({ 'exams.yaml': badWeight })).errors)).toEqual(['exams.yaml:[0].domains[0].weightMin']);
    const scale = (min: number, max: number, pass: number) =>
      EXAMS.replace('examMinutes: 45', `examMinutes: 45\n  scoreMin: ${min}\n  scoreMax: ${max}\n  passingScore: ${pass}`);
    const badScale = scale(100, 900, 950);
    expect(fields(validateContent(setup({ 'exams.yaml': badScale })).errors)).toEqual(['exams.yaml:[0].passingScore']);
    const flipped = scale(900, 100, 500);
    expect(fields(validateContent(setup({ 'exams.yaml': flipped })).errors)).toEqual(['exams.yaml:[0].scoreMin', 'exams.yaml:[0].passingScore']);
  });

  it('checks that hotspot diagrams exist in public/ and have a viewBox', () => {
    const hot = (id: string, svg: string) => `
id: ${id}
exam: az-900
domain: concepts
difficulty: easy
type: hotspot
prompt: Select the right area please.
svg: ${svg}
zones:
  - { id: a, label: Area A, shape: rect, coords: [0, 0, 10, 10] }
  - { id: b, label: Area B, shape: circle, coords: [50, 50, 5] }
correct: [a]
explanation: This explanation is long enough.
references: [{ title: Docs, url: "https://learn.microsoft.com/x" }]
`;
    const root = setup({
      'content/exams.yaml': EXAMS,
      'content/questions/az-900/concepts/ok.yaml': hot('h-1', 'diagrams/ok.svg'),
      'content/questions/az-900/concepts/missing.yaml': hot('h-2', 'diagrams/missing.svg'),
      'content/questions/az-900/concepts/noviewbox.yaml': hot('h-3', '/diagrams/bad.svg'),
      'public/diagrams/ok.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"></svg>',
      'public/diagrams/bad.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    });
    const { errors } = validateContent(join(root, 'content'), join(root, 'public'));
    expect(fields(errors)).toEqual(['missing.yaml:svg', 'noviewbox.yaml:svg']);
  });

  it('warns (not errors) on references outside learn.microsoft.com', () => {
    const q = VALID.replace('https://learn.microsoft.com/x', 'https://example.com/x');
    const report = validateContent(setup({ 'exams.yaml': EXAMS, 'questions/az-900/concepts/q.yaml': q }));
    expect(report.errors).toEqual([]);
    expect(fields(report.warnings)).toEqual(['q.yaml:references[0].url']);
  });

  it('skips the reference-host check when the exam lists no hosts', () => {
    const q = VALID.replace('https://learn.microsoft.com/x', 'https://example.com/x');
    const exams = EXAMS.replace('  referenceHosts: [learn.microsoft.com]\n', '');
    expect(validateContent(setup({ 'exams.yaml': exams, 'questions/az-900/concepts/q.yaml': q })).warnings).toEqual([]);
  });

  it('warns when a fixed test does not follow the domain weights', () => {
    const exams = EXAMS.replace(
      '    - { id: concepts, title: Concepts, weightMin: 25, weightMax: 30 }',
      '    - { id: concepts, title: Concepts, weightMin: 50, weightMax: 50 }\n    - { id: other, title: Other, weightMin: 50, weightMax: 50 }',
    );
    const q = (id: string, domain: string, set: number) =>
      VALID.replace('q-001', id).replace('domain: concepts', `domain: ${domain}`) + `set: ${set}\n`;
    const report = validateContent(
      setup({
        'exams.yaml': exams,
        // set 1: 1 + 1 → matches 50/50
        'questions/az-900/concepts/a.yaml': q('a', 'concepts', 1),
        'questions/az-900/other/b.yaml': q('b', 'other', 1),
        // set 2: 2 + 0 → off by one in both domains
        'questions/az-900/concepts/c.yaml': q('c', 'concepts', 2),
        'questions/az-900/concepts/d.yaml': q('d', 'concepts', 2),
        // drafts do not count
        'questions/az-900/other/e.yaml': q('e', 'other', 2) + 'status: draft\n',
      }),
    );
    expect(report.errors).toEqual([]);
    expect(report.warnings.map((w) => `${w.field}:${w.message.split('"')[1]}`)).toEqual(['set 2:concepts', 'set 2:other']);
  });
});
