import type { Limb, Motion, MotionId, Pose, Prop, XY } from './types';

/**
 * Movement diagrams on a 240 x 180 stage with the floor at y = 160.
 * Figures face right. Each has a stretched and a contracted pose, and the
 * kinematics fill in everything between.
 */
export const STAGE = { width: 240, height: 180, floor: 160 } as const;

const to = (x: number, y: number): Limb => ({ to: [x, y] });
const ang = (a: number, b: number): Limb => ({ angles: [a, b] });
const pose = (hip: XY, torso: number, arm: Limb, leg: Limb, extra: Partial<Pose> = {}): Pose => ({ hip, torso, arm, leg, ...extra });
const line = (...points: number[]): Prop => ({ kind: 'line', points, heavy: true });
const thin = (...points: number[]): Prop => ({ kind: 'line', points });
const plate = (joint: 'hand' | 'shoulder' | 'hip' | 'knee' | 'ankle' = 'hand', r = 11): Prop => ({ kind: 'plate', joint, r });
const db: Prop = { kind: 'dumbbell', joint: 'hand' };
const cable = (x: number, y: number, joint: 'hand' | 'ankle' = 'hand'): Prop => ({ kind: 'cable', from: [x, y], joint });

type Spec = Omit<Motion, 'id' | 'plane'> & { plane?: Motion['plane'] };

const STAND = to(116, 159);
const flatBench = [line(62, 118, 150, 118), thin(74, 118, 74, 160), thin(140, 118, 140, 160)];
const seat = (x: number, y: number) => [line(x - 16, y, x + 16, y), thin(x, y, x, 160)];
const frontLeg = to(132, 159);

const SPECS: Record<MotionId, Spec> = {
  'push-up': { long: pose([98, 145], 88, to(146, 158), to(10, 152)), short: pose([92, 124], 72, to(146, 158), to(10, 152)), trace: 'shoulder', props: [], verbs: ['Push', 'Lower'], elbow: 1 },
  'bench-press': { long: pose([132, 110], 270, ang(132, 350), to(164, 158)), short: pose([132, 110], 270, ang(6, 0), to(164, 158)), trace: 'hand', props: [...flatBench, plate()], verbs: ['Press', 'Lower'], elbow: 1 },
  'seated-press': { long: pose([92, 118], 354, ang(140, 88), to(130, 159)), short: pose([92, 118], 354, ang(92, 88), to(130, 159)), trace: 'hand', props: [line(80, 66, 86, 124), ...seat(94, 126), thin(170, 40, 170, 160), plate('hand', 6)], verbs: ['Press', 'Return'] },
  'incline-press': { long: pose([126, 124], 318, ang(142, 352), to(160, 158)), short: pose([126, 124], 318, ang(10, 2), to(160, 158)), trace: 'hand', props: [line(82, 82, 122, 132), line(114, 134, 146, 134), thin(100, 106, 100, 160), thin(136, 134, 136, 160), db], verbs: ['Press', 'Lower'], elbow: 1 },
  'overhead-press': { long: pose([114, 74], 0, ang(152, 12), STAND), short: pose([114, 74], 2, ang(6, 2), STAND), trace: 'hand', props: [plate()], verbs: ['Press', 'Lower'] },
  'pike-press': { long: pose([104, 80], 142, to(158, 158), to(58, 158), { head: 10 }), short: pose([106, 72], 150, to(152, 158), to(58, 158)), trace: 'head', props: [], verbs: ['Press', 'Lower'], elbow: 1 },
  dip: { long: pose([106, 90], 26, to(130, 74), ang(196, 262)), short: pose([118, 68], 8, to(130, 74), ang(192, 256)), trace: 'shoulder', props: [line(112, 76, 160, 76), thin(154, 76, 154, 160)], verbs: ['Press', 'Lower'], elbow: -1 },
  fly: { plane: 'front', long: pose([120, 74], 0, ang(100, 84), frontLeg), short: pose([120, 74], 0, ang(118, 302), frontLeg), trace: 'hand', props: [db], verbs: ['Squeeze', 'Open'] },
  'pull-up': { long: pose([122, 91], 0, to(124, -14), ang(176, 200)), short: pose([114, 50], 352, to(124, -14), ang(170, 212)), trace: 'head', props: [line(104, -14, 144, -14)], verbs: ['Pull', 'Lower'], elbow: -1 },
  pulldown: { long: pose([112, 122], 358, to(120, 16), to(146, 158)), short: pose([112, 122], 346, to(122, 64), to(146, 158)), trace: 'hand', props: [...seat(108, 128), cable(122, 2)], verbs: ['Pull', 'Return'], elbow: -1 },
  'upright-row': { plane: 'front', long: pose([120, 74], 0, ang(174, 184), frontLeg), short: pose([120, 74], 0, ang(84, 214), frontLeg), trace: 'elbow', props: [db], verbs: ['Pull', 'Lower'] },
  row: { long: pose([92, 88], 72, ang(180, 180), to(104, 158)), short: pose([92, 88], 70, ang(262, 176), to(104, 158)), trace: 'hand', props: [plate()], verbs: ['Pull', 'Lower'] },
  'seated-row': { long: pose([92, 122], 10, to(152, 92), to(166, 134)), short: pose([92, 122], 356, to(110, 98), to(166, 134)), trace: 'hand', props: [...seat(90, 130), line(172, 118, 172, 146), cable(214, 100)], verbs: ['Pull', 'Return'], elbow: 1 },
  'inverted-row': { long: pose([116, 122], 292, to(76, 48), to(196, 156)), short: pose([112, 92], 296, to(76, 48), to(196, 156)), trace: 'shoulder', props: [line(62, 48, 90, 48), thin(76, 48, 76, 160)], verbs: ['Pull', 'Lower'], elbow: -1 },
  pullover: { long: pose([140, 110], 270, ang(286, 278), to(176, 158)), short: pose([140, 110], 270, ang(2, 356), to(176, 158)), trace: 'hand', props: [line(74, 118, 156, 118), thin(84, 118, 84, 160), thin(146, 118, 146, 160), db], verbs: ['Pull', 'Lower'] },
  'straight-arm': { long: pose([104, 80], 28, ang(56, 52), to(112, 158)), short: pose([106, 76], 14, ang(168, 164), to(112, 158)), trace: 'hand', props: [cable(214, 14)], verbs: ['Sweep', 'Return'] },
  'face-pull': { long: pose([98, 76], 358, ang(92, 86), to(102, 158)), short: pose([98, 76], 354, ang(74, 330), to(102, 158)), trace: 'hand', props: [cable(214, 26)], verbs: ['Pull', 'Return'] },
  'rear-fly': { long: pose([88, 90], 78, ang(182, 176), to(100, 158)), short: pose([88, 90], 78, ang(300, 292), to(100, 158)), trace: 'hand', props: [db], verbs: ['Open', 'Lower'] },
  'lateral-raise': { plane: 'front', long: pose([120, 74], 0, ang(172, 174), frontLeg), short: pose([120, 74], 0, ang(92, 96), frontLeg), trace: 'hand', props: [db], verbs: ['Raise', 'Lower'] },
  'front-raise': { long: pose([112, 74], 0, ang(176, 172), STAND), short: pose([112, 74], 356, ang(88, 84), STAND), trace: 'hand', props: [db], verbs: ['Raise', 'Lower'] },
  'prone-raise': { long: pose([104, 150], 90, ang(98, 96), ang(270, 270), { head: 0 }), short: pose([104, 150], 80, ang(58, 62), ang(270, 268), { head: -8 }), trace: 'hand', props: [], verbs: ['Raise', 'Lower'] },
  shrug: { plane: 'front', long: pose([120, 74], 0, ang(174, 178), frontLeg, { lift: -3 }), short: pose([120, 74], 0, ang(174, 178), frontLeg, { lift: 7 }), trace: 'hand', props: [db], verbs: ['Shrug', 'Lower'] },
  curl: { long: pose([114, 74], 0, ang(184, 170), STAND), short: pose([114, 74], 0, ang(174, 30), STAND), trace: 'hand', props: [db], verbs: ['Curl', 'Lower'] },
  'incline-curl': { long: pose([124, 124], 322, ang(190, 180), to(166, 158)), short: pose([124, 124], 322, ang(182, 36), to(166, 158)), trace: 'hand', props: [line(82, 82, 120, 132), line(112, 134, 146, 134), thin(134, 134, 134, 160), db], verbs: ['Curl', 'Lower'] },
  pushdown: { long: pose([110, 76], 8, ang(176, 48), STAND), short: pose([110, 76], 8, ang(180, 172), STAND), trace: 'hand', props: [cable(166, 6)], verbs: ['Press down', 'Return'] },
  'overhead-extension': { long: pose([116, 78], 4, ang(4, 218), STAND), short: pose([116, 78], 4, ang(4, 2), STAND), trace: 'hand', props: [db], verbs: ['Extend', 'Lower'] },
  'skull-crusher': { long: pose([140, 110], 270, ang(346, 226), to(176, 158)), short: pose([140, 110], 270, ang(350, 354), to(176, 158)), trace: 'hand', props: [line(74, 118, 156, 118), thin(84, 118, 84, 160), thin(146, 118, 146, 160), plate('hand', 8)], verbs: ['Extend', 'Lower'] },
  'wrist-curl': { long: pose([92, 118], 30, ang(170, 104), to(134, 158)), short: pose([92, 118], 30, ang(170, 78), to(134, 158)), trace: 'hand', props: [...seat(90, 126), db], verbs: ['Curl', 'Lower'] },
  hang: { long: pose([122, 91], 0, to(124, -14), ang(178, 186)), short: pose([122, 90], 0, to(124, -14), ang(178, 186)), trace: 'hip', props: [line(104, -14, 144, -14)], verbs: ['Hold', 'Hold'], elbow: -1, isometric: true },
  carry: { long: pose([112, 74], 2, ang(178, 178), to(96, 156), { leg2: to(134, 158) }), short: pose([112, 74], 2, ang(178, 178), to(134, 158), { leg2: to(96, 156) }), trace: 'ankle', props: [db], verbs: ['Step', 'Step'] },
  squat: { long: pose([84, 118], 38, ang(208, 24), to(112, 156)), short: pose([110, 74], 6, ang(196, 350), to(112, 156)), trace: 'hip', props: [plate('shoulder', 13)], verbs: ['Stand', 'Lower'] },
  lunge: { long: pose([112, 116], 10, ang(178, 178), to(146, 156), { leg2: to(66, 152) }), short: pose([114, 82], 4, ang(178, 178), to(146, 156), { leg2: to(74, 152) }), trace: 'hip', props: [db], verbs: ['Drive up', 'Lower'] },
  'leg-press': { long: pose([88, 128], 304, ang(150, 90), to(128, 84)), short: pose([88, 128], 304, ang(150, 90), to(152, 74)), trace: 'ankle', props: [line(38, 92, 82, 138), line(76, 138, 104, 138), plate('ankle', 12), thin(118, 58, 214, 24)], verbs: ['Press', 'Lower'] },
  'leg-extension': { long: pose([96, 112], 350, ang(172, 100), ang(92, 190)), short: pose([96, 112], 350, ang(172, 100), ang(92, 96)), trace: 'ankle', props: [line(84, 62, 90, 118), line(84, 120, 126, 120), thin(104, 120, 104, 160), plate('ankle', 7)], verbs: ['Extend', 'Lower'] },
  'seated-leg-curl': { long: pose([96, 112], 350, ang(172, 100), ang(92, 100)), short: pose([96, 112], 350, ang(172, 100), ang(92, 208)), trace: 'ankle', props: [line(84, 62, 90, 118), line(84, 120, 126, 120), thin(104, 120, 104, 160), plate('ankle', 7)], verbs: ['Curl', 'Return'] },
  'leg-curl': { long: pose([112, 106], 270, ang(200, 262), ang(92, 88)), short: pose([112, 106], 270, ang(200, 262), ang(92, 348)), trace: 'ankle', props: [line(50, 114, 142, 114), thin(66, 114, 66, 160), thin(130, 114, 130, 160), plate('ankle', 7)], verbs: ['Curl', 'Lower'] },
  nordic: { long: pose([122, 134], 64, ang(120, 60), ang(244, 270)), short: pose([91, 114], 2, ang(150, 60), ang(182, 270)), trace: 'shoulder', props: [line(34, 160, 100, 160)], verbs: ['Pull up', 'Lower'] },
  hinge: { long: pose([84, 84], 84, ang(182, 182), to(108, 158)), short: pose([108, 74], 2, ang(174, 176), to(108, 158)), trace: 'hand', props: [plate()], verbs: ['Drive', 'Lower'] },
  deadlift: { long: pose([84, 102], 52, to(118, 147), to(108, 158)), short: pose([108, 74], 0, ang(172, 176), to(108, 158)), trace: 'hand', props: [plate('hand', 13)], verbs: ['Stand', 'Lower'] },
  'hip-thrust': { long: pose([112, 146], 304, ang(120, 100), to(150, 158)), short: pose([114, 118], 272, ang(110, 86), to(150, 158)), trace: 'hip', props: [line(48, 124, 78, 124), thin(62, 124, 62, 160), plate('hip', 11)], verbs: ['Thrust', 'Lower'] },
  kickback: { long: pose([106, 80], 24, to(148, 62), ang(168, 196), { leg2: to(112, 158) }), short: pose([106, 80], 30, to(148, 62), ang(226, 230), { leg2: to(112, 158) }), trace: 'ankle', props: [thin(150, 40, 150, 160), cable(150, 154, 'ankle')], verbs: ['Kick back', 'Return'], elbow: -1 },
  abduction: { plane: 'front', long: pose([120, 74], 0, ang(200, 120), ang(176, 176), { leg2: ang(180, 180) }), short: pose([120, 74], 0, ang(200, 120), ang(146, 146), { leg2: ang(180, 180) }), trace: 'ankle', props: [], verbs: ['Open', 'Return'] },
  'calf-raise': { long: pose([116, 76], 2, ang(176, 172), to(118, 158)), short: pose([117, 63], 2, ang(176, 172), to(118, 146)), trace: 'hip', props: [line(112, 160, 150, 160), db], verbs: ['Rise', 'Lower'] },
  'seated-calf': { long: pose([86, 114], 4, ang(150, 100), to(128, 158)), short: pose([86, 114], 4, ang(150, 92), to(128, 144)), trace: 'knee', props: [...seat(84, 122), plate('knee', 10)], verbs: ['Rise', 'Lower'] },
  crunch: { long: pose([124, 150], 268, ang(330, 210), to(164, 158), { head: 0 }), short: pose([124, 150], 302, ang(10, 250), to(164, 158), { head: 20 }), trace: 'shoulder', props: [], verbs: ['Curl up', 'Lower'] },
  'cable-crunch': { long: pose([98, 112], 22, ang(40, 330), ang(174, 270), { head: 0 }), short: pose([98, 112], 98, ang(120, 40), ang(174, 270), { head: 24 }), trace: 'head', props: [cable(158, 4)], verbs: ['Crunch', 'Return'] },
  'leg-raise': { long: pose([122, 91], 0, to(124, -14), ang(178, 182)), short: pose([118, 89], 352, to(124, -14), ang(84, 92)), trace: 'ankle', props: [line(104, -14, 144, -14)], verbs: ['Raise', 'Lower'], elbow: -1 },
  'reverse-crunch': { long: pose([126, 150], 270, ang(94, 92), ang(28, 104)), short: pose([124, 140], 250, ang(94, 92), ang(334, 48)), trace: 'knee', props: [], verbs: ['Curl hips', 'Lower'] },
  plank: { long: pose([98, 134], 78, ang(180, 92), to(10, 152)), short: pose([98, 132], 79, ang(180, 92), to(10, 152)), trace: 'hip', props: [], verbs: ['Hold', 'Hold'], isometric: true },
  rollout: { long: pose([110, 132], 96, ang(82, 88), ang(236, 270)), short: pose([88, 116], 66, ang(158, 158), ang(186, 270)), trace: 'hand', props: [plate('hand', 8)], verbs: ['Pull in', 'Roll out'] },
  'side-plank': { long: pose([106, 142], 70, ang(180, 92), to(26, 156)), short: pose([106, 130], 78, ang(180, 92), to(26, 156)), trace: 'hip', props: [], verbs: ['Lift', 'Hold'] },
  'side-bend': { plane: 'front', long: pose([120, 74], 20, ang(178, 178), frontLeg), short: pose([120, 74], 354, ang(174, 176), frontLeg), trace: 'hand', props: [db], verbs: ['Straighten', 'Lower'] },
  rotation: { plane: 'front', long: pose([120, 74], 6, to(166, 26), frontLeg, { arm2: to(162, 30) }), short: pose([120, 74], 354, to(78, 30), frontLeg, { arm2: to(74, 26) }), trace: 'hand', props: [cable(226, 26)], verbs: ['Rotate', 'Return'] },
  'back-extension': { long: pose([112, 96], 142, ang(60, 300), to(46, 154)), short: pose([112, 96], 58, ang(170, 60), to(46, 154)), trace: 'shoulder', props: [line(94, 106, 118, 102), thin(106, 104, 106, 160), line(40, 142, 58, 156)], verbs: ['Raise', 'Lower'] },
  superman: { long: pose([112, 152], 90, ang(92, 92), ang(270, 270)), short: pose([112, 152], 74, ang(68, 66), ang(284, 286)), trace: 'hand', props: [], verbs: ['Lift', 'Lower'] },
  'bird-dog': { long: pose([88, 118], 84, ang(178, 178), ang(180, 270), { leg2: ang(176, 270) }), short: pose([88, 118], 84, ang(82, 82), ang(274, 270), { leg2: ang(180, 270) }), trace: 'ankle', props: [], verbs: ['Reach', 'Return'] },
};

export const MOTIONS = Object.fromEntries(
  Object.entries(SPECS).map(([id, spec]) => [id, { plane: 'side', ...spec, id }]),
) as Record<MotionId, Motion>;
