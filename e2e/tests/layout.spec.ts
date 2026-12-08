import { expect, test, type Page } from '@playwright/test';
import { mockSupabase } from './mock';

const WIDTHS = [320, 360, 375, 390, 414, 768, 1024, 1440];
const noHScroll = async (page: Page) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'horizontal overflow in px').toBeLessThanOrEqual(1);
};

test.describe('public auth pages', () => {
  for (const path of ['/portal/login', '/portal/register', '/portal/forgot-password']) {
    test(`${path} has no horizontal scroll at all required widths`, async ({ page }) => {
      await mockSupabase(page);
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      for (const w of WIDTHS) { await page.setViewportSize({ width: w, height: 800 }); await noHScroll(page); }
    });
  }

  test('unauthenticated visitors are sent to login; refresh on a deep route works', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/portal/management/payments');
    await expect(page).toHaveURL(/\/portal\/login/);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Student login' })).toBeVisible();
  });

  test('management login variant is reachable', async ({ page }) => {
    await mockSupabase(page);
    await page.goto('/portal/login?as=management');
    await expect(page.getByRole('heading', { name: 'Management login' })).toBeVisible();
  });

  test('registration enforces guardian consent and password rules before calling the server', async ({ page }) => {
    await mockSupabase(page);
    let signupCalled = false;
    await page.route('**/auth/v1/signup', (r) => { signupCalled = true; return r.fulfill({ status: 200, body: '{}' }); });
    await page.goto('/portal/register');
    await page.getByLabel('Student name').fill('Test Student');
    await page.getByLabel('Email').fill('t@example.com');
    await page.getByLabel('Student mobile').fill('9876543210');
    await page.getByLabel('Class', { exact: true }).selectOption('10');
    await page.getByLabel('Parent / guardian name').fill('Parent');
    await page.getByLabel('Parent / guardian mobile').fill('9876543211');
    await page.getByLabel('Password').fill('weak');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Use at least 10 characters')).toBeVisible();
    await expect(page.getByText('Parent/guardian consent is required')).toBeVisible();
    expect(signupCalled).toBe(false);
  });
});

test.describe('signed-in layouts (mocked backend)', () => {
  test('admin: dashboard renders real-query cards, menu has admin items, no overflow', async ({ page, isMobile }) => {
    await mockSupabase(page, { role: 'admin' });
    await page.goto('/portal/management');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByText('Total students')).toBeVisible();
    await expect(page.getByText('Monthly admissions')).toBeVisible();
    if (isMobile) { await page.getByRole('button', { name: 'Open menu' }).click(); }
    const nav = page.getByRole('navigation', { name: 'Management Portal navigation' });
    await expect(nav.getByRole('link', { name: 'Faculty' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Settings' })).toBeVisible();
    if (isMobile) await page.getByRole('button', { name: 'Close menu' }).click();
    await noHScroll(page);
  });

  test('teacher: restricted menu, and typing a forbidden URL bounces back', async ({ page, isMobile }) => {
    await mockSupabase(page, { role: 'teacher' });
    await page.goto('/portal/management');
    if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Management Portal navigation' });
    await expect(nav.getByRole('link', { name: 'Upload Materials' })).toBeVisible();
    for (const hidden of ['Payments', 'Settings', 'Faculty', 'Admission Enquiries', 'Reports']) await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
    await page.goto('/portal/management/payments');
    await expect(page).toHaveURL(/\/portal\/management$/);
    await page.goto('/portal/management/settings');
    await expect(page).toHaveURL(/\/portal\/management$/);
  });

  test('student cannot enter the management portal', async ({ page }) => {
    await mockSupabase(page, { role: 'student' });
    await page.goto('/portal/management/students');
    await expect(page).toHaveURL(/\/portal\/student$/);
  });

  test('student: browse courses, filter, open enroll dialog with batch choice', async ({ page }) => {
    await mockSupabase(page, { role: 'student' });
    await page.goto('/portal/student/browse');
    await expect(page.getByRole('heading', { name: 'Physics Class 10' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Maths Class 8/ })).toBeVisible();
    await page.getByLabel('Mode').selectOption('offline');
    await expect(page.getByRole('heading', { name: 'Physics Class 10' })).toHaveCount(0);
    await page.getByLabel('Mode').selectOption('');
    await page.getByRole('button', { name: 'Enroll now' }).first().click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('₹12,000')).toBeVisible();
    await expect(dlg.getByLabel('Choose a batch')).toBeVisible();
    await expect(dlg.getByText(/Online payment checkout is not enabled yet/)).toBeVisible();
    await noHScroll(page);
  });

  test('staff with only enquiries permission sees only that tool; enquiries page lists data', async ({ page, isMobile }) => {
    await mockSupabase(page, { role: 'staff' });
    await page.goto('/portal/management/enquiries');
    await expect(page.locator('td:visible, li:visible').getByText('Asha Nair').first()).toBeVisible();
    if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Management Portal navigation' });
    await expect(nav.getByRole('link', { name: 'Admission Enquiries' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Payments' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Students' })).toHaveCount(0);
  });
});
