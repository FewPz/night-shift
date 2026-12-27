// The hands of the ghost with their forearms, as shapes: the right one is closed around the grip of the weapon, and the
// left one hangs open like a claw. Both are described in the space of a hand, in metres from its wrist: down along the
// back of it, towards the thumb, and out of the palm.
import { add, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { blend, type Distance } from "../solid";
import { CLAW, FIST, GRIP, type Hand, LEFT, RIGHT } from "./body";
import { type Finger, fingerOf, nailOf } from "./fingers";
import { between, bunch, type Bunch, chain, cords, curve, grown, stick } from "./flesh";

const OUT_OF_PALM: Vec3 = [0, 0, 1];
/** A way of the world, in the space of a hand. */
const turned = ({ down, thumb, palm }: Hand, way: Vec3): Vec3 => [dot(way, down), dot(way, thumb), dot(way, palm)];
/** Lets a shape that is described in the space of a hand be looked at from the world. */
export const inWorld = ({ wrist, down, thumb, palm }: Hand, shape: Distance): Distance => (wx, wy, wz) => {
  const x = wx - wrist[0];
  const y = wy - wrist[1];
  const z = wz - wrist[2];
  return shape(x * down[0] + y * down[1] + z * down[2], x * thumb[0] + y * thumb[1] + z * thumb[2], x * palm[0] + y * palm[1] + z * palm[2]);
};
export const inHand = (hand: Hand, at: Vec3): Vec3 => turned(hand, subtract(at, hand.wrist));
export const fromHand = ({ wrist, down, thumb, palm }: Hand, [x, y, z]: Vec3): Vec3 => add(add(add(wrist, down, x), thumb, y), palm, z);
/** Starved: two bones side by side and a little muscle below the elbow. */
function forearm(elbow: Vec3, shoulder: Vec3) {
  const up = unit(elbow);
  const aside: Vec3 = [up[1], -up[0], 0];
  const on = (share: number, thumb: number, palm: number) => add(add(scale(elbow, share), aside, thumb), OUT_OF_PALM, palm);
  return {
    on,
    bones: bunch([
      chain([on(0.02, -0.0122, -0.002), 0.0104], [on(0.16, -0.0108, -0.003), 0.0092], [on(0.6, -0.0088, -0.008), 0.0108], [on(1.01, -0.004, -0.0172), 0.0122]),
      chain([on(0.02, 0.0118, 0.0005), 0.0112], [on(0.16, 0.0104, 0), 0.0096], [on(0.62, 0.0092, 0), 0.0118], [on(0.99, 0.0155, 0), 0.014]),
      chain([on(0.04, 0, 0.0045), 0.0098], [on(0.4, -0.001, 0.006), 0.0125], [on(0.72, -0.003, 0.0082), 0.0172], [on(1, -0.006, 0.005), 0.0168]),
      chain([on(0.16, 0.003, -0.0045), 0.0085], [on(0.44, 0.0055, -0.0058), 0.0118], [on(0.74, 0.0085, -0.0062), 0.0165], [on(1, 0.006, -0.004), 0.016]),
      // The end of the bone that everybody can feel above the little finger.
      stick(on(0.055, -0.0135, -0.0076), 0.0074, on(0.085, -0.0125, -0.0062), 0.0072),
      stick(on(1, -0.0205, 0.002), 0.0112, on(0.99, -0.008, 0.002), 0.016),
      stick(on(1.01, 0, 0), 0.0235, add(elbow, unit(subtract(shoulder, elbow)), 0.075), 0.0265),
    ], 0.011),
  };
}

/** Where the four long bones of the hand begin at the wrist. */
const ROOTS: readonly Vec3[] = [[0.016, 0.0138, -0.002], [0.014, 0.0048, -0.0035], [0.014, -0.0048, -0.0035], [0.016, -0.0132, -0.0015]];
const HEADS = [0.0104, 0.0112, 0.0103, 0.0092] as const;

/** The hand without its fingers. */
function handOf(knuckles: readonly Vec3[], thumb: { root: Vec3; knuckle: Vec3 }): { bones: Bunch; flesh: Bunch } {
  return {
    // The long bones, which show on its back.
    bones: bunch(ROOTS.map((root, i) => chain([[-0.012, root[1] * 0.86, root[2] + 0.0015], 0.0094], [[root[0], root[1], root[2] + 0.001], 0.0098],
      [between(root, knuckles[i]!, 0.5), 0.0073], [between(root, knuckles[i]!, 0.84), 0.0077], [knuckles[i]!, HEADS[i]!])), 0.0085),
    // What is left of the flesh in the palm: below the fingers, and the balls of the little finger and of the thumb.
    flesh: bunch([
      chain([add(scale(knuckles[0]!, 0.93), OUT_OF_PALM, 0.0045), 0.0094], [add(scale(knuckles[1]!, 0.92), OUT_OF_PALM, 0.0062), 0.0092], [add(scale(knuckles[2]!, 0.92), OUT_OF_PALM, 0.0052), 0.0092], [add(scale(knuckles[3]!, 0.92), OUT_OF_PALM, 0.0045), 0.009]),
      stick([0.026, 0.009, 0.0025], 0.01, [0.084, 0.0165, 0.002], 0.0102), stick([0.026, -0.004, 0.0025], 0.01, [0.084, -0.003, 0.001], 0.0102), stick([0.026, -0.01, 0.0025], 0.01, [0.076, -0.0175, 0.002], 0.0098),
      chain([[0.014, -0.0142, 0.0075], 0.0108], [[0.042, -0.0205, 0.0092], 0.0112], [[0.068, -0.0235, 0.0078], 0.0092]),
      chain([thumb.root, 0.013], [between(thumb.root, thumb.knuckle, 0.45), 0.0122], [thumb.knuckle, 0.0106]),
      // Skin that is stretched between the thumb and the first finger.
      ...[0.3, 0.55, 0.8].map((share) => stick(between(thumb.root, thumb.knuckle, share), 0.0075, between(ROOTS[0]!, knuckles[0]!, share + 0.06), 0.0066)),
    ], 0.016),
  };
}
/** The cords that pull the fingers open. They stand out on the back of a hand that has lost its fat. */
const stretchers = (skin: Distance, knuckles: readonly Vec3[]): Bunch => cords(skin, OUT_OF_PALM, 0.0024, knuckles.map((knuckle, i) => {
  const wrist: Vec3 = [0.0, [0.0075, 0.0028, -0.0022, -0.0085][i]!, 0];
  return ([[0, -0.0014], [0.2, 0.0003], [0.42, 0.0011], [0.68, 0.0013], [0.88, 0.0011], [1, 0.0002]] as const).map(([share, out]) => [between(wrist, [knuckle[0], knuckle[1], 0], share), out] as const);
}));

// The fist. The grip is a pipe that the fingers close around, so most of it is described from its axis.
const HOLD = { middle: turned(FIST, subtract(GRIP.middle, FIST.wrist)), axis: turned(FIST, GRIP.axis), edge: turned(FIST, GRIP.edge) };
/** From the middle of the grip: towards its edge, along it, and out of the palm. */
const atGrip = (out: number, along: number, palm: number): Vec3 => add(add(add(HOLD.middle, HOLD.edge, out), HOLD.axis, along), OUT_OF_PALM, palm);
const onCircle = (degrees: number, far: number, along: number) => atGrip(Math.cos((degrees * Math.PI) / 180) * far, along, Math.sin((degrees * Math.PI) / 180) * far);
/** Away from the axis of the grip. */
function awayFromGrip(at: Vec3): Vec3 {
  const from = subtract(at, HOLD.middle);
  return unit(add(from, HOLD.axis, -dot(from, HOLD.axis)));
}

const FIST_KNUCKLES: readonly Vec3[] = [[0.0965, 0.0272, -0.004], [0.101, 0.0092, -0.0068], [0.0945, -0.0092, -0.0046], [0.084, -0.0255, 0.0002]];
/** How far the middle of a finger stays away from the axis of the grip. */
const WOUND = GRIP.radius + 0.0072;

/** Lays a finger around the grip bone by bone, as one leans sticks against a pipe. */
function closed(knuckle: Vec3, lengths: readonly number[], along: readonly number[], thick: readonly number[], nail: Finger["nail"]): Finger {
  const from = subtract(knuckle, HOLD.middle);
  let [u, v] = [dot(from, HOLD.edge), from[2]];
  const joints: Vec3[] = [knuckle];
  lengths.forEach((length, i) => {
    const far = Math.hypot(u, v);
    const angle = Math.atan2(v, u);
    if (i < lengths.length - 1) {
      const way = angle + Math.PI - Math.asin(Math.min(1, WOUND / far));
      [u, v] = [u + Math.cos(way) * length, v + Math.sin(way) * length];
    } else {
      // The last one presses its tip onto it.
      const turn = angle + Math.acos((far * far + WOUND * WOUND - length * length) / (2 * far * WOUND));
      [u, v] = [Math.cos(turn) * WOUND, Math.sin(turn) * WOUND];
    }
    joints.push(atGrip(u, along[i]!, v));
  });
  return { joints, thick, waist: 0.93, back: awayFromGrip(between(joints.at(-1)!, joints.at(-2)!, 0.4)), nail };
}
const FOUR_CLOSED: readonly Finger[] = [
  closed(FIST_KNUCKLES[0]!, [0.0445, 0.027, 0.0225], [0.0278, 0.0268, 0.0262], [0.0098, 0.0092, 0.0079, 0.0068], { half: 0.0048, beyond: 0.0016, seed: 1 }),
  closed(FIST_KNUCKLES[1]!, [0.0485, 0.031, 0.024], [0.0112, 0.0098, 0.0092], [0.0102, 0.0095, 0.0081, 0.007], { half: 0.005, beyond: 0.0008, seed: 2.4 }),
  closed(FIST_KNUCKLES[2]!, [0.0455, 0.0295, 0.0235], [-0.0062, -0.007, -0.0072], [0.0096, 0.009, 0.0078, 0.0067], { half: 0.0048, beyond: 0.0018, seed: 3.7 }),
  closed(FIST_KNUCKLES[3]!, [0.0365, 0.0215, 0.0205], [-0.0232, -0.0226, -0.022], [0.0088, 0.0081, 0.0071, 0.006], { half: 0.0041, beyond: 0.0006, seed: 5.1 }),
];
/** Lies across the fingers and holds them down. */
const FIST_THUMB: Finger = (() => {
  const joints = [onCircle(166, 0.0372, 0.0245), onCircle(111, 0.0412, 0.0332), onCircle(69, 0.0406, 0.0192)];
  return { joints, thick: [0.0108, 0.0102, 0.0084], waist: 0.9, back: unit(add(awayFromGrip(between(joints[1]!, joints[2]!, 0.7)), HOLD.axis, 0.3)), nail: { half: 0.0064, beyond: 0.0024, seed: 6.3 } };
})();

export const FIST_FINGERS: readonly Finger[] = [...FOUR_CLOSED, FIST_THUMB];

function makeFist(): Distance {
  const { bones, flesh } = handOf(FIST_KNUCKLES, { root: [0.0225, 0.0225, 0.0075], knuckle: FIST_THUMB.joints[0]! });
  const arm = forearm(turned(FIST, subtract(RIGHT.elbow, FIST.wrist)), turned(FIST, subtract(RIGHT.shoulder, FIST.wrist)));
  // Flesh of the palm that is pressed around the grip from behind.
  const pressed = bunch([
    stick(atGrip(-0.0245, -0.027, -0.007), 0.0105, atGrip(-0.0245, 0.016, -0.006), 0.0105), stick(atGrip(-0.0115, -0.027, -0.0235), 0.0098, atGrip(-0.0115, 0.026, -0.0235), 0.0098),
    // The skin between thumb and first finger lies around it like a collar.
    curve(3, [onCircle(172, 0.0268, 0.03), 0.0092], [onCircle(205, 0.0258, 0.0335), 0.0078], [onCircle(238, 0.0258, 0.0335), 0.0078], [onCircle(268, 0.0275, 0.031), 0.0088]),
    chain([onCircle(180, 0.031, 0.022), 0.0098], [onCircle(215, 0.0305, 0.026), 0.0102], [onCircle(250, 0.0285, 0.024), 0.0098]),
  ], 0.007);
  const fingers = FOUR_CLOSED.map((finger) => {
    const place = (joint: Vec3) => {
      const from = subtract(joint, HOLD.middle);
      return { angle: Math.atan2(from[2], dot(from, HOLD.edge)), along: dot(from, HOLD.axis) };
    };
    return { sticks: fingerOf(finger), from: place(finger.joints[0]!), to: place(finger.joints[3]!), thick: finger.thick[2]! * 0.96 };
  });
  const thumb = fingerOf(FIST_THUMB);
  const nails = FIST_FINGERS.map(nailOf);
  const { middle, edge, axis } = HOLD;
  const palmOf: Distance = (x, y, z) => grown(grown(grown(9, x, y, z, arm.bones, 0.001), x, y, z, bones, 0.011), x, y, z, flesh, 0.012);
  const pullers = stretchers(palmOf, FIST_KNUCKLES);
  const inside = innerCords(palmOf, arm.on);

  return (x, y, z) => {
    let all = grown(grown(palmOf(x, y, z), x, y, z, pullers, 0.0035), x, y, z, inside, 0.004);
    const gx = x - middle[0];
    const gy = y - middle[1];
    const palm = z - middle[2];
    const out = gx * edge[0] + gy * edge[1];
    const along = gx * axis[0] + gy * axis[1];
    const round = Math.sqrt(out * out + palm * palm);
    const far = Math.max(round - 0.056, Math.abs(along) - 0.052);
    if (far > 0.03) return Math.min(all, far);
    all = grown(all, x, y, z, pressed, 0.008);
    all = grown(all, x, y, z, thumb, 0.007);
    const angle = Math.atan2(palm, out);
    let shut = 9;
    for (let i = 0; i < fingers.length; i++) {
      const { sticks, from, to, thick } = fingers[i]!;
      // What fills the bend between the finger and the grip.
      const t = Math.min(1, Math.max(0, (angle - from.angle) / (to.angle - from.angle)));
      const at = from.angle + (to.angle - from.angle) * t;
      const px = out - Math.cos(at) * 0.0238;
      const py = palm - Math.sin(at) * 0.0238;
      const pz = along - from.along - (to.along - from.along) * t;
      const filled = Math.sqrt(px * px + py * py + pz * pz) - thick;
      shut = blend(shut, grown(filled, x, y, z, sticks, 0.005), 0.0012);
    }
    // Fingers grow out of the back of the hand, but only touch the palm and the thumb.
    all = blend(all, shut, 0.0011 + 0.0065 * Math.min(1, Math.max(0, (-palm - 0.008) / 0.014)));
    for (let i = 0; i < nails.length; i++) all = Math.min(all, nails[i]!(x, y, z));
    // Nothing is hollow inside the grip, where nobody can look, and the skin closes around it without a gap.
    return blend(all, Math.max(round - GRIP.radius + 0.0012, Math.abs(along - 0.003) - 0.048), 0.006);
  };
}
/** Two cords on the inside of the wrist. */
const innerCords = (skin: Distance, on: (share: number, thumb: number, palm: number) => Vec3) => cords(skin, [0, 0, -1], 0.0026, [
  [[on(0.42, -0.001, 0), -0.0016], [on(0.26, 0.0004, 0), 0.0008], [on(0.12, 0.0014, 0), 0.0015], [on(0.02, 0.0016, 0), 0.0008], [on(-0.05, 0.002, 0), -0.0016]],
  [[on(0.36, 0.0055, 0), -0.0016], [on(0.22, 0.0068, 0), 0.0004], [on(0.1, 0.0078, 0), 0.0009], [on(0.01, 0.0082, 0), -0.001]],
]);

// The claw.
const CLAW_KNUCKLES: readonly Vec3[] = [[0.098, 0.0298, -0.002], [0.102, 0.0098, -0.006], [0.0952, -0.0102, -0.0048], [0.0842, -0.0284, -0.0005]];
/** A finger that is bent so much more at every joint, and turned a little to the side. */
function hanging(knuckle: Vec3, aside: number, bends: readonly number[], lengths: readonly number[], thick: readonly number[], nail: Finger["nail"]): Finger {
  let [angle, at] = [0, knuckle];
  const way: Vec3 = [Math.cos(aside), Math.sin(aside), 0];
  const joints = [knuckle, ...lengths.map((length, i) => {
    angle += bends[i]!;
    at = add(at, add(scale(way, Math.cos(angle)), OUT_OF_PALM, Math.sin(angle)), length);
    return at;
  })];
  return { joints, thick, waist: 0.66, back: add(scale(way, Math.sin(angle)), OUT_OF_PALM, -Math.cos(angle)), nail };
}
const FOUR_HANGING: readonly Finger[] = [
  hanging(CLAW_KNUCKLES[0]!, 0.13, [-0.1, 0.56, 0.42], [0.05, 0.032, 0.0245], [0.0099, 0.0086, 0.0067, 0.0051], { half: 0.0045, beyond: 0.0072, seed: 1.2 }),
  hanging(CLAW_KNUCKLES[1]!, 0.03, [0.08, 0.66, 0.36], [0.055, 0.0365, 0.026], [0.0103, 0.0088, 0.0069, 0.0053], { half: 0.0047, beyond: 0.0044, seed: 2.9 }),
  hanging(CLAW_KNUCKLES[2]!, -0.07, [0.24, 0.8, 0.5], [0.052, 0.035, 0.0255], [0.0097, 0.0084, 0.0066, 0.005], { half: 0.0045, beyond: 0.0078, seed: 4.4 }),
  hanging(CLAW_KNUCKLES[3]!, -0.25, [0.02, 0.6, 0.34], [0.0415, 0.0255, 0.0225], [0.0087, 0.0074, 0.0058, 0.0045], { half: 0.0039, beyond: 0.0056, seed: 5.8 }),
];
const CLAW_THUMB: Finger = {
  joints: [[0.055, 0.0425, 0.0125], [0.085, 0.0585, 0.0245], [0.107, 0.0605, 0.0425]],
  thick: [0.0106, 0.0095, 0.0066], waist: 0.72, back: unit([0.35, 0.86, -0.36]), nail: { half: 0.006, beyond: 0.005, seed: 7.7 },
};

export const CLAW_FINGERS: readonly Finger[] = [...FOUR_HANGING, CLAW_THUMB];

function makeClaw(): Distance {
  const { bones, flesh } = handOf(CLAW_KNUCKLES, { root: [0.021, 0.0195, 0.0062], knuckle: CLAW_THUMB.joints[0]! });
  const arm = forearm(turned(CLAW, subtract(LEFT.elbow, CLAW.wrist)), turned(CLAW, subtract(LEFT.shoulder, CLAW.wrist)));
  const fingers = FOUR_HANGING.map(fingerOf);
  // The skin between the fingers, which reaches a little further than the knuckles.
  const root = (i: number) => between(FOUR_HANGING[i]!.joints[0]!, FOUR_HANGING[i]!.joints[1]!, 0.26);
  const webs = bunch([0, 1, 2].map((i) => stick(root(i), 0.0052, root(i + 1), 0.0052)), 0.004);
  const thumb = fingerOf(CLAW_THUMB);
  const nails = CLAW_FINGERS.map(nailOf);
  const palmOf: Distance = (x, y, z) => grown(grown(grown(9, x, y, z, arm.bones, 0.001), x, y, z, bones, 0.011), x, y, z, flesh, 0.012);
  const pullers = stretchers(palmOf, CLAW_KNUCKLES);
  const inside = innerCords(palmOf, arm.on);

  return (x, y, z) => {
    let all = grown(grown(palmOf(x, y, z), x, y, z, pullers, 0.0035), x, y, z, inside, 0.004);
    all = grown(all, x, y, z, webs, 0.008);
    for (let i = 0; i < fingers.length; i++) all = grown(all, x, y, z, fingers[i]!, 0.0055);
    all = grown(all, x, y, z, thumb, 0.008);
    for (let i = 0; i < nails.length; i++) all = Math.min(all, nails[i]!(x, y, z));
    return all;
  };
}

export const fist: Distance = inWorld(FIST, makeFist());
export const claw: Distance = inWorld(CLAW, makeClaw());
