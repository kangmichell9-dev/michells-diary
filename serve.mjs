// PC에서 미리 보는 작은 서버: node serve.mjs → http://localhost:5273
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, r) => {
  try {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p); if (!f.startsWith(root + path.sep)) throw 0;
    const b = await readFile(f); r.writeHead(200, { 'Content-Type': type[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b);
  } catch { r.writeHead(404); r.end('not found'); }
}).listen(5273, '127.0.0.1', () => console.log('http://localhost:5273'));
