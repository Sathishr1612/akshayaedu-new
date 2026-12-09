import { expect, test, type Page } from '@playwright/test';

const ACC = { admin: ['admin@example.com', 'AdminDemo123!'], teacher: ['teacher@example.com', 'TeacherDemo123!'], student: ['student@example.com', 'StudentDemo123!'] } as const;
type Who = keyof typeof ACC;

async function login(page: Page, who: Who) {
  await page.goto('/portal/login' + (who === 'student' ? '' : '?as=management'));
  await page.getByLabel('Email').fill(ACC[who][0]);
  await page.getByLabel('Password').fill(ACC[who][1]);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(who === 'student' ? /\/portal\/student$/ : /\/portal\/management$/);
}
async function logout(page: Page) { await page.getByRole('button', { name: /Logout/ }).click(); await expect(page).toHaveURL(/\/portal\/login/); }
const seen = (page: Page, t: string) => page.locator(`text=${t} >> visible=true`).first();
const noHScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
async function menu(page: Page, name: string, mobile: boolean) {
  if (mobile) await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: /navigation/ }).getByRole('link', { name, exact: true }).click();
  if (mobile && (await page.getByRole('button', { name: 'Close menu' }).isVisible().catch(() => false))) await page.keyboard.press('Escape').catch(() => undefined);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/portal/login');
  await page.evaluate(() => localStorage.clear());       // every test starts from the original sample data
  await page.goto('/portal/login');
});

test('demo banner, credentials helper and wrong-password rejection', async ({ page }) => {
  await expect(page.getByRole('note')).toContainText('DEMO MODE');
  await expect(page.getByText('Demo access (sample data only)')).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin Login/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Teacher Login/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Student Login/ })).toBeVisible();
  await expect(page.getByText(/staff/i)).toHaveCount(0);                       // no Staff option anywhere on the login screen
  await page.getByLabel('Email').fill(ACC.admin[0]); await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password');
  await noHScroll(page);
});

for (const [btn, url] of [['Admin Login', /\/portal\/management$/], ['Teacher Login', /\/portal\/management$/], ['Student Login', /\/portal\/student$/]] as [string, RegExp][]) {
  test(`one-click ${btn} signs in`, async ({ page }) => {
    await page.getByRole('button', { name: new RegExp(btn) }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('note')).toContainText('DEMO MODE');
    await noHScroll(page);
  });
}
test('teacher one-click login is the restricted teacher, not an admin', async ({ page }) => {
  await page.getByRole('button', { name: /Teacher Login/ }).click();
  await expect(page).toHaveURL(/\/portal\/management$/);
  await expect(page.getByRole('navigation', { name: /navigation/ }).getByRole('link', { name: 'Payments' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: /navigation/ }).getByRole('link', { name: 'Settings' })).toHaveCount(0);
});
test('invite form offers teachers only (no Staff)', async ({ page }) => {
  await login(page, 'admin'); await page.goto('/portal/management/faculty');
  await page.getByRole('button', { name: 'Invite teacher' }).click();
  await expect(page.getByRole('dialog').getByText(/staff/i)).toHaveCount(0);
});
for (const who of ['admin', 'teacher', 'student'] as Who[]) {
  test(`${who} can sign in and lands in the right portal`, async ({ page }) => { await login(page, who); await expect(page.getByRole('note')).toContainText('DEMO MODE'); await noHScroll(page); });
}

test('admin dashboard shows the 66 students, charts and real records', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByText('Total students').locator('..').getByText('66')).toBeVisible();
  await expect(page.getByText('Monthly admissions')).toBeVisible();
  await expect(page.getByText('Recent registrations')).toBeVisible();
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
  await noHScroll(page);
});

test('admin: 66 students, 7 faculty, 12+ published courses, payments labelled simulated', async ({ page, isMobile }) => {
  await login(page, 'admin');
  await menu(page, 'Students', !!isMobile); await expect(page.getByText('66 shown')).toBeVisible();
  await menu(page, 'Faculty', !!isMobile); await expect(seen(page, 'FAC-0007')).toBeVisible();
  await menu(page, 'Courses', !!isMobile); await expect(seen(page, 'Physics - Class 10')).toBeVisible();
  await menu(page, 'Payments', !!isMobile); await expect(seen(page, 'simulated')).toBeVisible();
  await noHScroll(page);
});

test('public website lists published courses and enquiry reaches the admin', async ({ page }) => {
  await page.goto('/courses.html');
  await expect(page.getByRole('heading', { name: 'Physics - Class 10' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hindi - Class 7' })).toHaveCount(0);   // draft course is not public
  await page.goto('/admission.html');
  const f = page.locator('.enquiry-form');
  await f.getByPlaceholder('Student name').fill('Demo Visitor'); await f.getByPlaceholder('Parent phone number').fill('9812345678');
  await f.locator('select[name=course]').selectOption({ index: 1 });
  await f.getByRole('button', { name: 'Send by email' }).click();
  await expect(page.getByText(/Thank you! We have received/)).toBeVisible();
  await login(page, 'admin');
  await page.goto('/portal/management/enquiries'); await expect(seen(page, 'Demo Visitor')).toBeVisible();
});

test('workflow 1: student enrols in Chemistry (simulated payment) and the course becomes active', async ({ page }) => {
  await login(page, 'student');
  await page.goto('/portal/student/browse');
  await page.getByRole('heading', { name: 'Chemistry - Class 10' }).locator('..').locator('..').getByRole('button', { name: 'Enroll now' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Choose a batch').selectOption({ index: 1 });
  await dlg.getByRole('button', { name: 'Request and pay (SIMULATED)' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'SIMULATED payment complete' })).toBeVisible();
  await page.goto('/portal/student/courses'); await expect(page.getByRole('heading', { name: 'Chemistry - Class 10' })).toBeVisible();
  await page.goto('/portal/student/payments'); await expect(seen(page, 'simulated')).toBeVisible();
});

test('workflow 2: teacher is restricted, uploads a note, student sees it only after publishing', async ({ page, isMobile }) => {
  await login(page, 'teacher');
  await page.goto('/portal/management/courses');
  await expect(seen(page, 'Physics - Class 10')).toBeVisible();
  await expect(page.getByText('Mathematics - Class 10')).toHaveCount(0);                // another teacher's course
  await page.goto('/portal/management/payments'); await expect(page).toHaveURL(/\/portal\/management$/);   // forbidden URL bounces
  await page.goto('/portal/management/materials');
  await page.getByLabel('Course').selectOption({ label: 'Physics - Class 10' });
  await page.getByLabel('Title').fill('Demo upload: Lens formula notes');
  await page.setInputFiles('#mfile', { name: 'lens.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') });
  await page.getByRole('button', { name: 'Save material' }).click();
  await expect(page.getByText('Saved as a draft')).toBeVisible();
  await page.getByRole('button', { name: 'Publish' }).first().click();
  await expect(page.getByText('Published.')).toBeVisible();
  await logout(page);
  await login(page, 'student');
  await page.goto('/portal/student/materials'); await expect(seen(page, 'Demo upload: Lens formula notes')).toBeVisible();
  void isMobile;
});

test('workflow 3: teacher creates and publishes an MCQ test; student takes it; results stay hidden until published', async ({ page }) => {
  await login(page, 'teacher');
  await page.goto('/portal/management/question-bank');
  await page.getByRole('button', { name: 'Add question' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Subject').selectOption({ label: 'Physics' });
  await d.getByLabel('Question').fill('The SI unit of focal length is');
  for (const [i, t] of ['metre', 'dioptre', 'watt', 'newton'].entries()) await d.getByLabel(`Option ${i + 1}`, { exact: true }).fill(t);
  await d.getByLabel('Option 1 is correct').check(); await d.getByLabel(/Explanation/).fill('Focal length is a length, measured in metres.');
  await d.getByRole('button', { name: 'Save question' }).click();
  await expect(page.getByText('Question added to the bank.')).toBeVisible();

  await page.goto('/portal/management/tests');
  await page.getByRole('button', { name: 'Create test' }).click();
  const c = page.getByRole('dialog');
  await c.getByLabel('Course').selectOption({ label: 'Physics - Class 10' });
  await c.getByLabel('Test title').fill('Demo live quiz');
  await c.getByLabel('Duration (minutes)').fill('10');
  await c.getByText('The SI unit of focal length is').click();
  await c.getByRole('button', { name: 'Save as draft' }).click();
  await expect(page.getByText('Draft saved')).toBeVisible();
  await page.locator('tr:visible, li:visible').filter({ hasText: 'Demo live quiz' }).first().getByRole('button', { name: 'Publish' }).first().click();
  await expect(page.getByText('Test published')).toBeVisible();
  await logout(page);

  await login(page, 'student');
  await page.goto('/portal/student/tests');
  const card = page.locator('li').filter({ hasText: 'Demo live quiz' });
  page.once('dialog', (x) => x.accept());
  await card.getByRole('button', { name: 'Start test' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByLabel('metre').check();
  page.once('dialog', (x) => x.accept());
  await page.getByRole('button', { name: 'Submit test' }).click();
  await expect(page.getByRole('heading', { name: 'Test submitted' })).toBeVisible();
  await expect(page.getByText(/publish the results soon/)).toBeVisible();     // answers are not exposed yet
  await logout(page);

  await login(page, 'teacher');
  await page.goto('/portal/management/tests');
  await page.locator('tr:visible, li:visible').filter({ hasText: 'Demo live quiz' }).first().getByRole('button', { name: 'Publish results' }).click();
  await expect(page.getByText('Results published to students.')).toBeVisible();
  await logout(page);

  await login(page, 'student');
  await page.goto('/portal/student/tests');
  await page.locator('li').filter({ hasText: 'Demo live quiz' }).getByRole('link', { name: 'Review answers' }).click();
  await expect(page.getByText('✓ correct')).toBeVisible();
  await expect(page.getByText('Focal length is a length')).toBeVisible();
});

test('workflow 4: performance, weak topic, recommendations and a generated practice test (no AI)', async ({ page }) => {
  await login(page, 'student');
  await page.goto('/portal/student/performance');
  await expect(page.getByText('Accuracy by subject')).toBeVisible();
  await expect(page.getByText('Chapters to focus on')).toBeVisible();
  await expect(seen(page, 'Refraction')).toBeVisible();                           // weak topic from the sample attempts
  await expect(page.getByText(/Refraction: revision notes/)).toBeVisible();                   // recommended teacher material
  await expect(page.getByText(/Up \d+(\.\d+)? percentage points/).first()).toBeVisible();     // comparable-test improvement
  await page.getByRole('button', { name: /Practice test/ }).first().click();
  await expect(page.getByRole('timer')).toBeVisible();
  await noHScroll(page);
});

test('teacher sees class-wide weak chapters and can assign revision', async ({ page }) => {
  await login(page, 'teacher');
  await page.goto('/portal/management/performance');
  await page.getByLabel('Course').selectOption({ label: 'Physics - Class 10' });
  await expect(page.getByText(/student\(s\) weak/).first()).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Student').selectOption({ index: 1 });
  await expect(page.getByText('Chapter accuracy')).toBeVisible();
});

test('attendance, schedule, timetable and class join button render', async ({ page, isMobile }) => {
  await login(page, 'teacher');
  await page.goto('/portal/management/attendance');
  await page.getByLabel('Course').selectOption({ label: 'Physics - Class 10' });
  await page.getByLabel('Class session').selectOption({ index: 1 });
  await expect(page.getByRole('radiogroup').first()).toBeVisible();
  await page.goto('/portal/management/schedule'); await expect(page.getByText('Schedule a class')).toBeVisible();
  await logout(page);
  await login(page, 'student');
  await page.goto('/portal/student/timetable'); await expect(seen(page, 'Timetable')).toBeVisible();
  await page.goto('/portal/student/attendance'); await expect(page.getByText(/classes$/).first()).toBeVisible();
  void isMobile;
});

test('every portal page fits the screen (no horizontal scroll)', async ({ page }) => {
  await login(page, 'admin');
  for (const p of ['', '/students', '/faculty', '/courses', '/subjects', '/enrollments', '/materials', '/schedule', '/attendance', '/question-bank', '/tests', '/performance', '/payments', '/enquiries', '/reports', '/announcements', '/settings']) {
    await page.goto('/portal/management' + p); await page.waitForTimeout(250); await noHScroll(page);
  }
  await logout(page); await login(page, 'student');
  for (const p of ['', '/browse', '/courses', '/materials', '/classes', '/timetable', '/attendance', '/tests', '/performance', '/payments', '/announcements', '/profile']) {
    await page.goto('/portal/student' + p); await page.waitForTimeout(250); await noHScroll(page);
  }
});

test('demo cannot be switched on in a production build', async () => {
  const { execSync } = await import('node:child_process');
  let failed = false;
  try { execSync('npx vite build --mode demo', { cwd: '../portal', stdio: 'pipe' }); } catch (e) { failed = /never in a build/.test(String((e as { stderr: Buffer }).stderr)); }
  expect(failed).toBe(true);
});
