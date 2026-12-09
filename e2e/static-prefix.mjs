// Serves a folder under a URL prefix, like a GitHub Pages project site (usage: node static-prefix.mjs <dir> <prefix> <port>).
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';
const [dir, port] = [resolve(process.argv[2]), Number(process.argv[4])];
const prefix = '/akshayaedu-new/preview';   // fixed: shells on Windows rewrite leading-slash arguments
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain' };
createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(prefix)) { res.writeHead(404).end('not found'); return; }
  let f = normalize(join(dir, p.slice(prefix.length))); if (!f.startsWith(dir)) { res.writeHead(403).end(); return; }
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
}).listen(port, () => console.log('serving', dir, 'at', prefix, port));
