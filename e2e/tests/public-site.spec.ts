import { expect, test, type Page } from '@playwright/test';
import { catalog } from './mock';

const WIDTHS = [320, 360, 375, 390, 414, 768, 1024, 1440];
const PAGES = ['index', 'about', 'courses', 'admission', 'contact', 'testimonials', 'gallery', 'results'];
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };

async function api(page: Page, handler: (table: string, body: unknown) => { status?: number; body: unknown }) {
  await page.route('**/rest/v1/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const table = new URL(req.url()).pathname.split('/rest/v1/')[1];
    const r = handler(table, req.postDataJSON?.() ?? null);
    return route.fulfill({ status: r.status ?? 200, headers: cors, body: JSON.stringify(r.body) });
  });
}

for (const p of PAGES) {
  test(`existing page ${p}.html still renders with portal links and no horizontal scroll`, async ({ page }) => {
    await api(page, () => ({ body: [] }));
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/${p}.html`);
    await expect(page.locator('footer').getByRole('link', { name: 'Student login' })).toHaveAttribute('href', 'portal/login');
    await expect(page.locator('footer').getByRole('link', { name: 'Register' })).toHaveAttribute('href', 'portal/register');
    await expect(page.locator('footer').getByRole('link', { name: 'Management login' })).toBeVisible();
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 800 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${p}.html at ${w}px`).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
}

test('courses.html shows published courses from the database', async ({ page }) => {
  await api(page, (t) => ({ body: t === 'public_course_catalog' ? catalog : [] }));
  await page.goto('/courses.html');
  await expect(page.getByRole('heading', { name: 'Physics Class 10' })).toBeVisible();
  await expect(page.getByText('Fee: Rs 12,000')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Board + NEET' })).toHaveCount(0);   // static card replaced
});

test('courses.html keeps the static programmes when the backend fails (with a friendly note)', async ({ page }) => {
  await api(page, () => ({ status: 500, body: { message: 'boom' } }));
  await page.goto('/courses.html');
  await expect(page.getByRole('heading', { name: 'Board + NEET' })).toBeVisible();
  await expect(page.getByText(/Live course listings are unavailable/)).toBeVisible();
});

test('courses.html keeps static programmes when nothing is published yet', async ({ page }) => {
  await api(page, () => ({ body: [] }));
  await page.goto('/courses.html');
  await expect(page.getByRole('heading', { name: 'Board + NEET' })).toBeVisible();
});

test('admission form stores the enquiry through submit_enquiry (and does not open a mail client)', async ({ page }) => {
  let sent: any = null;
  await api(page, (t, body) => { if (t === 'rpc/submit_enquiry') { sent = body; return { body: { ok: true } }; } return { body: [] }; });
  await page.goto('/admission.html');
  const form = page.locator('.enquiry-form');
  await form.getByPlaceholder('Student name').fill('Asha Nair');
  await form.getByPlaceholder('Parent phone number').fill('9876543210');
  await form.locator('select[name=course]').selectOption({ index: 1 });
  await form.getByRole('button', { name: 'Send by email' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Thank you' })).toBeVisible();
  expect(sent).toMatchObject({ p_name: 'Asha Nair', p_phone: '9876543210' });
  expect(page.url()).toContain('/admission.html');
});

test('admission form reports server-side rate limiting politely', async ({ page }) => {
  await api(page, (t) => t === 'rpc/submit_enquiry' ? { status: 400, body: { message: 'too many enquiries from this number' } } : { body: [] });
  await page.goto('/admission.html');
  const form = page.locator('.enquiry-form');
  await form.getByPlaceholder('Student name').fill('Asha'); await form.getByPlaceholder('Parent phone number').fill('9876543210');
  await form.locator('select[name=course]').selectOption({ index: 1 });
  await form.getByRole('button', { name: 'Send by email' }).click();
  await expect(page.getByText(/already have your enquiries/)).toBeVisible();
});

test('SPA refresh works on deep portal routes via _redirects, and static assets are not shadowed', async ({ page, request }) => {
  await page.goto('/portal/student/courses/123');   // no session -> login, but the SPA must have been served
  await expect(page).toHaveURL(/\/portal\/login/);
  const css = await request.get('/portal/assets/' + (await (await request.get('/portal/')).text()).match(/assets\/(index-[^"]+\.css)/)![1]);
  expect(css.headers()['content-type']).toContain('text/css');
});
