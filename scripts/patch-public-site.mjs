// One-off, idempotent: adds portal links + live scripts to the existing pages without touching their design.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let changed = 0;
for (const f of readdirSync(root).filter((f) => f.endsWith('.html'))) {
  let s = readFileSync(join(root, f), 'utf8');
  const nl = s.includes('\r\n') ? '\r\n' : '\n';
  const before = s;
  if (!s.includes('data-portal="login"')) {
    s = s.replace(/(\s*)<li><a href="admission\.html" class="btn btn-sm">Apply now<\/a><\/li>/, `$1<li><a href="portal/login" data-portal="login">Student login</a></li>$&`);
    s = s.replace(/(<h4>Explore<\/h4>\s*<a href="about\.html">About<\/a>.*?<a href="testimonials\.html">Testimonials<\/a>)/s,
      `$1<a href="courses.html?mode=online">Online courses</a><a href="courses.html?mode=offline">Offline courses</a><a href="portal/login" data-portal="login">Student login</a><a href="portal/login?as=management">Management login</a><a href="portal/register">Register</a>`);
  }
  if (!s.includes('assets/js/live.js')) s = s.replace(/<script src="script\.js"><\/script>/, `<script src="assets/js/portal-config.js"></script>${nl}<script src="assets/js/live.js"></script>${nl}<script src="script.js"></script>`);
  if (f === 'courses.html' && !s.includes('data-live-courses')) s = s.replace('<div class="cards four">', '<div class="cards four" data-live-courses>');
  if (s !== before) { writeFileSync(join(root, f), s); changed++; console.log('patched', f); }
}
console.log(changed + ' file(s) changed');
