import { SITE } from '../data/site.ts';

const currency = { style: 'currency', currency: SITE.currency } as const;
const exact = new Intl.NumberFormat(SITE.locale, currency);
const plain = new Intl.NumberFormat(SITE.locale, { ...currency, trailingZeroDisplay: 'stripIfInteger' });

/** 1999 → "$19.99" (catalogue prices and orders are in cents) */
export const money = (cents: number) => exact.format(cents / 100);

/** 13 → "$13", 7.5 → "$7.50" (rates, budgets and ballpark estimates are in dollars, or whatever SITE.currency is) */
export const whole = (dollars: number) => plain.format(dollars);

/** "$" */
export const SIGN = exact.formatToParts(0).find((p) => p.type === 'currency')!.value;

/** The amount written in a text, in cents: "$1,234.50", "1.234,50 €" or "6.5". null when there is none. */
export function readMoney(text: string): number | null {
  const n = /[.,]?\d[\d.,\s’']*/.exec(text)?.[0].replace(/\D+$/, '');
  if (!n) return null;
  const [, whole, part = ''] = /^(.*?)(?:[.,](\d{1,2}))?$/s.exec(n)!;
  return Number(whole.replace(/\D/g, '')) * 100 + Number(part.padEnd(2, '0'));
}
