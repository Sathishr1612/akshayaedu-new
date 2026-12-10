// Real screenshots for the customer presentation (website + demo/preview build; fictional sample data; no passwords shown).
import { chromium, devices } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'images', 'demo-deck');
const APP = 'http://localhost:4201/akshayaedu-new/preview/', SITE = 'http://localhost:4203/';
const b = await chromium.launch(); const D = { viewport: { width: 1440, height: 810 } }, M = { ...devices['iPhone 13'] };
async function shot(name, o, fn) { const c = await b.newContext(o); const p = await c.newPage(); await fn(p); await p.waitForTimeout(1800); await p.screenshot({ path: join(out, name + '.png') }); await c.close(); console.log('captured', name); }
const login = async (p, who, hash) => { await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.goto(APP); await p.getByRole('button', { name: new RegExp(who + ' Login') }).click(); await p.waitForURL(/#\/(management|student)$/); if (hash) await p.goto(APP + '#' + hash); };
// website (original pages)
for (const [n, f] of [['home', 'index.html'], ['about', 'about.html'], ['courses', 'courses.html'], ['admission', 'admission.html'], ['testimonials', 'testimonials.html'], ['gallery', 'gallery.html'], ['results', 'results.html'], ['contact', 'contact.html']]) await shot('site-' + n, D, (p) => p.goto(SITE + f));
await shot('site-home-mobile', M, (p) => p.goto(SITE));
// application, desktop
const T = { viewport: { width: 1440, height: 900 } };
await shot('admin-dashboard', T, (p) => login(p, 'Admin'));
await shot('teacher-dashboard', T, (p) => login(p, 'Teacher'));
await shot('student-dashboard', T, (p) => login(p, 'Student'));
await shot('student-course', { viewport: { width: 1440, height: 1000 } }, (p) => login(p, 'Student', '/student/courses/00000005-0000-4000-8000-000000000002'));
await shot('teacher-schedule', T, (p) => login(p, 'Teacher', '/management/schedule'));
await shot('teacher-materials', T, async (p) => { await login(p, 'Teacher', '/management/materials'); await p.getByLabel('Course').selectOption({ label: 'Physics - Class 10' }); });
await shot('student-performance', { viewport: { width: 1440, height: 1150 } }, (p) => login(p, 'Student', '/student/performance'));
await shot('student-results', { viewport: { width: 1440, height: 900 } }, async (p) => { await login(p, 'Student', '/student/tests'); await p.locator('li').filter({ hasText: 'Light: Reflection' }).getByRole('link', { name: 'Review answers' }).first().click(); await p.waitForTimeout(600); });
await shot('student-tests', T, (p) => login(p, 'Student', '/student/tests'));
// application, mobile
await shot('login-mobile', M, async (p) => { await p.goto(APP); await p.evaluate(() => localStorage.clear()); await p.goto(APP + '#/login'); });
await shot('admin-mobile', M, (p) => login(p, 'Admin'));
await shot('student-mobile', M, (p) => login(p, 'Student'));
await shot('student-test-mobile', M, async (p) => { await login(p, 'Student', '/student/tests'); p.once('dialog', (d) => d.accept()); await p.locator('li').filter({ hasText: 'Electricity Quick Quiz' }).getByRole('button', { name: 'Start test' }).click(); });
await b.close();
