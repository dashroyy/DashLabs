// A small fixed catalogue for the tests that need products with known prices and
// options, so they keep passing when you change what you sell in src/data/catalog.ts.
import type { Product } from '../src/data/catalog.ts';

const product = (p: Pick<Product, 'id' | 'name' | 'price' | 'category'> & Partial<Product>): Product => ({
  slug: p.id,
  summary: '',
  description: [],
  purchase: 'cart',
  options: [],
  specs: [],
  source: { kind: 'original' },
  art: { hue: 0, shape: 'launcher' },
  ...p,
});

const colour = { id: 'colour', label: 'Filament colour', choices: [{ id: 'black', label: 'Matte black' }, { id: 'blue', label: 'Signal blue' }, { id: 'silk', label: 'Silk rainbow', priceDelta: 300 }] };
const textColour = { id: 'textColour', label: 'Text colour', choices: [{ id: 'white', label: 'Bone white' }, { id: 'orange', label: 'Lab orange' }] };

export const PEN = product({ id: 'pen', name: 'Pen Launcher', price: 2400, category: 'originals', options: [colour] });
export const KEYCHAIN = product({ id: 'keychain', name: 'Name keychain', price: 800, category: 'made-to-order', options: [colour, textColour] });
export const CARDS = product({
  id: 'cards',
  name: 'Business cards',
  price: 2500,
  category: 'cards',
  options: [
    { id: 'qty', label: 'Quantity', choices: [{ id: '10', label: '10 cards' }, { id: '50', label: '50 cards', priceDelta: 4500 }] },
    { id: 'style', label: 'Style', choices: [{ id: 'flat', label: 'Flat' }, { id: 'nfc', label: 'NFC tag', priceDelta: 2000 }] },
  ],
});
export const PET = product({ id: 'pet', name: 'Pet figurine', price: 3500, category: 'custom', purchase: 'quote' });
export const DRAGON = product({ id: 'dragon', name: 'Dragon', price: 1800, category: 'made-to-order' });

export const SAMPLE = [PEN, KEYCHAIN, CARDS, PET, DRAGON];
