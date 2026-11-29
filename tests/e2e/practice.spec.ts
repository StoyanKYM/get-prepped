import { expect, test } from '@playwright/test';
import type { ClientQuestion } from '../../src/lib/types';
import { EXAM, checkAndExpectCorrect, currentQuestion, loadQuestions, press, startWithType } from './helpers';

function correctTexts(q: ClientQuestion): string[] {
  if (q.type === 'single') return [q.options.find((o) => o.id === q.correct)!.text];
  if (q.type === 'multiple') return q.options.filter((o) => q.correct.includes(o.id)).map((o) => o.text);
  throw new Error(`unexpected type ${q.type}`);
}

test.describe('practice mode: single / multiple choice', () => {
  for (const type of ['single', 'multiple'] as const) {
    test(`${type} choice with the mouse: correct answer, explanation, progress saved`, async ({ page }) => {
      const questions = await loadQuestions(page);
      await startWithType(page, type, 'mouse');
      const q = await currentQuestion(page, questions);
      expect(q.type).toBe(type);

      await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled();
      for (const text of correctTexts(q)) await page.getByLabel(text, { exact: true }).click();
      await checkAndExpectCorrect(page, 'mouse');

      await expect(page.getByRole('heading', { name: 'Explanation' })).toBeVisible();
      await expect(page.getByRole('link', { name: /opens in a new tab/ }).first()).toHaveAttribute(
        'href',
        /^https:\/\/learn\.microsoft\.com\//,
      );
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('certquiz:v1') ?? 'null'));
      expect(saved.perDomain[`${EXAM}/${q.domain}`]).toEqual({ answered: 1, correct: 1 });
    });

    test(`${type} choice with the keyboard only`, async ({ page }) => {
      test.skip(test.info().project.name === 'mobile', 'keyboard flows run on desktop');
      const questions = await loadQuestions(page);
      await startWithType(page, type, 'keyboard');
      const q = await currentQuestion(page, questions);

      for (const text of correctTexts(q)) {
        await page.getByLabel(text, { exact: true }).focus();
        await page.keyboard.press('Space');
      }
      await checkAndExpectCorrect(page, 'keyboard');

      await press(page, page.getByRole('button', { name: /Next question|See results/ }), 'keyboard');
      await expect(page.getByRole('heading', { name: /Question 2 of|Session complete/ })).toBeFocused();
    });
  }

  test('a wrong answer is recorded and can be practised again', async ({ page }) => {
    const questions = await loadQuestions(page);
    await startWithType(page, 'single', 'mouse');
    const q = await currentQuestion(page, questions);
    if (q.type !== 'single') throw new Error('expected single');

    const wrong = q.options.find((o) => o.id !== q.correct)!;
    await page.getByLabel(wrong.text, { exact: true }).click();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^Incorrect$/ })).toBeVisible();

    await page.getByRole('button', { name: 'End session' }).click();
    await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
    await expect(page.getByText('Results by domain')).toBeVisible();

    await page.getByRole('button', { name: 'Practice wrong answers (1)' }).click();
    await expect(page.locator(`[data-question-id="${q.id}"]`)).toBeVisible();
    await expect(page.getByText('Question 1 of 1').first()).toBeVisible();

    // The Review page shows the answer that was given, not only the explanation.
    await page.goto('az-900/review/');
    const item = page.locator(`[data-review="${q.id}"]`);
    await item.locator('summary').click();
    await expect(item.getByRole('heading', { name: 'Your answer' })).toBeVisible();
    await expect(item.locator('[data-your-answer]').getByText(wrong.text, { exact: true })).toBeVisible();
    await expect(item.locator('[data-your-answer]').getByText('your answer')).toBeVisible();
    await expect(item.getByRole('heading', { name: 'Explanation' })).toBeVisible();
  });

  test('progress survives a reload', async ({ page }) => {
    const questions = await loadQuestions(page);
    await startWithType(page, 'single', 'mouse');
    const q = await currentQuestion(page, questions);
    await page.getByLabel(correctTexts(q)[0]!, { exact: true }).click();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible();
    await expect(page.getByText('1 / 1 correct')).toBeVisible();
  });
});

test('?wrong=1 with nothing wrong yet does not lock the learner out', async ({ page }) => {
  await page.goto(`${EXAM}/practice/`);
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${EXAM}/practice/?wrong=1`);
  const onlyWrong = page.getByRole('checkbox', { name: /Only questions I got wrong/ });
  await expect(onlyWrong).toBeChecked();
  await expect(onlyWrong).toBeEnabled();
  await onlyWrong.uncheck();
  await expect(page.getByRole('button', { name: /^Start \(\d+ questions\)/ })).toBeEnabled();
});
