// End-to-end smoke test of the built site: the journeys a customer takes.
//   npm run build && npm run smoke
//   BROWSER=webkit npm run smoke     Safari's engine (iPhones); BROWSER=firefox too
// Needs the browser once: `npx playwright install chromium` (or webkit, firefox).
// Exits non-zero on any failure. CI runs all three.
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const playwright = createRequire(import.meta.url)('playwright');
const ENGINE = process.env.BROWSER || 'chromium';
// a phone in every engine (Firefox has no mobile mode, so there it is just phone-sized)
const { isMobile, ...phoneSized } = playwright.devices['iPhone 13'];
const PHONE = ENGINE === 'firefox' ? phoneSized : { ...phoneSized, isMobile };
const { url: B, close } = await serve('dist');

let failed = 0;
const errors = [];
async function step(name, fn) {
  const began = Date.now();
  try {
    await fn();
    const s = (Date.now() - began) / 1000;
    console.log(`  ok    ${name}${s > 3 ? `  (${s.toFixed(1)} s)` : ''}`);
  } catch (e) {
    failed++;
    const why = String(e.message).split('\n')[0];
    console.log(`  FAIL  ${name}\n        ${why}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${ENGINE}: ${name}::${why}`);
  }
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

console.log(`Journeys in ${ENGINE}`);
// Firefox needs asking to draw 3D without a graphics card
const browser = await playwright[ENGINE].launch(ENGINE === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true } } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => {
  // The browser cancels a page cross-fade when the test navigates faster than a person could. Not a site error.
  if (/Transition was aborted/.test(e.message)) return;
  errors.push(`${page.url()}: ${e.message}`);
});

/** Runs in the page: words from two pieces of text that touch on screen ("The" + bold "side view" → "Theside view"). */
function gluedWords() {
  const texts = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode())
    if (n.data.trim() && n.parentElement.checkVisibility() && !n.parentElement.closest('script, style, svg')) texts.push(n);
  const box = (n, i) => {
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + 1);
    return r.getClientRects()[0];
  };
  const found = [];
  texts.forEach((b, i) => {
    const a = texts[i - 1];
    // inside one piece of text: a word straight into a price
    for (const m of b.data.matchAll(/[a-z]{2,}[$£€]\d/g)) found.push(b.data.slice(Math.max(0, m.index - 12), m.index + 12));
    if (!a || !/[\p{L}\p{N},.;:!?)]$/u.test(a.data) || !/^[\p{L}\p{N}$£€(]/u.test(b.data)) return;
    const [p, q] = [box(a, a.data.length - 1), box(b, 0)];
    if (!p || !q) return;
    const sameLine = Math.abs(p.top + p.bottom - q.top - q.bottom) < Math.max(p.height, q.height);
    if (a.data.endsWith('Dash') && b.data.startsWith('Labs')) return; // the logo
    if (sameLine && q.left >= p.left - 1 && q.left - p.right < 1.5) found.push(`${a.data.slice(-14)}|${b.data.slice(0, 14)}`);
  });
  return found;
}

/** Is something really drawn on this canvas? Takes a picture of it alone and looks for contrast. */
async function drawn(m, where) {
  const canvas = m.locator(where).first();
  await canvas.evaluate((e) => {
    document.body.style.visibility = 'hidden';
    e.style.visibility = 'visible';
    e.scrollIntoView({ block: 'center' });
  });
  const png = await canvas.screenshot();
  await canvas.evaluate((e) => (document.body.style.visibility = e.style.visibility = ''));
  const blank = await browser.newPage(); // the site's own security policy would refuse to open the picture
  const contrast = await blank.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: 60, height: 60 }).getContext('2d');
    c.drawImage(img, 0, 0, 60, 60);
    const red = [...c.getImageData(12, 12, 36, 36).data].filter((_, i) => i % 4 === 0);
    return Math.max(...red) - Math.min(...red);
  }, png.toString('base64'));
  await blank.close();
  return contrast > 12;
}

const PAGES = ['/', '/shop/', '/custom/', '/gifts/', '/lab/', '/learn/', '/faq/', '/policies/', '/about/', '/cart/', '/saved/'];
await step('every main page loads with a title and one h1', async () => {
  for (const p of PAGES) {
    const r = await page.goto(B + p);
    expect(r.status() === 200, `${p} → ${r.status()}`);
    expect((await page.locator('h1').count()) === 1, `${p} should have exactly one h1`);
    expect((await page.title()).includes('DashLabs'), `${p} title`);
  }
});

const glued = []; // found while visiting every page below
await step('every internal link on every page resolves', async () => {
  const seen = new Set();
  const queue = [...PAGES];
  glued.length = 0;
  while (queue.length) {
    const p = queue.shift();
    if (seen.has(p)) continue;
    seen.add(p);
    const r = await page.goto(B + p);
    expect(r.status() === 200, `broken link: ${p}`);
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map((a) => new URL(a.href).pathname));
    glued.push(...(await page.evaluate(gluedWords)).map((g) => `${p} ${g}`));
    for (const l of links) if (!seen.has(l) && !l.startsWith('/api/')) queue.push(l);
  }
  expect(seen.size > 20, `only crawled ${seen.size} pages`);
});

await step('no words run together', async () => expect(glued.length === 0, glued.slice(0, 5).join(' | ')));

await step('Shop menu: opens on hover, a click keeps it open, the next click closes it; a finger opens it', async () => {
  await page.goto(B + '/faq/');
  const open = () => page.evaluate(() => document.querySelector('[data-topbar]').classList.contains('mega-open'));
  await page.hover('[data-mega-btn]');
  expect(await open(), 'hover');
  await page.click('[data-mega-btn]');
  expect(await open(), 'first click after hovering');
  await page.click('[data-mega-btn]');
  expect(!(await open()), 'second click');
  await page.mouse.move(5, 500);
  await page.waitForTimeout(250);
  // touch-screen laptop: the finger "enters" and clicks in one go
  await page.evaluate(() => {
    const b = document.querySelector('[data-mega-btn]');
    b.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
    b.click();
  });
  expect(await open(), 'finger');
  expect((await page.evaluate(() => { const s = getComputedStyle(document.querySelector('[data-topbar]')); return s.backdropFilter || s.webkitBackdropFilter; })).includes('blur'), 'the top bar blurs what is behind it');
});

await step('shop: filter, sort and quick add', async () => {
  await page.goto(B + '/shop/?c=originals');
  expect((await page.locator('[data-grid] .card-wrap:visible').count()) === 2, 'originals filter');
  await page.goto(B + '/shop/');
  await page.selectOption('[data-sort]', 'low');
  const prices = await page.locator('[data-grid] .card-wrap').evaluateAll((e) => e.map((x) => Number(x.dataset.price)));
  expect(prices.every((v, i) => !i || prices[i - 1] <= v), 'sorted by price');
  await page.click('[data-quick-add="mto-vase"]');
  await page.waitForFunction(() => document.querySelector('[data-cart-count]').textContent === '1');
});

await step('product: options change the price; personalised item goes in the cart with its text', async () => {
  await page.goto(B + '/shop/printed-business-cards/');
  await page.click('label.choice:has-text("50 cards")');
  expect((await page.textContent('[data-price]')) === '$70.00', 'price with 50 cards');
  await page.goto(B + '/shop/name-keychain/');
  await page.fill('#note', 'DASH');
  await page.click('[data-buy] button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('[data-cart-count]').textContent === '2');
  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('dashlabs.cart.v1')));
  expect(cart.some((l) => l.note === 'DASH'), 'note saved');
});

await step('add to cart survives leaving the page mid-animation', async () => {
  await page.goto(B + '/shop/pen-launcher/');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('dashlabs.cart.v1') || '[]').length);
  await page.click('[data-buy] button[type="submit"]');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('dashlabs.cart.v1') || '[]').length);
  expect(after === before + 1, 'saved before the cube lands');
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('dashlabs.cart.v1'));
    localStorage.setItem('dashlabs.cart.v1', JSON.stringify(c.filter((l) => l.productId !== 'orig-pen-launcher')));
  });
});

await step('cart: totals, gift wrap, remove + undo, order request dialog', async () => {
  await page.goto(B + '/cart/');
  expect((await page.textContent('[data-subtotal]')) === '$30.00', `subtotal ${await page.textContent('[data-subtotal]')}`);
  await page.click('.switch');
  expect((await page.textContent('[data-subtotal]')) === '$33.00', 'gift wrap adds $3');
  await page.click('.rm >> nth=0');
  expect((await page.locator('.line').count()) === 1, 'removed');
  await page.click('[data-undo-btn]');
  expect((await page.locator('.line').count()) === 2, 'undo');
  await page.fill('#name', 'Test');
  await page.fill('#email', 'test@example.com');
  await page.click('[data-checkout] button[type="submit"]');
  await page.waitForSelector('.dl-send[open]');
  const text = await page.inputValue('.dl-send textarea');
  expect(/Order request DL-\d{6}-[A-Z0-9]{4}/.test(text) && text.includes('Gift wrap') && text.includes('"DASH"'), 'order text');
  await page.click('.dl-send [data-sent]');
  await page.waitForSelector('.dl-send .s-done');
  expect((await page.textContent('[data-cart-count]')) === '0', 'cart cleared after sending');
});

await step('product: choices are kept in the address and restored from a shared link', async () => {
  await page.goto(B + '/shop/pen-launcher/');
  await page.click('label.choice:has-text("Signal blue")');
  expect(page.url().endsWith('?colour=blue'), `url ${page.url()}`);
  await page.goto(B + '/shop/printed-business-cards/?qty=50&style=nfc&text=Alex');
  expect((await page.textContent('[data-price]')) === '$90.00', 'price restored from link');
  expect((await page.inputValue('#note')) === 'Alex', 'text restored from link');
});

await step('forms remember the name and email typed earlier', async () => {
  await page.goto(B + '/custom/');
  const [name, email, kept] = await page.evaluate(() => [document.querySelector('#rname').value, document.querySelector('#remail').value, localStorage.getItem('dashlabs.customer.v1')]);
  expect(name === 'Test' && email === 'test@example.com', `prefilled from the cart form (name "${name}", email "${email}", remembered ${kept})`);
});

await step('custom: quote product pre-fills the request form', async () => {
  await page.goto(B + '/shop/custom-pet-figurine/');
  await page.click('label.choice:has-text("Medium")');
  await page.click('[data-buy] button[type="submit"]');
  await page.waitForURL(/\/custom\//);
  expect((await page.inputValue('#kind')) === 'cust-pet', 'kind');
  expect(await page.isVisible('[data-picked]'), 'choices summary shown');
  expect((await page.evaluate(() => document.querySelector('[data-request]').getBoundingClientRect().top)) < 200, 'lands on the form');
  expect((await page.inputValue('[name="options"]')).includes('Medium'), 'options carried over');
  await page.goto(B + '/learn/pricing/');
  await page.click('[data-request]');
  await page.waitForURL(/\/custom\/\?details=/);
  expect((await page.textContent('[data-picked]')).includes('Price estimate'), 'estimator choices shown on the form');
});

await step('tools: estimator, launch lab, design check, place picker, gift finder', async () => {
  await page.goto(B + '/learn/pricing/');
  expect((await page.textContent('[data-total]')) === '$13', 'estimator default');
  await page.goto(B + '/learn/pen-launcher-physics/');
  expect((await page.textContent('[data-range]')) === '4.70 m', 'launch default');
  await page.goto(B + '/learn/design-for-printing/');
  expect((await page.textContent('[data-overall]')) === 'Prints cleanly', 'design default');
  await page.goto(B + '/learn/where-prints-live/');
  await page.click('label:has-text("In a car")');
  expect((await page.locator('[data-fits] li').first().textContent()).startsWith('ASA'), 'ASA first for a car');
  await page.goto(B + '/gifts/');
  expect((await page.locator('[data-gift-grid] .card-wrap:visible').count()) >= 1, 'gift picks');
});

await step('reduced motion: one hero printer, picking a print still works, products shown finished, all still there after resizing', async () => {
  const c = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } });
  const m = await c.newPage();
  await m.goto(B + '/');
  if (!(await m.evaluate(() => !!document.createElement('canvas').getContext('webgl2')))) {
    // a browser without 3D (Firefox on GitHub's machines): the drawing takes over
    expect((await m.isVisible('[data-hero-printer] [data-fallback]')) && !(await m.isVisible('[data-hero-printer] .poster')), 'without 3D, one drawing is shown');
    return c.close();
  }
  await m.waitForSelector('[data-hero-printer].live');
  expect(!(await m.isVisible('[data-hero-printer] .poster')), 'the still image is gone once the 3D is drawn');
  await m.click('[data-job="1"]');
  await m.waitForFunction(() => document.querySelector('[data-model]').textContent.includes('Pen Launcher'), null, { timeout: 5000 });
  // turning a phone or resizing the window empties the 3D views: they must draw again
  const turn = async (where) => {
    await m.setViewportSize({ width: 820, height: 1100 });
    await m.waitForTimeout(400);
    expect(await drawn(m, where), `${where} is empty after resizing`);
    await m.setViewportSize({ width: 1280, height: 800 });
  };
  await turn('[data-hero-printer] canvas');
  // a product's 3D view shows the finished part at once, not a print in progress
  await m.goto(B + '/shop/pen-launcher/');
  await m.waitForSelector('[data-viewer].gl-ready');
  await m.waitForTimeout(700);
  const picture = () => m.locator('[data-viewer]').screenshot();
  const early = await picture();
  await m.waitForTimeout(1200);
  expect(early.equals(await picture()), 'the product view is still moving');
  await turn('[data-viewer] canvas');
  await c.close();
});

await step('pinned sections stay on screen while scrolling', async () => {
  await page.goto(B + '/lab/');
  const top = await page.evaluate(() => document.querySelector('.story').getBoundingClientRect().top + scrollY);
  await page.evaluate((y) => scrollTo(0, y + 1200), top);
  await page.waitForTimeout(200);
  const t = await page.evaluate(() => document.querySelector('.story .sticky').getBoundingClientRect().top);
  expect(t >= 0 && t < 200, `lab story pinned (top ${Math.round(t)})`);
  await page.evaluate(() => scrollTo(0, 0));
});

await step('search, saved items and theme are remembered', async () => {
  await page.goto(B + '/');
  await page.keyboard.press('/');
  await page.keyboard.type('launch');
  expect((await page.locator('[data-search-results] li').first().textContent()).includes('Pen Launcher'), 'search result');
  await page.fill('[data-search-input]', 'delivery');
  expect((await page.locator('[data-search-results] li').first().textContent()).includes('Shipping'), 'everyday words: delivery → Shipping');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/faq/#shipping');
  expect(await page.evaluate(() => document.getElementById('shipping').open), 'FAQ answer opens from search');
  await page.goto(B + '/');
  await page.keyboard.press('/');
  await page.keyboard.type('zzqx');
  expect((await page.locator('.pop a').count()) > 0, 'no match offers popular links');
  await page.keyboard.press('Escape');
  await page.goto(B + '/shop/');
  await page.click('[data-save="orig-pen-launcher"]');
  await page.goto(B + '/saved/');
  expect(!(await page.isVisible('[data-saved-empty]')) && !(await page.isVisible('[data-saved-sugg]')), 'no empty state beside saved items');
  expect((await page.locator('[data-saved-grid] .card-wrap:visible').count()) === 1, 'saved page');
  await page.click('.theme-btn');
  await page.reload();
  expect((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'theme remembered');
});

await step('Back button: the page catches up with the cart, saved items and theme', async () => {
  await page.goto(B + '/shop/');
  // what a browser does when it shows a page again exactly as it was left
  const back = () => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.evaluate(() => {
    localStorage.setItem('dashlabs.cart.v1', JSON.stringify([{ productId: 'mto-vase', options: {}, qty: 4 }]));
    localStorage.setItem('dashlabs.saved.v1', JSON.stringify(['mto-vase', 'mto-keychain']));
    localStorage.setItem('dashlabs-theme', 'dark');
  });
  await back();
  expect((await page.textContent('[data-cart-count]')) === '4', 'cart count');
  expect((await page.textContent('[data-saved-count]')) === '2', 'saved count');
  expect((await page.getAttribute('[data-save="mto-keychain"]', 'aria-pressed')) === 'true', 'heart filled');
  expect((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'light', 'theme');
  await page.evaluate(() => localStorage.setItem('dashlabs.cart.v1', '[]'));
  await back();
  expect((await page.textContent('[data-cart-count]')) === '0', 'emptied cart');
});

await step('site data blocked: says so instead of "added"', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }));
  const m = await c.newPage();
  m.on('pageerror', (e) => /Transition was aborted/.test(e.message) || errors.push(`blocked storage: ${e.message}`));
  for (const [path, button] of [['/shop/pen-launcher/', '[data-buy] button[type="submit"]'], ['/shop/', '[data-quick-add="mto-vase"]']]) {
    await m.goto(B + path);
    await m.click(button);
    expect((await m.textContent('.dl-toast.show')).includes('Couldn’t add it'), path);
  }
  expect(!(await m.isVisible('[data-added]').catch(() => false)), 'no "added" message');
  await c.close();
});

await step('enlarged text on a phone: the menu button stays on screen', async () => {
  const m = await browser.newPage(PHONE);
  for (const p of PAGES) {
    await m.goto(B + p);
    const right = await m.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      return document.querySelector('[data-burger]').getBoundingClientRect().right - innerWidth;
    });
    expect(right <= 0, `${p}: ${Math.round(right)}px off screen`);
  }
  await m.close();
});

if (ENGINE !== 'webkit')
  await step('browser set to very large text on a laptop: the cart and menu are on screen', async () => {
    const big = await playwright[ENGINE].launch(ENGINE === 'firefox' ? { firefoxUserPrefs: { 'font.size.variable.x-western': 24 } } : { args: ['--blink-settings=defaultFontSize=24'] });
    const m = await big.newPage({ viewport: { width: 1280, height: 800 } });
    for (const p of ['/', '/shop/pen-launcher/', '/cart/']) {
      await m.goto(B + p);
      const r = await m.evaluate(() => ({
        text: getComputedStyle(document.documentElement).fontSize,
        over: Math.max(...[...document.querySelectorAll('.topbar a, .topbar button, [data-cart-count]')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect().right)) - innerWidth,
      }));
      expect(r.text === '24px', `text is ${r.text}, not 24px`);
      expect(r.over <= 0, `${p}: ${Math.round(r.over)}px off screen`);
    }
    await big.close();
  });

await step('keyboard: Shop menu and phone menu can be used without a mouse', async () => {
  await page.goto(B + '/');
  await page.focus('[data-mega-btn]');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => !!document.activeElement.closest('[data-mega]')), 'focus moves into the Shop menu');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement.matches('[data-mega-btn]')), 'Esc returns focus to Shop');
  const m = await browser.newPage(PHONE);
  await m.goto(B + '/');
  await m.focus('[data-burger]');
  await m.keyboard.press('Enter');
  await m.waitForTimeout(150);
  for (let i = 0; i < 30; i++) await m.keyboard.press('Tab');
  expect(await m.evaluate(() => !!document.activeElement.closest('[data-mobile-menu]') || document.activeElement.matches('[data-burger]')), 'Tab stays in the open menu');
  await m.keyboard.press('Escape');
  expect(await m.evaluate(() => document.activeElement.matches('[data-burger]')), 'Esc returns focus to the menu button');
  await m.close();
});

await step('phone: no page scrolls sideways', async () => {
  const m = await browser.newPage(PHONE);
  for (const p of [...PAGES, '/shop/pen-launcher/', '/learn/pricing/', '/learn/materials/']) {
    await m.goto(B + p);
    const over = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over <= 0, `${p} is ${over}px too wide`);
  }
  await m.close();
});

await step('no JavaScript errors anywhere', async () => expect(errors.length === 0, errors.join(' | ')));

await browser.close();
close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll journeys pass');
process.exit(failed ? 1 : 0);
