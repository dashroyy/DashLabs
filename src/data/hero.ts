import { PRODUCTS, type ArtShape } from './catalog.ts';
import { short } from '../lib/html.ts';

// What the printer on the home page makes: up to six things from the shop, one of
// each shape, in this order and in colours that glow in the chamber.
const LOOKS: Record<ArtShape, string> = {
  vase: '#9b6bff',
  launcher: '#ffab2e',
  bust: '#ff6ec7',
  dog: '#3dffc5',
  dragon: 'rainbow',
  keychain: '#3dffc5',
  organizer: '#8f8cff',
  paw: '#ff6ec7',
  card: '#ece6da',
};

export const HERO_JOBS = Object.entries(LOOKS)
  .map(([shape, color]) => ({ shape, color, name: short(PRODUCTS.find((p) => p.art.shape === shape)?.name ?? '', 26) }))
  .filter((job) => job.name)
  .slice(0, 6);

/** A still of the first one mid-print, in public/. `npm run thumbs` makes it. */
export const HERO_STILL = `/hero/${HERO_JOBS[0].shape}.webp`;
