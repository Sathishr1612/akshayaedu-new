// Captures real application screenshots with Playwright (demo/preview build, fictional data only). Usage: node scripts/docs/capture-screens.mjs
import { chromium, devices } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'images', 'screens');
const APP = 'http://localhost:4201/akshayaedu-new/preview/'; const SITE = 'http://localhost:4203/';
const b = await chromium.launch();
async function shot(name, ctxOpts, fn, full = false) {
  const c = await b.newContext(ctxOpts); const p = await c.newPage(); await fn(p); await p.waitForTimeout(1500);
  await p.screenshot({ path: join(out, name + '.png'), fullPage: full }); await c.close(); console.log('captured', name);
}
const D = { viewport: { width: 1440, height: 900 } }, M = { ...devices['iPhone 13'] };
const login = async (p, who, vpath) => { await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.goto(APP); await p.getByRole('button', { name: new RegExp(who + ' Login') }).click(); await p.waitForURL(/#\/(management|student)$/); if (vpath) { await p.goto(APP + '#' + vpath); } };
await shot('website-desktop', D, (p) => p.goto(SITE));
await shot('website-mobile', M, (p) => p.goto(SITE));
await shot('login-desktop', D, async (p) => { await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.goto(APP + '#/login?as=management'); });
await shot('login-mobile', M, async (p) => { await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.goto(APP + '#/login?as=management'); });
await shot('admin-dashboard-desktop', { viewport: { width: 1440, height: 1250 } }, (p) => login(p, 'Admin'));
await shot('admin-dashboard-mobile', M, (p) => login(p, 'Admin'));
await shot('admin-courses-desktop', D, (p) => login(p, 'Admin', '/management/courses'));
await shot('admin-enrollments-mobile', M, (p) => login(p, 'Admin', '/management/enrollments'));
await shot('teacher-dashboard-desktop', D, (p) => login(p, 'Teacher'));
await shot('teacher-tests-desktop', D, (p) => login(p, 'Teacher', '/management/tests'));
await shot('teacher-performance-desktop', { viewport: { width: 1440, height: 1000 } }, async (p) => { await login(p, 'Teacher', '/management/performance'); await p.getByLabel('Course').selectOption({ label: 'Physics - Class 10' }); await p.waitForTimeout(2500); });
await shot('student-dashboard-mobile', M, (p) => login(p, 'Student'));
await shot('student-performance-desktop', { viewport: { width: 1440, height: 1100 } }, (p) => login(p, 'Student', '/student/performance'));
await shot('student-test-mobile', M, async (p) => { await login(p, 'Student', '/student/tests'); p.once('dialog', (d) => d.accept()); await p.locator('li').filter({ hasText: 'Electricity Quick Quiz' }).getByRole('button', { name: 'Start test' }).click(); });
await shot('student-browse-mobile', M, (p) => login(p, 'Student', '/student/browse'));
await b.close();
