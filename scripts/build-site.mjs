// Builds ONE deployable folder (./dist) = existing static website + compiled React portal under /portal/.
//   node scripts/build-site.mjs            (run from the repo root; needs `npm ci` inside /portal first)
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

if (process.env.VITE_DEMO || process.env.MODE === 'demo') throw new Error('Refusing to build: demo settings are present in the environment.');
console.log('> building portal');
sh('npm run build', join(root, 'portal'));

console.log('> assembling dist/');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const f of readdirSync(root)) {
  // 404.html is the GitHub Pages demo-preview redirect; it must never ship in the production build
  if ((/\.html$/.test(f) && f !== '404.html') || ['style.css', 'script.js'].includes(f)) cpSync(join(root, f), join(dist, f));
}
cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });
cpSync(join(root, 'portal', 'dist'), join(dist, 'portal'), { recursive: true });
// Public (non-secret) settings for the static pages. The anon key is public by design; never put the service-role key here.
const pubUrl = process.env.VITE_SUPABASE_URL ?? '', pubKey = process.env.VITE_SUPABASE_ANON_KEY ?? '';
if (/service_role/i.test(pubKey)) throw new Error('refusing to publish a service_role key');
writeFileSync(join(dist, 'assets', 'js', 'portal-config.js'), 'window.AKSHAYA = ' + JSON.stringify({ supabaseUrl: pubUrl, anonKey: pubKey }) + ';\n');
if (!existsSync(join(dist, 'portal', 'index.html'))) throw new Error('portal build is missing index.html');

// Client-side routes of the portal. Listing them explicitly (instead of /portal/*) means static files
// such as /portal/assets/*.js can never be shadowed by the SPA fallback, on any host.
const spaRoots = ['login', 'register', 'forgot-password', 'reset-password'];
const spaTrees = ['management', 'student'];
const redirects = [
  ...spaRoots.map((r) => `/portal/${r} /portal/index.html 200`),
  '/portal /portal/index.html 200',
  ...spaTrees.flatMap((t) => [`/portal/${t} /portal/index.html 200`, `/portal/${t}/* /portal/index.html 200`]),
].join('\n') + '\n';
writeFileSync(join(dist, '_redirects'), redirects);

// Cloudflare Pages security headers
writeFileSync(join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/portal/*
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'

/portal/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);

// Hostinger / Apache equivalent of the SPA fallback
writeFileSync(join(dist, '.htaccess'), `# Akshaya Education: SPA fallback for the React portal (Hostinger / Apache)
RewriteEngine On
RewriteBase /
RewriteCond %{HTTPS} off
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^portal/ /portal/index.html [L]
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>
`);
// Safety net: the customer-demo mode must never reach a deployable folder.
sh('node scripts/check-no-demo.mjs dist', root);
console.log('> done: ./dist is ready to deploy');
