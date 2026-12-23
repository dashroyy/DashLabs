// A tiny web server for the checks and drawing scripts: shows a built copy of
// the site on any free port, so several checks can run at the same time.
import { createServer } from 'node:http';
import { join } from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';

const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png', xml: 'application/xml', txt: 'text/plain', webmanifest: 'application/manifest+json' };

/** `answer(pathname, res)` may reply to a request itself, by returning true. */
export function serve(dir, answer) {
  return new Promise((ready) => {
    const server = createServer((req, res) => {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (answer?.(pathname, res)) return;
      let path = join(dir, decodeURIComponent(pathname));
      if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
      if (!existsSync(path)) {
        const page = join(dir, '404.html');
        return res.writeHead(404, { 'Content-Type': 'text/html' }).end(existsSync(page) ? readFileSync(page) : 'not found');
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' }).end(readFileSync(path));
    }).listen(0, 'localhost', () => ready({ url: `http://localhost:${server.address().port}`, close: () => server.close() }));
  });
}
