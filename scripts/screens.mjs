// Photographs the main pages of the built site, for a look in another browser.
//   npm run build && BROWSER=webkit npm run screens     → screens/webkit-phone-home.png …
// GitHub can do it without installing anything: Actions → Screens → Run workflow.
import { createServer } from 'node:http';
import { join } from 'node:path';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const playwright = createRequire(import.meta.url)('playwright');
const ENGINE = process.env.BROWSER || 'chromium';
const PORT = 4394;
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', png: 'image/png' };
createServer((req, res) => {
  let path = join('dist', decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' }).end(readFileSync(path));
}).listen(PORT);

const PAGES = {
  home: '/', shop: '/shop/', launcher: '/shop/pen-launcher/', keychain: '/shop/name-keychain/', custom: '/custom/', cart: '/cart/',
  gifts: '/gifts/', lab: '/lab/', pricing: '/learn/pricing/', physics: '/learn/pen-launcher-physics/', faq: '/faq/',
};
const CART = [
  { productId: 'orig-pen-launcher', options: { colour: 'silk' }, qty: 2 },
  { productId: 'mto-keychain', options: {}, qty: 1, note: 'DASH' },
];
const { isMobile, ...phoneSized } = playwright.devices['iPhone 13'];
const VIEWS = {
  phone: ENGINE === 'firefox' ? phoneSized : { ...phoneSized, isMobile },
  desktop: { viewport: { width: 1280, height: 800 } },
};

mkdirSync('screens', { recursive: true });
// Firefox needs asking to draw 3D without a graphics card
const browser = await playwright[ENGINE].launch(ENGINE === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true } } : {});
await Promise.all(
  Object.entries(VIEWS).map(async ([view, options]) => {
    const context = await browser.newContext(options);
    await context.addInitScript((cart) => localStorage.setItem('dashlabs.cart.v1', JSON.stringify(cart)), CART);
    const page = await context.newPage();
    page.on('pageerror', (e) => console.log(`${ENGINE} ${view} ${page.url()}: ${e.message}`));
    for (const [name, path] of Object.entries(PAGES)) {
      await page.goto(`http://localhost:${PORT}${path}`);
      await page.waitForTimeout(1800);
      const info = await page.evaluate(() => ({
        webgl: !!document.createElement('canvas').getContext('webgl2'),
        wide: document.documentElement.scrollWidth - innerWidth,
        hero: document.querySelector('[data-hero-printer]')?.className,
        viewer: document.querySelector('[data-viewer]')?.className,
      }));
      console.log(ENGINE, view, name, JSON.stringify(info));
      await page.screenshot({ path: `screens/${ENGINE}-${view}-${name}.png` });
      // the rest of the page, with its reveal animations finished
      await page.evaluate(() => document.querySelectorAll('[data-print]').forEach((e) => e.classList.add('printed')));
      await page.waitForTimeout(900);
      await page.screenshot({ path: `screens/${ENGINE}-${view}-${name}-full.png`, fullPage: true });
    }
    await context.close();
  }),
);
await browser.close();
process.exit(0);
