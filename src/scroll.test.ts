import { describe, expect, it } from 'vitest';
import { squeeze } from './scroll';

const at = (y: number) => squeeze(y, 800, 200, 40);

describe('squeeze', () => {
  it('leaves the first screen alone at the top of the page', () => {
    expect(at(0)).toEqual({ progress: 0, lift: 0, scale: 1 });
  });

  it('shrinks the character to the room left above the ticker', () => {
    const { progress, lift, scale } = at(300);
    expect(progress).toBeCloseTo(0.5);
    expect(lift).toBe(300);
    expect(scale).toBeCloseTo(460 / 760);
  });

  it('stops at the bar, however far the page scrolls', () => {
    expect(at(600)).toEqual(at(9000));
    expect(at(9000).progress).toBe(1);
    expect(at(9000).scale).toBeCloseTo(160 / 760);
  });

  it('ignores the bounce above the top of the page', () => {
    expect(at(-80)).toEqual(at(0));
  });

  it('does nothing when the hero is no taller than the bar', () => {
    expect(squeeze(100, 200, 200, 40)).toEqual({ progress: 0, lift: 0, scale: 1 });
  });

  it('never gives a negative size', () => {
    expect(squeeze(9000, 800, 20, 40).scale).toBe(0);
  });
});
