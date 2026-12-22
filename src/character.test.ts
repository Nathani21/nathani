import { describe, expect, it } from 'vitest';
import {
  blinkAmount, createCycle, GESTURES, IDLE_ORDER, initialState, reach, restPose, skeleton, spring, step, targetPose, wander,
} from './character';
import type { GestureName, Input, Life, State } from './character';
import { length, sub } from './mat4';
import type { Vec3 } from './mat4';
import { ARM, BONE, BONE_COUNT } from './sculpt';

const names = Object.keys(GESTURES) as GestureName[];
const input = (over: Partial<Input> = {}): Input => ({ gesture: null, since: 0, mx: 0, my: 0, still: false, ...over });
const life = (over: Partial<Life> = {}): Life => ({ t: 0, blink: 0, waving: null, still: false, ...over });

/** Play a gesture for some milliseconds at 60 frames a second */
function play(gesture: GestureName | null, ms: number, over: Partial<Input> = {}): State {
  let s = initialState();
  for (let t = 0; t < ms; t += 1000 / 60) s = step(s, input({ gesture, since: t, ...over }), 1 / 60);
  return s;
}
/** Where a bone puts the origin of its own space */
const boneAt = (bones: Float32Array, i: number): Vec3 => [bones[i * 16 + 12], bones[i * 16 + 13], bones[i * 16 + 14]];

describe('GESTURES', () => {
  it.each(names)('%s has a line to say and poses in time order', (name) => {
    const g = GESTURES[name];
    expect(g.say.trim().length).toBeGreaterThan(0);
    expect(g.keys[0].at).toBe(0);
    for (let i = 1; i < g.keys.length; i++) expect(g.keys[i].at).toBeGreaterThan(g.keys[i - 1].at);
    expect(g.ms).toBeGreaterThan(g.keys[g.keys.length - 1].at);
  });

  it('greets the visitor when waving', () => {
    expect(GESTURES.wave.say).toBe('oh hey, you made it');
  });

  it('idle order only uses known gestures', () => {
    for (const name of IDLE_ORDER) expect(GESTURES[name]).toBeDefined();
  });
});

describe('targetPose', () => {
  it('is the rest pose without a gesture', () => {
    expect(targetPose(null, 0)).toEqual(restPose());
  });

  it('shuts the eyes first, then opens them wide for the wave', () => {
    expect(targetPose('wave', 0).face.lids).toBeLessThan(0.1);
    expect(targetPose('wave', 600).face.lids).toBeGreaterThan(0.9);
  });

  it('jumps to the finished gesture under reduced motion', () => {
    expect(targetPose('wave', 0, true)).toEqual(targetPose('wave', 5000));
  });

  it('shows the hand at the glasses, not on its way back, under reduced motion', () => {
    expect(targetPose('glasses', 0, true).L.wy).toBeGreaterThan(-1);
    expect(targetPose('glasses', 5000).L).toEqual(restPose().L);
  });
});

describe('createCycle', () => {
  it('plays the order and wraps around', () => {
    const next = createCycle(['wave', 'peace']);
    expect([next(), next(), next()]).toEqual(['wave', 'peace', 'wave']);
  });

  it('refuses an empty order', () => {
    expect(() => createCycle([])).toThrow(RangeError);
  });
});

describe('spring', () => {
  const run = (damping: number, dt: number, seconds: number): { end: number; peak: number } => {
    let s = { x: 0, v: 0 };
    let peak = 0;
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      s = spring(s, 1, 12, damping, dt);
      peak = Math.max(peak, s.x);
    }
    return { end: s.x, peak };
  };

  it('settles on its target', () => {
    expect(run(0.7, 1 / 60, 3).end).toBeCloseTo(1, 3);
  });

  it('overshoots a little when damping is below 1, and not at 1', () => {
    expect(run(0.62, 1 / 60, 2).peak).toBeGreaterThan(1.02);
    expect(run(1, 1 / 60, 2).peak).toBeLessThan(1.001);
  });

  it('moves the same on a 30 Hz and a 120 Hz screen', () => {
    expect(run(0.7, 1 / 30, 0.2).end).toBeCloseTo(run(0.7, 1 / 120, 0.2).end, 1);
  });
});

describe('step', () => {
  it('turns the head and eyes toward the pointer', () => {
    const s = play(null, 2500, { mx: 1, my: -1 });
    expect(s.x.face.yaw).toBeCloseTo(0.42, 2);
    expect(s.x.face.pitch).toBeCloseTo(-0.2, 2);
    expect(s.gx.x).toBeCloseTo(1, 2);
  });

  it('moves the eyes before the head', () => {
    const s = play(null, 100, { mx: 1 });
    expect(s.gx.x).toBeGreaterThan(s.x.face.yaw / 0.42);
  });

  it('looks where the gesture says, not at the pointer', () => {
    const s = play('think', 2000, { mx: 1, my: 1 });
    expect(s.gx.x).toBeCloseTo(-0.7, 2);
    expect(s.gy.x).toBeCloseTo(-0.95, 2);
  });

  it('snaps to the pose and ignores the pointer under reduced motion', () => {
    const s = step(initialState(), input({ gesture: 'peace', still: true, mx: 1, my: 1 }), 1 / 60);
    expect(s.x).toEqual(targetPose('peace', 0, true));
    expect(s.gx.x).toBe(0);
  });

  it('does not change the state it was given', () => {
    const s = initialState();
    step(s, input({ gesture: 'wave' }), 1 / 60);
    expect(s).toEqual(initialState());
  });
});

describe('blinkAmount', () => {
  it('closes and opens again', () => {
    expect(blinkAmount(-1)).toBe(0);
    expect(blinkAmount(80)).toBe(1);
    expect(blinkAmount(400)).toBe(0);
  });
});

describe('wander', () => {
  it('stays in range and holds each spot for a while', () => {
    for (let t = 0; t < 60; t += 0.7) for (const v of wander(t)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
    expect(wander(3)).toEqual(wander(4));
  });
});

describe('reach', () => {
  const shoulder: Vec3 = [0, 0, 0];

  it('keeps both bones their real length', () => {
    const { elbow, wrist } = reach(shoulder, [-0.8, -0.4, 0.5], [-1, -1, 0], 0.86, 0.82);
    expect(length(elbow)).toBeCloseTo(0.86, 4);
    expect(length(sub(wrist, elbow))).toBeCloseTo(0.82, 4);
    expect(length(sub(wrist, [-0.8, -0.4, 0.5]))).toBeCloseTo(0, 4);
  });

  it('stretches toward a target that is too far instead of breaking', () => {
    const { wrist } = reach(shoulder, [0, -9, 0], [-1, 0, 0], 0.86, 0.82);
    expect(length(wrist)).toBeLessThanOrEqual(1.68);
    expect(wrist.every(Number.isFinite)).toBe(true);
  });
});

describe('skeleton', () => {
  it.each(names)('%s gives finite numbers for every bone', (name) => {
    const d = skeleton(play(name, 900), life({ t: 1.3, blink: 0.4, waving: 'R' }));
    expect(d.bones).toHaveLength(BONE_COUNT * 16);
    expect(d.bones.every(Number.isFinite)).toBe(true);
  });

  it('raises the right hand to wave and leaves the left one down', () => {
    const { bones } = skeleton(play('wave', 1500), life());
    const [right, left] = [boneAt(bones, BONE.armR + 2), boneAt(bones, BONE.armL + 2)];
    expect(right[1]).toBeGreaterThan(-1.8);
    expect(left[1]).toBeLessThan(-3);
    expect(right[0]).toBeLessThan(0);
    expect(left[0]).toBeGreaterThan(0);
  });

  it('swings the hand only while waving with motion allowed', () => {
    const s = play('wave', 1500);
    const x = (l: Life): number => boneAt(skeleton(s, l).bones, BONE.armR + 2)[0];
    expect(x(life({ t: 0.1, waving: 'R' }))).not.toBeCloseTo(x(life({ t: 0.1 })), 3);
    expect(x(life({ t: 0.1, waving: 'R', still: true }))).toBeCloseTo(x(life({ still: true })), 6);
  });

  it('does not breathe or sway under reduced motion', () => {
    const s = initialState();
    expect(skeleton(s, life({ t: 1, still: true })).bones).toEqual(skeleton(s, life({ t: 7, still: true })).bones);
    expect(skeleton(s, life({ t: 1 })).bones).not.toEqual(skeleton(s, life({ t: 7 })).bones);
  });

  it('keeps the shoulders on the body', () => {
    const { bones } = skeleton(initialState(), life());
    expect(boneAt(bones, BONE.armL)[0]).toBeCloseTo(ARM.shoulder[0], 1);
    expect(boneAt(bones, BONE.armR)[0]).toBeCloseTo(-ARM.shoulder[0], 1);
  });
});
