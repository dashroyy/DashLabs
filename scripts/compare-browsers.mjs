// Draws the main pages in two browser engines and reports, in words, what the
// second one shows differently from Chrome: things missing, moved, resized,
// coloured differently, or blank. For looking after Safari and Firefox without
// owning every device.
//   npm run build && BROWSER=webkit npm run compare       (Safari's engine)
//   BROWSER=firefox npm run compare
//   BROWSER=chromium BESIDE=../old-dist npm run compare    this build beside an earlier one
// It is a report, not a test: small differences are normal (each engine draws
// text and form fields its own way). GitHub runs it too: Actions → Screens.
import { createServer } from 'node:http';
import { join } from 'node:path';
import { readFileSync, existsSync, statSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const playwright = createRequire(import.meta.url)('playwright');
const OTHER = process.env.BROWSER || 'webkit';
const TRY_CSS = process.env.TRY_CSS; // extra CSS for the second engine only: a deliberate change, to see it reported
const BESIDE = process.env.BESIDE; // a second build folder: compare builds instead of browsers
const PORT = 4396;
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' };
const serve = (dir, port) => createServer((req, res) => {
  let path = join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' }).end(readFileSync(path));
}).listen(port);
serve('dist', PORT);
if (BESIDE) serve(BESIDE, PORT + 1);

const ALL = ['/', '/shop/', '/shop/pen-launcher/', '/shop/name-keychain/', '/custom/', '/cart/', '/gifts/', '/lab/', '/learn/', '/learn/pricing/', '/learn/pen-launcher-physics/', '/faq/', '/about/'];
const PAGES = process.env.ONLY ? process.env.ONLY.split(',') : ALL; // ONLY=/,/cart/ for a quick look
const VIEWS = { phone: [375, 812], tablet: [820, 1100], desktop: [1280, 800] };
const CART = [
  { productId: 'orig-pen-launcher', options: { colour: 'silk' }, qty: 2 },
  { productId: 'mto-keychain', options: {}, qty: 1, note: 'DASH' },
];

// Firefox needs asking to draw 3D without a graphics card
const launch = (engine) => playwright[engine].launch(engine === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true } } : {});
const has3D = async (engine) => {
  const browser = await launch(engine);
  const page = await browser.newPage();
  const yes = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  await browser.close();
  return yes;
};
// a fair comparison: 3D in both, or in neither
const WITH_3D = process.env.NO_3D ? false : (await Promise.all([has3D('chromium'), has3D(OTHER)])).every(Boolean);
const no3D = () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
  };
};

/** Runs in the page: start everything that waits for scrolling, then hold on until nothing changes any more. */
async function settle() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (ok, ms) => {
    for (const end = performance.now() + ms; !ok() && performance.now() < end; ) await wait(50);
  };
  await document.fonts.ready;
  document.querySelectorAll('[data-print]').forEach((e) => e.classList.add('printed'));
  for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) {
    scrollTo(0, y);
    await wait(30);
  }
  // each 3D view says when it is drawn
  const VIEWS_3D = { '[data-hero-printer]': 'live', '[data-viewer]': 'gl-ready', '[data-stl]': 'has-part', '.story': 'gl', '[data-thumb]': 'thumb-ready' };
  if (document.createElement('canvas').getContext('webgl2'))
    for (const [where, ready] of Object.entries(VIEWS_3D))
      for (const e of document.querySelectorAll(where)) {
        if (!e.checkVisibility() || e.classList.contains(ready)) continue;
        e.scrollIntoView({ block: 'center' });
        await until(() => e.classList.contains(ready), 6000);
      }
  scrollTo(0, 0);
  let last = '';
  let since = performance.now();
  await until(() => {
    const now = `${document.querySelectorAll('*').length} ${document.documentElement.scrollHeight}`;
    if (now !== last) [last, since] = [now, performance.now()];
    return performance.now() - since > 600;
  }, 6000);
  // pictures decoded and fades finished
  const fades = () => document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState === 'running');
  await Promise.all([...document.images].filter((i) => i.complete && i.naturalWidth).map((i) => i.decode().catch(() => {})));
  await until(() => !fades().length, 3000);
}

/** Every visible element: where it is, what it says, and a picture of the page. */
async function capture(engine, css, port = PORT) {
  const browser = await launch(engine);
  const out = {};
  await Promise.all(
    Object.entries(VIEWS).map(async ([view, [width, height]]) => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'dark' });
      await context.addInitScript((cart) => localStorage.setItem('dashlabs.cart.v1', JSON.stringify(cart)), CART);
      if (!WITH_3D) await context.addInitScript(no3D);
      const page = await context.newPage();
      for (const path of PAGES) {
        await page.goto(`http://localhost:${port}${path}`);
        if (css) await page.evaluate((c) => { const s = new CSSStyleSheet(); s.replaceSync(c); document.adoptedStyleSheets = [s]; }, css);
        await page.evaluate(settle);
        const els = await page.evaluate(() => {
          const MEDIA = /^(IMG|SVG|CANVAS|INPUT|BUTTON|SELECT|TEXTAREA)$/i;
          const place = (e) => {
            const parts = [];
            for (let n = e; n && n !== document.body; n = n.parentElement) {
              const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [n];
              parts.unshift(`${n.tagName.toLowerCase()}${same.length > 1 ? same.indexOf(n) + 1 : ''}`);
            }
            return parts.join('>');
          };
          return [...document.querySelectorAll('body *')]
            .filter((e) => !e.closest('.ticker') && !(e.parentElement?.closest('svg')) && e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }))
            .map((e) => {
              const r = e.getBoundingClientRect();
              const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
              const cls = String(e.className.baseVal ?? e.className).split(' ')[0];
              return { at: place(e), name: `${e.tagName.toLowerCase()}${cls ? '.' + cls : ''}`, text: (own || e.getAttribute('aria-label') || '').slice(0, 36), leaf: !!own || MEDIA.test(e.tagName), canvas: e.tagName === 'CANVAS', x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
            })
            .filter((e) => e.w >= 2 && e.h >= 2 && e.x + e.w > 0 && e.x < innerWidth);
        });
        const gl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
        out[`${path} ${view}`] = { els, gl, png: (await page.screenshot({ fullPage: true })).toString('base64') };
      }
      await context.close();
    }),
  );
  await browser.close();
  return out;
}

const started = Date.now();
const [ours, theirs] = await Promise.all([capture('chromium'), capture(OTHER, TRY_CSS, BESIDE ? PORT + 1 : PORT)]);

const browser = await playwright.chromium.launch();
const page = await browser.newPage();
const report = [];
let total = 0;
for (const key of Object.keys(ours).sort()) {
  const a = ours[key];
  const b = theirs[key];
  const other = new Map(b.els.map((e) => [e.at, e]));
  const mine = new Map(a.els.map((e) => [e.at, e]));
  const label = (e) => `${e.name}${e.text ? ` "${e.text}"` : ''}`;
  const found = [];
  for (const e of a.els) if (e.leaf && !other.has(e.at)) found.push(`missing    ${label(e)}`);
  for (const e of b.els) if (e.leaf && !mine.has(e.at)) found.push(`extra      ${label(e)}`);
  const pairs = a.els.filter((e) => other.has(e.at)).map((e) => [e, other.get(e.at)]);
  // size: name the innermost element that changed, not everything around it
  const grew = pairs.filter(([p, q]) => Math.abs(p.w - q.w) > Math.max(8, p.w * 0.06) || Math.abs(p.h - q.h) > Math.max(8, p.h * 0.1));
  for (const [p, q] of grew) {
    if (grew.some(([c]) => c !== p && c.at.startsWith(p.at + '>'))) continue;
    found.push(`size       ${label(p)}  ${Math.round(p.w)}×${Math.round(p.h)} → ${Math.round(q.w)}×${Math.round(q.h)}`);
  }
  for (const [p, q] of pairs) if (p.leaf && Math.abs(p.x - q.x) > 10 && Math.abs(p.w - q.w) < 8) found.push(`sideways   ${label(p)}  x ${Math.round(p.x)} → ${Math.round(q.x)}`);
  // colour: each element's own patch of the page, averaged over cells of about 14px so letter edges don't count
  const patches = pairs.filter(([p]) => p.leaf && p.w * p.h >= 300);
  const pixels = await page.evaluate(
    async ({ pngs, boxes }) => {
      const [one, two] = await Promise.all(pngs.map(async (b64) => createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())));
      const cells = (size) => Math.max(1, Math.min(16, Math.round(size / 14)));
      const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', { willReadFrequently: true });
      c.imageSmoothingQuality = 'high';
      const patch = (img, r, W, H) => {
        c.fillStyle = '#000';
        c.fillRect(0, 0, W, H);
        c.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, W, H);
        return c.getImageData(0, 0, W, H).data;
      };
      return boxes.map(([p, q]) => {
        const [W, H] = [cells(p.w), cells(p.h)];
        const u = patch(one, p, W, H);
        const v = patch(two, q, W, H);
        let diff = 0;
        let lo = 255;
        let hi = 0;
        for (let i = 0; i < u.length; i += 4) {
          diff += Math.abs(u[i] - v[i]) + Math.abs(u[i + 1] - v[i + 1]) + Math.abs(u[i + 2] - v[i + 2]);
          const lum = (v[i] + v[i + 1] + v[i + 2]) / 3;
          lo = Math.min(lo, lum);
          hi = Math.max(hi, lum);
        }
        return { diff: diff / (W * H * 3), range: hi - lo };
      });
    },
    { pngs: [a.png, b.png], boxes: patches.map(([p, q]) => [p, q].map(({ x, y, w, h }) => ({ x, y, w, h }))) },
  );
  patches.forEach(([p], i) => {
    const { diff, range } = pixels[i];
    if (p.canvas && b.gl && range < 6) found.push(`blank 3D   ${label(p)}`);
    else if (diff > 14) found.push(`looks      ${label(p)}  differs by ${Math.round(diff)} of 255`);
  });
  const tall = [a, b].map((s) => Math.round(Math.max(...s.els.map((e) => e.y + e.h))));
  if (Math.abs(tall[0] - tall[1]) > 60) found.push(`page       ${tall[0]} → ${tall[1]} px tall`);
  // the same thing on eight cards is one finding
  const groups = new Map();
  for (const f of found) {
    const what = f.replace(/ ".*$|  .*$/, '').trim() + f.slice(0, 11);
    groups.set(what, { line: groups.get(what)?.line ?? f, n: (groups.get(what)?.n ?? 0) + 1 });
  }
  found.splice(0, Infinity, ...[...groups.values()].map(({ line, n }) => line + (n > 1 ? `   (and ${n - 1} more like it)` : '')));
  total += found.length;
  if (found.length) report.push(key, ...found.slice(0, 22).map((f) => `   ${f}`), ...(found.length > 22 ? [`   … and ${found.length - 22} more`] : []));
}
await browser.close();
const summary = `${BESIDE ? 'the other build' : OTHER} beside ${BESIDE ? 'this one' : 'chromium'}: ${total} difference(s) over ${Object.keys(ours).length} pages and sizes${WITH_3D ? '' : ', without 3D'}, in ${Math.round((Date.now() - started) / 1000)} s`;
console.log([summary, ...report].join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${summary}\n\n\`\`\`\n${report.join('\n') || 'Nothing to report'}\n\`\`\`\n`);
process.exit(0);
