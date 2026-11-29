/**
 * Exam Mode: distribution, flag for review, submit, auto-submit on timeout, resume after reload,
 * results by domain, and the Review page.
 */
import { expect, test, type Page } from '@playwright/test';
import { EXAM, currentQuestion, loadQuestions, solveQuestion } from './helpers';

async function openExam(page: Page) {
  await page.goto(`${EXAM}/exam/`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // generous: the first request after a cold dev-server start renders questions.json
  await expect(page.getByRole('button', { name: 'Start exam' })).toBeVisible({ timeout: 20_000 });
}

async function startExam(page: Page, count: number) {
  await page.getByLabel('Number of questions').selectOption(String(count));
  await page.getByRole('button', { name: 'Start exam' }).click();
  await expect(page.getByTestId('timer')).toBeVisible();
  await openMap(page);
}

/** The question map starts collapsed on phones. */
async function openMap(page: Page) {
  const map = page.locator('details[data-navigator]');
  if (!(await map.evaluate((d: HTMLDetailsElement) => d.open))) await map.locator('summary').click();
}

const navItems = (page: Page) => page.getByRole('navigation', { name: 'Questions' }).getByRole('button');

test.describe('exam mode', () => {
  test('setup shows a per-domain split that adds up to the chosen length', async ({ page }) => {
    await openExam(page);
    for (const n of [10, 20]) {
      await page.getByLabel('Number of questions').selectOption(String(n));
      const counts = await page.locator('[data-domain-count] .font-mono').allTextContents();
      expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(n);
    }
    await expect(page.getByText('45 minutes')).toBeVisible();
  });

  test('a full exam is 40 questions split 11 / 16 / 13 by domain', async ({ page }) => {
    await openExam(page);
    await expect(page.getByLabel('Number of questions')).toHaveValue('40');
    const counts = await page.locator('[data-domain-count] .font-mono').allTextContents();
    expect(counts.map(Number)).toEqual([11, 16, 13]);
    await expect(page.getByText(/Not enough questions in this domain/)).toHaveCount(0);
    await startExam(page, 40);
    await expect(navItems(page)).toHaveCount(40);
  });

  test('flag for review, navigator state and the submit confirmation', async ({ page }) => {
    await openExam(page);
    await startExam(page, 10);
    await expect(navItems(page)).toHaveCount(10);
    await expect(page.getByText('Question 1 of 10').first()).toBeVisible();

    await page.getByRole('button', { name: 'Flag for review' }).click();
    await expect(page.getByRole('button', { name: 'Flagged', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(navItems(page).first()).toHaveAccessibleName(/flagged/);

    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Question 2 of 10').first()).toBeVisible();
    await navItems(page).nth(9).click();
    await expect(page.getByText('Question 10 of 10').first()).toBeVisible();

    await page.getByRole('button', { name: 'Submit exam' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Submit the exam?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('10 unanswered');
    await expect(dialog).toContainText('1 flagged for review');
    await dialog.getByRole('button', { name: 'Keep working' }).click();
    await expect(dialog).toBeHidden();
  });

  test('answering everything correctly scores 1000 with results by domain and explanations', async ({ page }) => {
    test.slow();
    const questions = await loadQuestions(page);
    await openExam(page);
    await startExam(page, 10);

    for (let i = 0; i < 10; i++) {
      const q = await currentQuestion(page, questions);
      await solveQuestion(page, q, 'mouse');
      await expect(navItems(page).nth(i)).toHaveAccessibleName(/answered/);
      if (i < 9) await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Submit exam' }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit now' }).click();

    await expect(page.getByRole('heading', { name: 'Exam results' })).toBeFocused();
    await expect(page.getByTestId('scaled-score')).toContainText('1000');
    await expect(page.getByText('Above the passing score')).toBeVisible();
    await expect(page.getByText('Results by domain')).toBeVisible();

    const first = page.locator('[data-review]').first();
    await first.getByRole('button', { name: 'Show answer and explanation' }).click();
    await expect(first.getByRole('heading', { name: 'Explanation' })).toBeVisible();

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('certquiz:v1') ?? 'null'));
    expect(saved.attempts.at(-1)).toMatchObject({ mode: 'exam', scaled: 1000 });
    expect(await page.evaluate(() => localStorage.getItem('certquiz:v1:active-exam'))).toBeNull();
  });

  test('the exam is submitted automatically when time runs out', async ({ page }) => {
    await page.clock.install();
    await openExam(page);
    await startExam(page, 10);
    await expect(page.getByTestId('timer')).toHaveText('45:00');

    await page.clock.fastForward('40:30');
    await expect(page.getByTestId('timer')).toHaveText('4:30');

    await page.clock.fastForward('05:00');
    await expect(page.getByText('Time is up. Your exam was submitted automatically.')).toBeVisible();
    await expect(page.getByTestId('scaled-score')).toContainText('0');
    await expect(page.locator('[data-review]').first()).toContainText('Not answered');
  });

  test('an exam in progress survives a reload and can be resumed', async ({ page }) => {
    const questions = await loadQuestions(page);
    await openExam(page);
    await startExam(page, 10);
    const q = await currentQuestion(page, questions);
    await solveQuestion(page, q, 'mouse');
    await page.getByRole('button', { name: 'Flag for review' }).click();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'You have an exam in progress' })).toBeVisible();
    await expect(page.getByText(/1 of 10 answered/)).toBeVisible();
    await page.getByRole('button', { name: 'Resume exam' }).click();
    await openMap(page);

    await expect(page.locator(`[data-question-id="${q.id}"]`)).toBeVisible();
    await expect(navItems(page).first()).toHaveAccessibleName(/answered, flagged/);
  });

  test('wrong answers appear on the Review page', async ({ page }) => {
    await openExam(page);
    await startExam(page, 10);
    await page.getByRole('button', { name: 'Submit exam' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit now' }).click();
    await expect(page.getByTestId('scaled-score')).toBeVisible();

    await page.goto(`${EXAM}/review/`);
    await expect(page.getByRole('heading', { name: /Questions to review \(10\)/ })).toBeVisible();
    await expect(page.locator('[data-review]')).toHaveCount(10);
    await expect(page.getByRole('cell', { name: 'Exam' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Practice these (10)' })).toHaveAttribute('href', /practice\/\?wrong=1$/);
  });
});

test.describe('exam mode edge cases', () => {
  test('a saved exam whose questions no longer exist is dropped, not resumed', async ({ page }) => {
    await page.goto(`${EXAM}/exam/`);
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem(
        'certquiz:v1:active-exam',
        JSON.stringify({
          exam: 'az-900', seed: 1, questionIds: ['deleted-1', 'deleted-2'], answers: {}, flagged: [],
          index: 1, startedAt: Date.now(), durationMs: 45 * 60_000, scoring: 'all-or-nothing',
        }),
      );
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Start exam' })).toBeVisible();
    await expect(page.getByText('You have an exam in progress')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('certquiz:v1:active-exam'))).toBeNull();
  });

  test('unanswered questions score 0 even with partial credit (ordering starts shuffled)', async ({ page }) => {
    await openExam(page);
    await page.getByLabel('Partial credit').check();
    await startExam(page, 40);
    await page.getByRole('button', { name: 'Submit exam' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit now' }).click();
    await expect(page.getByTestId('scaled-score')).toHaveText(/^0\s*\/\s*1000$/);
  });

  for (const { exam, name, split, pass } of [
    { exam: 'a-plus-core-1', name: 'A+ Core 1', split: [6, 10, 11, 5, 13], pass: 675 },
    { exam: 'a-plus-core-2', name: 'A+ Core 2', split: [13, 13, 10, 9], pass: 700 },
  ])
  test(`${name}: two fixed 45-question tests on a 100–900 scale`, async ({ page }) => {
    test.slow();
    const questions = await loadQuestions(page, exam);
    await page.goto(`${exam}/exam/`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Test 1 / Test 2 / random; a fixed test locks the length and follows the domain weights.
    await expect(page.getByLabel(/Test 1 · 45 questions/)).toBeVisible();
    await expect(page.getByLabel(/Test 2 · 45 questions/)).toBeVisible();
    await page.getByLabel(/Test 1 · 45 questions/).check();
    await expect(page.getByLabel('Number of questions')).toBeDisabled();
    const counts = await page.locator('[data-domain-count] .font-mono').allTextContents();
    expect(counts.map(Number)).toEqual(split);
    await expect(page.getByText('45 minutes')).toBeVisible();

    await page.getByRole('button', { name: 'Start exam' }).click();
    await openMap(page);
    await expect(navItems(page)).toHaveCount(45);
    const ids = new Set<string>();
    for (let i = 0; i < 45; i++) {
      const q = await currentQuestion(page, questions);
      expect(q.set, `${q.id} belongs to test 1`).toBe(1);
      ids.add(q.id);
      if (i < 3) await solveQuestion(page, q, 'mouse');
      if (i < 44) await page.getByRole('button', { name: 'Next', exact: true }).click();
    }
    expect(ids.size).toBe(45);
    await page.getByRole('button', { name: 'Submit exam' }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit now' }).click();

    // 3 of 45 correct → 100 + 3/45 × 800 = 153 on the 100–900 scale.
    await expect(page.getByRole('heading', { name: /Exam results · Test 1/ })).toBeVisible();
    await expect(page.getByTestId('scaled-score')).toHaveText('153 / 900');
    await expect(page.getByText(`Passing score: ${pass}`)).toBeVisible();
    // Review list: green border = correct, red = wrong, grey = not answered.
    await expect(page.locator('[data-review-state="correct"]')).toHaveCount(3);
    await expect(page.locator('[data-review-state="unanswered"]')).toHaveCount(42);
    await expect(page.locator('[data-review-state="correct"]').first()).toHaveClass(/border-correct/);
    await expect(page.locator('[data-review-state="unanswered"]').first()).toHaveClass(/border-muted/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('certquiz:v1') ?? 'null'));
    expect(saved.attempts.at(-1)).toMatchObject({ exam, mode: 'exam', scaled: 153, set: 1 });

    await page.goto(`${exam}/review/`);
    await expect(page.getByRole('cell', { name: 'Exam · Test 1' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '153 / 900' })).toBeVisible();
  });
});
