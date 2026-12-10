import { expect, test } from '@playwright/test';
import { mockSupabase } from './mock';

const test1 = { id: 't1', title: 'Light unit test', kind: 'exam', duration_minutes: 30, total_marks: 4, opens_at: null, closes_at: null, max_attempts: 2, negative_marking: 0.25, courses: { title: 'Physics Class 10' } };
const paper = (expiresInSec: number) => ({ expired: false, submitted: false, title: 'Light unit test', expires_at: new Date(Date.now() + expiresInSec * 1000).toISOString(), server_now: new Date().toISOString(), negative_marking: 0.25,
  questions: [{ id: 'q1', body: 'Angle of incidence equals?', marks: 2, selected_option_id: null, options: [{ id: 'o1', body: 'angle of reflection' }, { id: 'o2', body: 'zero' }] }, { id: 'q2', body: 'Speed of light?', marks: 2, selected_option_id: null, options: [{ id: 'o3', body: '3e8 m/s' }, { id: 'o4', body: '3e5 m/s' }] }] });

test('student takes a timed test: sees timer + negative-marking notice, answers autosave, submit works, no answers shown', async ({ page }) => {
  const calls: { name: string; body: any }[] = [];
  await mockSupabase(page, { role: 'student', calls, extra: { tests: [test1] }, rpc: {
    my_attempts: [], start_attempt: { attempt_id: 'a1', expires_at: new Date(Date.now() + 1800_000).toISOString(), server_now: new Date().toISOString(), resumed: false },
    get_attempt_paper: paper(1800), save_answer: { saved: true, expired: false }, submit_attempt: { status: 'submitted', results_visible: false } } });
  await page.goto('/portal/student/tests');
  await expect(page.getByRole('heading', { name: 'Light unit test' })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Start test' }).click();
  await expect(page.getByRole('timer')).toContainText(/2\d:\d\d|30:00|29:\d\d/);
  await expect(page.getByText(/Negative marking: a wrong answer loses 25%/)).toBeVisible();
  const html = await page.content();
  expect(html).not.toMatch(/correct_option|explanation/);
  await page.getByLabel('angle of reflection').check();
  await expect.poll(() => calls.some((c) => c.name === 'save_answer' && c.body.p_question === 'q1' && c.body.p_option === 'o1')).toBe(true);
  await expect(page.getByText('1/2 answered')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Submit test' }).click();
  await expect(page.getByRole('heading', { name: 'Test submitted' })).toBeVisible();
  await expect(page.getByText(/publish the results soon/)).toBeVisible();
  expect(calls.some((c) => c.name === 'submit_attempt')).toBe(true);
});

test('timer reaching zero auto-submits the attempt', async ({ page }) => {
  const calls: { name: string; body: any }[] = [];
  await mockSupabase(page, { role: 'student', calls, extra: { tests: [test1] }, rpc: {
    my_attempts: [], start_attempt: { attempt_id: 'a1', expires_at: new Date(Date.now() + 2000).toISOString(), server_now: new Date().toISOString() },
    get_attempt_paper: paper(2), save_answer: { saved: true }, submit_attempt: { status: 'submitted', results_visible: false } } });
  await page.goto('/portal/student/tests/take/t1');
  await expect(page.getByRole('heading', { name: 'Test submitted' })).toBeVisible({ timeout: 8000 });
  expect(calls.filter((c) => c.name === 'submit_attempt').length).toBe(1);
});

test('results page shows correct answers and explanations only when the server returns them', async ({ page }) => {
  await mockSupabase(page, { role: 'student', rpc: { get_attempt_result: { title: 'Light unit test', score: 3.5, total_marks: 8, passing_marks: 2, passed: true, correct: 2, wrong: 1, unattempted: 1,
    questions: [{ id: 'q1', body: 'Angle of incidence equals?', marks: 2, selected_option_id: 'o2', correct_option_id: 'o1', is_correct: false, marks_awarded: -0.5, explanation: 'Law of reflection', options: [{ id: 'o1', body: 'angle of reflection' }, { id: 'o2', body: 'zero' }] }] } } });
  await page.goto('/portal/student/tests/result/a1');
  await expect(page.getByText('3.5')).toBeVisible({ timeout: 20_000 });   // WebKit under full-suite load can exceed the 5 s default
  await expect(page.getByText('✓ correct')).toBeVisible();
  await expect(page.getByText('✗ your answer')).toBeVisible();
  await expect(page.getByText('Law of reflection')).toBeVisible();
});

test('result page for unpublished results shows a friendly message, not an error dump', async ({ page }) => {
  await mockSupabase(page, { role: 'student' });
  await page.route('**/rest/v1/rpc/get_attempt_result', (r) => r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'results have not been published yet' }) }));
  await page.goto('/portal/student/tests/result/a1');
  await expect(page.getByRole('alert')).toContainText('results have not been published yet');
});

test('performance page: honest messaging when data is thin; weak topic offers practice', async ({ page }) => {
  const calls: { name: string; body: any }[] = [];
  await mockSupabase(page, { role: 'student', calls, extra: { subjects: [{ id: 's1', name: 'Physics' }], chapters: [{ id: 'ch1', title: 'Light', course_id: 'c1' }], topics: [{ id: 'tp1', title: 'Reflection', chapter_id: 'ch1' }] }, rpc: {
    get_performance: [{ lvl: 'subject', subject_id: 's1', chapter_id: null, topic_id: null, total: 12, correct: 4, accuracy: 33.3, band: 'weak' }, { lvl: 'chapter', subject_id: 's1', chapter_id: 'ch1', topic_id: null, total: 12, correct: 4, accuracy: 33.3, band: 'weak' }],
    get_improvement: [{ comparison_key: 'k', attempts: 1, first_pct: 40, latest_pct: 40, delta: null, comparable: false }],
    get_my_recommendations: [{ level: 'topic', subject: 'Physics', chapter: 'Light', topic: 'Reflection', topic_id: 'tp1', chapter_id: 'ch1', accuracy: 33.3, materials: [{ id: 'm1', title: 'Reflection notes', course_id: 'c1' }], practice_questions_available: 8 }],
    generate_practice_test: 'practice-1', start_attempt: { attempt_id: 'a9', expires_at: new Date(Date.now() + 900_000).toISOString(), server_now: new Date().toISOString() }, get_attempt_paper: paper(900) } });
  await page.goto('/portal/student/performance');
  await expect(page.getByText('Chapters to focus on')).toBeVisible();
  await expect(page.getByText('Only 1 attempt so far')).toBeVisible();   // no improvement claim
  await expect(page.getByText('Reflection notes')).toBeVisible();
  await page.getByRole('button', { name: /Practice test/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  expect(calls.find((c) => c.name === 'generate_practice_test')?.body).toMatchObject({ p_course: 'c1', p_topic_ids: ['tp1'] });
});
