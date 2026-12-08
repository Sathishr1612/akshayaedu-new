// DEMO ONLY (dev server in --mode demo): serves the existing static website from the repo root on the same origin
// as the portal and points its scripts at the in-browser demo data. Never part of a production build.
import type { Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const BRIDGE = `<script>window.AKSHAYA={supabaseUrl:'/demo-api',anonKey:'demo'};(function(){var f=window.fetch;window.fetch=function(u,o){return String(u).indexOf('/demo-api/')===0?import('/portal/src/demo/publicBridge.ts').then(function(m){return m.handle(String(u),o)}):f.apply(this,arguments)}})();</script>`;
const RIBBON = `<div style="position:fixed;z-index:99999;left:0;right:0;bottom:0;background:#e0a82e;color:#0c2234;font:700 13px/1.3 system-ui,sans-serif;text-align:center;padding:6px 10px">DEMO MODE: sample data, simulated payments. Nothing here is real. <a style="color:#0c2234" href="/portal/login">Open the portal</a></div>`;
const TYPES: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.json': 'application/json' };

export function demoSitePlugin(): Plugin {
  const root = path.resolve(__dirname, '..', '..');
  return {
    name: 'akshaya-demo-site',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '/').split('?')[0];
        if (/^\/(portal|@|src|node_modules|demo-api)/.test(url)) return next();
        const rel = url === '/' ? '/index.html' : decodeURIComponent(url);
        if (!/^\/(?:[\w-]+\.(?:html|css|js)|assets\/.+)$/.test(rel)) return next();   // only the public site's own files
        const file = path.join(root, rel);
        if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
        res.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream');
        if (file.endsWith('.html')) {
          const html = fs.readFileSync(file, 'utf8').replace('<script src="assets/js/portal-config.js"></script>', BRIDGE).replace('</body>', RIBBON + '</body>');
          res.end(html);
        } else fs.createReadStream(file).pipe(res);
      });
    },
  };
}
