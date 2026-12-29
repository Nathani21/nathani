// The 3D model, sculpted in code. Each part is a signed distance function (negative inside,
// positive outside) turned into a triangle mesh with surface nets. Pure: no DOM, no WebGL.
//
// Units: the head is about 2 wide and centred on the origin. +y is up, +z faces the viewer.
// "R" is the character's right side (negative x, the left of the screen).

export type Sdf = (x: number, y: number, z: number) => number;
type P3 = [number, number, number];

export const MAT = {
  skin: 0, eye: 1, hair: 2, brow: 3, frame: 5, metal: 6, lips: 7, mouth: 8, lid: 10, lens: 11, sleeve: 12, jacket: 14, rib: 15,
} as const;

/** Bone numbers. Each arm uses 13 in a row: upper, fore, hand, then two per finger (thumb first). */
export const BONE = { torso: 0, head: 1, browR: 2, browL: 3, lidUpR: 4, lidUpL: 5, lidLowR: 6, lidLowL: 7, armR: 8, armL: 21 } as const;
export const BONE_COUNT = 34;

export const EYE = { x: 0.355, y: 0.05, z: 0.7, r: 0.25 } as const;
export const ARM = { upper: 0.86, fore: 0.82, shoulder: [0.98, -1.93, -0.1] as P3 } as const;
export const MOUTH_Y = -0.64;

/** Fingers in the hand's own space: wrist at the origin, fingers toward -y, palm toward +z. Thumb first. */
export const FINGERS: { base: P3; mid: P3; tip: P3; r: number }[] = [
  { base: [-0.15, -0.13, 0.05], mid: [-0.29, -0.25, 0.08], tip: [-0.36, -0.39, 0.09], r: 0.093 },
  { base: [-0.155, -0.37, 0], mid: [-0.214, -0.53, 0], tip: [-0.252, -0.65, 0], r: 0.086 },
  { base: [-0.05, -0.41, 0], mid: [-0.066, -0.59, 0], tip: [-0.077, -0.725, 0], r: 0.088 },
  { base: [0.062, -0.4, 0], mid: [0.088, -0.565, 0], tip: [0.108, -0.69, 0], r: 0.085 },
  { base: [0.16, -0.35, 0], mid: [0.226, -0.465, 0], tip: [0.276, -0.56, 0], r: 0.076 },
];

// ---- Distance functions ----
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Union that melts two shapes together over a distance k, like pressing clay */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

// These three run millions of times. Math.sqrt is several times faster than Math.hypot here.
function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const [ax, ay, az] = [x / rx, y / ry, z / rz];
  const [bx, by, bz] = [ax / rx, ay / ry, az / rz];
  const a = Math.sqrt(ax * ax + ay * ay + az * az);
  const b = Math.sqrt(bx * bx + by * by + bz * bz);
  return b < 1e-6 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b;
}
function capsule(x: number, y: number, z: number, a: P3, b: P3, ra: number, rb = ra): number {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  const [px, py, pz] = [x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t];
  return Math.sqrt(px * px + py * py + pz * pz) - (ra + (rb - ra) * t);
}
function roundBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number {
  const [qx, qy, qz] = [Math.abs(x) - hx + r, Math.abs(y) - hy + r, Math.abs(z) - hz + r];
  const [ox, oy, oz] = [Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)];
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

// ---- Head ----
/** Skull, cheeks and jaw without the nose; the mouth sits on this surface */
export const face: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = smin(ellipsoid(x, y - 0.27, z + 0.05, 0.95, 1.02, 0.97), ellipsoid(x, y + 0.46, z - 0.06, 0.745, 0.7, 0.74), 0.5);
  // Chin
  d = smin(d, ellipsoid(x, y + 0.93, z - 0.34, 0.3, 0.2, 0.26), 0.34);
  d = smin(d, ellipsoid(ax - 0.45, y + 0.3, z - 0.5, 0.33, 0.3, 0.34), 0.25);
  return smax(d, -(Math.hypot(ax - EYE.x, (y - EYE.y) * 1.15, z - 0.95) - 0.24), 0.16);
};
export const skull: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  let nose = capsule(x, y, z, [0, 0.06, 0.86], [0, -0.23, 1.0], 0.07, 0.115);
  nose = smin(nose, ellipsoid(x, y + 0.255, z - 1.03, 0.145, 0.12, 0.13), 0.07);
  nose = smin(nose, ellipsoid(ax - 0.15, y + 0.285, z - 0.96, 0.1, 0.08, 0.1), 0.06);
  nose = smax(nose, -ellipsoid(ax - 0.085, y + 0.375, z - 1.02, 0.052, 0.035, 0.05), 0.03);
  return smin(face(x, y, z), nose, 0.09);
};
export const ears: Sdf = (x, y, z) => {
  // Turn each ear a little toward the viewer
  const px = Math.abs(x) - 0.975;
  const [qx, qz] = [px * 0.82 + (z + 0.02) * 0.57, (z + 0.02) * 0.82 - px * 0.57];
  let ear = ellipsoid(qx, y - 0.02 + qx * 0.1, qz, 0.165, 0.22, 0.085);
  ear = smin(ear, ellipsoid(qx + 0.03, y + 0.17, qz, 0.085, 0.09, 0.07), 0.08);
  // The hollow, with the little ridge that runs through it
  ear = smax(ear, -ellipsoid(qx - 0.03, y - 0.04, qz - 0.09, 0.098, 0.145, 0.07), 0.04);
  return smin(ear, capsule(qx, y, qz, [0.0, 0.1, 0.035], [0.035, -0.06, 0.03], 0.018), 0.04);
};

const HAIRLINE: [number, number][] = [[0, 0.86], [0.5, 0.88], [0.82, 0.8], [0.98, 0.56], [1.12, 0.2], [1.38, 0.02], [1.75, -0.12], [2.2, -0.5], [Math.PI, -0.6]];
/** Hairline height by the angle around the head: 0 is the front, π is the back */
export function hairline(angle: number): number {
  for (let i = 1; i < HAIRLINE.length; i++) {
    const [a0, h0] = HAIRLINE[i - 1];
    const [a1, h1] = HAIRLINE[i];
    if (angle <= a1) return h0 + (h1 - h0) * smoothstep(a0, a1, angle);
  }
  return HAIRLINE[HAIRLINE.length - 1][1];
}
/** Distance above the hairline: 0 at the edge */
const aboveLine = (x: number, y: number, z: number): number => y - hairline(Math.atan2(Math.abs(x), z + 0.02));
/** The haircut without its curls: faded at the sides, fuller on top */
const haircut: Sdf = (x, y, z) => ellipsoid(x, y - 0.27, z + 0.05, 0.95, 1.02, 0.97)
  - 0.03 - 0.1 * smoothstep(0.7, 1.25, y) + 0.03 * smoothstep(0.16, 0, aboveLine(x, y, z));
const CURL = 0.15;
/** Tight round curls packed side by side: 1 in the middle of one, 0 in the gaps between them */
export function curls(x: number, y: number, z: number): number {
  const [px, py, pz] = [x / CURL, y / CURL, z / CURL];
  const [ix, iy, iz] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
  let near = 9;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const s = Math.sin((ix + i) * 127.1 + (iy + j) * 311.7 + (iz + k) * 74.7) * 43758.5453;
        const r = s - Math.floor(s);
        const [ox, oy, oz] = [i + 0.2 + 0.6 * r, j + 0.2 + 0.6 * ((r * 57) % 1), k + 0.2 + 0.6 * ((r * 113) % 1)];
        near = Math.min(near, (ix + ox - px) ** 2 + (iy + oy - py) ** 2 + (iz + oz - pz) ** 2);
      }
  return Math.max(1 - near / 0.72, 0);
}
export const hair: Sdf = (x, y, z) => {
  const cap = haircut(x, y, z);
  const above = aboveLine(x, y, z);
  // Curls only matter near the surface, and they are the slow part
  const bumps = Math.abs(cap) < 0.12 && above > -0.1 ? 0.095 * (Math.sqrt(curls(x, y, z)) - 0.5) * smoothstep(-0.05, 0.3, above) : 0;
  return smax(cap - bumps, -above * 0.8, 0.05);
};

/** Wraps flat glasses around the face */
const lensZ = (x: number): number => 1.05 - 0.2 * x * x;
export const LENS = { x: 0.375, y: 0.05, hx: 0.305, hy: 0.21, r: 0.105 } as const;
const lens2d = (ax: number, y: number): number => {
  const [qx, qy] = [Math.abs(ax - LENS.x) - LENS.hx + LENS.r, Math.abs(y - LENS.y - 0.012 * (ax - LENS.x)) - LENS.hy + LENS.r];
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - LENS.r;
};
export const frames: Sdf = (x, y, z) => {
  const ax = Math.abs(x);
  const ring = Math.abs(lens2d(ax, y) - 0.012) - 0.013 - 0.02 * smoothstep(0.02, 0.24, y - LENS.y);
  const dz = Math.abs(z - lensZ(x)) - 0.032;
  const rim = Math.hypot(Math.max(ring, 0), Math.max(dz, 0)) + Math.min(Math.max(ring, dz), 0) - 0.012;
  const bridge = capsule(ax, y, z, [0, 0.125, 1.06], [0.085, 0.1, 1.045], 0.03);
  const temple = capsule(ax, y, z, [0.69, 0.17, 0.95], [1.0, 0.13, 0.02], 0.036, 0.028);
  return Math.min(smin(rim, bridge, 0.03), temple);
};
/** Small silver pins on the front corners */
const hinges: Sdf = (x, y, z) => roundBox(Math.abs(x) - 0.68, y - 0.195, z - 1.0, 0.034, 0.014, 0.022, 0.012);

const brow = (side: number): Sdf => (x, y, z) => {
  const ax = x * side;
  const t = clamp((ax - 0.15) / 0.42, 0, 1);
  const cy = 0.4 + 0.045 * Math.sin(0.5 + t * 2.1);
  const cz = 0.985 - 0.22 * t * t;
  return Math.hypot(ax - (0.15 + 0.42 * t), y - cy, (z - cz) * 0.9) - (0.026 + 0.024 * Math.sqrt(Math.sin(Math.PI * (0.12 + 0.8 * t))));
};
const eyeball: Sdf = (x, y, z) => Math.hypot(Math.abs(x) - EYE.x, y - EYE.y, z - EYE.z) - EYE.r;
/** Half a shell around the eyeball: up = 1 for the upper lid, -1 for the lower one */
const lid = (side: number, up: number): Sdf => (x, y, z) => {
  const d = Math.hypot(x - EYE.x * side, y - EYE.y, z - EYE.z);
  return smax(Math.abs(d - EYE.r - 0.016) - 0.014, -(y - EYE.y) * up, 0.012);
};

// ---- Body ----
export const neck: Sdf = (x, y, z) =>
  smin(capsule(x, y, z, [0, -0.85, -0.12], [0, -1.62, -0.16], 0.35, 0.37), ellipsoid(x, y + 1.9, z + 0.3, 0.45, 0.42, 0.36), 0.2);
const torsoSolid: Sdf = (x, y, z) => {
  let d = roundBox(x, y + 2.95, z + 0.12, 0.98, 1.15, 0.58, 0.45);
  d = smin(d, capsule(Math.abs(x), y, z, [0, -1.72, -0.16], [0.86, -1.98, -0.14], 0.3, 0.37), 0.28);
  return d;
};

// ---- Varsity jacket, snapped shut ----
/** Distance from the middle of the neck */
const fromNeck = (x: number, z: number): number => Math.hypot(x, z + 0.14);
export const jacket: Sdf = (x, y, z) => {
  const folds = 0.016 * Math.sin(y * 6 + Math.abs(x) * 4) * smoothstep(0.5, 0.95, Math.abs(x));
  // The cloth climbs a little toward the collar instead of dropping away under the chin
  const body = smin(torsoSolid(x, y, z) - 0.075 - folds, capsule(x, y, z, [0, -2.2, -0.12], [0, -1.84, -0.15], 0.66, 0.45), 0.2);
  return smax(body, -Math.max(fromNeck(x, z) - 0.42, -2.2 - y), 0.05);
};
/** Height of the middle of the collar */
export const collarLine = (z: number): number => -1.54 - 0.3 * (z + 0.14);
/** Ribbed band standing up around the whole neck */
export const ribbing: Sdf = (x, y, z) => {
  // Lower at the throat than at the back, and leaning in toward the neck
  const up = y - collarLine(z);
  const [a, u] = [Math.abs(fromNeck(x, z) - 0.475 + up * 0.2) - 0.025, Math.abs(up) - 0.12];
  return Math.hypot(Math.max(a, 0), Math.max(u, 0)) + Math.min(Math.max(a, u), 0) - 0.035;
};

// ---- Arm, hanging straight down from the shoulder ----
const CUFF_TOP = -(ARM.upper + ARM.fore) + 0.2;
export const sleeve: Sdf = (x, y, z) => {
  const elbow = -ARM.upper;
  const r0 = 0.405 - 0.07 * smoothstep(0, elbow, y) - 0.03 * smoothstep(elbow, CUFF_TOP, y);
  const folds = 0.014 * Math.sin(y * 24 + x * 6) * Math.exp(-(((y - elbow) / 0.26) ** 2)) + 0.012 * Math.sin(y * 19 + z * 7) * smoothstep(CUFF_TOP + 0.3, CUFF_TOP, y);
  const r = Math.hypot(x, z);
  let d = y > 0 ? Math.hypot(r, y) - r0 : Math.max(r - r0 - folds, CUFF_TOP - y);
  // Cuff: a wider band with a hollow end
  const cuff = Math.hypot(Math.max(Math.abs(r - 0.235) - 0.04, 0), Math.max(Math.abs(y - CUFF_TOP + 0.08) - 0.1, 0)) - 0.02;
  d = smin(d, cuff, 0.025);
  return d;
};
export const hand: Sdf = (x, y, z) => {
  let d = roundBox(x, y + 0.26, z, 0.215, 0.2, 0.105, 0.1);
  d = smin(d, capsule(x, y, z, [0, 0.1, 0], [0, -0.14, 0], 0.13), 0.12);
  d = smin(d, ellipsoid(x + 0.12, y + 0.18, z - 0.065, 0.11, 0.14, 0.085), 0.07);
  let f = 9;
  for (const g of FINGERS) f = Math.min(f, capsule(x, y, z, g.base, g.mid, g.r), capsule(x, y, z, g.mid, g.tip, g.r, g.r * 0.9));
  return smin(d, f, 0.045);
};

// ---- Surface nets: one vertex per cell the surface crosses, joined into quads ----
export type Mesh = { positions: number[]; indices: number[] };
export function surfaceNets(sdf: Sdf, min: P3, max: P3, cell: number): Mesh {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const grid = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let h = 0; h < nx; h++) grid[i++] = sdf(min[0] + h * cell, min[1] + j * cell, min[2] + k * cell);

  const at = (x: number, y: number, z: number): number => x + nx * (y + ny * z);
  const vertexOf = new Int32Array(grid.length).fill(-1);
  const positions: number[] = [];
  const indices: number[] = [];
  const corner = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = grid[at(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))];
          if (corner[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        const sum = [0, 0, 0];
        let count = 0;
        for (let a = 0; a < 8; a++)
          for (let axis = 0; axis < 3; axis++) {
            const b = a | (1 << axis);
            if (b === a || corner[a] < 0 === corner[b] < 0) continue;
            const t = corner[a] / (corner[a] - corner[b]);
            for (let i = 0; i < 3; i++) sum[i] += ((a >> i) & 1) + (i === axis ? t : 0);
            count++;
          }
        vertexOf[at(x, y, z)] = positions.length / 3;
        positions.push(min[0] + (x + sum[0] / count) * cell, min[1] + (y + sum[1] / count) * cell, min[2] + (z + sum[2] / count) * cell);
      }

  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const inside = grid[at(x, y, z)] < 0;
        const v = (dx: number, dy: number, dz: number): number => vertexOf[at(x - dx, y - dy, z - dz)];
        if (inside !== grid[at(x + 1, y, z)] < 0) quad(v(0, 1, 1), v(0, 0, 1), v(0, 0, 0), v(0, 1, 0), !inside);
        if (inside !== grid[at(x, y + 1, z)] < 0) quad(v(1, 0, 1), v(1, 0, 0), v(0, 0, 0), v(0, 0, 1), !inside);
        if (inside !== grid[at(x, y, z + 1)] < 0) quad(v(1, 1, 0), v(0, 1, 0), v(0, 0, 0), v(1, 0, 0), !inside);
      }
  return { positions, indices };
}

// ---- Assembly ----
/** Two bones and how much the second one counts (0..1) */
type Weight = [number, number, number];
type Part = { sdf: Sdf; min: P3; max: P3; cell: number; mat: number; weight: (x: number, y: number, z: number) => Weight; around: Sdf; arm?: 'R' };

const only = (bone: number) => (): Weight => [bone, bone, 0];

/** Which bones move a point of the hand (bone numbers relative to the arm's first bone) */
export function handWeight(x: number, y: number, z: number): Weight {
  let best = -1;
  let bestD = Infinity;
  FINGERS.forEach((f, i) => {
    const d = Math.min(capsule(x, y, z, f.base, f.mid, f.r), capsule(x, y, z, f.mid, f.tip, f.r));
    if (d < bestD) [best, bestD] = [i, d];
  });
  const f = FINGERS[best];
  const along = (from: P3, to: P3): number => {
    const v = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    return ((x - from[0]) * v[0] + (y - from[1]) * v[1] + (z - from[2]) * v[2]) / Math.hypot(v[0], v[1], v[2]);
  };
  const first = 3 + best * 2;
  const mid = along(f.mid, f.tip);
  if (mid > -0.05) return [first, first + 1, smoothstep(-0.05, 0.05, mid)];
  return [2, first, smoothstep(-0.09, 0.08, along(f.base, f.mid)) * smoothstep(0.06, 0.01, bestD)];
}

/** Hair moves with the head only, so its weight is free to say how long the strands are: short at the hairline */
const strands = (x: number, y: number, z: number): Weight => [BONE.head, BONE.head, 0.35 + 0.65 * smoothstep(0, 0.22, aboveLine(x, y, z))];
const haircutAround: Sdf = (x, y, z) => smax(haircut(x, y, z), -aboveLine(x, y, z) * 0.8, 0.05);
const headAround: Sdf = (x, y, z) => Math.min(skull(x, y, z), haircutAround(x, y, z), ears(x, y, z), frames(x, y, z), neck(x, y, z), ribbing(x, y, z));
const bodyAround: Sdf = (x, y, z) => Math.min(jacket(x, y, z), ribbing(x, y, z), face(x, y, z));
const handAround: Sdf = (x, y, z) => Math.min(hand(x, y, z), sleeve(x, y - ARM.upper - ARM.fore, z));

/** detail 1 is the desktop model; lower numbers use bigger triangles */
export function parts(detail = 1): Part[] {
  const c = (size: number): number => size / detail;
  const lids = (side: number, up: number, bone: number): Part => ({
    sdf: lid(side, up), min: [EYE.x * side - 0.32, EYE.y - 0.32, EYE.z - 0.32], max: [EYE.x * side + 0.32, EYE.y + 0.32, EYE.z + 0.32],
    cell: c(0.011), mat: MAT.lid, weight: only(bone), around: () => 9,
  });
  return [
    { sdf: skull, min: [-1.1, -1.3, -1.15], max: [1.1, 1.4, 1.3], cell: c(0.034), mat: MAT.skin, weight: only(BONE.head), around: headAround },
    { sdf: ears, min: [-1.4, -0.4, -0.35], max: [1.4, 0.4, 0.35], cell: c(0.026), mat: MAT.skin, weight: only(BONE.head), around: headAround },
    { sdf: neck, min: [-0.65, -2.45, -0.65], max: [0.65, -0.6, 0.6], cell: c(0.05), mat: MAT.skin, weight: (_x, y) => [BONE.torso, BONE.head, smoothstep(-1.55, -1.0, y)], around: bodyAround },
    { sdf: eyeball, min: [-0.65, -0.25, 0.4], max: [0.65, 0.35, 1.0], cell: c(0.026), mat: MAT.eye, weight: only(BONE.head), around: () => 9 },
    lids(-1, 1, BONE.lidUpR), lids(1, 1, BONE.lidUpL), lids(-1, -1, BONE.lidLowR), lids(1, -1, BONE.lidLowL),
    { sdf: hair, min: [-1.2, -0.75, -1.25], max: [1.2, 1.6, 1.15], cell: c(0.032), mat: MAT.hair, weight: strands, around: headAround },
    { sdf: frames, min: [-1.15, -0.3, -0.1], max: [1.15, 0.4, 1.2], cell: c(0.0135), mat: MAT.frame, weight: only(BONE.head), around: () => 9 },
    { sdf: hinges, min: [-0.76, 0.14, 0.94], max: [0.76, 0.25, 1.06], cell: c(0.011), mat: MAT.metal, weight: only(BONE.head), around: () => 9 },
    { sdf: brow(-1), min: [-0.7, 0.25, 0.5], max: [0, 0.55, 1.1], cell: c(0.018), mat: MAT.brow, weight: only(BONE.browR), around: () => 9 },
    { sdf: brow(1), min: [0, 0.25, 0.5], max: [0.7, 0.55, 1.1], cell: c(0.018), mat: MAT.brow, weight: only(BONE.browL), around: () => 9 },
    { sdf: jacket, min: [-1.5, -4.2, -0.95], max: [1.5, -1.2, 0.8], cell: c(0.034), mat: MAT.jacket, weight: only(BONE.torso), around: (x, y, z) => Math.min(jacket(x, y, z), ribbing(x, y, z), neck(x, y, z), face(x, y, z)) },
    { sdf: ribbing, min: [-0.9, -2.3, -1.0], max: [0.9, -1.0, 0.8], cell: c(0.024), mat: MAT.rib, weight: only(BONE.torso), around: (x, y, z) => Math.min(jacket(x, y, z), neck(x, y, z), face(x, y, z)) },
    { sdf: sleeve, min: [-0.45, -1.8, -0.45], max: [0.45, 0.45, 0.45], cell: c(0.032), mat: MAT.sleeve, weight: (_x, y) => [0, 1, smoothstep(-ARM.upper + 0.24, -ARM.upper - 0.24, y)], around: sleeve, arm: 'R' },
    { sdf: hand, min: [-0.55, -0.95, -0.2], max: [0.4, 0.3, 0.25], cell: c(0.0132), mat: MAT.skin, weight: handWeight, around: handAround, arm: 'R' },
  ];
}

/** Vertex layout: position 3, normal 3, material, ambient occlusion, bone A, bone B, weight */
export const STRIDE = 11;
export type Face = { x0: number; y0: number; step: number; nx: number; ny: number; z: Float32Array };
export type Model = { vertices: Float32Array; indices: Uint32Array; hair: { start: number; count: number }; face: Face };

function occlusion(around: Sdf, p: P3, n: P3): number {
  let open = 0;
  let weight = 0;
  for (const [d, w] of [[0.05, 1], [0.12, 0.9], [0.26, 0.7], [0.5, 0.5]]) {
    open += w * clamp(around(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) / d, 0, 1);
    weight += w;
  }
  return open / weight;
}

/** Depth of the face for a patch around the mouth, so the lips can slide over it */
export function faceMap(): Face {
  const f = { x0: -0.66, y0: -1.06, step: 0.04, nx: 34, ny: 23 };
  const z = new Float32Array(f.nx * f.ny);
  for (let j = 0; j < f.ny; j++)
    for (let i = 0; i < f.nx; i++) {
      let d = 1.4;
      for (let s = 0; s < 40; s++) d -= clamp(face(f.x0 + i * f.step, f.y0 + j * f.step, d), -0.05, 0.3) * 0.8;
      z[j * f.nx + i] = d;
    }
  return { ...f, z };
}

export function sculpt(detail = 1): Model {
  const out: number[] = [];
  const indices: number[] = [];
  let hairRange = { start: 0, count: 0 };
  for (const part of parts(detail)) {
    const mesh = surfaceNets(part.sdf, part.min, part.max, part.cell);
    const start = indices.length;
    const e = 0.004;
    const s = part.sdf;
    const verts: number[] = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      let [x, y, z] = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]];
      let n: P3 = [0, 1, 0];
      for (let pass = 0; pass < 2; pass++) {
        const slope: P3 = [s(x + e, y, z) - s(x - e, y, z), s(x, y + e, z) - s(x, y - e, z), s(x, y, z + e) - s(x, y, z - e)];
        const l = Math.hypot(slope[0], slope[1], slope[2]);
        // On a sharp ridge the slope can cancel out; keep the last good direction
        if (l < 1e-6) break;
        n = [slope[0] / l, slope[1] / l, slope[2] / l];
        if (pass) break;
        // Pull the vertex onto the true surface
        const d = clamp((s(x, y, z) * 2 * e) / l, -part.cell / 2, part.cell / 2);
        [x, y, z] = [x - n[0] * d, y - n[1] * d, z - n[2] * d];
      }
      const [a, b, w] = part.weight(x, y, z);
      // The gaps between curls are in shade
      const gaps = part.mat === MAT.hair ? 0.12 + 0.88 * smoothstep(0, 0.7, curls(x, y, z)) : 1;
      verts.push(x, y, z, n[0], n[1], n[2], part.mat, occlusion(part.around, [x, y, z], n) * gaps, a, b, w);
    }
    const place = (mirror: boolean, firstBone: number): void => {
      const base = out.length / STRIDE;
      for (let i = 0; i < verts.length; i += STRIDE) {
        const v = verts.slice(i, i + STRIDE);
        if (mirror) [v[0], v[3]] = [-v[0], -v[3]];
        v[8] += firstBone;
        v[9] += firstBone;
        for (const n of v) out.push(n);
      }
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const [a, b, c] = mesh.indices.slice(i, i + 3);
        indices.push(base + a, base + (mirror ? c : b), base + (mirror ? b : c));
      }
    };
    if (part.arm) {
      place(false, BONE.armR);
      place(true, BONE.armL);
    } else place(false, 0);
    if (part.mat === MAT.hair) hairRange = { start, count: indices.length - start };
  }
  return { vertices: new Float32Array(out), indices: new Uint32Array(indices), hair: hairRange, face: faceMap() };
}
