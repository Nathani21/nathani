// Lips and mouth opening, rebuilt every frame from four numbers so the mouth can change shape
// smoothly. Pure: writes vertices in the model's layout and slides them over the face surface.

import { BONE, MAT, MOUTH_Y, STRIDE } from './sculpt';
import type { Face } from './sculpt';

const AROUND = 44;
const TUBE = 10;
const COLS = 26;
const ROWS = 9;
export const MOUTH_VERTICES = AROUND * TUBE + COLS * ROWS;

export type MouthShape = { wide: number; open: number; smile: number; smirk: number };

/** Face depth at (x, y), blended between the four nearest samples */
export function depthAt(f: Face, x: number, y: number): number {
  const u = Math.min(Math.max((x - f.x0) / f.step, 0), f.nx - 1.001);
  const v = Math.min(Math.max((y - f.y0) / f.step, 0), f.ny - 1.001);
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b] = [u - i, v - j];
  const at = (p: number, q: number): number => f.z[q * f.nx + p];
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

export function mouthIndices(base: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < AROUND; i++)
    for (let j = 0; j < TUBE; j++) {
      const a = i * TUBE + j;
      const b = ((i + 1) % AROUND) * TUBE + j;
      const c = ((i + 1) % AROUND) * TUBE + ((j + 1) % TUBE);
      const d = i * TUBE + ((j + 1) % TUBE);
      out.push(base + a, base + b, base + c, base + a, base + c, base + d);
    }
  const inner = base + AROUND * TUBE;
  for (let i = 0; i < COLS - 1; i++)
    for (let j = 0; j < ROWS - 1; j++) {
      const a = inner + i * ROWS + j;
      out.push(a, a + ROWS, a + ROWS + 1, a, a + ROWS + 1, a + 1);
    }
  return out;
}

/** Height of the line where the lips meet, and of each lip's centre, at s = -1..1 across the mouth */
export function lipLine(m: MouthShape, s: number): { mid: number; top: number; bottom: number; upper: number; lower: number } {
  const e = Math.sqrt(Math.max(1 - s * s, 0));
  const mid = MOUTH_Y + m.smile * (s * s * 1.6 - 0.6) + m.smirk * s * 0.34;
  const stretch = Math.min(0.27 / Math.max(m.wide, 0.1), 1.25);
  const thin = 1 - Math.min(m.open * 1.6, 0.35);
  // Fuller lower lip, a soft dip in the middle of the upper one
  const upper = (0.018 + 0.036 * e * (1 - 0.14 * Math.exp(-((s / 0.16) ** 2)))) * stretch * thin;
  const lower = (0.018 + 0.048 * e) * stretch * thin;
  const gap = m.open * Math.pow(e, 0.75);
  return { mid, top: mid + gap * 0.35 + upper * 0.82, bottom: mid - gap * 0.65 - lower * 0.82, upper, lower };
}

/** Fill `out` (MOUTH_VERTICES × STRIDE numbers) with the lips and the inside of the mouth */
export function writeMouth(out: Float32Array, m: MouthShape, face: Face): void {
  let o = 0;
  const put = (x: number, y: number, z: number, n: number[], mat: number, ao: number): void => {
    out.set([x, y, z, n[0], n[1], n[2], mat, ao, BONE.head, BONE.head, 0], o);
    o += STRIDE;
  };
  for (let i = 0; i < AROUND; i++) {
    const a = (i / AROUND) * Math.PI * 2;
    const s = Math.cos(a);
    const up = Math.sin(a) >= 0;
    const line = lipLine(m, s);
    // At the corners both lips meet on the middle line
    const cx = s * m.wide;
    const cy = up ? line.top : line.bottom;
    const r = up ? line.upper : line.lower;
    const cz = depthAt(face, cx, cy) + 0.012;
    // Point away from the opening
    const [ox, oy] = [s * Math.abs(s) ** 5, up ? 1 - Math.abs(s) ** 5 : -(1 - Math.abs(s) ** 5)];
    const l = Math.hypot(ox, oy) || 1;
    for (let j = 0; j < TUBE; j++) {
      const b = (j / TUBE) * Math.PI * 2;
      const [c, d] = [Math.cos(b), Math.sin(b)];
      const n = [(ox / l) * c, (oy / l) * c, d];
      const inward = c < -0.3 && d > 0 ? 0.55 : 1;
      put(cx + n[0] * r * 1.12, cy + n[1] * r * 1.12, cz + d * r * 0.95, n, MAT.lips, inward);
    }
  }
  for (let i = 0; i < COLS; i++) {
    const s = (i / (COLS - 1)) * 2 - 1;
    const line = lipLine(m, s);
    for (let j = 0; j < ROWS; j++) {
      const v = j / (ROWS - 1);
      const x = s * m.wide * 0.99;
      const y = line.bottom + (line.top - line.bottom) * v;
      // The normal carries what the shader paints with: distance from each lip and across the mouth
      put(x, y, depthAt(face, x, y) + 0.008, [s, line.top - line.upper * 0.8 - y, y - line.bottom - line.lower * 0.8], MAT.mouth, 1);
    }
  }
}
