import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';

test('screen-width steps are in em, so larger text gets the compact layout in time', () => {
  const files = globSync('src/**/*.{astro,css}');
  assert.ok(files.length > 40);
  for (const f of files)
    for (const [rule] of readFileSync(f, 'utf8').matchAll(/@media[^{]*\dpx[^{]*/g)) assert.fail(`${f}: "${rule.trim()}" → use em (pixels ÷ 16)`);
});
