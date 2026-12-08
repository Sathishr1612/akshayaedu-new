// Fails the build if ANY demo code, demo credentials or demo banner text reached a production bundle.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const FORBIDDEN = ['AdminDemo123', 'TeacherDemo123', 'StudentDemo123', 'StaffDemo123', 'akshaya-demo-', 'DEMO MODE', '__demoReset', '__demoUpload', '__demoAccounts', 'demo_simulate_payment', 'demo-api', 'publicBridge'];
let bad = 0;
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f); const s = statSync(p);
    if (s.isDirectory()) { if (f !== 'videos' && f !== 'gallery' && f !== 'results' && f !== 'people' && f !== 'campus' && f !== 'hero') walk(p); continue; }
    if (!/\.(js|html|css|mjs|json|txt)$/.test(f) || s.size > 5e6) continue;
    const text = readFileSync(p, 'utf8');
    for (const w of FORBIDDEN) if (text.includes(w)) { console.error(`DEMO LEAK: "${w}" found in ${p}`); bad++; }
  }
})(dir);
if (bad) { console.error(`\n${bad} demo leak(s) in ${dir}: refusing to continue.`); process.exit(1); }
console.log(`check-no-demo: ${dir} is clean.`);
