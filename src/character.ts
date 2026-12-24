// Pure animation logic for the 3D character: gestures, springs and the skeleton. No DOM, no WebGL.
// main.ts reads the pointer and the clock, calls step(), and hands skeleton() to the renderer.
//
// Space: the head is centred on the origin, +y is up, +z faces the viewer, "R" is the character's
// right side (the left of the screen). Both arms use right-side numbers; the left one is mirrored.

import { add, basis, cross, dot, length, mul, normalize, pivot, rotate, scale, sub, translate } from './mat4';
import type { Mat4, Vec3 } from './mat4';
import { ARM, BONE, BONE_COUNT, EYE, FINGERS } from './sculpt';

export type GestureName = 'wave' | 'peace' | 'point' | 'think' | 'ship' | 'surprise' | 'glasses';

// ---- Channels: every number a pose controls ----
const FACE = {
  /** Head turn, nod and tilt in radians. Positive: toward the right of the screen, down, clockwise */
  yaw: 0, pitch: 0, roll: 0,
  /** Shoulders: sideways lean, turn, and moving toward the viewer */
  lean: 0, turn: 0, push: 0, rise: 0,
  /** Eyelids: 0 closed, 0.5 relaxed, 1 wide. squint raises the lower lids */
  lids: 0.44, squint: 0,
  /** Brows: height, worried (inner ends up), and one brow higher than the other */
  brow: 0, worry: 0, cock: 0,
  /** Mouth: half width, opening, smile curve, sideways smirk */
  wide: 0.27, open: 0, smile: 0.012, smirk: 0.05,
};
const ARM_REST = {
  /** Wrist target */
  wx: -1.3, wy: -3.56, wz: 0.12,
  /** Direction the elbow points */
  ex: -1, ey: -0.2, ez: -0.4,
  /** Direction the palm faces */
  px: 0.9, py: 0, pz: 0.35,
  /** Bends the hand away from the forearm's direction */
  bx: 0, by: 0, bz: 0,
  /** Finger curls (0 straight, 1 fist) and spread */
  thumb: 0.2, index: 0.25, middle: 0.3, ring: 0.35, pinky: 0.4, spread: 0,
  /** Splits the first two fingers into a V, and sticks the thumb straight out */
  vee: 0, thumbUp: 0,
};
export type FaceChannels = typeof FACE;
export type ArmChannels = typeof ARM_REST;
export type Channels = { face: FaceChannels; R: ArmChannels; L: ArmChannels };

export type Key = { at: number; face?: Partial<FaceChannels>; R?: Partial<ArmChannels>; L?: Partial<ArmChannels> };
export type Gesture = {
  say: string;
  /** Milliseconds before the character goes back to rest */
  ms: number;
  /** Poses in time order; each one keeps what the earlier ones set */
  keys: Key[];
  /** Fixed gaze (-1..1 on each axis) instead of following the pointer */
  look?: [number, number];
  /** Which arm waves, and from when */
  wave?: { arm: 'R' | 'L'; from: number };
};

const OPEN = { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0, spread: 1 };
const FIST = { thumb: 0.75, index: 1, middle: 1, ring: 1, pinky: 1, spread: 0 };
const BLINK_DIP = { lids: 0.04, pitch: 0.1, roll: 0.05, brow: -0.015 };
/** Hand swinging out from the hip, on the way up */
const SWING = { wx: -1.86, wy: -2.75, wz: 0.55, ex: -0.8, ey: -0.6, ez: -0.5, px: 0.2, py: -0.5, pz: 0.6 };

export const GESTURES: Record<GestureName, Gesture> = {
  wave: {
    say: 'oh hey, you made it',
    ms: 3200,
    wave: { arm: 'R', from: 420 },
    keys: [
      { at: 0, face: { ...BLINK_DIP, lean: -0.03 }, R: SWING },
      { at: 210, R: { wx: -1.68, wy: -1.6, wz: 0.6, ex: -0.75, ey: -1, ez: -0.25, px: 0.1, py: 0.05, pz: 1, bx: 0.25, by: 0.3, ...OPEN } },
      { at: 270, face: { lids: 0.98, brow: 0.085, pitch: -0.05, roll: -0.09, lean: 0.03, rise: 0.03, wide: 0.33, open: 0.15, smile: 0.085, smirk: 0.02, squint: 0.1 } },
    ],
  },
  peace: {
    say: 'one pr at a time',
    ms: 3000,
    keys: [
      { at: 0, face: { ...BLINK_DIP, roll: -0.04 }, L: SWING },
      { at: 190, L: { wx: -1.62, wy: -1.5, wz: 0.75, ex: -0.6, ey: -1, ez: -0.2, px: 0.12, py: 0, pz: 1, ...FIST, index: 0, middle: 0, spread: 1, vee: 1, thumb: 1, bx: 0.2, by: 0.3 } },
      { at: 260, face: { lids: 0.5, squint: 0.85, brow: 0.05, cock: 0.02, roll: 0.13, pitch: -0.03, lean: -0.025, wide: 0.33, open: 0.045, smile: 0.095, smirk: 0.06 } },
    ],
  },
  point: {
    say: 'psst, the work is below',
    ms: 3000,
    look: [0.35, 0.75],
    keys: [
      { at: 0, face: { lids: 0.95, brow: 0.07, pitch: -0.05, wide: 0.13, open: 0.07, smile: 0, smirk: 0 }, L: { ...SWING, ...FIST, index: 0 } },
      { at: 240, L: { wx: -1.66, wy: -1.5, wz: 0.92, ex: -0.7, ey: 1, ez: -0.3, px: 0.5, py: 0.1, pz: -0.8, bx: 0.1, by: -0.9, bz: -0.4, ...FIST, index: 0 } },
      { at: 300, face: { pitch: 0.12, roll: 0.05, push: 0.12, lids: 0.7, cock: 0.05, wide: 0.24, open: 0.02, smile: 0.05, smirk: 0.12 } },
    ],
  },
  think: {
    say: 'hmm, what to build next',
    ms: 3400,
    look: [-0.7, -0.95],
    keys: [
      { at: 0, face: { ...BLINK_DIP }, R: { ...SWING, wx: -1.5 } },
      { at: 220, R: { wx: -0.74, wy: -1.72, wz: 0.98, ex: -0.8, ey: -1, ez: -0.1, px: 0.45, py: 0.1, pz: -0.8, bx: 0.1, by: 0.3, bz: 0, ...FIST, thumb: 0.35, index: 0.14, middle: 0.8 } },
      { at: 260, face: { lids: 0.72, brow: 0.06, cock: 0.06, worry: 0.1, yaw: -0.14, pitch: -0.1, roll: 0.1, lean: -0.03, wide: 0.19, open: 0, smile: -0.02, smirk: 0.16 } },
    ],
  },
  ship: {
    say: 'merged. deployed. ✓',
    ms: 3000,
    keys: [
      { at: 0, face: { ...BLINK_DIP, push: -0.05 }, R: { ...SWING, ...FIST } },
      { at: 200, R: { wx: -1.42, wy: -1.92, wz: 1.0, ex: -1, ey: -0.7, ez: -0.3, px: 0.1, py: 0, pz: -1, bx: 0.9, by: -0.45, bz: -0.25, ...FIST, thumb: 0, thumbUp: 0.95 } },
      { at: 250, face: { lids: 0.5, squint: 0.95, brow: 0.07, pitch: -0.08, roll: 0.07, rise: 0.05, push: 0.08, wide: 0.36, open: 0.17, smile: 0.11, smirk: 0.03 } },
    ],
  },
  surprise: {
    say: 'ooh, where to?',
    ms: 1500,
    keys: [
      { at: 0, face: { lids: 1.05, brow: 0.11, pitch: -0.06, push: 0.14, rise: 0.05, wide: 0.1, open: 0.15, smile: 0, smirk: 0 } },
      { at: 900, face: { lids: 0.55, squint: 0.7, brow: 0.05, wide: 0.31, open: 0.05, smile: 0.08, pitch: 0.02 } },
    ],
  },
  glasses: {
    say: 'ok, focus mode',
    ms: 2600,
    keys: [
      { at: 0, face: { pitch: 0.14, lids: 0.3 }, L: { ...SWING, wx: -1.7, ...FIST, index: 0.1 } },
      { at: 210, face: { pitch: 0.16, lids: 0.12, roll: 0.03 }, L: { wx: -1.17, wy: -0.78, wz: 1.12, ex: -1, ey: -0.8, ez: 0, px: 0.75, py: -0.1, pz: -0.6, bx: 0.35, ...FIST, thumb: 0.5, index: 0.15, middle: 0.75 } },
      { at: 780, face: { pitch: -0.05, lids: 0.6, brow: 0.05, cock: 0.07, wide: 0.3, smile: 0.05, smirk: 0.16 }, L: { wy: -0.7 } },
      { at: 1300, L: ARM_REST },
    ],
  },
};

/** The order gestures play in when nobody is interacting */
export const IDLE_ORDER: GestureName[] = ['peace', 'think', 'glasses', 'point', 'ship', 'wave'];

export const restPose = (): Channels => ({ face: { ...FACE }, R: { ...ARM_REST }, L: { ...ARM_REST } });

/** Where every channel is heading, `ms` after a gesture started. Under reduced motion: its last pose. */
export function targetPose(name: GestureName | null, ms: number, still = false): Channels {
  const pose = restPose();
  if (!name) return pose;
  const g = GESTURES[name];
  for (const key of g.keys) {
    if (!still && key.at > ms) break;
    // A still picture should show the gesture, not the way back from it
    if (still && key.R === ARM_REST) continue;
    if (still && key.L === ARM_REST) continue;
    Object.assign(pose.face, key.face);
    Object.assign(pose.R, key.R);
    Object.assign(pose.L, key.L);
  }
  return pose;
}

/** Plays IDLE_ORDER on a loop; each call returns the next gesture */
export function createCycle(order: readonly GestureName[] = IDLE_ORDER): () => GestureName {
  if (order.length === 0) throw new RangeError('A gesture cycle needs at least one gesture');
  let i = 0;
  return () => order[i++ % order.length];
}

// ---- Springs ----
export type Spring = { x: number; v: number };

/**
 * Move a damped spring toward a target for dt seconds.
 * speed is its natural frequency (rad/s); damping below 1 overshoots a little, like real weight.
 */
export function spring(s: Spring, target: number, speed: number, damping: number, dt: number): Spring {
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  let { x, v } = s;
  for (let i = 0; i < steps; i++) {
    v += (speed * speed * (target - x) - 2 * damping * speed * v) * h;
    x += v * h;
  }
  return { x, v };
}

const HEAD_KEYS = new Set(['yaw', 'pitch', 'roll', 'lean', 'turn', 'push', 'rise']);
/** Eyes and mouth are quick, the head is heavier, arms swing */
function feel(group: keyof Channels, key: string): [speed: number, damping: number] {
  if (group !== 'face') return key.length === 2 ? [12.5, 0.74] : [17, 0.8];
  if (HEAD_KEYS.has(key)) return [10.5, 0.62];
  return key === 'lids' ? [30, 0.85] : [21, 0.68];
}

export type State = { x: Channels; v: Channels; gx: Spring; gy: Spring };

export function initialState(): State {
  const v = restPose();
  for (const g of [v.face, v.R, v.L] as Record<string, number>[]) for (const k of Object.keys(g)) g[k] = 0;
  return { x: restPose(), v, gx: { x: 0, v: 0 }, gy: { x: 0, v: 0 } };
}

export type Input = {
  gesture: GestureName | null;
  /** Milliseconds since the gesture started */
  since: number;
  /** Pointer position, -1..1 on each axis */
  mx: number;
  my: number;
  still: boolean;
};

/** Advance every channel dt seconds toward its target. Returns a new state. */
export function step(S: State, input: Input, dt: number): State {
  const { still } = input;
  const target = targetPose(input.gesture, input.since, still);
  const look = input.gesture ? GESTURES[input.gesture].look : undefined;
  const [lx, ly] = look ?? (still ? [0, 0] : [input.mx, input.my]);
  // The head turns toward what the eyes look at, a beat later
  const follow = still ? 0 : look ? 0.5 : 1;
  target.face.yaw += lx * 0.42 * follow;
  target.face.pitch += ly * 0.2 * follow;
  target.face.turn += lx * 0.07 * follow;

  const next: State = { x: restPose(), v: restPose(), gx: S.gx, gy: S.gy };
  for (const group of ['face', 'R', 'L'] as const) {
    const to = target[group] as Record<string, number>;
    const x = S.x[group] as Record<string, number>;
    const v = S.v[group] as Record<string, number>;
    for (const k of Object.keys(to)) {
      const [speed, damping] = feel(group, k);
      const r = still ? { x: to[k], v: 0 } : spring({ x: x[k], v: v[k] }, to[k], speed, damping, dt);
      (next.x[group] as Record<string, number>)[k] = r.x;
      (next.v[group] as Record<string, number>)[k] = r.v;
    }
  }
  next.gx = still ? { x: lx, v: 0 } : spring(S.gx, lx, 26, 0.9, dt);
  next.gy = still ? { x: ly, v: 0 } : spring(S.gy, ly, 26, 0.9, dt);
  return next;
}

// ---- Small life: breathing, drifting, glancing around ----
/** How closed a blink is (0..1), ms after it started: fast down, slower up */
export function blinkAmount(ms: number): number {
  if (ms < 0 || ms > 230) return 0;
  return ms < 70 ? ms / 70 : ms < 100 ? 1 : 1 - (ms - 100) / 130;
}

/** Where the eyes wander when there is no pointer: holds a spot, then darts to the next */
export function wander(t: number): [number, number] {
  const i = Math.floor(t / 2.3);
  const r = (n: number): number => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  return i % 3 === 0 ? [0, 0] : [r(i) * 0.6, r(i + 40) * 0.35];
}

// ---- Skeleton ----
/** Two-bone reach: where the elbow and wrist go for a wrist target */
export function reach(shoulder: Vec3, target: Vec3, pole: Vec3, upper: number, fore: number): { elbow: Vec3; wrist: Vec3 } {
  const to = sub(target, shoulder);
  const d = Math.min(Math.max(length(to), Math.abs(upper - fore) + 0.25), (upper + fore) * 0.999);
  const dir = normalize(to);
  const a = (upper * upper - fore * fore + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(upper * upper - a * a, 0));
  const side = normalize(sub(pole, scale(dir, dot(pole, dir))));
  return { elbow: add(shoulder, add(scale(dir, a), scale(side, h))), wrist: add(shoulder, scale(dir, d)) };
}

/** A bone whose -y axis runs along dir and whose +z axis faces as close to `front` as it can */
function along(dir: Vec3, front: Vec3, origin: Vec3): Mat4 {
  const y = scale(normalize(dir), -1);
  const z = normalize(sub(front, scale(y, dot(front, y))));
  return basis(cross(y, z), y, z, origin);
}

/** Big hands read better from far away */
const HAND = 1.22;

function armBones(c: ArmChannels, waving: number): Mat4[] {
  const shoulder: Vec3 = [-ARM.shoulder[0], ARM.shoulder[1], ARM.shoulder[2]];
  const swing = waving * 0.13;
  const { elbow, wrist } = reach(shoulder, [c.wx + swing, c.wy - Math.abs(swing) * 0.2, c.wz], [c.ex, c.ey, c.ez], ARM.upper, ARM.fore);
  const foreDir = normalize(sub(wrist, elbow));
  const upper = along(sub(elbow, shoulder), [0, 0.15, 1], shoulder);
  const fore = mul(along(foreDir, [0, 0.15, 1], elbow), translate([0, ARM.upper, 0]));
  const handDir = add(foreDir, [c.bx + waving * 0.3, c.by, c.bz]);
  const big = new Float32Array([HAND, 0, 0, 0, 0, HAND, 0, 0, 0, 0, HAND, 0, 0, 0, 0, 1]);
  const hand = mul(along(handDir, [c.px, c.py, c.pz], wrist), big);
  const curls = [c.thumb, c.index, c.middle, c.ring, c.pinky];
  // The hand is sculpted with its fingers apart; close[] brings them together
  const close = [0, 0.3, 0.07, -0.1, -0.42];
  const split = [0, -0.02, 0.14, 0, 0];
  const bones = [upper, fore, hand];
  FINGERS.forEach((f, i) => {
    const k = curls[i];
    const r1 = i === 0 ? rotate(-0.35 * k, 1.15 * k, 0.5 * k - c.thumbUp) : rotate(-1.35 * k, 0, close[i] * (1 - c.spread * (1 - Math.min(Math.max(k, 0), 1))) + split[i] * c.vee);
    const r2 = i === 0 ? rotate(-0.4 * k, 0.8 * Math.max(k, 0), 0) : rotate(-1.75 * k, 0, 0);
    const first = mul(hand, pivot(f.base, r1));
    bones.push(first, mul(first, pivot(f.mid, r2)));
  });
  return bones;
}

/** Mirror a bone to the other side of the body */
const mirror = (m: Mat4): Mat4 => m.map((v, i) => ((i % 4 === 0) !== (i < 4) ? -v : v)) as Mat4;

export type Drawable = {
  /** One 4×4 matrix per bone, in the order of BONE */
  bones: Float32Array;
  /** Pupil direction in head space, radians (x right, y up) */
  gaze: [number, number];
  mouth: { wide: number; open: number; smile: number; smirk: number };
};

export type Life = { t: number; blink: number; waving: 'R' | 'L' | null; still: boolean };

export function skeleton(S: State, life: Life): Drawable {
  const f = S.x.face;
  const t = life.still ? 0 : life.t;
  const breath = Math.sin(t * 1.7);
  const [drift, nod, tilt] = [Math.sin(t * 0.53) * 0.035 + Math.sin(t * 1.27) * 0.012, Math.sin(t * 0.71 + 1) * 0.018, Math.sin(t * 0.43 + 2) * 0.028];
  const wave = life.waving && !life.still ? Math.sin(life.t * 12.5) : 0;

  const torso = pivot(
    [0, -4.2, 0],
    rotate(f.push * 0.35, f.turn + drift * 0.4, -f.lean - tilt * 0.35),
    [Math.sin(t * 0.43 + 2) * 0.02, f.rise + breath * 0.014, f.push],
  );
  const head = mul(
    torso,
    pivot([0, -0.95, -0.15], rotate(f.pitch + nod + breath * 0.006, f.yaw + drift, -f.roll - tilt - wave * 0.012), [0, breath * 0.008, 0]),
  );

  const bones: Mat4[] = new Array<Mat4>(BONE_COUNT);
  bones[BONE.torso] = torso;
  bones[BONE.head] = head;
  for (const [side, browBone, up, low] of [[-1, BONE.browR, BONE.lidUpR, BONE.lidLowR], [1, BONE.browL, BONE.lidUpL, BONE.lidLowL]]) {
    const lift = f.brow + f.cock * side;
    bones[browBone] = mul(head, pivot([side * 0.36, 0.42, 0.9], rotate(0, 0, -side * (f.worry * 1.6 - f.brow * 0.5)), [0, lift, -Math.max(lift, 0) * 0.25]));
    const shut = life.blink;
    const open = Math.min(Math.max(f.lids - S.gy.x * 0.06, 0), 1.1) * (1 - shut);
    const centre: Vec3 = [EYE.x * side, EYE.y, EYE.z];
    bones[up] = mul(head, pivot(centre, rotate(0.42 - open * 1.3, 0, -side * 0.07)));
    const raise = Math.min(Math.max(f.squint, shut * 0.9, 1 - Math.min(open * 2.5, 1)), 1);
    bones[low] = mul(head, pivot(centre, rotate(0.95 - raise * 0.6, 0, side * 0.05)));
  }
  armBones(S.x.R, life.waving === 'R' ? wave : 0).forEach((m, i) => (bones[BONE.armR + i] = mul(torso, m)));
  armBones(S.x.L, life.waving === 'L' ? wave : 0).forEach((m, i) => (bones[BONE.armL + i] = mul(torso, mirror(m))));

  const flat = new Float32Array(BONE_COUNT * 16);
  bones.forEach((m, i) => flat.set(m, i * 16));
  return {
    bones: flat,
    gaze: [S.gx.x * 0.4, -S.gy.x * 0.3],
    mouth: { wide: f.wide, open: Math.max(f.open, 0), smile: f.smile, smirk: f.smirk },
  };
}
