import { expect, type Page } from '@playwright/test';
import type { ClientQuestion, ExamPayload } from '../../src/lib/types';

export const EXAM = 'az-900';
export type Via = 'mouse' | 'keyboard' | 'touch';
export type QType = ClientQuestion['type'];

const TYPE_LABEL: Record<QType, string> = {
  single: 'Single choice',
  multiple: 'Multiple choice',
  categorize: 'Categorize',
  ordering: 'Ordering',
  matching: 'Matching',
  hotspot: 'Hotspot',
};

export async function loadQuestions(page: Page, exam = EXAM): Promise<Map<string, ClientQuestion>> {
  const res = await page.request.get(`${exam}/questions.json`);
  expect(res.ok()).toBeTruthy();
  const payload = (await res.json()) as ExamPayload;
  return new Map(payload.questions.map((q) => [q.id, q]));
}

/** Activate a control the way the given input method would. */
export async function press(page: Page, locator: ReturnType<Page['locator']>, via: Via) {
  if (via === 'mouse') await locator.click();
  else if (via === 'touch') await locator.tap();
  else {
    await locator.focus();
    await page.keyboard.press('Enter');
  }
}

/** Open practice with a clean slate, keep only `type` in the type filter and start. */
export async function startWithType(page: Page, type: QType, via: Via = 'mouse', query = '') {
  await page.goto(`${EXAM}/practice/${query}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const start = page.getByRole('button', { name: /^Start \(\d+ questions\)/ });
  await start.waitFor(); // questions.json loaded, filters rendered

  for (const [t, label] of Object.entries(TYPE_LABEL)) {
    const box = page.getByRole('checkbox', { name: new RegExp(`^${label} \\d+$`) });
    if ((await box.count()) === 0) continue; // type has no questions
    if ((await box.isChecked()) === (t === type)) continue;
    if (via === 'keyboard') {
      await box.focus();
      await page.keyboard.press('Space');
    } else if (via === 'touch') await box.tap();
    else await box.click();
    await expect(box).toBeChecked({ checked: t === type });
  }
  await press(page, start, via);
}

export async function currentQuestion(page: Page, questions: Map<string, ClientQuestion>) {
  const container = page.locator('[data-question-id]');
  await expect(container).toBeVisible();
  const id = await container.getAttribute('data-question-id');
  const q = questions.get(id!);
  expect(q, `question ${id} exists in questions.json`).toBeTruthy();
  return q!;
}

export async function checkAndExpectCorrect(page: Page, via: Via) {
  const check = page.getByRole('button', { name: 'Check answer' });
  await expect(check).toBeEnabled();
  await press(page, check, via);
  await expect(page.getByRole('status').filter({ hasText: /^Correct$/ })).toBeVisible();
}

/** Drag with a real pointer: press, move in steps (past the 5 px activation distance), release. */
export async function mouseDrag(page: Page, from: ReturnType<Page['locator']>, to: ReturnType<Page['locator']>) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error('drag source or target not visible');
  const tx = b.x + b.width / 2;
  const ty = b.y + Math.min(b.height / 2, 20);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 });
  // move in small steps across animation frames so collision detection can follow
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(a.x + ((tx - a.x) * i) / 20, a.y + ((ty - a.y) * i) / 20);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(100);
  await page.mouse.up();
}

/* ---------------------------------------------------------------- solvers */

export type Q<T extends ClientQuestion['type']> = Extract<ClientQuestion, { type: T }>;

/* ---------------------------------------------------------------- categorize */

async function solveCategorize(page: Page, q: Q<'categorize'>, via: Via) {
  const catIndex = Object.fromEntries(q.categories.map((c, i) => [c.id, i]));
  for (const item of q.items) {
    const select = page.getByLabel(`Move "${item.text}" to`);
    if (via === 'keyboard') {
      // Closed <select>: Home = first option ("not sorted"), ArrowDown steps through categories.
      await select.focus();
      await page.keyboard.press('Home');
      for (let i = 0; i <= catIndex[item.category]!; i++) await page.keyboard.press('ArrowDown');
      await expect(select).toHaveValue(item.category);
    } else {
      await select.selectOption(item.category); // mouse / touch pick from the native menu
    }
  }
}

/* ------------------------------------------------------------------ ordering */

async function solveOrdering(page: Page, q: Q<'ordering'>, via: Via) {
  const rows = page.locator('[data-step]');
  await expect(rows).toHaveCount(q.steps.length); // component is lazy-loaded
  for (let target = 0; target < q.steps.length; target++) {
    const step = q.steps[target]!;
    const order = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-step')));
    let pos = order.indexOf(step.id);
    if (pos === target) continue;
    const up = page.getByRole('button', { name: `Move "${step.text}" up` });
    if (via === 'keyboard') {
      await up.focus();
      while (pos-- > target) await page.keyboard.press('Enter'); // focus must stay on the same button
    } else {
      while (pos-- > target) await press(page, up, via);
    }
  }
  await expect(rows).toHaveText(q.steps.map((s) => new RegExp(escape(s.text))));
}

/* ------------------------------------------------------------------ matching */

async function solveMatching(page: Page, q: Q<'matching'>, via: Via) {
  for (const [l, r] of q.pairs) {
    await press(page, page.locator(`[data-left="${l}"]`), via);
    await press(page, page.locator(`[data-right="${r}"]`), via);
  }
  await expect(page.locator('[data-pair]')).toHaveCount(q.pairs.length);
}

/* ------------------------------------------------------------------- hotspot */

async function solveHotspot(page: Page, q: Q<'hotspot'>, via: Via) {
  for (const id of q.correct) {
    const zone = page.locator(`[data-zone="${id}"]`);
    if (via === 'keyboard') {
      await zone.focus();
      await page.keyboard.press('Space');
    } else {
      await press(page, zone, via);
    }
    await expect(zone).toHaveAttribute('aria-pressed', 'true');
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function solveChoice(page: Page, q: Q<'single'> | Q<'multiple'>, via: Via) {
  const ids = q.type === 'single' ? [q.correct] : q.correct;
  for (const o of q.options.filter((x) => ids.includes(x.id))) {
    const input = page.getByLabel(o.text, { exact: true });
    if (via === 'keyboard') {
      await input.focus();
      await page.keyboard.press('Space');
    } else if (via === 'touch') await input.tap();
    else await input.click();
  }
}

/** Answer any question correctly, using only the given input method. */
export const solvers = {
  single: solveChoice,
  multiple: solveChoice,
  categorize: solveCategorize,
  ordering: solveOrdering,
  matching: solveMatching,
  hotspot: solveHotspot,
} as const;


export async function solveQuestion(page: Page, q: ClientQuestion, via: Via) {
  await (solvers[q.type] as (p: Page, q: ClientQuestion, v: Via) => Promise<void>)(page, q, via);
}
