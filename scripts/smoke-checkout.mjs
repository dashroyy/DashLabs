// The card-payment journey, in a real browser: builds the site as it will be
// with Stripe switched on and plays Stripe's part, so no keys or money are
// involved. (The server side is covered by tests/stripe.test.ts.)
//   npm run smoke:checkout        BROWSER=webkit or firefox as for `npm run smoke`
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { BUY, CART } from './picks.mjs';
import { serve } from './serve.mjs';

if (!BUY) {
  console.log('Everything in the shop needs a quote first, so there is nothing to pay for by card.');
  process.exit(0);
}
const DIST = '.modes/checkout';
execFileSync('npx', ['astro', 'build', '--outDir', DIST], { env: { ...process.env, PUBLIC_CHECKOUT_MODE: 'stripe', NETLIFY: '' }, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });

const ENGINE = process.env.BROWSER || 'chromium';
const { url: B, close } = await serve(DIST, (path, res) => path === '/stripe-pretend' && !!res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Pay</title><h1>Pretend payment page</h1>'));

let failed = 0;
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`  ok    ${name}`);
  } catch (e) {
    failed++;
    const why = String(e.message).split('\n')[0];
    console.log(`  FAIL  ${name}\n        ${why}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${ENGINE}: ${name}::${why}`);
  }
};
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

console.log(`Card checkout in ${ENGINE}`);
const browser = await createRequire(import.meta.url)('playwright')[ENGINE].launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errors = [];
page.on('pageerror', (e) => /Transition was aborted/.test(e.message) || errors.push(e.message));

// Stripe's part: each test says how /api/checkout answers
let answer;
const asked = [];
await page.route('**/api/checkout', async (route) => {
  asked.push(route.request().postDataJSON());
  await new Promise((r) => setTimeout(r, 500));
  await answer(route);
});
const PAY = '[data-checkout] button[type="submit"]';
const fillCart = async () => {
  await page.goto(B + '/');
  await page.evaluate((cart) => localStorage.setItem('dashlabs.cart.v1', JSON.stringify(cart)), CART);
  await page.goto(B + '/cart/');
  await page.fill('#name', 'Sam');
  await page.fill('#email', 'sam@example.com');
};

await step('paying: sends the cart once, shows it is working, goes to the payment page', async () => {
  await fillCart();
  answer = (route) => route.fulfill({ json: { url: B + '/stripe-pretend' } });
  await page.click('.switch');
  await page.fill('[name="giftNote"]', 'Happy birthday');
  await page.click(PAY);
  expect((await page.textContent(PAY)).includes('Opening secure checkout'), 'says it is working');
  expect(await page.isDisabled(PAY), 'cannot be pressed twice');
  await page.evaluate(() => document.querySelector('[data-checkout]').requestSubmit()).catch(() => {});
  await page.waitForURL('**/stripe-pretend');
  const { cart, customer, extras } = asked[0];
  expect(asked.length === 1, `asked ${asked.length} times`);
  const { productId, options, qty } = cart[0];
  expect(cart.length === 2 && JSON.stringify({ productId, options, qty }) === JSON.stringify(CART[0]) && cart[1].note === 'DASH', `cart sent: ${JSON.stringify(cart)}`);
  expect(!JSON.stringify(asked[0]).match(/price|total|amount/i), 'no prices are sent: the server works them out');
  expect(customer.name === 'Sam' && customer.email === 'sam@example.com' && extras.giftWrap && extras.giftNote === 'Happy birthday', 'details sent');
});

await step('coming back without paying: the cart is still there and can be paid', async () => {
  await page.goBack();
  await page.waitForSelector('.line');
  expect((await page.locator('.line').count()) === 2, 'cart kept');
  expect(await page.isEnabled(PAY), 'button works again');
  expect(!(await page.textContent(PAY)).includes('Opening'), 'button label restored');
});

await step('something goes wrong: a clear message, and another try is possible', async () => {
  for (const [what, reply, words] of [
    ['refused', (r) => r.fulfill({ status: 503, json: { error: 'Orders are paused for now.' } }), 'paused'],
    ['broken answer', (r) => r.fulfill({ status: 502, body: '<html>Bad gateway</html>' }), 'try again'],
    ['no connection', (r) => r.abort(), 'try again'],
  ]) {
    await fillCart();
    answer = reply;
    await page.click(PAY);
    await page.waitForSelector('[data-error]:not([hidden])');
    expect((await page.textContent('[data-error]')).includes(words), `${what}: "${await page.textContent('[data-error]')}"`);
    expect(await page.isEnabled(PAY), `${what}: can try again`);
    expect((await page.locator('.line').count()) === 2, `${what}: cart kept`);
  }
});

await step('after paying: thanks, and the cart is empty', async () => {
  await fillCart();
  await page.goto(B + '/order/success/?ref=DL-261223-AB2C&session=cs_test_x');
  expect((await page.textContent('[data-ref]')).includes('DL-261223-AB2C') && (await page.isVisible('[data-ref]')), 'shows the reference');
  expect((await page.textContent('[data-cart-count]')) === '0', 'cart emptied');
  await fillCart();
  await page.goto(B + '/order/success/'); // opened by hand, not after paying
  expect((await page.textContent('[data-cart-count]')) === '3', 'opening the page by hand keeps the cart');
});

await step('no JavaScript errors', async () => expect(errors.length === 0, errors.join(' | ')));

await browser.close();
close();
console.log(failed ? `\n${failed} check(s) failed` : '\nCard checkout works');
process.exit(failed ? 1 : 0);
