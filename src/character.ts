// Pure animation logic for the character: no DOM access, so it can be tested.
// main.ts reads the pointer and the clock, calls step(), and writes transforms() to the SVG.

export type Mouth = 'n' | 's' | 'o';
export type Hand = 'open' | 'peace' | 'point';
export type GestureName = 'wave' | 'peace' | 'point' | 'think' | 'ship' | 'surprise';

export type Gesture = {
  hand?: Hand;
  wave?: boolean;
  /** Arm angle in degrees while the hand is up */
  ang?: number;
  mouth: Mouth;
  /** Eyelid height: 1 = wide open, 8 = relaxed, 12 = smiling squint, 24 = closed */
  lid: number;
  /** Brow offset in px: negative raises the brows */
  brow: number;
  /** Head tilt in degrees */
  tilt: number;
  /** Fixed gaze (-1..1 on each axis) instead of following the pointer */
  look?: [number, number];
  say: string;
};

export const GESTURES: Record<GestureName, Gesture> = {
  wave: { hand: 'open', wave: true, ang: -10, mouth: 's', lid: 12, brow: -2, tilt: -4, say: 'oh hey, you made it' },
  peace: { hand: 'peace', ang: -6, mouth: 's', lid: 12, brow: 0, tilt: 7, say: 'one pr at a time' },
  point: { hand: 'point', ang: -18, mouth: 'o', lid: 2, brow: -6, tilt: -2, say: 'psst, the work is below' },
  think: { mouth: 'n', lid: 5, brow: -5, tilt: -8, look: [-0.6, -1], say: 'hmm, what to build next' },
  ship: { hand: 'open', wave: true, ang: -14, mouth: 's', lid: 12, brow: -3, tilt: 5, say: 'merged. deployed. ✓' },
  surprise: { mouth: 'o', lid: 1, brow: -7, tilt: 0, say: 'ooh, where to?' },
};

/** The order gestures play in when nobody is interacting */
export const IDLE_ORDER: GestureName[] = ['peace', 'think', 'point', 'ship', 'wave'];

export const LID_RELAXED = 8;
export const LID_CLOSED = 24;

/** Animated values: S is what is drawn, T is where each value is heading */
export type State = { hr: number; hx: number; lift: number; ang: number; brow: number; lid: number; px: number; py: number };

/** Everything a pose decides besides the eased numbers */
export type Pose = {
  targets: Pick<State, 'hr' | 'lift' | 'ang' | 'brow' | 'lid'>;
  hand: Hand | null;
  mouth: Mouth;
  waving: boolean;
  look: [number, number] | null;
  say: string | null;
};

export const REST_POSE: Pose = {
  targets: { hr: 0, lift: 0, ang: 0, brow: 0, lid: LID_RELAXED },
  hand: null,
  mouth: 'n',
  waving: false,
  look: null,
  say: null,
};

export function initialState(): State {
  return { hr: 0, hx: 0, lift: 0, ang: 0, brow: 0, lid: LID_RELAXED, px: 0, py: 0 };
}

/** Move a toward b by fraction k; under reduced motion, jump straight to b */
export function lerp(a: number, b: number, k: number, still = false): number {
  return still ? b : a + (b - a) * k;
}

/** The pose for a gesture. Under reduced motion the hand never waves. */
export function poseFor(name: GestureName, still = false): Pose {
  const g = GESTURES[name];
  return {
    targets: {
      hr: g.tilt,
      lift: g.hand ? 1 : 0,
      ang: g.hand ? (g.ang ?? 0) : 0,
      brow: g.brow,
      lid: g.lid,
    },
    hand: g.hand ?? null,
    mouth: g.mouth,
    waving: Boolean(g.wave) && !still,
    look: g.look ?? null,
    say: g.say,
  };
}

/** Plays IDLE_ORDER on a loop; each call returns the next gesture */
export function createCycle(order: readonly GestureName[] = IDLE_ORDER): () => GestureName {
  if (order.length === 0) throw new RangeError('A gesture cycle needs at least one gesture');
  let i = 0;
  return () => order[i++ % order.length];
}

export type Frame = {
  /** Seconds since the page loaded */
  t: number;
  /** Pointer position, -1..1 on each axis */
  mx: number;
  my: number;
  blinking: boolean;
  still: boolean;
};

/** Advance every animated value one frame toward its target. Returns a new state. */
export function step(S: State, pose: Pose, f: Frame): State {
  const idle = f.still ? 0 : 1;
  const lx = pose.look ? pose.look[0] : f.mx;
  const ly = pose.look ? pose.look[1] : f.my;
  const T = pose.targets;
  const sway = Math.sin(f.t * 0.9) * 1.6;
  return {
    hr: lerp(S.hr, T.hr + (lx * 5 + sway) * idle, 0.08, f.still),
    hx: lerp(S.hx, lx * 6 * idle, 0.08, f.still),
    lift: lerp(S.lift, T.lift, 0.14, f.still),
    ang: lerp(S.ang, T.ang, 0.12, f.still),
    brow: lerp(S.brow, T.brow, 0.2, f.still),
    lid: lerp(S.lid, f.blinking ? LID_CLOSED : T.lid, f.blinking ? 0.6 : 0.25, f.still),
    px: lerp(S.px, lx * 6, 0.15, f.still),
    py: lerp(S.py, ly * 4, 0.15, f.still),
  };
}

export type Transforms = { body: string; head: string; arm: string; armIn: string; brows: string; pupils: string; lid: string };

const n2 = (n: number): string => (Object.is(n, -0) ? 0 : n).toFixed(2);

/** SVG attribute values for a state. Coordinates are in the SVG's 400×440 viewBox. */
export function transforms(S: State, f: Pick<Frame, 't' | 'still'>, waving: boolean): Transforms {
  const breath = f.still ? 0 : Math.sin(f.t * 1.7) * 1.6;
  const wave = waving && !f.still ? Math.sin(f.t * 11) * 16 * S.lift : 0;
  return {
    body: `translate(0 ${n2(breath)})`,
    head: `translate(${n2(S.hx)} ${n2(breath * 1.3 + Math.abs(S.hr) * 0.2)}) rotate(${n2(S.hr)} 200 300)`,
    // The arm hides below the viewBox (y 640) and rises 190 units when lift is 1
    arm: `translate(${n2(110 + S.hx * 0.5)} ${n2(640 - S.lift * 190)}) rotate(${n2(S.ang)})`,
    armIn: `rotate(${n2(wave)} 0 0)`,
    brows: `translate(0 ${n2(S.brow)})`,
    pupils: `translate(${n2(S.px)} ${n2(S.py)})`,
    lid: n2(S.lid),
  };
}