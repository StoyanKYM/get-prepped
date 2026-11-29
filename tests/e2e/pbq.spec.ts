/**
 * PBQ smoke tests (spec: every question type solvable with mouse, keyboard only, and touch).
 * Desktop project: mouse + keyboard. Mobile project (Pixel 7, touch): taps + no-drag alternatives.
 * Correct answers are read from questions.json, so the tests don't depend on specific content.
 */
import { expect, test } from '@playwright/test';
import {
  checkAndExpectCorrect,
  currentQuestion,
  loadQuestions,
  mouseDrag,
  solvers,
  startWithType,
  type Q,
  type Via,
} from './helpers';

const isMobile = () => test.info().project.name === 'mobile';
const methods = (): Via[] => (isMobile() ? ['touch'] : ['mouse', 'keyboard']);

for (const type of ['categorize', 'ordering', 'matching', 'hotspot'] as const) {
  test.describe(type, () => {
    test('solvable with every input method', async ({ page }) => {
      const questions = await loadQuestions(page);
      for (const via of methods()) {
        await startWithType(page, type, via);
        const q = await currentQuestion(page, questions);
        expect(q.type).toBe(type);
        await solvers[type](page, q as never, via);
        await checkAndExpectCorrect(page, via);
      }
    });
  });
}

/* ---------------------------------------------------------- real drag tests */

test.describe('drag and drop with a mouse', () => {
  test.skip(() => isMobile(), 'pointer drag runs on desktop');
  // Source and target must both be on screen: the mouse cannot move outside the viewport.
  test.use({ viewport: { width: 1280, height: 1400 } });

  test('categorize: dragging an item into a category column', async ({ page }) => {
    const questions = await loadQuestions(page);
    await startWithType(page, 'categorize', 'mouse');
    const q = (await currentQuestion(page, questions)) as Q<'categorize'>;
    const item = q.items[0]!;
    await mouseDrag(
      page,
      page.getByRole('button', { name: `Drag ${item.text}` }),
      page.locator(`[data-zone="${item.category}"]`),
    );
    await expect(page.getByLabel(`Move "${item.text}" to`)).toHaveValue(item.category);
    // ignore dnd-kit's temporary placeholder clone while the drop animation runs
    await expect(page.locator(`[data-zone="${item.category}"] [data-item="${item.id}"]:not([data-dnd-placeholder])`)).toHaveCount(1);
  });

  test('ordering: dragging a row to another position', async ({ page }) => {
    const questions = await loadQuestions(page);
    await startWithType(page, 'ordering', 'mouse');
    const q = (await currentQuestion(page, questions)) as Q<'ordering'>;
    const rows = page.locator('[data-step]');
    await expect(rows).toHaveCount(q.steps.length);
    const before = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-step')));
    const last = before.at(-1)!;
    await mouseDrag(page, rows.last().getByRole('button', { name: /^Drag / }), rows.first());
    await expect
      .poll(() => rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-step'))))
      .toEqual([last, ...before.slice(0, -1)]);
  });
});

test('hotspot ?debug=1 outlines the zones', async ({ page }) => {
  await startWithType(page, 'hotspot', 'mouse', '?debug=1');
  await expect(page.getByText(/Debug: zones are outlined/)).toBeVisible();
  await expect(page.locator('.hotspot-debug').first()).toBeVisible();
});

/* Content QA: every question (drafts included in dev) can be answered fully correctly. */
for (const exam of ['az-900', 'a-plus-core-1', 'a-plus-core-2']) test(`every ${exam} question can be answered correctly`, async ({ page }) => {
  test.skip(isMobile(), 'runs once, on desktop');
  test.setTimeout(300_000);
  const questions = await loadQuestions(page, exam);
  await page.goto(`${exam}/practice/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: /^Start \(\d+ questions\)/ }).click();

  for (let i = 0; i < questions.size; i++) {
    const q = await currentQuestion(page, questions);
    await solvers[q.type](page, q as never, 'mouse');
    await checkAndExpectCorrect(page, 'mouse');
    await page.getByRole('button', { name: /Next question|See results/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
  await expect(page.getByText(`${questions.size} of ${questions.size} fully correct`)).toBeVisible();
});
