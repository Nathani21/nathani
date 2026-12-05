import { describe, expect, it } from 'vitest';
import {
  createCycle,
  GESTURES,
  IDLE_ORDER,
  initialState,
  lerp,
  LID_CLOSED,
  LID_RELAXED,
  poseFor,
  REST_POSE,
  step,
  transforms,
} from './character';
import type { Frame, GestureName, State } from './character';

const frame = (over: Partial<Frame> = {}): Frame => ({ t: 0, mx: 0, my: 0, blinking: false, still: false, ...over });

/** Run step() n times with the same pose and frame */
function run(n: number, pose = REST_POSE, f = frame(), from: State = initialState()): State {
  let s = from;
  for (let i = 0; i < n; i++) s = step(s, pose, f);
  return s;
}

describe('lerp', () => {
  it('moves part of the way toward the target', () => {
    expect(lerp(0, 10, 0.25)).toBeCloseTo(2.5);
    expect(lerp(10, 0, 0.5)).toBeCloseTo(5);
  });

  it('stays put at k = 0 and arrives at k = 1', () => {
    expect(lerp(3, 9, 0)).toBe(3);
    expect(lerp(3, 9, 1)).toBe(9);
  });

  it('jumps straight to the target under reduced motion', () => {
    expect(lerp(0, 10, 0.1, true)).toBe(10);
  });
});

describe('GESTURES', () => {
  const names = Object.keys(GESTURES) as GestureName[];

  it.each(names)('%s has a line to say and sensible eyelids', (name) => {
    const g = GESTURES[name];
    expect(g.say.trim().length).toBeGreaterThan(0);
    expect(g.lid).toBeGreaterThanOrEqual(1);
    expect(g.lid).toBeLessThan(LID_CLOSED);
  });

  it('only waves when a hand is up', () => {
    for (const name of names) {
      if (GESTURES[name].wave) expect(GESTURES[name].hand).toBeDefined();
    }
  });

  it('idle order only uses known gestures', () => {
    for (const name of IDLE_ORDER) expect(GESTURES[name]).toBeDefined();
  });
});

describe('poseFor', () => {
  it('raises the arm for gestures with a hand', () => {
    const p = poseFor('peace');
    expect(p.targets.lift).toBe(1);
    expect(p.hand).toBe('peace');
    expect(p.targets.ang).toBe(GESTURES.peace.ang);
  });

  it('keeps the arm down for gestures without a hand', () => {
    const p = poseFor('think');
    expect(p.targets.lift).toBe(0);
    expect(p.targets.ang).toBe(0);
    expect(p.hand).toBeNull();
    expect(p.look).toEqual([-0.6, -1]);
  });

  it('waves normally but not under reduced motion', () => {
    expect(poseFor('wave').waving).toBe(true);
    expect(poseFor('wave', true).waving).toBe(false);
  });

  it('carries the speech bubble text', () => {
    expect(poseFor('point').say).toBe(GESTURES.point.say);
    expect(REST_POSE.say).toBeNull();
  });
});

describe('createCycle', () => {
  it('plays the order and wraps around', () => {
    const next = createCycle(['wave', 'peace']);
    expect([next(), next(), next()]).toEqual(['wave', 'peace', 'wave']);
  });

  it('defaults to the idle order', () => {
    const next = createCycle();
    expect(IDLE_ORDER.map(() => next())).toEqual(IDLE_ORDER);
  });

  it('refuses an empty order', () => {
    expect(() => createCycle([])).toThrow(RangeError);
  });
});

describe('step', () => {
  it('eases toward a gesture without overshooting', () => {
    const pose = poseFor('peace');
    const one = step(initialState(), pose, frame({ still: false }));
    expect(one.lift).toBeGreaterThan(0);
    expect(one.lift).toBeLessThan(1);
    const many = run(200, pose);
    expect(many.lift).toBeCloseTo(1, 3);
    expect(many.lid).toBeCloseTo(GESTURES.peace.lid, 3);
  });

  it('closes the eyes while blinking and reopens after', () => {
    const closed = run(20, REST_POSE, frame({ blinking: true }));
    expect(closed.lid).toBeCloseTo(LID_CLOSED, 2);
    const open = run(60, REST_POSE, frame(), closed);
    expect(open.lid).toBeCloseTo(LID_RELAXED, 2);
  });

  it('follows the pointer with the eyes and head', () => {
    const s = run(200, REST_POSE, frame({ mx: 1, my: -1 }));
    expect(s.px).toBeCloseTo(6, 3);
    expect(s.py).toBeCloseTo(-4, 3);
    expect(s.hx).toBeCloseTo(6, 3);
  });

  it('looks where the pose says, not at the pointer', () => {
    const s = run(200, poseFor('think'), frame({ mx: 1, my: 1 }));
    expect(s.px).toBeCloseTo(-0.6 * 6, 3);
    expect(s.py).toBeCloseTo(-1 * 4, 3);
  });

  it('snaps to the pose with no sway or pointer drift under reduced motion', () => {
    const s = step(initialState(), poseFor('point'), frame({ still: true, t: 12.3, mx: 1 }));
    expect(s.lift).toBe(1);
    expect(s.ang).toBe(GESTURES.point.ang);
    expect(s.hr).toBe(GESTURES.point.tilt);
    expect(s.hx).toBe(0);
  });

  it('does not change the state it was given', () => {
    const s = initialState();
    step(s, poseFor('wave'), frame());
    expect(s).toEqual(initialState());
  });
});

describe('transforms', () => {
  it('hides the arm below the drawing at rest', () => {
    const tr = transforms(initialState(), { t: 0, still: false }, false);
    expect(tr.arm).toBe('translate(110.00 640.00) rotate(0.00)');
    expect(tr.lid).toBe('8.00');
  });

  it('raises the arm 190 units when lift is 1', () => {
    const s = { ...initialState(), lift: 1, ang: -10 };
    expect(transforms(s, { t: 0, still: false }, false).arm).toBe('translate(110.00 450.00) rotate(-10.00)');
  });

  it('wobbles the hand only while waving with motion allowed', () => {
    const s = { ...initialState(), lift: 1 };
    const t = 0.1; // sin(1.1) is far from 0
    expect(transforms(s, { t, still: false }, true).armIn).not.toBe('rotate(0.00 0 0)');
    expect(transforms(s, { t, still: false }, false).armIn).toBe('rotate(0.00 0 0)');
    expect(transforms(s, { t, still: true }, true).armIn).toBe('rotate(0.00 0 0)');
  });

  it('does not breathe under reduced motion', () => {
    expect(transforms(initialState(), { t: 1, still: true }, false).body).toBe('translate(0 0.00)');
  });

  it('never prints negative zero', () => {
    const s = { ...initialState(), brow: -0 };
    expect(transforms(s, { t: 0, still: true }, false).brows).toBe('translate(0 0.00)');
  });
});