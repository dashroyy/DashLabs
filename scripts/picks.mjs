// Which products the browser checks use. They are picked by what a step needs (one
// with a dearer option, one with the customer's text on it…), never by name, so
// the checks keep working whatever you sell. A pick is undefined when nothing fits.
import { PRODUCTS, SPOTLIGHT } from '../src/data/catalog.ts';

const buyable = PRODUCTS.filter((p) => p.purchase === 'cart');
const choices = PRODUCTS.flatMap((p) => p.options.flatMap((option) => option.choices.slice(1).map((choice) => ({ p, option, choice }))));

/** One tap on its card in the shop adds it. */
export const QUICK = buyable.find((p) => !p.personalise?.required);
/** Carries the customer's own text. */
export const WRITTEN = buyable.find((p) => p.personalise);
/** Something to buy: the one with the launch lab, while you sell it. */
export const BUY = SPOTLIGHT?.purchase === 'cart' ? SPOTLIGHT : (QUICK ?? buyable[0]);
/** Priced per job, through the custom request form. */
export const QUOTE = PRODUCTS.find((p) => p.purchase === 'quote');
/** Any product, for steps that work with all of them. */
export const ANY = BUY ?? PRODUCTS[0];
/** A choice to click, and one that costs more: { p, option, choice }. */
export const CHOICE = choices.find((c) => c.p === BUY) ?? choices[0];
export const DEARER = choices.find((c) => c.choice.priceDelta);

/** The last choice of each of a product's options. */
export const lastChoices = (p) => Object.fromEntries(p.options.map((o) => [o.id, o.choices.at(-1).id]));
/** A cart with two lines (three things), the second with text on it. */
export const CART = BUY && [
  { productId: BUY.id, options: lastChoices(BUY), qty: 2 },
  { productId: (WRITTEN ?? BUY).id, options: {}, qty: 1, note: 'DASH' },
];
