// Text that goes into HTML written by scripts.

/** Makes text safe to put in HTML, attributes included. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Data for a script tag in the page: a "<" in it can't end the tag. */
export const json = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** A long name cut at a word, for messages and lists that have room for a line or two. */
export function short(name: string, max = 44): string {
  if (name.length <= max) return name;
  const cut = name.slice(0, max);
  const whole = cut.replace(/\s+\S*$/, ''); // back to the last whole word, unless that leaves almost nothing
  return `${(whole.length > max / 2 ? whole : cut).replace(/[\s,.:;(&–-]+$/, '')}…`;
}

/** Splits long text for a "read the rest" fold: at the end of a sentence if there is one nearby, else at a space. */
export function fold(text: string, max = 320): [first: string, rest: string] {
  if (text.length <= max * 1.25) return [text, '']; // not worth folding for a line or two
  const start = text.slice(0, max);
  const sentence = Math.max(...['. ', '! ', '? ', '\n'].map((e) => start.lastIndexOf(e))) + 1;
  const at = sentence > max / 2 ? sentence : start.lastIndexOf(' ') > max / 2 ? start.lastIndexOf(' ') : max;
  return [text.slice(0, at).trim(), text.slice(at).trim()];
}
