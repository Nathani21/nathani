// Puts the character on the page: loads the model, runs the loop, listens to the visitor.
// What he does is decided in character.ts; how he looks is in sculpt.ts and renderer.ts.

import { blinkAmount, createCycle, GESTURES, initialState, skeleton, step, wander } from './character';
import type { GestureName, State } from './character';
import { createRenderer, VIEW } from './renderer';
import type { Renderer } from './renderer';
import type { Model } from './sculpt';

type Options = {
  /** The box he stands in; clicking it plays the next gesture */
  box: HTMLElement;
  canvas: HTMLCanvasElement;
  bubble: HTMLElement;
  still: boolean;
  /** Called every frame with the pointer (-1..1), for the background */
  onFrame?: (mx: number, my: number) => void;
};
export type Stage = { act: (name: GestureName) => void; setStill: (still: boolean) => void };

/** Waits before trying 3D again, in ms. After these, only when the visitor comes back to the tab. */
const RETRY_MS = [300, 2000, 8000];
/** Once 3D has run this long, in ms, a new loss gets all its tries again */
const STABLE_MS = 60_000;

/** Runs the sculpting in a worker so the page stays responsive */
function loadModel(detail: number): Promise<Model> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./sculpt.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Model>) => {
      resolve(e.data);
      worker.terminate();
    };
    worker.onerror = () => {
      reject(new Error('Could not build the character'));
      worker.terminate();
    };
    worker.postMessage(detail);
  });
}

export function mountCharacter({ box, canvas, bubble, still, onFrame }: Options): Stage {
  let S: State = initialState();
  let renderer: Renderer | null = null;
  let gesture: GestureName | null = null;
  let startedAt = 0;
  let visible = true;
  let [mx, my, movedAt] = [0, 0, -Infinity];
  let blinkAt = Infinity;
  let startTimer = 0;

  // ---- 3D, or the flat drawing when the browser can't do 3D right now ----
  let view = canvas;
  let model: Model | null = null;
  let retries = 0;
  let retryTimer = 0;
  let upSince = 0;
  /** A canvas whose 3D context was lost or refused can't be trusted again, so swap in a fresh one */
  function freshCanvas(): void {
    renderer = null;
    const fresh = view.cloneNode() as HTMLCanvasElement;
    view.replaceWith(fresh);
    view = fresh;
    view.addEventListener('webglcontextlost', lost);
  }
  /** Browsers drop 3D contexts after sleep or a graphics reset. That's usually over in a moment. */
  function lost(): void {
    box.classList.add('flat');
    if (performance.now() - upSince > STABLE_MS) retries = 0;
    freshCanvas();
    retry();
  }
  function retry(): void {
    clearTimeout(retryTimer);
    if (retries < RETRY_MS.length) retryTimer = window.setTimeout(start, RETRY_MS[retries++]);
  }
  function start(): void {
    if (renderer || !model) return;
    try {
      renderer = createRenderer(view, model);
    } catch {
      renderer = null;
    }
    box.classList.toggle('flat', !renderer);
    box.classList.add('ready');
    drawn = '';
    if (renderer) {
      upSince = performance.now();
      return;
    }
    freshCanvas();
    retry();
  }
  canvas.addEventListener('webglcontextlost', lost);
  // Coming back to the tab is the best moment to try again
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    retries = 0;
    start();
  });
  const phone = matchMedia('(max-width: 700px)').matches;
  loadModel(phone ? 0.6 : 0.8)
    .then((built) => {
      model = built;
      start();
      if (!still) startTimer = window.setTimeout(() => act('wave'), 700);
    })
    .catch(() => box.classList.add('flat', 'ready'));

  // ---- Gestures ----
  let endTimer = 0;
  function rest(): void {
    gesture = null;
    bubble.classList.remove('on');
  }
  function act(name: GestureName): void {
    clearTimeout(startTimer);
    clearTimeout(endTimer);
    gesture = name;
    startedAt = performance.now();
    bubble.textContent = GESTURES[name].say;
    bubble.classList.add('on');
    // With reduced motion the pose holds until the visitor asks for another one
    if (still) return;
    endTimer = window.setTimeout(rest, GESTURES[name].ms);
    schedule(GESTURES[name].ms + 4200);
  }

  const next = createCycle();
  let loopTimer = 0;
  function schedule(ms: number): void {
    clearTimeout(loopTimer);
    if (still) return;
    loopTimer = window.setTimeout(() => {
      if (visible && !document.hidden) act(next());
      else schedule(3000);
    }, ms);
  }
  schedule(9000);

  // ---- Blinking, sometimes twice ----
  let blinkTimer = 0;
  function blink(): void {
    blinkAt = performance.now();
    blinkTimer = window.setTimeout(blink, Math.random() < 0.18 ? 260 : 1900 + Math.random() * 3200);
  }
  if (!still) blink();

  // ---- Visitor ----
  addEventListener(
    'pointermove',
    (e) => {
      // Look from the face to the pointer, not from the middle of the window
      const r = box.getBoundingClientRect();
      mx = Math.min(Math.max((e.clientX - (r.left + r.width / 2)) / (innerWidth / 2), -1), 1);
      my = Math.min(Math.max((e.clientY - (r.top + r.height * 0.35)) / (innerHeight / 2), -1), 1);
      movedAt = performance.now();
    },
    { passive: true },
  );
  const poke = (): void => act(next());
  box.addEventListener('click', poke);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      poke();
    }
  });


  // ---- Loop ----
  let last = performance.now();
  let quality = 1;
  let slow = 0;
  let drawn = '';
  function frame(now: number): void {
    requestAnimationFrame(frame);
    // His size on screen, which shrinks with the header. There, half the frames are plenty.
    const at = view.getBoundingClientRect();
    visible = at.bottom > 0 && at.top < innerHeight;
    const shown = at.width;
    const small = shown < view.clientWidth * 0.5;
    const elapsed = now - last;
    if (small && elapsed < 28) return;
    last = now;
    if (!renderer || !visible) return;

    // Round up to steps of 64, so scrolling doesn't resize the canvas on every frame
    const pixels = Math.max(Math.ceil((shown * Math.min(devicePixelRatio, 2) * quality) / 64) * 64, 64);
    const height = Math.round((pixels * VIEW.height) / VIEW.width);
    // With reduced motion there is nothing to redraw until the pose or the size changes
    const key = still ? `${gesture} ${pixels}` : '';
    if (still && key === drawn) return;
    drawn = key;

    // On a slow device, draw fewer pixels instead of fewer frames
    slow = !small && elapsed > 26 && elapsed < 200 ? slow + 1 : Math.max(slow - 0.5, 0);
    if (slow > 24 && quality > 0.5) {
      quality -= 0.15;
      slow = 0;
    }

    const [px, py] = now - movedAt < 5000 ? [mx, my] : wander(now / 1000);
    const since = now - startedAt;
    S = step(S, { gesture, since, mx: px, my: py, still }, Math.min(elapsed / 1000, 0.05));
    const wave = gesture ? GESTURES[gesture].wave : undefined;
    renderer.resize(pixels, height);
    renderer.draw(
      skeleton(S, {
        t: now / 1000,
        blink: still ? 0 : blinkAmount(now - blinkAt),
        waving: wave && since > wave.from ? wave.arm : null,
        still,
      }),
    );
    if (!still) onFrame?.(mx, my);
  }
  requestAnimationFrame(frame);

  return {
    act,
    setStill(value) {
      still = value;
      drawn = '';
      for (const timer of [startTimer, endTimer, blinkTimer, loopTimer]) clearTimeout(timer);
      rest();
      if (!still) {
        blink();
        schedule(6000);
      }
    },
  };
}
