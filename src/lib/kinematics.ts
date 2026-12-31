import type { Joint, Limb, Motion, XY } from '../data/types';

/** Segment lengths in diagram units. They never change, so joints always bend like joints. */
export const BONE = { torso: 50, neck: 15, upperArm: 28, forearm: 27, thigh: 43, shin: 42, foot: 13 } as const;
const FRONT = { shoulder: 15, hip: 9 };

const rad = (deg: number) => (deg * Math.PI) / 180;
const step = ([x, y]: XY, deg: number, length: number): XY => [x + Math.sin(rad(deg)) * length, y - Math.cos(rad(deg)) * length];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixXY = (a: XY, b: XY, t: number): XY => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
/** Turns the short way round. */
const mixAngle = (a: number, b: number, t: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

/** Two-bone inverse kinematics. Out-of-reach targets are pulled in to full extension. */
export function solve(from: XY, to: XY, a: number, b: number, bend: 1 | -1): [XY, XY] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const raw = Math.hypot(dx, dy) || 0.001;
  const d = Math.min(Math.max(raw, Math.abs(a - b) + 0.01), a + b - 0.01);
  const ux = dx / raw;
  const uy = dy / raw;
  const along = (a * a - b * b + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, a * a - along * along)) * bend;
  return [
    [from[0] + ux * along + uy * off, from[1] + uy * along - ux * off],
    [from[0] + ux * d, from[1] + uy * d],
  ];
}

function limb(from: XY, a: Limb, b: Limb, t: number, lengths: readonly [number, number], bend: 1 | -1): [XY, XY] {
  if ('angles' in a && 'angles' in b) {
    const mid = step(from, mixAngle(a.angles[0], b.angles[0], t), lengths[0]);
    return [mid, step(mid, mixAngle(a.angles[1], b.angles[1], t), lengths[1])];
  }
  const end = (l: Limb): XY => ('to' in l ? l.to : step(step(from, l.angles[0], lengths[0]), l.angles[1], lengths[1]));
  return solve(from, mixXY(end(a), end(b), t), lengths[0], lengths[1], bend);
}

export interface Skeleton {
  joints: Record<Joint, XY>;
  feet: [XY, XY][];
  /** Extra limbs to draw: the far leg, or the mirrored side in front views. */
  legs: XY[][];
  arms: XY[][];
  spine: XY[];
}

const FLOOR = 160;
/** Feet stay flat near the floor and otherwise sit square to the shin. */
function foot(knee: XY, ankle: XY): [XY, XY] {
  const down = (Math.atan2(ankle[0] - knee[0], knee[1] - ankle[1]) * 180) / Math.PI;
  const upright = Math.abs(((down + 360) % 360) - 180) < 50;
  if (upright && ankle[1] > FLOOR - 22) return [ankle, [ankle[0] + 13, FLOOR - 1]];
  return [ankle, step(ankle, down - 90, BONE.foot)];
}

const ARM = [BONE.upperArm, BONE.forearm] as const;
const LEG = [BONE.thigh, BONE.shin] as const;

/** t = 0 is the stretched position, t = 1 the contracted one. */
export function skeletonAt(motion: Motion, t: number): Skeleton {
  const { long: a, short: b } = motion;
  const hip = mixXY(a.hip, b.hip, t);
  const torso = mixAngle(a.torso, b.torso, t);
  const elbow = motion.elbow ?? 1;
  const knee = motion.knee ?? 1;
  const lift = mix(a.lift ?? 0, b.lift ?? 0, t);
  const base = step(hip, torso, BONE.torso);
  const shoulder: XY = [base[0], base[1] - lift];
  const neck = step(base, torso + mix(a.head ?? 0, b.head ?? 0, t), BONE.neck);

  if (motion.plane === 'front') {
    const side = (sign: 1 | -1) => {
      const s: XY = [shoulder[0] + FRONT.shoulder * sign, shoulder[1]];
      const h: XY = [hip[0] + FRONT.hip * sign, hip[1]];
      const flip = (l: Limb): Limb =>
        sign === 1 ? l : 'angles' in l ? { angles: [-l.angles[0], -l.angles[1]] } : { to: [2 * hip[0] - l.to[0], l.to[1]] };
      const own = sign === -1 && a.arm2 && b.arm2;
      const arm = limb(s, own ? a.arm2! : flip(a.arm), own ? b.arm2! : flip(b.arm), t, ARM, (elbow * sign) as 1 | -1);
      const leg = limb(h, flip(sign === 1 ? a.leg : (a.leg2 ?? a.leg)), flip(sign === 1 ? b.leg : (b.leg2 ?? b.leg)), t, LEG, (knee * sign) as 1 | -1);
      return { arm: [s, ...arm], leg: [h, ...leg] };
    };
    const right = side(1);
    const left = side(-1);
    return {
      joints: { hip, shoulder, head: neck, elbow: right.arm[1]!, hand: right.arm[2]!, knee: right.leg[1]!, ankle: right.leg[2]! },
      arms: [right.arm, left.arm],
      legs: [right.leg, left.leg],
      spine: [hip, base],
      feet: [right.leg, left.leg].map(([, , a]) => [a!, [a![0] + (a![0] > hip[0] ? 5 : -5), a![1] + 2]] as [XY, XY]),
    };
  }

  const [elbowAt, hand] = limb(shoulder, a.arm, b.arm, t, ARM, elbow);
  const [kneeAt, ankle] = limb(hip, a.leg, b.leg, t, LEG, knee);
  const legs: XY[][] = [[hip, kneeAt, ankle]];
  if (a.leg2 && b.leg2) legs.push([hip, ...limb(hip, a.leg2, b.leg2, t, LEG, knee)]);
  return {
    joints: { hip, shoulder, head: neck, elbow: elbowAt, hand, knee: kneeAt, ankle },
    arms: [[shoulder, elbowAt, hand]],
    legs,
    spine: [hip, base],
    feet: legs.map((l) => foot(l[1]!, l[2]!)),
  };
}

/** Path the traced joint follows, sampled from stretched to contracted. */
export function tracePath(motion: Motion, samples = 24): XY[] {
  return Array.from({ length: samples + 1 }, (_, i) => skeletonAt(motion, i / samples).joints[motion.trace]);
}

/** The part of the stage a motion uses, at a fixed 3:2 shape. */
export function frameOf(motion: Motion): { x: number; y: number; width: number; height: number } {
  const points: XY[] = [];
  for (let i = 0; i <= 6; i++) {
    const s = skeletonAt(motion, i / 6);
    points.push(...Object.values(s.joints), ...s.legs.flat(), ...s.arms.flat(), ...s.feet.flat());
  }
  for (const prop of motion.props) {
    if (prop.kind === 'cable') points.push(prop.from);
    if (prop.kind === 'line') for (let i = 0; i < prop.points.length; i += 2) points.push([prop.points[i]!, prop.points[i + 1]!]);
  }
  const xs = points.map((q) => q[0]);
  const ys = points.map((q) => q[1]);
  const pad = 18;
  const top = Math.min(...ys) - pad;
  const bottom = Math.max(FLOOR, Math.max(...ys)) + 10;
  const height = Math.max(bottom - top, (Math.max(...xs) - Math.min(...xs) + pad * 2) / 1.5, 130);
  const width = height * 1.5;
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2, y: bottom - height, width, height };
}
