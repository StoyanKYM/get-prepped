/**
 * PWA: after one online visit, study pages and question data work offline.
 * Runs against a production build (`astro preview`): the service worker is disabled in dev.
 */
import { expect, test } from '@playwright/test';

test('study pages load offline after the first visit', async ({ page, context }) => {
  await page.goto('');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest$/);
  // wait until the service worker is active (precache finished). With registerType 'prompt'
  // it doesn't take over this first page, but every later navigation goes through it.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  for (const path of ['az-900/', 'az-900/practice/?wrong=1', 'az-900/exam/', 'about/']) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
  }
  const url = new URL('az-900/questions.json', test.info().project.use.baseURL).href;
  const res = await page.evaluate((u) => fetch(u).then((r) => r.ok), url);
  expect(res).toBe(true);
});
