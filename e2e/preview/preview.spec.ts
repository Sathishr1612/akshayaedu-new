import { expect, test, type Page } from '@playwright/test';
const URL = '/akshayaedu-new/preview/';
const noH = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
test.beforeEach(async ({ page }) => { await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.goto(URL); });

test('opens on the login page with the demo banner, logo and three options (no staff)', async ({ page }) => {
  const bad: string[] = []; page.on('response', (r) => { if (r.status() >= 400) bad.push(r.url()); }); page.on('pageerror', (e) => bad.push(e.message));
  await page.reload();
  await expect(page.getByRole('note')).toContainText('DEMO MODE');
  for (const n of ['Admin Login', 'Teacher Login', 'Student Login']) await expect(page.getByRole('button', { name: new RegExp(n) })).toBeVisible();
  await expect(page.getByText(/staff/i)).toHaveCount(0);
  await expect(page.locator('img[alt^="Akshaya"]').first()).toBeVisible();
  expect(await page.locator('img[alt^="Akshaya"]').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect(bad).toEqual([]);
  await noH(page);
});
for (const [btn, who, hash] of [['Admin Login', 'admin', /#\/management$/], ['Teacher Login', 'teacher', /#\/management$/], ['Student Login', 'student', /#\/student$/]] as [string, string, RegExp][]) {
  test(`${btn} works from the public preview; refresh keeps the session`, async ({ page }) => {
    await page.getByRole('button', { name: new RegExp(btn) }).click();
    await expect(page).toHaveURL(hash);
    await expect(page.getByRole('note')).toContainText('DEMO MODE');
    await noH(page);
    await page.reload();
    await expect(page).toHaveURL(hash);                                   // deep link survives a refresh on a static host
    await expect(page.locator('h1').first()).toBeVisible();
    void who;
  });
}
test('teacher restrictions and a student enrolment work in the preview', async ({ page, isMobile }) => {
  await page.getByRole('button', { name: /Teacher Login/ }).click(); await expect(page).toHaveURL(/#\/management$/);
  await page.goto(URL + '#/management/payments'); await expect(page).toHaveURL(/#\/management$/);
  await page.getByRole('button', { name: /Logout/ }).click(); await expect(page).toHaveURL(/#\/login/);
  await page.getByRole('button', { name: /Student Login/ }).click(); await expect(page).toHaveURL(/#\/student$/);
  await page.goto(URL + '#/student/browse');
  await page.getByRole('heading', { name: 'Chemistry - Class 10' }).locator('..').locator('..').getByRole('button', { name: 'Enroll now' }).click();
  const d = page.getByRole('dialog'); await d.getByLabel('Choose a batch').selectOption({ index: 1 });
  await d.getByRole('button', { name: 'Request and pay (SIMULATED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'SIMULATED payment complete' })).toBeVisible();
  await page.goto(URL + '#/student/payments'); await expect(page.locator('text=simulated >> visible=true').first()).toBeVisible();
  void isMobile;
});
test('key pages fit the screen', async ({ page }) => {
  await page.getByRole('button', { name: /Admin Login/ }).click(); await expect(page).toHaveURL(/#\/management$/);
  for (const p of ['', '/students', '/courses', '/tests', '/reports']) { await page.goto(URL + '#/management' + p); await page.waitForTimeout(400); await noH(page); }
  await page.getByRole('button', { name: /Logout/ }).click();
  await page.getByRole('button', { name: /Student Login/ }).click(); await expect(page).toHaveURL(/#\/student$/);
  for (const p of ['', '/performance', '/tests']) { await page.goto(URL + '#/student' + p); await page.waitForTimeout(400); await noH(page); }
});
