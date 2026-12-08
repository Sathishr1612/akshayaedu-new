// DEMO ONLY: TypeScript simulation of the server-side functions (see supabase/migrations/…_functions.sql).
import { Ctx, Row, enrolled, resultsVisible, studentCanAccessTest, teaches, uuid } from './engine';
import { finalizeExpired, gradeAttempt, improvement, perf } from './logic';

const fail: (m: string) => never = (m) => { throw new Error(m); };
const now = () => new Date().toISOString();
const notify = (c: Ctx, user: string, title: string, link: string | null = null) => c.db.notifications.push({ id: uuid(), user_id: user, type: 'info', title, body: null, link, read_at: null, created_at: now() });
const isAdmin = (c: Ctx) => c.role === 'admin';
const perm = (c: Ctx, p: string) => isAdmin(c) || (c.role === 'staff' && c.perms.includes(p));
const todayIST = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);

function createEnrollment(c: Ctx, student: string, courseId: string, batchId: string | null): string {
  const sp = c.db.student_profiles.find((s) => s.user_id === student); if (!sp) fail('student profile not found');
  if (!sp!.guardian_consent_at) fail('parent/guardian consent is required before enrolling');
  const course = c.db.courses.find((x) => x.id === courseId); if (!course || course.status !== 'published') fail('course is not available');
  if ((course!.enrollment_opens_on && todayIST() < course!.enrollment_opens_on) || (course!.enrollment_closes_on && todayIST() > course!.enrollment_closes_on)) fail('enrollment is not open for this course');
  const batches = c.db.batches.filter((b) => b.course_id === courseId && b.is_active);
  if (batches.length && !batchId) fail('please select a batch');
  if (batchId && !batches.some((b) => b.id === batchId)) fail('invalid batch for this course');
  const ex = c.db.enrollments.find((e) => e.student_id === student && e.course_id === courseId);
  if (ex) {
    if (ex.status === 'active') fail('already enrolled in this course');
    if (ex.status === 'revoked') fail('this enrollment was revoked; please contact the institute');
    if (ex.status === 'pending') { ex.batch_id = batchId; return ex.id; }
  }
  const taken = c.db.enrollments.filter((e) => e.course_id === courseId && ['pending', 'active'].includes(e.status) && e.student_id !== student).length;
  if (course!.max_seats && taken >= course!.max_seats) fail('this course is full');
  if (ex) { Object.assign(ex, { status: 'pending', batch_id: batchId, valid_from: null, valid_until: null, activated_at: null }); return ex.id; }
  const row = { id: uuid(), student_id: student, course_id: courseId, batch_id: batchId, status: 'pending', valid_from: null, valid_until: null, activated_at: null, approved_by: null, status_reason: null, created_at: now() };
  c.db.enrollments.push(row); return row.id;
}
function activate(c: Ctx, enrId: string, by: string | null) {
  const e = c.db.enrollments.find((x) => x.id === enrId)!; const course = c.db.courses.find((x) => x.id === e.course_id)!;
  Object.assign(e, { status: 'active', valid_from: now(), activated_at: now(), approved_by: by, valid_until: course.ends_on ? new Date(new Date(course.ends_on).getTime() + 864e5 - 19800000).toISOString() : null });
  notify(c, e.student_id, 'Enrollment activated: ' + course.title, '/portal/student/courses');
}
function payment(c: Ctx, e: Row, amount: number, method: string, reference: string, by: string | null) {
  const course = c.db.courses.find((x) => x.id === e.course_id)!;
  const p = { id: uuid(), student_id: e.student_id, course_id: e.course_id, enrollment_id: e.id, amount_paise: amount, currency: 'INR', method, status: 'captured', razorpay_order_id: method === 'razorpay' ? 'demo_order_' + uuid().slice(0, 8) : null, razorpay_payment_id: method === 'razorpay' ? 'demo_pay_' + uuid().slice(0, 8) : null, receipt_no: `DEMO-${new Date().getFullYear()}-${String(c.db.payments.length + 1).padStart(6, '0')}`, reference, failure_reason: null, recorded_by: by, captured_at: now(), created_at: now() };
  c.db.payments.push(p); notify(c, e.student_id, 'Payment confirmed (SIMULATED) for ' + course.title, '/portal/student/payments'); return p;
}

function attemptOf(c: Ctx, id: string) { const a = c.db.test_attempts.find((x) => x.id === id && x.student_id === c.uid); if (!a) fail('attempt not found'); return a!; }

export function callRpc(name: string, a: Record<string, any>, c: Ctx): any {
  const db = c.db;
  switch (name) {
    case 'set_user_active': { if (!isAdmin(c)) fail('admin only'); if (a.p_user === c.uid) fail('you cannot change your own active status'); const p = db.profiles.find((x) => x.id === a.p_user); if (!p) fail('user not found'); p!.is_active = a.p_active; return null; }
    case 'accept_guardian_consent': { if (c.role !== 'student') fail('students only'); if (!a.p_guardian_name?.trim() || !/^[0-9+() -]{7,20}$/.test(a.p_guardian_phone ?? '')) fail('guardian name and a valid phone number are required'); const sp = db.student_profiles.find((s) => s.user_id === c.uid)!; Object.assign(sp, { guardian_name: a.p_guardian_name, guardian_phone: a.p_guardian_phone, guardian_consent_at: now(), consent_version: 'v1' }); return null; }
    case 'submit_enquiry': {
      if (a.p_website) return { ok: true };
      if (!/^[0-9+() -]{7,20}$/.test((a.p_phone ?? '').trim())) fail('invalid phone number');
      if (db.enquiries.filter((e) => e.phone === a.p_phone.trim() && Date.now() - new Date(e.created_at).getTime() < 36e5).length >= 3) fail('too many enquiries from this number, please call us instead');
      db.enquiries.unshift({ id: uuid(), student_name: a.p_name, phone: a.p_phone.trim(), email: a.p_email ?? null, grade: a.p_grade ?? null, interested_course: a.p_course ?? null, interested_subject: null, mode_preference: null, preferred_batch: null, message: a.p_message ?? null, status: 'new', internal_notes: null, assigned_to: null, source: 'website', created_at: now(), updated_at: now() }); return { ok: true };
    }
    case 'request_enrollment': if (c.role !== 'student') fail('students only'); return createEnrollment(c, c.uid!, a.p_course, a.p_batch ?? null);
    case 'admin_create_enrollment': if (!perm(c, 'enrollments.manage')) fail('not allowed'); return createEnrollment(c, a.p_student, a.p_course, a.p_batch ?? null);
    case 'set_enrollment_status': { if (!perm(c, 'enrollments.manage')) fail('not allowed'); if (a.p_status === 'active') fail('activate an enrollment by recording a payment (approve_offline_payment)'); const e = db.enrollments.find((x) => x.id === a.p_enrollment); if (!e) fail('enrollment not found'); Object.assign(e!, { status: a.p_status, status_reason: a.p_reason ?? null }); return null; }
    case 'approve_offline_payment': {
      if (!perm(c, 'payments.record')) fail('not allowed'); const e = db.enrollments.find((x) => x.id === a.p_enrollment); if (!e) fail('enrollment not found');
      if (!['pending', 'expired', 'cancelled'].includes(e!.status)) fail(`enrollment is ${e!.status}, cannot approve`);
      const course = db.courses.find((x) => x.id === e!.course_id)!;
      if (course.fee_paise > 0) { if (!a.p_amount_paise || a.p_amount_paise <= 0) fail('amount is required'); if (a.p_amount_paise !== course.fee_paise && !isAdmin(c)) fail(`amount must equal the course fee (${course.fee_paise})`); payment(c, e!, a.p_amount_paise, a.p_method, 'DEMO RECORD' + (a.p_reference ? ': ' + a.p_reference : ''), c.uid); }
      activate(c, e!.id, c.uid); return null;
    }
    case 'demo_simulate_payment': {   // stands in for Razorpay checkout + verified webhook. Exists ONLY in the demo.
      const e = db.enrollments.find((x) => x.id === a.p_enrollment && x.student_id === c.uid); if (!e) fail('enrollment not found'); if (e!.status !== 'pending') fail(`enrollment is ${e!.status}`);
      const course = db.courses.find((x) => x.id === e!.course_id)!; payment(c, e!, course.fee_paise, 'razorpay', 'DEMO SIMULATED', null); activate(c, e!.id, null); return null;
    }
    case 'my_attempts': {
      if (c.role !== 'student') fail('students only'); finalizeExpired(db, c.uid!);
      return db.test_attempts.filter((x) => x.student_id === c.uid && (!a.p_test || x.test_id === a.p_test)).sort((x, y) => y.started_at.localeCompare(x.started_at)).map((x) => { const t = db.tests.find((y) => y.id === x.test_id)!; const vis = resultsVisible(t); return { attempt_id: x.id, test_id: x.test_id, test_title: t.title, attempt_no: x.attempt_no, status: x.status, started_at: x.started_at, submitted_at: x.submitted_at, results_visible: vis, score: vis ? x.score : null, total_marks: vis ? x.total_marks : null }; });
    }
    case 'start_attempt': {
      if (c.role !== 'student') fail('students only'); finalizeExpired(db, c.uid!);
      const t = db.tests.find((x) => x.id === a.p_test); if (!t || !studentCanAccessTest(c, t)) fail('this test is not available to you');
      if (t!.opens_at && new Date(t!.opens_at) > new Date()) fail('this test has not opened yet'); if (t!.closes_at && new Date(t!.closes_at) < new Date()) fail('this test has closed');
      const open = db.test_attempts.find((x) => x.test_id === t!.id && x.student_id === c.uid && x.status === 'in_progress');
      if (open) return { attempt_id: open.id, expires_at: open.expires_at, server_now: now(), resumed: true };
      const used = db.test_attempts.filter((x) => x.test_id === t!.id && x.student_id === c.uid).length; if (used >= t!.max_attempts) fail('attempt limit reached');
      const exp = Math.min(Date.now() + t!.duration_minutes * 60000, t!.closes_at ? new Date(t!.closes_at).getTime() : Infinity);
      const at = { id: uuid(), test_id: t!.id, student_id: c.uid, attempt_no: used + 1, status: 'in_progress', started_at: now(), expires_at: new Date(exp).toISOString(), submitted_at: null, score: null, total_marks: null, correct_count: null, wrong_count: null, unattempted_count: null };
      db.test_attempts.push(at); return { attempt_id: at.id, expires_at: at.expires_at, server_now: now(), resumed: false };
    }
    case 'get_attempt_paper': {
      const at = attemptOf(c, a.p_attempt); if (at.status !== 'in_progress') return { expired: false, submitted: true };
      if (Date.now() > new Date(at.expires_at).getTime() + 5000) { gradeAttempt(db, at.id); return { expired: true, submitted: true }; }
      const t = db.tests.find((x) => x.id === at.test_id)!;
      const questions = db.test_questions.filter((x) => x.test_id === t.id).sort((x, y) => x.position - y.position).map((tq) => { const q = db.questions.find((y) => y.id === tq.question_id)!; return { id: q.id, body: q.body, marks: Number(tq.marks), selected_option_id: db.test_answers.find((x) => x.attempt_id === at.id && x.question_id === q.id)?.selected_option_id ?? null, options: db.question_options.filter((o) => o.question_id === q.id).sort((x, y) => x.position - y.position).map((o) => ({ id: o.id, body: o.body })) }; });
      return { expired: false, submitted: false, attempt_id: at.id, title: t.title, expires_at: at.expires_at, server_now: now(), negative_marking: Number(t.negative_marking), questions };
    }
    case 'save_answer': {
      const at = attemptOf(c, a.p_attempt); if (at.status !== 'in_progress') return { saved: false, expired: true };
      if (Date.now() > new Date(at.expires_at).getTime() + 5000) { gradeAttempt(db, at.id); return { saved: false, expired: true }; }
      if (!db.test_questions.some((x) => x.test_id === at.test_id && x.question_id === a.p_question)) fail('question is not part of this test');
      if (a.p_option && !db.question_options.some((o) => o.id === a.p_option && o.question_id === a.p_question)) fail('invalid option');
      const ex = db.test_answers.find((x) => x.attempt_id === at.id && x.question_id === a.p_question);
      if (ex) Object.assign(ex, { selected_option_id: a.p_option, answered_at: now() }); else db.test_answers.push({ attempt_id: at.id, question_id: a.p_question, selected_option_id: a.p_option, is_correct: null, marks_awarded: null, answered_at: now() });
      return { saved: true, expired: false };
    }
    case 'submit_attempt': { const at = attemptOf(c, a.p_attempt); gradeAttempt(db, at.id); return { status: 'submitted', results_visible: resultsVisible(db.tests.find((x) => x.id === at.test_id)!) }; }
    case 'get_attempt_result': {
      const at = attemptOf(c, a.p_attempt); if (at.status !== 'submitted') fail('this attempt has not been submitted');
      const t = db.tests.find((x) => x.id === at.test_id)!; if (!resultsVisible(t)) fail('results have not been published yet');
      const questions = db.test_questions.filter((x) => x.test_id === t.id).sort((x, y) => x.position - y.position).map((tq) => { const q = db.questions.find((y) => y.id === tq.question_id)!; const k = db.question_answer_keys.find((y) => y.question_id === q.id)!; const ans = db.test_answers.find((x) => x.attempt_id === at.id && x.question_id === q.id);
        return { id: q.id, body: q.body, marks: Number(tq.marks), selected_option_id: ans?.selected_option_id ?? null, correct_option_id: k.correct_option_id, is_correct: !!ans?.is_correct, marks_awarded: ans?.marks_awarded ?? 0, explanation: k.explanation, options: db.question_options.filter((o) => o.question_id === q.id).sort((x, y) => x.position - y.position).map((o) => ({ id: o.id, body: o.body })) }; });
      return { attempt_id: at.id, title: t.title, score: at.score, total_marks: at.total_marks, passing_marks: Number(t.passing_marks), passed: at.score >= Number(t.passing_marks), correct: at.correct_count, wrong: at.wrong_count, unattempted: at.unattempted_count, submitted_at: at.submitted_at, questions };
    }
    case 'get_performance': {
      if (!a.p_student || a.p_student === c.uid) { if (c.role !== 'student') fail('students only'); return perf(db, c.uid!, true); }
      if (isAdmin(c) || (c.role === 'teacher' && db.enrollments.some((e) => e.student_id === a.p_student && teaches(c, e.course_id)))) return perf(db, a.p_student, false, (t) => isAdmin(c) || teaches(c, t.course_id));
      return fail('not allowed');
    }
    case 'get_improvement': {
      if (!a.p_student || a.p_student === c.uid) { if (c.role !== 'student') fail('students only'); return improvement(db, c.uid!, true); }
      if (isAdmin(c) || (c.role === 'teacher' && db.enrollments.some((e) => e.student_id === a.p_student && teaches(c, e.course_id)))) return improvement(db, a.p_student, false, (t) => isAdmin(c) || teaches(c, t.course_id));
      return fail('not allowed');
    }
    case 'get_my_recommendations': {
      if (c.role !== 'student') fail('students only');
      return perf(db, c.uid!, true).filter((w) => w.band === 'weak' && w.lvl !== 'subject').sort((x, y) => x.accuracy - y.accuracy).map((w) => ({
        level: w.lvl, subject: db.subjects.find((s) => s.id === w.subject_id)?.name, chapter: db.chapters.find((x) => x.id === w.chapter_id)?.title ?? null, topic: db.topics.find((x) => x.id === w.topic_id)?.title ?? null, topic_id: w.topic_id, chapter_id: w.chapter_id, accuracy: w.accuracy,
        materials: db.study_materials.filter((m) => m.status === 'published' && enrolled(c, m.course_id) && ((w.lvl === 'topic' && m.topic_id === w.topic_id) || (w.lvl === 'chapter' && m.chapter_id === w.chapter_id && !m.topic_id))).map((m) => ({ id: m.id, title: m.title, category: m.category, course_id: m.course_id })),
        practice_questions_available: db.questions.filter((q) => q.is_active && ((w.lvl === 'topic' && q.topic_id === w.topic_id) || (w.lvl === 'chapter' && q.chapter_id === w.chapter_id))).length }));
    }
    case 'generate_practice_test': {
      if (c.role !== 'student') fail('students only'); if (!enrolled(c, a.p_course)) fail('you are not enrolled in this course');
      if (!(a.p_count >= 1 && a.p_count <= 30)) fail('choose between 1 and 30 questions'); if (!a.p_topic_ids?.length) fail('select at least one topic');
      if (db.tests.filter((t) => t.created_by === c.uid && t.kind === 'practice' && Date.now() - new Date(t.created_at).getTime() < 864e5).length >= 10) fail('daily practice test limit reached');
      const pool = db.questions.filter((q) => q.is_active && a.p_topic_ids.includes(q.topic_id) && db.chapters.find((ch) => ch.id === q.chapter_id)?.course_id === a.p_course && db.question_answer_keys.some((k) => k.question_id === q.id)).sort(() => Math.random() - 0.5).slice(0, a.p_count);
      if (!pool.length) fail('no practice questions are available for these topics yet');
      const t = { id: uuid(), course_id: a.p_course, batch_id: null, chapter_id: null, topic_id: null, parent_test_id: null, title: 'Practice test ' + new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }), description: null, kind: 'practice', delivery: 'online', duration_minutes: Math.ceil(pool.length * 1.5), total_marks: pool.reduce((s, q) => s + Number(q.default_marks), 0), passing_marks: 0, negative_marking: 0, max_attempts: 3, opens_at: null, closes_at: null, results_visibility: 'immediate', results_published: false, status: 'published', is_targeted: true, comparison_key: null, created_by: c.uid, created_at: now() };
      db.tests.push(t); pool.forEach((q, i) => db.test_questions.push({ test_id: t.id, question_id: q.id, position: i, marks: q.default_marks })); db.test_assignments.push({ test_id: t.id, student_id: c.uid, assigned_by: c.uid, created_at: now() }); return t.id;
    }
    case 'create_retest': {
      const s = db.tests.find((x) => x.id === a.p_source); if (!s || !(isAdmin(c) || teaches(c, s.course_id))) fail('not allowed'); if (s.delivery !== 'online') fail('only online tests can be re-assigned'); if (!a.p_students?.length) fail('select at least one student');
      if (a.p_students.some((u: string) => !db.enrollments.some((e) => e.student_id === u && e.course_id === s.course_id && e.status === 'active'))) fail('all selected students must have an active enrollment in this course');
      s.comparison_key = s.comparison_key ?? 'test-' + s.id;
      const t = { ...s, id: uuid(), parent_test_id: s.id, title: 'Retest: ' + s.title, kind: 'retest', max_attempts: 1, is_targeted: true, created_by: c.uid, created_at: now(), results_published: false };
      db.tests.push(t); db.test_questions.filter((x) => x.test_id === s.id).forEach((x) => db.test_questions.push({ ...x, test_id: t.id })); a.p_students.forEach((u: string) => { db.test_assignments.push({ test_id: t.id, student_id: u, assigned_by: c.uid, created_at: now() }); notify(c, u, 'Retest assigned: ' + s.title, '/portal/student/tests'); }); return t.id;
    }
    case 'assign_revision': {
      const m = db.study_materials.find((x) => x.id === a.p_material); if (!m || !(isAdmin(c) || teaches(c, m.course_id))) fail('not allowed');
      if (!db.enrollments.some((e) => e.student_id === a.p_student && e.course_id === m!.course_id && e.status === 'active')) fail('student is not actively enrolled in this course');
      const row = { id: uuid(), student_id: a.p_student, material_id: a.p_material, topic_id: a.p_topic ?? null, note: a.p_note ?? null, assigned_by: c.uid, created_at: now(), completed_at: null }; db.revision_assignments.push(row); notify(c, a.p_student, 'Revision assigned: ' + m!.title, '/portal/student/materials'); return row.id;
    }
    default: return fail(`demo: function ${name} is not available`);
  }
}
