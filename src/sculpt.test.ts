import { describe, expect, it } from 'vitest';
import { depthAt, lipLine, MOUTH_VERTICES, mouthIndices, writeMouth } from './mouth';
import { BONE_COUNT, collarLine, curls, face, faceMap, FINGERS, hair, handWeight, jacket, MAT, neck, ribbing, sculpt, skull, smin, STRIDE, surfaceNets } from './sculpt';
import type { Sdf } from './sculpt';

const ball: Sdf = (x, y, z) => Math.hypot(x, y, z) - 1;

describe('smin', () => {
  it('melts shapes together without ever cutting into them', () => {
    expect(smin(0.1, 0.1, 0.2)).toBeLessThan(0.1);
    expect(smin(0.1, 5, 0.2)).toBeCloseTo(0.1);
  });
});

describe('surfaceNets', () => {
  const mesh = surfaceNets(ball, [-1.3, -1.3, -1.3], [1.3, 1.3, 1.3], 0.13);

  it('puts every vertex close to the surface', () => {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const [x, y, z] = mesh.positions.slice(i, i + 3);
      expect(Math.abs(ball(x, y, z))).toBeLessThan(0.03);
    }
  });

  it('is watertight: every edge belongs to exactly two triangles', () => {
    const edges = new Map<string, number>();
    for (let i = 0; i < mesh.indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const [a, b] = [mesh.indices[i + j], mesh.indices[i + ((j + 1) % 3)]];
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });

  it('makes nothing from empty space', () => {
    expect(surfaceNets(() => 1, [0, 0, 0], [1, 1, 1], 0.25).indices).toHaveLength(0);
  });
});

describe('the head', () => {
  it('has a nose in front of the face and hair on top but not on the forehead', () => {
    expect(skull(0, -0.22, 1.12)).toBeLessThan(0);
    expect(face(0, -0.22, 1.12)).toBeGreaterThan(0);
    expect(hair(0, 1.3, -0.05)).toBeLessThan(0);
    expect(hair(0, 0.55, 0.86)).toBeGreaterThan(0);
  });

  it('covers the hair in curls, with gaps between them', () => {
    const samples = Array.from({ length: 400 }, (_, i) => curls(Math.sin(i) * 0.9, 0.9 + Math.cos(i * 1.7) * 0.3, Math.cos(i) * 0.9));
    expect(samples.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(0.5);
  });
});

describe('the clothes', () => {
  /** How far out something reaches at a point, looking from the front */
  const frontOf = (sdf: Sdf, x: number, y: number): number => {
    for (let z = 1; z > 0; z -= 0.005) if (sdf(x, y, z) < 0) return z;
    return 0;
  };

  it('covers the skin all the way down the closed front', () => {
    for (const x of [-0.1, 0, 0.1])
      for (const y of [-1.7, -1.8, -1.9, -2, -2.1, -2.3, -2.6]) {
        const cloth = Math.max(frontOf(ribbing, x, y), frontOf(jacket, x, y));
        expect(cloth).toBeGreaterThan(frontOf(neck, x, y));
      }
  });

  it('wraps the ribbing around the whole neck without a gap', () => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const [x, z] = [Math.sin(a) * 0.49, Math.cos(a) * 0.49 - 0.14];
      let found = false;
      for (let y = -1.2; y > -2.3; y -= 0.02) found ||= ribbing(x, y, z) < 0;
      expect(found).toBe(true);
    }
  });

  it('keeps the collar a narrow band, not a bib', () => {
    const z = 0.33;
    expect(ribbing(0, collarLine(z), z)).toBeLessThan(0);
    for (const away of [-0.25, 0.25]) expect(ribbing(0, collarLine(z) + away, z)).toBeGreaterThan(0);
  });

  it('leaves the throat bare above the ribbing', () => {
    expect(frontOf(neck, 0, -1.3)).toBeGreaterThan(0);
    expect(frontOf(ribbing, 0, -1.3)).toBe(0);
  });
});

describe('handWeight', () => {
  it('moves the palm with the hand and each fingertip with its own bone', () => {
    expect(handWeight(0, -0.1, 0)[2]).toBeCloseTo(0, 1);
    const [, tip, weight] = handWeight(...FINGERS[1].tip);
    expect(tip).toBe(3 + 1 * 2 + 1);
    expect(weight).toBeCloseTo(1);
  });
});

describe('sculpt', () => {
  const model = sculpt(0.35);
  const count = model.vertices.length / STRIDE;

  it('gives finite vertices with unit normals, known materials and real bones', () => {
    const top = Math.max(...Object.values(MAT));
    for (let i = 0; i < model.vertices.length; i += STRIDE) {
      const v = model.vertices.subarray(i, i + STRIDE);
      expect(v.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(v[3], v[4], v[5])).toBeCloseTo(1, 2);
      expect(v[6]).toBeLessThanOrEqual(top);
      expect(Math.max(v[8], v[9])).toBeLessThan(BONE_COUNT);
    }
  });

  it('only indexes vertices that exist', () => {
    expect(model.indices.every((i) => i < count)).toBe(true);
  });

  it('marks the hair triangles, so only they get strands', () => {
    const { start, count: n } = model.hair;
    expect(n).toBeGreaterThan(0);
    for (let i = start; i < start + n; i++) expect(model.vertices[model.indices[i] * STRIDE + 6]).toBe(MAT.hair);
  });

  it('keeps the strands shorter at the hairline than on top', () => {
    const { start, count: n } = model.hair;
    const longest = (keep: (y: number) => boolean): number => {
      let most = 0;
      for (let i = start; i < start + n; i++) {
        const v = model.indices[i] * STRIDE;
        const [y, z, strand] = [model.vertices[v + 1], model.vertices[v + 2], model.vertices[v + 10]];
        if (z > 0.6 && keep(y)) most = Math.max(most, strand);
      }
      return most;
    };
    expect(longest((y) => y > 1.1)).toBeGreaterThan(0.95);
    const atHairline = longest((y) => y < 0.9);
    // 0 would mean no vertices matched: even the shortest strands are longer than that
    expect(atHairline).toBeGreaterThan(0);
    expect(atHairline).toBeLessThan(0.7);
  });
});

describe('the mouth', () => {
  const map = faceMap();
  const closed = { wide: 0.27, open: 0, smile: 0, smirk: 0 };

  it('sits on the face', () => {
    expect(Math.abs(face(0.1, -0.6, depthAt(map, 0.1, -0.6)))).toBeLessThan(0.02);
  });

  it('opens, and lifts its corners to smile', () => {
    const gap = (open: number): number => lipLine({ ...closed, open }, 0).top - lipLine({ ...closed, open }, 0).bottom;
    expect(gap(0.15)).toBeGreaterThan(gap(0) + 0.1);
    const smile = { ...closed, smile: 0.1 };
    expect(lipLine(smile, 1).mid).toBeGreaterThan(lipLine(smile, 0).mid);
  });

  it('fills exactly the vertices the renderer sets aside', () => {
    const out = new Float32Array(MOUTH_VERTICES * STRIDE).fill(NaN);
    writeMouth(out, { ...closed, open: 0.1 }, map);
    expect(out.every(Number.isFinite)).toBe(true);
    expect(Math.max(...mouthIndices(0))).toBe(MOUTH_VERTICES - 1);
  });
});
