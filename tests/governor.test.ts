import { test } from 'node:test';
import assert from 'node:assert/strict';
import { governor } from '../src/lib/three/support.ts';

/**
 * Play a device: `pace` is how often the browser offers a frame (16.7 ms, or 33.3 when it
 * saves power), `cost` how long one drawing takes at full and at reduced quality.
 */
function play(pace: number, cost: [number, number], frames = 600) {
  const seen = { ratio: 2, shadows: true, drawn: 0, gaveUpAt: 0 };
  const renderer = {
    setPixelRatio: (n: number) => void (seen.ratio = n),
    shadowMap: {
      get enabled() {
        return seen.shadows;
      },
      set enabled(v: boolean) {
        seen.shadows = v;
      },
    },
  };
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const gov = governor(renderer);
    let gap = pace;
    for (let i = 1; i <= frames; i++) {
      clock += gap;
      if (gov.tick(gap) === 'give-up') {
        seen.gaveUpAt = Math.round(clock - 1000);
        break;
      }
      const draw = !gov.skip();
      if (draw && i > frames / 2) seen.drawn++;
      const work = draw ? cost[seen.shadows ? 0 : 1] : 1;
      gap = Math.max(1, Math.ceil(work / pace)) * pace; // a late frame waits for the next slot
    }
    return { ...seen, share: seen.drawn / (frames / 2) };
  } finally {
    performance.now = real;
  }
}

test('3D: a fast device keeps full quality', () => {
  const r = play(16.7, [6, 3]);
  assert.deepEqual([r.ratio, r.shadows, r.gaveUpAt, r.share], [2, true, 0, 1]);
});

test('3D: 30 frames a second on purpose (iPhone Low Power Mode, Energy Saver) is not slowness', () => {
  const r = play(33.3, [9, 5]);
  assert.deepEqual([r.ratio, r.shadows, r.gaveUpAt, r.share], [2, true, 0, 1]);
});

test('3D: a slower device drops sharpness and shadows, and that is enough', () => {
  const r = play(16.7, [30, 12]);
  assert.deepEqual([r.ratio, r.shadows, r.gaveUpAt, r.share], [1, false, 0, 1]);
});

test('3D: slower still draws every other frame', () => {
  const r = play(16.7, [60, 40]);
  assert.deepEqual([r.ratio, r.gaveUpAt], [1, 0]);
  assert.ok(Math.abs(r.share - 0.5) < 0.05, `drew ${r.share} of the frames`);
});

test('3D: a device that cannot keep up gets the still within a few seconds, also in power saving', () => {
  for (const pace of [16.7, 33.3]) {
    const r = play(pace, [260, 190]);
    assert.ok(r.gaveUpAt > 0 && r.gaveUpAt < 6000, `gave up after ${r.gaveUpAt} ms`);
  }
  const hopeless = play(16.7, [500, 400]);
  assert.ok(hopeless.gaveUpAt < 1600, `hopeless: ${hopeless.gaveUpAt} ms`);
});
