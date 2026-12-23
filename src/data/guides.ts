// The Learn section. Order here = order on /learn/ and the "next guide" links.
import { SPOTLIGHT } from './catalog.ts';

export const GUIDES = [
  {
    slug: 'materials',
    title: 'Choosing a material',
    summary: 'PLA, PETG, TPU, ASA or silk? What each plastic is good at, and where it lets you down.',
    idea: 'Pick the plastic for where the part will live, not just how it looks.',
    tool: 'Material comparison',
    cta: { text: 'Know your material? Pick a print.', label: 'Browse the shop', href: '/shop/' },
    minutes: 4,
  },
  {
    slug: 'pricing',
    title: 'What a print costs, and why',
    summary: 'Where the money in a 3D print actually goes, with an estimator you can play with.',
    idea: 'Most of a print\'s cost is time on the machine, not plastic.',
    tool: 'Print price estimator',
    cta: { text: 'Have a 3D file? Get an exact price from its real volume.', label: 'Instant STL quote', href: '/custom/#stl' },
    minutes: 5,
  },
  {
    slug: 'pen-launcher-physics',
    title: 'Pen Launcher physics',
    summary: 'How a spring turns a pull-back into a pen flying across the room, and how far it goes.',
    idea: 'Spring energy becomes speed; speed and angle decide range.',
    tool: 'Launch lab',
    cta: SPOTLIGHT
      ? { text: 'Now try it for real.', label: `Get a ${SPOTLIGHT.name}`, href: `/shop/${SPOTLIGHT.slug}/` }
      : { text: 'Got an idea for a gadget?', label: 'Pitch it', href: '/custom/' },
    minutes: 6,
  },
  {
    slug: 'photos-for-figurines',
    title: 'Photos for a custom figurine',
    summary: 'The six shots that let me sculpt a person or pet properly, and the one mistake that ruins most photo sets.',
    idea: 'A sculpt can only be as good as the angles you show me.',
    tool: 'Photo checklist',
    cta: { text: 'Got your photos together?', label: 'Start a custom order', href: '/custom/' },
    minutes: 3,
  },
  {
    slug: 'design-for-printing',
    title: 'Designing parts that print well',
    summary: 'Four rules of thumb (overhangs, bridges, walls and gaps) that decide whether your own design prints cleanly.',
    idea: 'A printer can only put plastic on top of plastic.',
    tool: 'Printability check',
    cta: { text: 'Designed something? See it printed and priced.', label: 'Quote my 3D file', href: '/custom/#stl' },
    minutes: 5,
  },
  {
    slug: 'where-prints-live',
    title: 'Where your print can live',
    summary: 'Desk, windowsill, garden, car: which plastics survive where, and how to look after a print.',
    idea: 'Heat and sunlight, not time, are what age a print.',
    tool: 'Place picker',
    cta: { text: 'Need it tougher than PLA? Say where it will live.', label: 'Start a custom order', href: '/custom/' },
    minutes: 3,
  },
];
