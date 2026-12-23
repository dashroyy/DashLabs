// Tiny checks with no Three.js import, so pages can decide whether to load 3D at all.

export function webglOK(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * The 3D parts load after the page. When one can't be fetched (connection lost, or
 * the site was updated while this page was open), the still picture or drawing just
 * stays: `import('…').then(use, noLoad)`. Mistakes inside `use` still show up.
 */
export const noLoad = () => undefined;

/**
 * Adaptive quality for a render loop. Call `tick(ms)` on every animation frame
 * with the time since the previous one: that interval includes everything the
 * browser had to do (our JavaScript, drawing, compositing), so it shows the
 * real cost. On a device that can't keep up it steps down: first sharpness and
 * shadows, then half the frame rate, then it gives up so a still can be shown.
 *
 * Some browsers hold every page to 30 frames a second on purpose (an iPhone in
 * Low Power Mode, Chrome's Energy Saver). That is not slowness, and drawing less
 * would not make it faster. So before stepping down it stops drawing for ten
 * frames: if they come no quicker, that is the browser's own pace, and only
 * falling well behind that pace counts as slow.
 */
export function governor(renderer: { setPixelRatio(n: number): void; shadowMap: { enabled: boolean } }) {
  let n = 0, sum = 0, level = 0, flip = false, since = performance.now();
  let pace = 0; // the browser's own frame interval in ms, once measured
  let slowAvg = 0; // what made us measure it
  let probe: number[] | null = null; // frame intervals while not drawing
  const slower = (avg: number, limit: number) => avg > Math.max(limit, pace * 1.4);
  const judge = (avg: number): 'give-up' | void => {
    if (slower(avg, 24) && level === 0) {
      level = 1;
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
    } else if (slower(avg, 30) && level === 1) level = 2;
    else if (slower(avg, 45) && level === 2) return 'give-up';
  };
  return {
    /**
     * Returns 'give-up' when even the lightest setting is too slow for this
     * device (still over 45 ms a frame): the caller should stop and show a still.
     * Judged every 20 frames or every second, whichever comes first, so a very
     * slow device is caught quickly. Pauses (hidden tab, scrolled away) are ignored.
     */
    tick(ms: number): 'give-up' | void {
      if (ms > 1000) return; // a pause, not slowness
      if (probe) {
        probe.push(ms);
        if (probe.length < 10) return;
        // (the first two still contain our last drawing)
        pace = probe.slice(2).sort((a, b) => a - b)[4];
        probe = null;
        n = sum = 0;
        since = performance.now();
        return judge(slowAvg);
      }
      sum += ms;
      n++;
      if (n < 20 && performance.now() - since < 1000) return;
      const avg = sum / n;
      n = sum = 0;
      since = performance.now();
      // hopeless (under ~8 frames a second): stop straight away
      if (avg > 120) return 'give-up';
      if (avg > 24 && !pace) {
        slowAvg = avg;
        probe = [];
        return;
      }
      return judge(avg);
    },
    /** Use only after the visitor asked for the live version: never give up again. */
    stay() {
      level = Math.max(level, 2);
      probe = null;
      this.tick = () => undefined;
    },
    /** true on frames to skip: while measuring, and every other frame at level 2 */
    skip() {
      if (probe) return true;
      flip = !flip;
      return level === 2 && flip;
    },
  };
}

export const calm = () =>
  document.documentElement.classList.contains('motion-off') || matchMedia('(prefers-reduced-motion: reduce)').matches;
