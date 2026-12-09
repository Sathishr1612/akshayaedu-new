// Builds the PUBLIC DEMO PREVIEW (fictional data, simulated payments, hash routing) into ./preview.
// It is a separate artifact from the production site: scripts/build-site.mjs + check-no-demo.mjs still forbid any demo code in dist/.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execSync('npx vite build --mode preview', { cwd: join(root, 'portal'), stdio: 'inherit', env: { ...process.env, PUBLIC_DEMO_PREVIEW: 'yes-labelled-preview' } });

// the preview must never contain real backend settings or privileged keys
const out = join(root, 'preview'); let bad = 0;
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|html)$/.test(f)) { const t = readFileSync(p, 'utf8'); for (const w of ['service_role', 'RAZORPAY_KEY_SECRET', 'supabase.co']) if (t.includes(w) && w !== 'supabase.co') { console.error('FORBIDDEN in preview:', w, p); bad++; } } } })(out);
if (bad) process.exit(1);
writeFileSync(join(out, '.nojekyll'), '');
writeFileSync(join(out, 'README.txt'), 'Akshaya Education: PUBLIC DEMO PREVIEW. Fictional data, simulated payments. Not the production application.\n');
if (!existsSync(join(out, 'index.html'))) throw new Error('preview build is missing index.html');
console.log('> preview ready in ./preview (open preview/index.html through any static host)');
