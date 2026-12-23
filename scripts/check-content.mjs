// What if a name is 120 letters long, a photo is a narrow strip, or you sell just
// one thing? Builds throwaway copies of the site with content like that and looks
// for what a visitor would see as broken: dead links, missing pictures, script
// errors, text off the screen, words cut in two. Your own pages get the same look.
//   npm run build && npm run check:content     (CI runs it too)
//   KEEP=1 npm run check:content               leaves the copies in .trial/ to look at
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { PRODUCTS } from '../src/data/catalog.ts';
import { CART } from './picks.mjs';
import { serve } from './serve.mjs';

const run = promisify(execFile);
const TRIAL = '.trial';
const WIDTHS = [1440, 1280, 1024, 900, 820, 600, 390, 340];
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();

// ---- the copies --------------------------------------------------------------

const CATALOG = 'src/data/catalog.ts';
const LIST = 'export const PRODUCTS: Product[] = [\n';
const cut = (text, mark, file, from = 0) => {
  const at = text.indexOf(mark, from);
  if (at < 0) throw new Error(`scripts/check-content.mjs looks for "${mark.trim()}" in ${file}, which has changed. Update the script.`);
  return at;
};
/** Adds rows at the start of a list in one of the copy's data files. */
function addTo(dir, file, list, rows) {
  const s = readFileSync(`${dir}/${file}`, 'utf8');
  const at = cut(s, list, file) + list.length;
  writeFileSync(`${dir}/${file}`, `${s.slice(0, at)}${rows.map((r) => JSON.stringify(r)).join(',\n')},\n${s.slice(at)}`);
}
/** Leaves just one product. */
function keepOnly(dir, id) {
  const s = readFileSync(`${dir}/${CATALOG}`, 'utf8');
  const end = cut(s, '\n];', CATALOG, cut(s, LIST, CATALOG));
  writeFileSync(`${dir}/${CATALOG}`, `${s.slice(0, end)}\n].filter((p) => p.id === ${JSON.stringify(id)});${s.slice(end + 3)}`);
}

/** Pictures of awkward shapes and sizes, as JPG. */
async function pictures(sizes) {
  const page = await browser.newPage();
  const files = await page.evaluate(
    (all) =>
      all.map(([w, h], i) => {
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const g = c.getContext('2d');
        const sky = g.createLinearGradient(0, 0, w, h);
        sky.addColorStop(0, `hsl(${i * 47} 60% 30%)`);
        sky.addColorStop(1, `hsl(${i * 47 + 90} 70% 60%)`);
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        g.lineWidth = Math.max(4, w / 100);
        g.strokeStyle = 'white';
        g.strokeRect(0, 0, w, h);
        return c.toDataURL('image/jpeg', 0.8).split(',')[1];
      }),
    sizes,
  );
  await page.close();
  return files.map((f) => Buffer.from(f, 'base64'));
}

const item = (id, name, category, price, more) => ({
  id, slug: id, name, category, price, summary: 'Made for testing.', description: ['Test.'], purchase: 'cart', options: [], specs: [], source: { kind: 'original' }, art: { hue: 200, shape: 'organizer' }, ...more,
});
async function awkward(dir) {
  const colours = ['Matte black', 'Bone white', 'Lab orange', 'Signal blue', 'Silk rainbow', 'Translucent glow-in-the-dark green', 'Marble', 'Copper', 'Terracotta', 'Rose gold silk', 'Army green', 'Lavender purple', 'Sky', 'Wood-filled PLA, light oak'];
  const colour = { id: 'colour', label: 'Filament colour', choices: colours.map((label, i) => ({ id: `c${i}`, label, hex: i === 4 ? 'rainbow' : `#${(i * 1118481 + 4210752).toString(16).slice(0, 6)}`, ...(i % 3 ? {} : { priceDelta: i * 250 }) })) };
  const size = {
    id: 'size',
    label: 'Size, including the display stand and the detachable wings',
    choices: [
      { id: 's0', label: 'Mini' },
      { id: 's1', label: 'Extra large (≈ 35 cm long), printed in four parts and glued', priceDelta: 12500 },
      { id: 's2', label: 'Life-size (≈ 1.8 m), printed over three weeks, collection only', priceDelta: 250000 },
    ],
  };
  const quote = { purchase: 'quote', source: { kind: 'commission' } };
  const shapes = ['bust', 'card', 'launcher', 'dragon', 'vase', 'organizer', 'keychain', 'dog'];
  addTo(dir, CATALOG, LIST, [
    item('x-long', 'Personalised Multi-Colour Articulated Crystal Dragon Fidget Toy with Removable Display Stand and Gift Box (Extra Large, 60 cm)', 'made-to-order', 125000, {
      summary: 'A summary that goes on rather longer than planned, because there is a lot to say about this dragon, its stand, its box, the filament, and the many hours it takes to print one of them properly.',
      description: ['A very long paragraph. '.repeat(28), 'See https://example.com/en/models/1234567890-a-very-long-address-without-any-spaces-that-cannot-be-broken-normally/and-more-of-it?from=search&ref=abcdefghijklmnopqrstuvwxyz', 'Short.', 'With ümläuts, emoji 🐉🔥 and “quotes”. '.repeat(6)],
      options: [colour, size],
      specs: Array.from({ length: 9 }, (_, i) => ({ label: `A long specification name ${i}`, value: `A value that is long enough to need two lines on most screens, ${i}` })),
      leadTimeDays: [21, 45],
      source: { kind: 'licensed', designer: 'A Designer With A Very Long Display Name & Friends Collective', url: 'https://example.com/x', licence: 'MakerWorld Commercial License' },
      featured: true,
      personalise: { label: 'Name on the base (letters, numbers, spaces)', max: 40, placeholder: 'e.g. MAXIMILIAN-ALEXANDER' },
      art: { hue: 200, shape: 'dragon' },
    }),
    item('x-bare', 'Hook', 'originals', 50, { summary: '', description: [], featured: true }),
    item('x-word', 'Donaudampfschifffahrtsgesellschaftskapitänsmütze', 'cards', 99999900, { ...quote, featured: true, summary: 'One_word_without_any_spaces_that_is_longer_than_the_card_is_wide_on_a_phone_screen', specs: [{ label: 'Donaudampfschifffahrtsgesellschaft', value: 'Donaudampfschifffahrtsgesellschaftskapitänsmütze' }] }),
    item('x-one', 'Quote with one option', 'custom', 3000, { ...quote, options: [size] }),
    item('x-wide', 'Quote with fourteen colours', 'custom', 3000, { ...quote, options: [size, colour] }),
    ...Array.from({ length: 30 }, (_, i) => item(`x-${i}`, `Test print number ${i + 1}`, ['custom', 'originals', 'cards', 'made-to-order'][i % 4], ((i * 377) % 9000) + 500, { art: { hue: i * 12, shape: shapes[i % 8] } })),
  ]);
  const shots = await pictures([[1200, 1600], [1600, 900], [1800, 450], [480, 1600], [800, 800], [200, 200], [1600, 1200], [900, 1200]]);
  for (const [folder, name, n] of [['products/x-long', 'a photo with a rather long file name', 8], ['products/x-word', 'x', 1], ['gallery', 'x', 8], ['build-log', 'x', 3], ['about', 'x', 1]]) {
    mkdirSync(`${dir}/src/photos/${folder}`, { recursive: true });
    for (let i = 0; i < n; i++) writeFileSync(`${dir}/src/photos/${folder}/${name}-${i}.jpg`, shots[(i + (folder === 'about' ? 3 : 0)) % shots.length]);
  }
  const words = ['Great.', 'A long review. '.repeat(110), 'Ithinkthisisareviewwithoutasinglespaceinititjustgoesonandonandonandonandonuntilitisfartoolongforanyscreen', 'Fine 👍'];
  const people = ['Sam R.', 'Wolfeschlegelsteinhausenbergerdorff-Von-Und-Zu-Lichtenstein 🐉', 'J', 'Ana'];
  addTo(dir, 'src/data/reviews.ts', 'export const REVIEWS: Review[] = [', Array.from({ length: 24 }, (_, i) => ({ productId: i % 2 ? 'x-long' : PRODUCTS[0].id, name: people[(i >> 1) % 4], rating: 5 - (i % 5), date: `2026-12-${String((i % 20) + 1).padStart(2, '0')}`, text: words[(i >> 1) % 4], ...(i % 3 ? {} : { photo: `x-${i % 8}.jpg` }) })));
  addTo(dir, 'src/data/reviews.ts', 'export const GALLERY: GalleryPhoto[] = [', Array.from({ length: 8 }, (_, i) => ({ src: `x-${i}.jpg`, alt: `Test photo ${i}`, caption: `A caption, ${'long and winding, '.repeat(i % 5)}`, productId: 'x-long' })));
}

const line = (id, more) => ({ productId: id, options: {}, qty: 1, ...more });
const single = (p) => p && { what: `selling only "${p.name}"`, name: p.id, change: (dir) => keepOnly(dir, p.id), cart: [line(p.id)] };
const COPIES = [
  single(PRODUCTS.find((p) => p.purchase === 'quote')),
  single(PRODUCTS.find((p) => p.purchase === 'cart')),
  { what: 'a full shop with very long names, odd photos and long reviews', name: 'awkward', change: awkward, cart: [line('x-long', { options: { colour: 'c5', size: 's2' }, qty: 20, note: 'M'.repeat(40) }), line('x-bare'), ...Array.from({ length: 9 }, (_, i) => line(`x-${i}`, { qty: i + 1 }))] },
].filter(Boolean);

async function build({ name, change }) {
  const dir = resolve(TRIAL, name);
  for (const f of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) cpSync(f, `${dir}/${f}`, { recursive: true });
  await change(dir);
  await run(process.execPath, [resolve('node_modules/astro/bin/astro.mjs'), 'build'], { cwd: dir, env: { ...process.env, NETLIFY: '' } });
  return `${dir}/dist`;
}

// ---- the look ----------------------------------------------------------------

/** Runs in the page: what a visitor would see as broken at this width. */
function problems() {
  const W = innerWidth;
  const found = [];
  const say = (what, e) => found.push(`${what}: ${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''} "${(e.innerText || e.alt || e.ariaLabel || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`);
  if (document.documentElement.scrollWidth > W) found.push(`the page is ${document.documentElement.scrollWidth - W}px too wide`);
  const slip = /\b(undefined|NaN|Infinity|null)\b|\[object/.exec(document.body.innerText);
  if (slip) found.push(`says "${slip[0]}"`);
  const swipes = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true;
    return false;
  };
  for (const e of document.querySelectorAll('header *, main *, footer *')) {
    if (e.closest('.ticker, svg') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const texts = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
    if (!texts.length && !/^(INPUT|SELECT|TEXTAREA|BUTTON|IMG)$/.test(e.tagName)) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2) continue;
    const s = getComputedStyle(e);
    if ((r.right > W + 1 || r.left < -1) && !swipes(e)) say('off the screen', e);
    if (texts.length && e.scrollWidth > e.clientWidth + 3 && s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis') say('cut off', e);
    if (/^(H1|H2|H3)$/.test(e.tagName) && !e.innerText.trim()) say('empty', e);
    // a word on two lines, without a hyphen (a giant word has to break somewhere)
    if (e.closest('h1, h2, h3, strong, b, button, .btn, .tag, th, dt, label, nav'))
      for (const t of texts)
        for (const word of t.data.matchAll(/[\p{L}\p{N}’']{3,}/gu)) {
          if (word[0].length > 24) continue;
          const g = document.createRange();
          g.setStart(t, word.index);
          g.setEnd(t, word.index + word[0].length);
          const lines = new Set([...g.getClientRects()].filter((q) => q.width > 0.5).map((q) => Math.round(q.top / 4)));
          if (lines.size > 1) say(`cuts "${word[0]}" in two`, e);
        }
  }
  return found;
}

/** Opens every page a visitor can reach, at every width. */
async function look(dist, cart) {
  const { url, close } = await serve(dist);
  const found = new Map(); // problem → the widths it shows at
  const add = (where, what, width) => found.set(`${where} ${what}`, [...(found.get(`${where} ${what}`) ?? []), ...(width ? [width] : [])]);
  const seen = new Set(['/']);
  const queue = ['/'];
  let busy = 0;
  const visitor = async () => {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: WIDTHS[0], height: 900 } });
    await context.addInitScript((lines) => {
      localStorage.setItem('dashlabs.cart.v1', JSON.stringify(lines));
      localStorage.setItem('dashlabs.saved.v1', JSON.stringify(lines.map((l) => l.productId)));
      // the drawings stand in for the 3D: same layout, much faster
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
      };
    }, cart);
    const page = await context.newPage();
    const at = () => new URL(page.url()).pathname;
    page.on('pageerror', (e) => /Transition was aborted/.test(e.message) || add(at(), `script error: ${e.message}`));
    page.on('response', (r) => r.status() >= 400 && add(at(), `${r.status()} for ${r.url().replace(url, '')}`));
    while (queue.length || busy) {
      const path = queue.shift();
      if (!path) {
        await new Promise((r) => setTimeout(r, 20));
        continue;
      }
      busy++;
      try {
        await page.setViewportSize({ width: WIDTHS[0], height: 900 });
        await page.goto(url + path);
        const links = await page.evaluate(async () => {
          document.querySelectorAll('[data-print]').forEach((e) => e.classList.add('printed'));
          await Promise.all([...document.images].map((i) => ((i.loading = 'eager'), i.decode().catch(() => {}))));
          await document.fonts.ready;
          return [...document.querySelectorAll('a[href]')].filter((a) => a.origin === location.origin).map((a) => ({ to: a.pathname, lost: a.hash.length > 1 && a.pathname === location.pathname && !document.getElementById(decodeURIComponent(a.hash.slice(1))) && a.hash }));
        });
        for (const { to, lost } of links) {
          if (lost) add(path, `links to ${lost}, which isn't on the page`);
          if (seen.has(to) || to.startsWith('/api/')) continue;
          seen.add(to);
          queue.push(to);
        }
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          for (const p of new Set(await page.evaluate(problems))) add(path, p, width);
        }
      } catch (e) {
        add(path, `could not be checked: ${e.message.split('\n')[0]}`);
      } finally {
        busy--;
      }
    }
    await context.close();
  };
  await Promise.all([visitor(), visitor(), visitor()]);
  close();
  return { pages: seen.size, found };
}

// ---- go ----------------------------------------------------------------------

let failed = 0;
function report(what, pages, list) {
  console.log(`  ${list.length ? 'FAIL' : 'ok  '}  ${what}${pages ? `: ${pages} pages` : ''}`);
  for (const p of list.slice(0, 15)) console.log(`          ${p}`);
  if (list.length > 15) console.log(`          … and ${list.length - 15} more`);
  if (list.length && process.env.GITHUB_ACTIONS) console.log(`::error title=Content check: ${what}::${list.slice(0, 5).join(' | ')}`);
  failed += list.length ? 1 : 0;
}
const words = (e) => String(e.stderr || e.stdout || e.message).replace(/\u001b\[\d+m/g, '').split('\n').filter((l) => l.trim());
async function check(what, dist, cart) {
  const [{ pages, found }, html] = await Promise.all([
    look(dist, cart),
    run(process.execPath, [resolve('node_modules/html-validate/bin/html-validate.mjs'), `${dist}/**/*.html`]).then(() => [], (e) => words(e).filter((l) => /error/.test(l)).map((l) => `HTML: ${l.trim()}`)),
  ]);
  report(what, pages, [...[...found].map(([p, widths]) => `${p}${widths.length ? ` (at ${widths.join(', ')}px)` : ''}`), ...html]);
}

console.log('Content check');
rmSync(TRIAL, { recursive: true, force: true });
try {
  await Promise.all([
    check('your site as it is now', 'dist', CART ?? []),
    ...COPIES.map((c) => build(c).then((dist) => check(c.what, dist, c.cart), (e) => report(c.what, 0, [`does not build: ${words(e).slice(0, 4).join(' ')}`]))),
  ]);
} finally {
  await browser.close();
  if (!process.env.KEEP) rmSync(TRIAL, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nThe site copes with all of it');
process.exit(failed ? 1 : 0);
