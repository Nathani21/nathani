// How far the first screen has squeezed into the header bar. Pure: main.ts reads the page
// and writes the result to CSS variables.

export type Squeeze = {
  /** 0 at the top of the page, 1 when only the bar is left */
  progress: number;
  /** Pixels of the hero that have scrolled out above the window */
  lift: number;
  /** Size of the character and the kanji, 1 at the top of the page */
  scale: number;
};

/**
 * y is the scroll position, full the hero's height, bar the height that stays on screen, and
 * strip the ticker at the bottom, which never shrinks. All in pixels.
 */
export function squeeze(y: number, full: number, bar: number, strip: number): Squeeze {
  const range = full - bar;
  const room = full - strip;
  // Nothing to squeeze: the window is too short, or the hero scrolls away normally
  if (range <= 0 || room <= 0) return { progress: 0, lift: 0, scale: 1 };
  // Browsers report scroll positions outside the page while it bounces
  const lift = Math.min(Math.max(y, 0), range);
  return { progress: lift / range, lift, scale: Math.max(full - lift - strip, 0) / room };
}
