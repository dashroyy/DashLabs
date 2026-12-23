// Pre-renders the 3D product thumbnails to public/thumbs/*.webp.
//   npm run thumbs
// It builds the site with static thumbnails switched off, opens it in a
// headless browser (Playwright comes with the project; the first time on a
// computer run `npx playwright install chromium` to download its browser),
// lets the site's own 3D code draw every thumbnail, and saves the results.
// Run it after adding a product or changing a model or category colour.
import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PAGES = ['/shop/', '/', '/learn/materials/'];

execSync('npx astro build --outDir dist-thumbs', { stdio: 'inherit', env: { ...process.env, THUMBS: 'off' } });
const { url, close } = await serve('dist-thumbs');
try {
  const browser = await chromium.launch();
  // bypassCSP: this script adds a style to the page while it captures (the site's CSP would block it)
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, bypassCSP: true });
  const found = new Map();
  for (const path of PAGES) {
    page.on('pageerror', (e) => console.log('page error on', path, e.message));
    page.on('requestfailed', (r) => console.log('failed', r.url()));
    page.on('response', (r) => r.status() >= 400 && console.log(r.status(), r.url()));
    await page.goto(url + path);
    try {
      await page.waitForFunction(() => [...document.querySelectorAll('[data-thumb]')].every((e) => e.querySelector('.thumb-3d')), null, { timeout: 60000 });
    } catch (e) {
      console.log('STUCK on', path, await page.evaluate(() => [...document.querySelectorAll('[data-thumb]')].map((e) => `${e.className}:${e.dataset.shape}:${!!e.querySelector('.thumb-3d')}`)));
      throw e;
    }
    const items = await page.evaluate(() =>
      [...document.querySelectorAll('[data-thumb]')].map((e) => ({ key: `${e.dataset.shape}-${e.dataset.color.replace('#', '')}`, src: e.querySelector('.thumb-3d').src })),
    );
    for (const it of items) found.set(it.key, it.src);
  }
  // Hero poster: the home-page printer mid-print, shown instantly while the live 3D loads.
  const hp = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, bypassCSP: true });
  await hp.goto(url + '/');
  // this machine may be too slow for the live hero: ask for it anyway, as a visitor could
  await hp.waitForFunction(
    () => {
      const el = document.querySelector('[data-hero-printer]');
      if (el?.classList.contains('resting')) el.querySelector('[data-play-live]').click();
      return Number(document.querySelector('[data-layer]')?.textContent) >= 52 && el.classList.contains('live');
    },
    null,
    { timeout: 180000, polling: 250 },
  );
  await hp.evaluate(() => {
    document.querySelector('[data-hero-printer] .hud').style.visibility = 'hidden';
    for (const el of [document.documentElement, document.body, document.querySelector('.chamber'), document.querySelector('.hero-stage')]) if (el) el.style.background = 'transparent';
    document.querySelector('.chamber').style.display = 'none';
    const st = document.createElement('style');
    st.textContent = '.hero-stage::before{display:none!important}';
    document.head.appendChild(st);
  });
  const png = await hp.locator('[data-hero-printer] canvas').screenshot({ omitBackground: true });
  // PNG → WebP (keeping transparency) in the browser
  const webp = await hp.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.82).split(',')[1];
  }, png.toString('base64'));
  const shape = await hp.getAttribute('[data-job="0"]', 'data-shape');
  rmSync('public/hero', { recursive: true, force: true });
  mkdirSync('public/hero', { recursive: true });
  writeFileSync(`public/hero/${shape}.webp`, Buffer.from(webp, 'base64'));
  await browser.close();
  rmSync('public/thumbs', { recursive: true, force: true });
  mkdirSync('public/thumbs', { recursive: true });
  for (const [key, src] of found) writeFileSync(`public/thumbs/${key}.webp`, Buffer.from(src.split(',')[1], 'base64'));
  writeFileSync('src/data/thumbs.json', JSON.stringify([...found.keys()].sort(), null, 2) + '\n');
  console.log(`Rendered ${found.size} thumbnails and the hero poster.`);
} finally {
  close();
  rmSync('dist-thumbs', { recursive: true, force: true });
}
