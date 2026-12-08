// DEMO ONLY: fictional sample data for the customer demonstration. No real people, no real payments.
import { DB, Row } from './engine';
import { gradeAttempt } from './logic';

export const DEMO_ACCOUNTS = [
  { email: 'admin@example.com', password: 'AdminDemo123!', role: 'admin', id: '00000004-0000-4000-8000-000000000001' },
  { email: 'teacher@example.com', password: 'TeacherDemo123!', role: 'teacher', id: '00000004-0000-4000-8000-000000000010' },
  { email: 'student@example.com', password: 'StudentDemo123!', role: 'student', id: '00000004-0000-4000-8000-000000000a00' },
  { email: 'staff@example.com', password: 'StaffDemo123!', role: 'staff', id: '00000004-0000-4000-8000-000000000002' },
] as const;

const id = (ns: number, n: number) => `${ns.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const FIRST = ['Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Rohan', 'Karthik', 'Ishaan', 'Siddharth', 'Nikhil', 'Rahul', 'Ananya', 'Diya', 'Meera', 'Kavya', 'Sneha', 'Isha', 'Pooja', 'Riya', 'Divya', 'Nandini', 'Harsh', 'Varun', 'Manoj', 'Tanvi', 'Aditi', 'Shreya', 'Lakshmi', 'Gautam', 'Pranav', 'Sanjana'];
const LAST = ['Menon', 'Sharma', 'Iyer', 'Reddy', 'Nair', 'Kulkarni', 'Gowda', 'Patil', 'Rao', 'Shetty', 'Joshi', 'Bhat', 'Naidu', 'Pillai', 'Hegde', 'Kamath', 'Desai', 'Murthy'];
const SLOTS = ['Morning (8:00 AM - 12:00 PM)', 'Evening (5:00 PM - 8:00 PM)'];

type QRow = [string, string, string[], string];

export function buildSeed(now = Date.now()): DB {
  const r = rng(2026);
  const db: DB = {};
  for (const t of 'profiles user_roles permissions user_permissions academic_years academic_classes subjects student_profiles teacher_profiles courses chapters topics batches teacher_assignments enrollments payments payment_events study_materials class_schedules attendance questions question_options question_answer_keys tests test_questions test_assignments test_attempts test_answers offline_marks revision_assignments enquiries announcements notifications audit_logs settings'.split(' ')) db[t] = [];
  const ago = (days: number) => new Date(now - days * 864e5).toISOString();
  const ist = (offsetDays: number, h: number, m = 0) => { const b = new Date(now + offsetDays * 864e5 + 19800000); return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate(), h, m) - 19800000).toISOString(); };
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];

  // ---- reference data
  db.academic_years.push({ id: id(1, 1), label: '2026-27', starts_on: '2026-06-01', ends_on: '2027-03-31', is_current: true });
  const classes: Row[] = [6, 7, 8, 9, 10, 11, 12].map((g) => ({ id: id(2, g), grade: g, name: g === 11 ? 'Class 11 (PU-I)' : g === 12 ? 'Class 12 (PU-II)' : `Class ${g}`, is_active: true }));
  db.academic_classes = classes;
  const SUBJ = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Hindi', 'Computer Science', 'Sanskrit'];
  db.subjects = SUBJ.map((name, i) => ({ id: id(3, i + 1), name, is_active: true }));
  const sid = (n: string) => id(3, SUBJ.indexOf(n) + 1); const cid = (g: number) => id(2, g);
  [['students.read', 'View student records'], ['students.write', 'Register and update student records'], ['enquiries.manage', 'View and manage admission enquiries'], ['enrollments.manage', 'Create enrollments, change enrollment status'], ['payments.read', 'View payment records'], ['payments.record', 'Record offline payments and approve offline enrollments'], ['attendance.mark', 'Mark and view attendance for all courses'], ['schedules.read', 'View all class schedules'], ['schedules.write', 'Create and edit class schedules'], ['reports.view', 'View reports']].forEach(([code, description]) => db.permissions.push({ code, description }));
  db.settings.push(
    { key: 'institute', value: { name: 'Akshaya Educational Foundation' }, is_public: true }, { key: 'whatsapp_number', value: '919620100322', is_public: true },
    { key: 'performance_thresholds', value: { weak_below: 40, average_below: 70 }, is_public: false }, { key: 'min_questions_for_classification', value: 5, is_public: false },
    { key: 'upload_limits', value: { max_file_mb: 25, allowed: ['pdf', 'docx', 'jpg', 'png'] }, is_public: false });

  // ---- people
  const person = (uid: string, email: string, name: string, role: string, extra: Row = {}) => {
    db.profiles.push({ id: uid, email, full_name: name, phone: '98' + String(10000000 + Math.floor(r() * 89999999)), is_active: true, created_at: ago(200), ...extra });
    db.user_roles.push({ user_id: uid, role });
  };
  person(DEMO_ACCOUNTS[0].id, 'admin@example.com', 'Meera Krishnan (Demo Admin)', 'admin');
  person(DEMO_ACCOUNTS[3].id, 'staff@example.com', 'Rohit Verma (Demo Staff)', 'staff');
  ['students.read', 'students.write', 'enquiries.manage', 'enrollments.manage', 'payments.read', 'payments.record', 'reports.view'].forEach((p) => db.user_permissions.push({ user_id: DEMO_ACCOUNTS[3].id, permission_code: p }));
  const T = [
    ['teacher@example.com', 'Priya Nair (Demo Teacher)', 'Physics'], ['arvind.rao@demo.test', 'Arvind Rao', 'Mathematics'], ['kavitha.s@demo.test', 'Kavitha Subramanian', 'Chemistry'],
    ['suresh.patil@demo.test', 'Suresh Patil', 'Biology / Computer Science'], ['anita.d@demo.test', 'Anita Deshpande', 'English'], ['mohan.das@demo.test', 'Mohan Das', 'Mathematics'], ['lakshmi.bhat@demo.test', 'Lakshmi Bhat', 'Hindi / Sanskrit'],
  ];
  const teacher = (i: number) => id(4, 0x10 + i);
  T.forEach(([email, name], i) => { person(teacher(i), email, name, 'teacher'); db.teacher_profiles.push({ user_id: teacher(i), faculty_code: `FAC-${String(i + 1).padStart(4, '0')}`, bio: `${T[i][2]} faculty, 8+ years of experience (fictional demo profile).`, show_publicly: true, archived_at: null }); });
  const rule = (t: number, s: string, g: number) => db.teacher_assignments.push({ id: id(0x1a, db.teacher_assignments.length + 1), teacher_id: teacher(t), course_id: null, subject_id: sid(s), class_id: cid(g) });
  ([[0, 'Physics', 10], [0, 'Physics', 12], [1, 'Mathematics', 10], [1, 'Mathematics', 12], [2, 'Chemistry', 10], [2, 'Chemistry', 11], [3, 'Biology', 9], [3, 'Computer Science', 9], [4, 'English', 7], [5, 'Mathematics', 6], [5, 'Mathematics', 8], [6, 'Hindi', 7], [6, 'Sanskrit', 6]] as [number, string, number][]).forEach(([t, s, g]) => rule(t, s, g));

  // ---- courses, chapters, topics, batches
  const SYL: Record<string, [string, string[]][]> = {
    Mathematics: [['Algebra', ['Linear equations', 'Quadratic equations']], ['Trigonometry', ['Trigonometric ratios', 'Heights and distances']], ['Geometry', ['Triangles', 'Circles']]],
    Physics: [['Light', ['Reflection', 'Refraction']], ['Electricity', ["Ohm's law", 'Electric power']], ['Magnetism', ['Magnetic fields', 'Electromagnetic induction']]],
    Chemistry: [['Acids, Bases and Salts', ['pH and indicators', 'Salts']], ['Metals and Non-metals', ['Reactivity series', 'Corrosion']]],
    Biology: [['Life Processes', ['Nutrition', 'Respiration']], ['Heredity', ['Genes', 'Evolution']]],
    English: [['Prose', ['Comprehension', 'Vocabulary']], ['Grammar', ['Tenses', 'Writing skills']]],
    Hindi: [['Gadya', ['Kahani', 'Nibandh']], ['Vyakaran', ['Sandhi', 'Samas']]],
    'Computer Science': [['Programming Basics', ['Variables', 'Loops']], ['Internet Safety', ['Passwords', 'Etiquette']]],
    Sanskrit: [['Shabdaroopa', ['Rama shabda', 'Hari shabda']], ['Dhatu', ['Gam dhatu', 'Pat dhatu']]],
  };
  const COURSES: [string, string, number, 'online' | 'offline', number, string, number, string][] = [
    ['MAT10', 'Mathematics', 10, 'online', 14000, 'published', 1, 'Complete Class 10 Mathematics for State, CBSE and ICSE with weekly tests.'],
    ['PHY10', 'Physics', 10, 'online', 14000, 'published', 0, 'Light, electricity and magnetism with numerical practice and weekly tests.'],
    ['CHE10', 'Chemistry', 10, 'offline', 13000, 'published', 2, 'Classroom Chemistry with lab demonstrations, notes and tests.'],
    ['MAT08', 'Mathematics', 8, 'offline', 10000, 'published', 5, 'Foundation Mathematics for Class 8: JEE-ready thinking from the start.'],
    ['BIO09', 'Biology', 9, 'online', 11000, 'published', 3, 'Life processes, heredity and evolution with diagrams and quizzes.'],
    ['ENG07', 'English', 7, 'offline', 8000, 'published', 4, 'Reading, grammar and writing skills for Class 7.'],
    ['PHY12', 'Physics', 12, 'online', 28000, 'published', 0, 'PU-II Physics for boards, NEET and JEE with objective tests.'],
    ['CHE11', 'Chemistry', 11, 'offline', 26000, 'published', 2, 'PU-I Chemistry: physical, organic and inorganic, small batches.'],
    ['MAT12', 'Mathematics', 12, 'online', 28000, 'published', 1, 'PU-II Mathematics: calculus, vectors and probability.'],
    ['CSC09', 'Computer Science', 9, 'online', 9000, 'published', 3, 'Programming basics and safe internet use.'],
    ['MAT06', 'Mathematics', 6, 'offline', 7000, 'published', 5, 'Number sense, fractions and geometry for Class 6.'],
    ['HIN07', 'Hindi', 7, 'online', 7000, 'draft', 6, 'Hindi grammar and literature (draft: not yet public).'],
    ['SAN06', 'Sanskrit', 6, 'offline', 6000, 'published', 6, 'Introduction to Sanskrit shabda and dhatu roop.'],
  ];
  const course: Record<string, Row> = {}; const chapters: Record<string, Row[]> = {}; const topics: Record<string, Row[]> = {};
  const lead: Record<string, number> = {};
  COURSES.forEach(([code, subj, g, mode, fee, status, t, desc], i) => {
    lead[code] = t;
    const c = { id: id(5, i + 1), code, slug: code.toLowerCase(), title: `${subj} - ${classes.find((x) => x.grade === g)!.name}`, description: desc, thumbnail_path: null, class_id: cid(g), subject_id: sid(subj), academic_year_id: id(1, 1), board: i % 3 === 0 ? 'CBSE' : i % 3 === 1 ? 'State' : null, mode, fee_paise: fee * 100, duration_text: g >= 11 ? '10 months' : '9 months', starts_on: '2026-06-15', ends_on: '2027-03-15', enrollment_opens_on: null, enrollment_closes_on: null, max_seats: mode === 'offline' ? 30 : null, schedule_summary: mode === 'online' ? 'Mon-Sat live classes on Google Meet' : 'Mon-Sat classroom, Ramamurthy Nagar', venue: mode === 'offline' ? `Room ${(i % 5) + 1}, Ramamurthy Nagar campus` : null, status, published_at: status === 'published' ? ago(150) : null, created_by: DEMO_ACCOUNTS[0].id, created_at: ago(160) };
    db.courses.push(c); course[code] = c; chapters[code] = []; topics[code] = [];
    (SYL[subj] ?? []).forEach(([ct, tps], ci) => {
      const ch = { id: id(6, i * 10 + ci + 1), course_id: c.id, title: ct, position: ci + 1 }; db.chapters.push(ch); chapters[code].push(ch);
      tps.forEach((tt, ti) => { const tp = { id: id(7, (i * 10 + ci) * 10 + ti + 1), chapter_id: ch.id, title: tt, position: ti + 1 }; db.topics.push(tp); topics[code].push(tp); });
    });
    SLOTS.forEach((s, bi) => db.batches.push({ id: id(8, i * 2 + bi + 1), course_id: c.id, name: s.split(' ')[0], timings: s, capacity: 30, is_active: true }));
  });
  const batchOf = (code: string, k: number) => db.batches.filter((b) => b.course_id === course[code].id)[k % 2].id;
  const topicId = (code: string, title: string) => topics[code].find((t) => t.title === title)!;
  const chapterOf = (code: string, title: string) => chapters[code].find((c) => c.title === title)!;

  // ---- students (66)
  const perClass: Record<number, number> = { 6: 7, 7: 8, 8: 9, 9: 10, 10: 14, 11: 9, 12: 9 };
  const byGrade: Record<number, string[]> = {};
  const coursesForGrade = (g: number) => COURSES.filter((c) => c[2] === g && c[5] === 'published').map((c) => c[0]);
  let n = 0; const skill: Record<string, number> = {};
  for (const g of [6, 7, 8, 9, 10, 11, 12]) {
    byGrade[g] = [];
    for (let k = 0; k < perClass[g]; k++, n++) {
      const demo = g === 10 && k === 0; const uid = demo ? DEMO_ACCOUNTS[2].id : id(4, 0x100 + n);
      const name = demo ? 'Aarav Menon' : `${FIRST[(n * 7) % FIRST.length]} ${LAST[(n * 5 + 3) % LAST.length]}`;
      const email = demo ? 'student@example.com' : `${name.toLowerCase().replace(' ', '.')}${n}@students.demo.test`;
      const reg = Math.floor(10 + r() * 170);
      person(uid, email, name, 'student', { created_at: ago(reg) });
      db.student_profiles.push({ user_id: uid, student_code: `STU-${String(n + 1).padStart(5, '0')}`, class_id: cid(g), academic_year_id: id(1, 1), guardian_name: `${pick(FIRST)} ${name.split(' ')[1]}`, guardian_phone: '99' + String(10000000 + Math.floor(r() * 89999999)), guardian_consent_at: ago(reg), consent_version: 'v1', archived_at: null, created_at: ago(reg) });
      byGrade[g].push(uid); skill[uid] = demo ? 0.5 : 0.3 + r() * 0.6;
      for (const code of coursesForGrade(g)) {
        if (demo && code === 'CHE10') continue;                 // left open so the presenter can enrol live
        const roll = r(); const core = code === 'PHY10' || code === 'MAT10';
        if (!demo && roll > 0.93 && !core) continue;
        const pending = !demo && roll > 0.85 && !core; const enrId = id(9, db.enrollments.length + 1);
        const regd = Math.min(reg, 150);
        db.enrollments.push({ id: enrId, student_id: uid, course_id: course[code].id, batch_id: batchOf(code, n), status: pending ? 'pending' : 'active', valid_from: pending ? null : ago(regd - 1), valid_until: '2027-03-16T00:00:00.000Z', activated_at: pending ? null : ago(regd - 1), approved_by: pending ? null : DEMO_ACCOUNTS[0].id, status_reason: null, created_at: ago(regd) });
        if (!pending) {
          const online = r() < 0.6;
          db.payments.push({ id: id(10, db.payments.length + 1), student_id: uid, course_id: course[code].id, enrollment_id: enrId, amount_paise: course[code].fee_paise, currency: 'INR', method: online ? 'razorpay' : pick(['cash', 'upi_offline']), status: 'captured', razorpay_order_id: online ? `demo_order_${n}_${code}` : null, razorpay_payment_id: online ? `demo_pay_${n}_${code}` : null, receipt_no: `DEMO-2026-${String(db.payments.length + 1).padStart(6, '0')}`, reference: online ? 'DEMO SIMULATED' : 'DEMO RECORD', failure_reason: null, recorded_by: online ? null : DEMO_ACCOUNTS[3].id, captured_at: ago(regd - 1), created_at: ago(regd - 1) });
        }
      }
    }
  }
  db.enrollments.filter((e) => e.status === 'pending').slice(0, 3).forEach((e, i) => db.payments.push({ id: id(10, 900 + i), student_id: e.student_id, course_id: e.course_id, enrollment_id: e.id, amount_paise: db.courses.find((c) => c.id === e.course_id)!.fee_paise, currency: 'INR', method: 'razorpay', status: i === 0 ? 'failed' : 'pending', razorpay_order_id: `demo_order_x${i}`, razorpay_payment_id: null, receipt_no: null, reference: 'DEMO SIMULATED', failure_reason: i === 0 ? 'Simulated: payment cancelled by user' : null, recorded_by: null, captured_at: null, created_at: ago(2 + i) }));

  // ---- materials
  const mat = (code: string, ch: Row | null, tp: Row | null, title: string, category: string, kind = 'pdf', status = 'published') => {
    const c = course[code]; const i = db.study_materials.length + 1;
    db.study_materials.push({ id: id(11, i), course_id: c.id, chapter_id: ch?.id ?? null, topic_id: tp?.id ?? null, title, description: null, category, kind, storage_path: kind === 'link' ? null : `${c.id}/demo-${i}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`, external_url: kind === 'link' ? 'https://www.khanacademy.org/' : null, file_size_bytes: 150000 + Math.floor(r() * 900000), mime_type: kind === 'link' ? null : 'application/pdf', status, uploaded_by: teacher(lead[code]), created_at: ago(Math.floor(5 + r() * 100)) });
  };
  for (const [code, , , , , status] of COURSES) {
    if (status !== 'published') continue;
    chapters[code].forEach((ch, i) => { mat(code, ch, null, `${ch.title}: chapter notes`, 'notes'); if (i === 0) mat(code, ch, null, `${ch.title}: practice worksheet`, 'assignment'); });
    mat(code, null, null, 'Previous year question paper (2025)', 'question_paper'); mat(code, null, null, 'Model question paper: unit test', 'question_paper'); mat(code, null, null, 'Recommended video lessons', 'resource', 'link');
    if (chapters[code][0]) mat(code, chapters[code][0], null, 'Draft: upcoming chapter summary', 'notes', 'pdf', 'draft');
  }
  mat('PHY10', chapterOf('PHY10', 'Light'), topicId('PHY10', 'Refraction'), 'Refraction: revision notes and solved examples', 'notes');
  mat('PHY10', chapterOf('PHY10', 'Light'), topicId('PHY10', 'Refraction'), 'Refraction: 20 practice numericals', 'assignment');
  mat('PHY10', chapterOf('PHY10', 'Light'), topicId('PHY10', 'Reflection'), 'Reflection: mirror formula cheat-sheet', 'notes');
  mat('MAT10', chapterOf('MAT10', 'Algebra'), topicId('MAT10', 'Quadratic equations'), 'Quadratic equations: methods and tricks', 'notes');

  // ---- schedules + attendance
  COURSES.forEach(([code, , , mode, , status], i) => {
    if (status !== 'published') return; const c = course[code]; const hour = 9 + (i % 8);
    [-10, -7, -3, 1, 3, 6].forEach((d, k) => {
      const tl = topics[code]; const sch = { id: id(12, i * 10 + k + 1), course_id: c.id, batch_id: null, teacher_id: teacher(lead[code]), chapter_id: chapters[code][k % Math.max(1, chapters[code].length)]?.id ?? null, topic: `${tl.length ? tl[k % tl.length].title : 'Revision'}${d < 0 ? '' : ' (upcoming)'}`, starts_at: ist(d, hour, 0), ends_at: ist(d, hour + 1, 0), meeting_url: mode === 'online' ? `https://meet.google.com/aks-demo-${code.toLowerCase()}` : null, location: mode === 'offline' ? c.venue : null, status: 'scheduled', created_by: teacher(lead[code]), created_at: ago(20) };
      db.class_schedules.push(sch);
      if (d < 0) db.enrollments.filter((e) => e.course_id === c.id && e.status === 'active').forEach((e) => { const x = r(); db.attendance.push({ id: id(13, db.attendance.length + 1), class_schedule_id: sch.id, enrollment_id: e.id, status: x < 0.78 ? 'present' : x < 0.9 ? 'late' : 'absent', marked_by: teacher(lead[code]), marked_at: sch.ends_at }); });
    });
  });

  // ---- question bank
  const mk = (subject: string, code: string, ch: string, tp: string, body: string, correct: string, wrong: string[], explanation: string) => {
    const qid = id(14, db.questions.length + 1); const opts = [...wrong]; opts.splice(Math.floor(r() * 4), 0, correct);
    db.questions.push({ id: qid, subject_id: sid(subject), chapter_id: chapterOf(code, ch).id, topic_id: topicId(code, tp).id, body, difficulty: 'medium', default_marks: 1, is_active: true, created_by: teacher(subject === 'Physics' ? 0 : subject === 'Mathematics' ? 1 : 2), created_at: ago(40) });
    const oi = opts.map((b, i) => ({ id: id(15, db.question_options.length + 1 + i), question_id: qid, position: i + 1, body: b })); db.question_options.push(...oi);
    db.question_answer_keys.push({ question_id: qid, correct_option_id: oi[opts.indexOf(correct)].id, explanation });
    return qid;
  };
  const bank = (subject: string, code: string, ch: string, tp: string, rows: QRow[]) => rows.map(([q, c, w, e]) => mk(subject, code, ch, tp, q, c, w, e));
  const phyLight = [
    ...bank('Physics', 'PHY10', 'Light', 'Reflection', [['The angle of incidence is 35°. What is the angle of reflection?', '35°', ['55°', '70°', '0°'], 'Law of reflection: angle of incidence = angle of reflection.'], ['Which mirror is used as a rear-view mirror in vehicles?', 'Convex mirror', ['Concave mirror', 'Plane mirror', 'Cylindrical mirror'], 'A convex mirror gives an upright, diminished image and a wide field of view.'], ['The image formed by a plane mirror is', 'virtual and the same size', ['real and magnified', 'virtual and diminished', 'real and the same size'], 'Plane mirrors form virtual, erect images equal in size to the object.'], ['A ray passing through the centre of curvature of a concave mirror retraces its path because it', 'falls normally on the mirror', ['is parallel to the axis', 'passes through the focus', 'falls at the pole'], 'A ray along the normal has zero angle of incidence, so it reflects back along itself.']]),
    ...bank('Physics', 'PHY10', 'Light', 'Refraction', [['Light bends towards the normal when it passes from', 'air into glass', ['glass into air', 'glass into glass of equal index', 'vacuum into vacuum'], 'Going to a denser medium slows light, bending it towards the normal.'], ['The refractive index of a medium equals', 'speed of light in vacuum / speed in the medium', ['speed in the medium / speed in vacuum', 'speed in vacuum × speed in the medium', 'speed in vacuum − speed in the medium'], 'n = c / v.'], ['A convex lens of focal length 20 cm has power', '+5 D', ['+0.5 D', '+20 D', '-5 D'], 'P = 1/f (metres) = 1/0.2 = +5 D.'], ['A pencil looks bent in a glass of water because of', 'refraction', ['reflection', 'dispersion', 'diffraction'], 'Light changes direction at the water-air boundary.']])];
  const phyElec = [
    ...bank('Physics', 'PHY10', 'Electricity', "Ohm's law", [['A 6 V battery is connected across a 3 ohm resistor. The current is', '2 A', ['18 A', '0.5 A', '9 A'], 'I = V / R = 6 / 3 = 2 A.'], ["Ohm's law states that at constant temperature, V is", 'directly proportional to I', ['inversely proportional to I', 'independent of I', 'proportional to I squared'], 'V = IR, so V ∝ I.'], ['The resistance of a wire increases when its', 'length increases', ['area increases', 'length decreases', 'temperature falls'], 'R = ρL/A.'], ['Two 4 ohm resistors in parallel have an equivalent resistance of', '2 ohm', ['8 ohm', '4 ohm', '16 ohm'], '1/R = 1/4 + 1/4 = 1/2.']]),
    ...bank('Physics', 'PHY10', 'Electricity', 'Electric power', [['Electric power P equals', 'V × I', ['V / I', 'I / V', 'V + I'], 'P = VI.'], ['A 100 W bulb runs for 10 hours. Energy used in kWh is', '1', ['10', '0.1', '100'], '100 W × 10 h = 1000 Wh = 1 kWh.'], ['The unit of electrical energy used for billing is the', 'kilowatt-hour', ['watt', 'volt', 'ampere'], '1 kWh = 1 "unit" of electricity.'], ['A 2 kW heater works for 30 minutes. Energy consumed is', '1 kWh', ['2 kWh', '0.5 kWh', '60 kWh'], '2 kW × 0.5 h = 1 kWh.']])];
  const lin = [0, 1, 2, 3].flatMap((i) => { const a = 2 + i, x = 3 + i * 2, b = 4 + i; return bank('Mathematics', 'MAT10', 'Algebra', 'Linear equations', [[`Solve for x: ${a}x + ${b} = ${a * x + b}`, String(x), [String(x + 1), String(x - 1), String(x + 3)], `${a}x = ${a * x}, so x = ${x}.`]]); });
  const quad = ([[2, 3], [1, 4], [3, 5], [2, 7]] as [number, number][]).flatMap(([p, q]) => bank('Mathematics', 'MAT10', 'Algebra', 'Quadratic equations', [[`The roots of x² − ${p + q}x + ${p * q} = 0 are`, `${p} and ${q}`, [`${p + 1} and ${q}`, `-${p} and -${q}`, `${p} and ${q + 2}`], `Sum = ${p + q} and product = ${p * q}, so the roots are ${p} and ${q}.`]]));
  const trig = bank('Mathematics', 'MAT10', 'Trigonometry', 'Trigonometric ratios', [['The value of sin 30° is', '1/2', ['√3/2', '1', '0'], 'sin 30° = 1/2.'], ['The value of tan 45° is', '1', ['0', '√3', '1/2'], 'tan 45° = 1.'], ['sin²θ + cos²θ equals', '1', ['0', '2', 'tan²θ'], 'Fundamental identity.'], ['cos 60° equals', '1/2', ['√3/2', '1', '0'], 'cos 60° = 1/2.']]);
  const hts = bank('Mathematics', 'MAT10', 'Trigonometry', 'Heights and distances', [['A tower casts a shadow equal to its height. The sun elevation is', '45°', ['30°', '60°', '90°'], 'tan θ = 1, so θ = 45°.'], ['From 20 m away the angle of elevation of a tower top is 45°. Height is', '20 m', ['10 m', '40 m', '20√3 m'], 'height = 20 × tan 45° = 20 m.'], ['The angle of elevation is measured from the', 'horizontal', ['vertical', 'ground slope', 'observer’s eye to the sky'], 'Elevation is measured above the horizontal line of sight.'], ['If the angle of elevation increases as you walk towards a tower, your distance from it', 'decreases', ['increases', 'stays the same', 'cannot be known'], 'Closer to the tower means a steeper angle.']]);
  const chem = [...bank('Chemistry', 'CHE10', 'Acids, Bases and Salts', 'pH and indicators', [['The pH of a neutral solution at 25°C is', '7', ['0', '14', '1'], 'Neutral: pH 7.'], ['Litmus turns red in', 'an acid', ['a base', 'water', 'a salt solution'], 'Blue litmus turns red in acid.'], ['Which has the lowest pH?', 'Hydrochloric acid', ['Pure water', 'Milk of magnesia', 'Baking soda solution'], 'Strong acids have very low pH.'], ['Phenolphthalein turns ___ in bases', 'pink', ['blue', 'green', 'yellow'], 'Colourless in acid, pink in base.']]),
    ...bank('Chemistry', 'CHE10', 'Acids, Bases and Salts', 'Salts', [['Common salt is formed by neutralising', 'HCl and NaOH', ['H2SO4 and NaOH', 'HNO3 and KOH', 'CH3COOH and NH3'], 'HCl + NaOH → NaCl + H2O.'], ['Baking soda is', 'NaHCO3', ['Na2CO3', 'NaOH', 'NaCl'], 'Sodium hydrogen carbonate.'], ['Plaster of Paris is', 'CaSO4·½H2O', ['CaSO4·2H2O', 'CaCO3', 'CaO'], 'Hemihydrate of calcium sulphate.'], ['Washing soda is', 'Na2CO3·10H2O', ['NaHCO3', 'NaOH', 'NaCl'], 'Sodium carbonate decahydrate.']])];

  // ---- tests
  const mkTest = (code: string, title: string, qs: string[], o: Row, marks = 2) => {
    const t: Row = { id: id(16, db.tests.length + 1), course_id: course[code].id, batch_id: null, chapter_id: null, topic_id: null, parent_test_id: null, title, description: null, kind: 'exam', delivery: 'online', duration_minutes: 20, total_marks: qs.length * marks, passing_marks: 0, negative_marking: 0.25, max_attempts: 2, opens_at: null, closes_at: null, results_visibility: 'manual', results_published: false, status: 'published', is_targeted: false, comparison_key: null, created_by: teacher(lead[code]), created_at: ago(30), ...o };
    qs.forEach((q, i) => db.test_questions.push({ test_id: t.id, question_id: q, position: i, marks }));
    db.tests.push(t); return t;
  };
  const T1 = mkTest('PHY10', 'Light: Reflection and Refraction Test', phyLight, { passing_marks: 8, results_published: true, comparison_key: 'phy10-light', max_attempts: 2 });
  const T2 = mkTest('PHY10', 'Electricity Quick Quiz', phyElec, { passing_marks: 8, results_published: false, max_attempts: 1, duration_minutes: 15 });
  const T3 = mkTest('MAT10', 'Algebra and Trigonometry: Test 1', [...lin, ...quad, ...trig, ...hts], { passing_marks: 6, results_published: true, comparison_key: 'mat10-t1', max_attempts: 3, duration_minutes: 30 }, 1);
  mkTest('CHE10', 'Acids, Bases and Salts (draft)', chem, { status: 'draft', passing_marks: 8 });
  const T5: Row = { id: id(16, 50), course_id: course.MAT10.id, batch_id: null, chapter_id: null, topic_id: null, parent_test_id: null, title: 'Mid-term examination (written on paper)', description: 'Offline paper; marks entered by the teacher.', kind: 'exam', delivery: 'offline', duration_minutes: null, total_marks: 50, passing_marks: 20, negative_marking: 0, max_attempts: 1, opens_at: null, closes_at: null, results_visibility: 'manual', results_published: true, status: 'published', is_targeted: false, comparison_key: null, created_by: teacher(1), created_at: ago(12) };
  db.tests.push(T5);

  // ---- attempts (demo student has a deliberate story; others use a skill-based random model)
  const attempt = (t: Row, student: string, no: number, daysAgo: number, how: (i: number) => 'right' | 'wrong' | 'skip') => {
    const a: Row = { id: id(17, db.test_attempts.length + 1), test_id: t.id, student_id: student, attempt_no: no, status: 'in_progress', started_at: ago(daysAgo), expires_at: ago(daysAgo - 0.02), submitted_at: null, score: null, total_marks: null, correct_count: null, wrong_count: null, unattempted_count: null };
    db.test_attempts.push(a);
    db.test_questions.filter((x) => x.test_id === t.id).forEach((tq, i) => {
      const h = how(i); if (h === 'skip') return;
      const key = db.question_answer_keys.find((k) => k.question_id === tq.question_id)!;
      const opts = db.question_options.filter((o) => o.question_id === tq.question_id);
      db.test_answers.push({ attempt_id: a.id, question_id: tq.question_id, selected_option_id: h === 'right' ? key.correct_option_id : opts.find((o) => o.id !== key.correct_option_id)!.id, is_correct: null, marks_awarded: null, answered_at: a.started_at });
    });
    gradeAttempt(db, a.id);
  };
  const DEMO = DEMO_ACCOUNTS[2].id;
  const pat = (bits: string) => (i: number) => (bits[i] === '1' ? 'right' : bits[i] === '0' ? 'wrong' : 'skip') as 'right' | 'wrong' | 'skip';
  attempt(T1, DEMO, 1, 12, pat('11110010'));      // Reflection 4/4, Refraction 1/4
  attempt(T1, DEMO, 2, 5, pat('11101100'));       // Reflection 3/4, Refraction 2/4 -> Refraction stays weak overall
  attempt(T3, DEMO, 1, 9, pat('1111101011001100')); // weak in quadratic equations
  attempt(T3, DEMO, 2, 3, pat('1111111011101110'));
  for (const uid of byGrade[10]) {
    if (uid === DEMO) continue; const sk = skill[uid];
    for (const [t, d] of [[T1, 10], [T2, 6], [T3, 8]] as [Row, number][]) {
      if (r() < 0.12) continue; attempt(t, uid, 1, d + Math.floor(r() * 3), () => { const x = r(); return x < sk ? 'right' : x < sk + 0.08 ? 'skip' : 'wrong'; });
    }
    db.offline_marks.push({ id: id(18, db.offline_marks.length + 1), test_id: T5.id, student_id: uid, marks_obtained: Math.round(15 + sk * 33), remarks: null, entered_by: teacher(1), created_at: ago(11) });
  }
  db.offline_marks.push({ id: id(18, 99), test_id: T5.id, student_id: DEMO, marks_obtained: 36, remarks: 'Good improvement in algebra', entered_by: teacher(1), created_at: ago(11) });

  // ---- enquiries, announcements, notifications
  const ENQ: [string, number, string, string, string][] = [['Ananya Rao', 10, 'Board + NEET (PCMB)', 'new', 'Interested in the evening batch. Please call after 6 PM.'], ['Rohit Sharma', 8, 'JEE & NEET Foundation (Grade 8)', 'contacted', 'Asked about fees and hostel.'], ['Sana Fathima', 12, 'Board + JEE (PCMC)', 'interested', 'Visited campus on Saturday.'], ['Vikram Gowda', 9, 'Regular Coaching (Grades 9-12)', 'new', ''], ['Pooja Hegde', 11, 'Board + NEET (PCMB)', 'enrolled', 'Joined PU-I batch.'], ['Imran Khan', 10, 'Regular Coaching (Grades 9-12)', 'closed', 'Moved to another city.'], ['Deepa Nair', 7, 'Regular Coaching (Grades 9-12)', 'new', 'Wants online classes.'], ['Karan Joshi', 12, 'Board + JEE (PCMC)', 'contacted', ''], ['Lavanya Iyer', 6, 'Regular Coaching (Grades 9-12)', 'new', 'Weekend demo class?'], ['Tarun Reddy', 10, 'Board + NEET (PCMB)', 'interested', 'Comparing two institutes.'], ['Fiza Ali', 9, 'Regular Coaching (Grades 9-12)', 'new', ''], ['Gopal Murthy', 8, 'JEE & NEET Foundation (Grade 8)', 'contacted', 'Call back Monday.']];
  ENQ.forEach(([name, grade, course_, status, message], i) => db.enquiries.push({ id: id(19, i + 1), student_name: name, phone: '97' + String(10000000 + i * 7311), email: null, grade, interested_course: course_, interested_subject: null, mode_preference: i % 2 ? 'online' : 'offline', preferred_batch: null, message: message || null, status, internal_notes: status === 'contacted' ? 'Called once; will follow up.' : null, assigned_to: null, source: 'website', created_at: ago(i * 3 + 1), updated_at: ago(i * 3 + 1) }));
  ([['Unit test next week', 'Light unit test for Class 10 Physics is on Friday. Revise reflection and refraction.', 'PHY10', 0], ['Holiday notice', 'The institute will remain closed on Sunday and the following Monday.', null, 0], ['New study material', 'Quadratic equations tricks uploaded for Class 10 Maths.', 'MAT10', 1], ['Fee reminder', 'Please clear the second instalment before the 10th.', null, 0], ['Maths test results', 'Test 1 results are published. Check your performance page.', 'MAT10', 1]] as [string, string, string | null, number][]).forEach(([title, body, code, t], i) => db.announcements.push({ id: id(20, i + 1), title, body, course_id: code ? course[code].id : null, batch_id: null, is_pinned: i === 0, published_at: ago(i * 2 + 1), expires_at: null, created_by: code ? teacher(t) : DEMO_ACCOUNTS[0].id, created_at: ago(i * 2 + 1) }));
  ['Welcome to Akshaya Education (demo)', 'Light unit test results published', 'New study material: Refraction revision notes', 'Upcoming class: Physics tomorrow', 'Payment confirmed (SIMULATED)'].forEach((title, i) => db.notifications.push({ id: id(21, i + 1), user_id: DEMO, type: 'info', title, body: null, link: null, read_at: i > 2 ? ago(1) : null, created_at: ago(i + 1) }));
  return db;
}
