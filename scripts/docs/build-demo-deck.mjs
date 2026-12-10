// Customer-facing presentation: presentations/Akshaya_Education_Application_Demo.pptx + .pdf (+ preview PNGs for QA)
// One slide specification -> pptxgenjs (PPTX) and HTML (PDF via Chromium + preview images).
import pptxgen from 'pptxgenjs';
import { chromium } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SH = join(root, 'docs', 'images', 'demo-deck'); const LOGO = join(root, 'assets', 'logo.png');
const NAVY = '12324A', NAVY2 = '0C2234', GOLD = 'E0A82E', CREAM = 'FBF7EC', INK = '1D2B36', MUTED = '5A6B77', WHITE = 'FFFFFF', LINE = 'D9D3C0', GOLDSOFT = 'FBEFCB';
const W = 13.333, H = 7.5, FONT = 'Calibri';
const pngSize = (p) => { const b = readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
const fit = (p, bx, by, bw, bh) => { const s = pngSize(p); const k = Math.min(bw / s.w, bh / s.h); const w = s.w * k, h = s.h * k; return { x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h }; };

const slides = [];
const add = (bg = WHITE, notes = '') => { const s = { bg, els: [], notes }; slides.push(s); return s; };
const rect = (s, x, y, w, h, fill, o = {}) => s.els.push({ t: 'rect', x, y, w, h, fill, line: o.line, radius: o.radius ?? 0 });
const text = (s, x, y, w, h, content, o = {}) => s.els.push({ t: 'text', x, y, w, h, content, size: o.size ?? 16, bold: o.bold, color: o.color ?? INK, align: o.align ?? 'left', valign: o.valign ?? 'top', bullets: o.bullets, spaceAfter: o.spaceAfter ?? 6 });
const img = (s, path, x, y, w, h, alt = '') => s.els.push({ t: 'img', path, ...fit(path, x, y, w, h), alt });
const shot = (s, name, x, y, w, h, alt) => { const p = join(SH, name + '.png'); const f = fit(p, x, y, w, h); rect(s, f.x - 0.04, f.y - 0.04, f.w + 0.08, f.h + 0.08, WHITE, { line: LINE, radius: 0.06 }); s.els.push({ t: 'img', path: p, ...f, alt }); return f; };
const phone = (s, name, x, y, h, alt) => { const p = join(SH, name + '.png'); const sz = pngSize(p); const ih = h - 0.24, iw = ih * sz.w / sz.h; rect(s, x, y, iw + 0.24, h, NAVY2, { radius: 0.28 }); s.els.push({ t: 'img', path: p, x: x + 0.12, y: y + 0.12, w: iw, h: ih, alt }); return iw + 0.24; };

let n = 0;
function content(title, sub, notes) {
  const s = add(WHITE, notes); n++;
  text(s, 0.6, 0.35, W - 1.2, 0.75, title, { size: 34, bold: true, color: NAVY, valign: 'middle' });
  if (sub) text(s, 0.6, 1.05, W - 1.2, 0.4, sub, { size: 17, color: MUTED });
  text(s, 0.6, H - 0.42, 6, 0.3, 'Akshaya Education', { size: 11, color: MUTED });
  text(s, W - 1.6, H - 0.42, 1.0, 0.3, String(slides.length), { size: 11, color: MUTED, align: 'right' });
  return s;
}
const sample = (s, x, y, w = 5) => text(s, x, y, w, 0.3, 'Sample data for illustration', { size: 12, color: '8A6D1D', bold: true });
const bulletsBox = (s, x, y, w, h, title, items, size = 17) => { text(s, x, y, w, 0.5, title, { size: 21, bold: true, color: NAVY }); text(s, x, y + 0.55, w, h - 0.55, items, { size, bullets: true, spaceAfter: 9 }); };

// ============================================================ 1 title
{
  const s = add(NAVY2, 'Welcome. This is a short walk-through of the complete platform. All names and records shown are sample data.');
  rect(s, 0.7, 0.8, 3.0, 1.2, WHITE, { radius: 0.15 }); img(s, LOGO, 0.85, 0.9, 2.7, 1.0, 'Akshaya Educational Foundation logo');
  text(s, 0.7, 2.8, 12, 1.1, 'Akshaya Education', { size: 58, bold: true, color: WHITE });
  text(s, 0.7, 3.95, 12, 0.9, 'Digital Learning and Education Management Platform', { size: 30, bold: true, color: GOLD });
  text(s, 0.7, 6.3, 12, 0.5, 'Application demonstration. Names and records shown are illustrative sample data.', { size: 16, color: 'CADCFC' });
}

// ============================================================ 2 overview + enrolment journey
{
  const s = content('One platform for your whole institute', 'From the first website visit to exam results, everything is connected.', 'Walk through the six steps left to right. Stress that in this demo the online payment is simulated until the payment gateway account is connected.');
  const steps = [['1', 'Visit website', 'Browse online and offline courses'], ['2', 'Register', 'Student creates a secure account'], ['3', 'Choose course', 'Pick the course and batch'], ['4', 'Pay', 'Online, or at the institute'], ['5', 'Get access', 'Course appears in the student’s portal'], ['6', 'Learn', 'Notes, classes, exams, results']];
  steps.forEach(([k, h, t], i) => { const x = 0.6 + i * 2.05; rect(s, x, 1.65, 1.9, 2.35, i === 3 ? GOLDSOFT : CREAM, { radius: 0.12 }); rect(s, x + 0.15, 1.8, 0.5, 0.5, i === 3 ? GOLD : NAVY, { radius: 0.25 }); text(s, x + 0.15, 1.8, 0.5, 0.5, k, { size: 18, bold: true, color: i === 3 ? NAVY2 : WHITE, align: 'center', valign: 'middle' }); text(s, x + 0.15, 2.4, 1.65, 0.45, h, { size: 17, bold: true, color: NAVY }); text(s, x + 0.15, 2.85, 1.65, 1.1, t, { size: 14, color: INK }); });
  rect(s, 0.6, 4.25, 5.95, 1.55, NAVY, { radius: 0.12 }); text(s, 0.85, 4.35, 5.5, 0.45, 'Management Portal', { size: 21, bold: true, color: GOLD }); text(s, 0.85, 4.85, 5.5, 0.9, 'For the administrator and teachers: students, courses, payments, classes, exams, reports.', { size: 15, color: WHITE });
  rect(s, 6.78, 4.25, 5.95, 1.55, NAVY, { radius: 0.12 }); text(s, 7.03, 4.35, 5.5, 0.45, 'Student Portal', { size: 21, bold: true, color: GOLD }); text(s, 7.03, 4.85, 5.5, 0.9, 'For registered students: courses, notes, online classes, tests, results and progress.', { size: 15, color: WHITE });
  rect(s, 0.6, 6.0, W - 1.2, 0.8, GOLDSOFT, { radius: 0.1 });
  text(s, 0.85, 6.0, W - 1.7, 0.8, 'In this demonstration, online payments are simulated. They work for real once your payment gateway account is connected.', { size: 16, bold: true, color: '6B5212', valign: 'middle' });
}

// ============================================================ 3 website
{
  const s = content('Your professional website, now connected', 'Students browse courses and send admission enquiries. A Login button opens the application.', 'These are the actual pages of your existing website. Nothing about its design was changed; only a Login button was added.');
  const pages = [['home', 'Home'], ['about', 'About'], ['courses', 'Courses'], ['admission', 'Admissions'], ['testimonials', 'Testimonials'], ['gallery', 'Gallery'], ['results', 'Results'], ['contact', 'Contact']];
  pages.forEach(([f, l], i) => { const col = i % 4, row = Math.floor(i / 4); const x = 0.6 + col * 3.07, y = 1.6 + row * 2.55; shot(s, 'site-' + f, x, y, 2.9, 1.8, l + ' page'); text(s, x, y + 1.88, 2.9, 0.4, l, { size: 17, bold: true, color: NAVY, align: 'center' }); });
  text(s, 0.6, 6.7, W - 1.2, 0.35, '', { size: 12 });
}

// ============================================================ 4 management
{
  const s = content('Management Portal: administrator view', 'One dashboard to run the institute.', 'The numbers are live counts from the platform. Here they come from sample data.');
  shot(s, 'admin-dashboard', 0.6, 1.6, 7.9, 4.95, 'Admin dashboard'); sample(s, 0.6, 6.62);
  bulletsBox(s, 8.85, 1.6, 4.0, 5.0, 'The administrator can', ['Manage students', 'Manage teachers', 'Create courses', 'Manage admissions', 'Monitor payments', 'Schedule classes', 'View reports'], 18);
}

// ============================================================ 5 teacher
{
  const s = content('Teacher access: only what is assigned', 'Teachers use the same Management Portal with a restricted menu.', 'Stress that a teacher cannot see other teachers’ courses, payments or settings.');
  shot(s, 'teacher-dashboard', 0.6, 1.6, 7.0, 4.4, 'Teacher dashboard'); sample(s, 0.6, 6.1);
  text(s, 7.95, 1.6, 4.9, 0.5, 'How it works', { size: 21, bold: true, color: NAVY });
  text(s, 7.95, 2.15, 4.9, 3.6, ['Admin creates the teacher account', 'Admin assigns subjects, classes and courses', 'Teacher logs in with individual credentials', 'Teacher uploads notes and question papers', 'Teacher schedules classes', 'Teacher runs exams and sees student performance'], { size: 16, bullets: true, spaceAfter: 8 });
  rect(s, 7.95, 5.75, 4.9, 1.05, GOLDSOFT, { radius: 0.1 }); text(s, 8.1, 5.75, 4.6, 1.05, 'Teachers can only access their assigned courses.', { size: 17, bold: true, color: '6B5212', valign: 'middle' });
}

// ============================================================ 6 student
{
  const s = content('Student Portal: the learning home', 'Simple, friendly and works on a phone.', 'This is what a student sees after logging in.');
  shot(s, 'student-dashboard', 0.6, 1.6, 7.9, 4.95, 'Student dashboard'); sample(s, 0.6, 6.62);
  bulletsBox(s, 8.85, 1.6, 4.0, 5.0, 'A student can', ['View enrolled courses', 'Download notes', 'Attend online classes', 'View the timetable', 'Take examinations', 'Check results', 'Track academic performance'], 18);
}

// ============================================================ 7 materials + classes
{
  const s = content('Study materials and classes', 'Subject-wise notes for enrolled students. Online and offline classes in one timetable.', 'Materials are private: only students enrolled in the course can open them, and download links expire quickly.');
  shot(s, 'student-course', 0.6, 1.6, 5.7, 3.7, 'Student course page with materials and classes'); sample(s, 0.6, 5.38);
  shot(s, 'teacher-schedule', 6.75, 1.6, 6.0, 3.7, 'Teacher class schedule'); sample(s, 6.75, 5.38);
  text(s, 0.6, 5.8, 5.9, 1.2, ['Teachers upload notes and question papers by subject and chapter', 'Only enrolled students can open them'], { size: 16, bullets: true, spaceAfter: 6 });
  text(s, 6.75, 5.8, 6.0, 1.2, ['Online classes: students get a Google Meet link and a Join button at class time', 'Offline classes: classroom, batch and timings are shown'], { size: 16, bullets: true, spaceAfter: 6 });
}

// ============================================================ 8 exams
{
  const s = content('Examinations', 'Timed multiple-choice tests with automatic marks.', 'Answers stay hidden until the teacher publishes the results. Paper tests can also be recorded by entering marks.');
  shot(s, 'student-results', 0.6, 1.6, 6.1, 3.85, 'Result review with correct answers'); sample(s, 0.6, 5.55);
  const w = phone(s, 'student-test-mobile', 7.05, 1.55, 4.45, 'Timed test on a phone'); void w;
  text(s, 10.15, 1.55, 2.7, 0.45, 'Included', { size: 19, bold: true, color: NAVY });
  text(s, 10.15, 2.05, 2.8, 3.6, ['Subject-wise and chapter-wise tests', 'Timed MCQ tests', 'Automatic marks', 'Results with explanations', 'Practice tests', 'Marks entry for paper tests'], { size: 14, bullets: true, spaceAfter: 5 });
  rect(s, 7.05, 6.2, 5.85, 0.8, GOLDSOFT, { radius: 0.1 });
  text(s, 7.2, 6.2, 5.55, 0.8, 'Not included yet: written-answer marking and exam monitoring. These are future options.', { size: 14, bold: true, color: '6B5212', valign: 'middle' });
}

// ============================================================ 9 performance
{
  const s = content('Student performance improvement', 'Clear guidance on what to revise next.', 'It uses exam results and fixed rules. There is no AI service and no AI subscription. We do not promise guaranteed improvement.');
  shot(s, 'student-performance', 0.6, 1.55, 6.3, 5.2, 'Student performance screen'); sample(s, 0.6, 6.78);
  text(s, 7.3, 1.6, 5.5, 0.5, 'What the student sees', { size: 21, bold: true, color: NAVY });
  text(s, 7.3, 2.15, 5.5, 2.8, ['Performance by subject', 'Weak chapters identified', 'Recommended revision notes', 'Practice tests for weak topics', 'Improvement between repeat tests'], { size: 17, bullets: true, spaceAfter: 8 });
  rect(s, 7.3, 5.0, 5.55, 1.8, CREAM, { radius: 0.12 });
  text(s, 7.5, 5.05, 5.15, 1.7, 'Based on exam results using simple rules. No AI subscription is needed. It guides students but does not guarantee better marks.', { size: 15, color: INK, valign: 'middle' });
}

// ============================================================ 10 mobile
{
  const s = content('Works on every screen', 'Mobile, tablet, laptop and desktop.', 'All four screens are real captures from a phone-sized screen.');
  const items = [['site-home-mobile', 'Public website'], ['login-mobile', 'Login'], ['admin-mobile', 'Management Portal'], ['student-mobile', 'Student Portal']];
  items.forEach(([f, l], i) => { const x = 0.95 + i * 3.1; const w = phone(s, f, x, 1.55, 4.75, l); text(s, x - 0.2, 6.38, w + 0.4, 0.4, l, { size: 16, bold: true, color: NAVY, align: 'center' }); });
  text(s, 0.6, 6.8, 8, 0.3, 'Sample data for illustration', { size: 12, color: '8A6D1D', bold: true });
}

// ============================================================ 11 package
{
  const s = content('Project package', null, 'Present the two prices as agreed. Do not add other terms.');
  rect(s, 0.6, 1.35, 3.9, 2.0, CREAM, { radius: 0.14 }); text(s, 0.6, 1.5, 3.9, 0.45, 'Standard project price', { size: 18, color: MUTED, align: 'center' }); text(s, 0.6, 2.05, 3.9, 1.1, '₹40,000', { size: 48, bold: true, color: NAVY, align: 'center' });
  rect(s, 4.75, 1.35, 3.9, 2.0, GOLD, { radius: 0.14 }); text(s, 4.75, 1.5, 3.9, 0.45, 'Special package price', { size: 18, bold: true, color: NAVY2, align: 'center' }); text(s, 4.75, 2.05, 3.9, 1.1, '₹35,000', { size: 48, bold: true, color: NAVY2, align: 'center' });
  text(s, 9.0, 1.45, 3.9, 1.9, 'The package includes everything below.', { size: 18, color: MUTED, valign: 'middle' });
  const inc = ['Completed website', 'Management Portal', 'Teacher access', 'Student Portal', 'Course management', 'Secure authentication', 'Payment integration', 'Backend and cloud database setup', 'Initial hosting', 'Mobile responsive design', 'Testing and deployment'];
  rect(s, 0.6, 3.6, W - 1.2, 3.3, WHITE, { line: LINE, radius: 0.12 });
  text(s, 0.95, 3.8, 5.6, 3.0, inc.slice(0, 6), { size: 18, bullets: true, spaceAfter: 9 });
  text(s, 6.9, 3.8, 5.6, 3.0, inc.slice(6), { size: 18, bullets: true, spaceAfter: 9 });
}

// ============================================================ 12 future + thank you
{
  const s = add(NAVY2, 'Future options are not part of this package. Close by thanking the owner.'); n++;
  text(s, 0.7, 0.5, 12, 0.7, 'Optional future enhancements', { size: 30, bold: true, color: GOLD });
  text(s, 0.7, 1.15, 12, 0.4, 'Not part of this package. They can be added later if you wish.', { size: 16, color: 'CADCFC' });
  ['Parent access', 'Recorded courses', 'Automated reminders', 'Advanced examinations', 'Digital certificates', 'Additional branches'].forEach((t, i) => { const col = i % 3, row = Math.floor(i / 3); const x = 0.7 + col * 4.1, y = 1.85 + row * 1.0; rect(s, x, y, 3.9, 0.82, 'FFFFFF', { radius: 0.12 }); text(s, x, y, 3.9, 0.82, t, { size: 18, bold: true, color: NAVY, align: 'center', valign: 'middle' }); });
  rect(s, 0.7, 4.3, 3.0, 1.2, WHITE, { radius: 0.15 }); img(s, LOGO, 0.85, 4.4, 2.7, 1.0, 'Akshaya Educational Foundation logo');
  text(s, 4.1, 4.2, 8.5, 0.9, 'Thank you', { size: 46, bold: true, color: WHITE });
  text(s, 4.1, 5.15, 8.6, 0.5, 'Akshaya Education', { size: 24, bold: true, color: GOLD });
  text(s, 0.7, 6.0, 12, 0.9, 'A complete digital platform for teaching, learning and education management.', { size: 22, color: 'CADCFC' });
}

// ============================================================ PPTX
mkdirSync(join(root, 'presentations'), { recursive: true });
const base = join(root, 'presentations', 'Akshaya_Education_Application_Demo');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Akshaya Education: Application Demonstration'; pres.author = 'Akshaya Education'; pres.company = 'Akshaya Educational Foundation';
for (const sl of slides) {
  const p = pres.addSlide(); p.background = { color: sl.bg };
  for (const e of sl.els) {
    if (e.t === 'rect') p.addShape(e.radius ? pres.ShapeType.roundRect : pres.ShapeType.rect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: e.fill }, line: e.line ? { color: e.line, width: 1 } : { color: e.fill, width: 0 }, rectRadius: e.radius ? Math.min(e.radius, 0.3) : undefined });
    else if (e.t === 'img') p.addImage({ path: e.path, x: e.x, y: e.y, w: e.w, h: e.h, altText: e.alt });
    else if (e.t === 'text' && e.content !== '') {
      const o = { x: e.x, y: e.y, w: e.w, h: e.h, fontFace: FONT, fontSize: e.size, color: e.color, bold: !!e.bold, align: e.align, valign: e.valign, margin: 0, isTextBox: true, fit: 'none' };
      if (Array.isArray(e.content)) p.addText(e.content.map((t, i) => ({ text: t, options: { bullet: !!e.bullets, breakLine: i < e.content.length - 1, paraSpaceAfter: e.spaceAfter } })), o); else p.addText(e.content, o);
    }
  }
  if (sl.notes) p.addNotes(sl.notes);
}
await pres.writeFile({ fileName: base + '.pptx' }); console.log('wrote', base + '.pptx', slides.length, 'slides');

// ============================================================ HTML -> PDF + preview PNGs
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const px = (v) => `${(v * 100).toFixed(1)}px`, pt = (v) => `${(v * 100 / 72).toFixed(2)}px`;
const html = slides.map((sl) => `<div class="slide" style="background:#${sl.bg}">` + sl.els.map((e) => {
  const box = `left:${px(e.x)};top:${px(e.y)};width:${px(e.w)};height:${px(e.h)}`;
  if (e.t === 'rect') return `<div style="position:absolute;${box};background:#${e.fill};${e.line ? `border:1px solid #${e.line};` : ''}border-radius:${px(e.radius)};box-sizing:border-box"></div>`;
  if (e.t === 'img') return `<img src="file:///${e.path.replace(/\\/g, '/')}" style="position:absolute;${box}">`;
  if (e.t === 'text' && e.content !== '') { const st = `position:absolute;${box};font:${e.bold ? 700 : 400} ${pt(e.size)} Calibri,Arial;color:#${e.color};text-align:${e.align};display:flex;flex-direction:column;justify-content:${e.valign === 'middle' ? 'center' : 'flex-start'}`; return Array.isArray(e.content) ? `<div style="${st}">${e.content.map((t) => `<div style="margin-bottom:${pt(e.spaceAfter)};${e.bullets ? 'padding-left:1.1em;text-indent:-1.1em' : ''}">${e.bullets ? '• ' : ''}${esc(t)}</div>`).join('')}</div>` : `<div style="${st}">${esc(e.content)}</div>`; }
  return '';
}).join('') + '</div>').join('\n');
const prev = join(root, 'docs', 'images', 'demo-deck', 'preview'); mkdirSync(prev, { recursive: true });
const htmlPath = join(prev, 'deck.html');
writeFileSync(htmlPath, `<!doctype html><meta charset=utf-8><style>@page{size:1333px 750px;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0}.slide{position:relative;width:1333px;height:750px;overflow:hidden;page-break-after:always;break-after:page}</style>${html}`);
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1333, height: 750 } });
await pg.goto('file:///' + htmlPath.replace(/\\/g, '/')); await pg.waitForTimeout(1200);
const els = await pg.locator('.slide').all(); for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: join(prev, `slide-${String(i + 1).padStart(2, '0')}.png`) });
await pg.pdf({ path: base + '.pdf', width: '1333px', height: '750px', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await b.close(); console.log('wrote', base + '.pdf', '| previews:', els.length);
