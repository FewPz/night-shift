// The right leg of the ghost from above the knee down to its bare foot, as a shape. The game mirrors it for the other side.
import { add, dot, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { ball, blend, carve, type Distance, egg } from "../solid";
import { JOINTS } from "./body";
import { type Finger, fingerOf, nailOf } from "./fingers";
import { between, bunch, chain, cords, curve, grown, stick } from "./flesh";

/** The space of the foot, which is turned out a little: to the outside, up, and ahead from the back of the heel. */
const TURN = 0.1;
const OUT: Vec3 = [Math.cos(TURN), 0, Math.sin(TURN)];
const AHEAD: Vec3 = [Math.sin(TURN), 0, -Math.cos(TURN)];
const HEEL: Vec3 = add([JOINTS.ankle[0], 0, JOINTS.ankle[2]], AHEAD, -0.045);
export const inFoot = (at: Vec3): Vec3 => {
  const from = subtract(at, HEEL);
  return [dot(from, OUT), from[1], dot(from, AHEAD)];
};
export const fromFoot = ([x, y, z]: Vec3): Vec3 => add(add(add(HEEL, OUT, x), [0, 1, 0], y), AHEAD, z);
const [ANKLE, KNEE, HIP] = [inFoot(JOINTS.ankle), inFoot(JOINTS.knee), inFoot(JOINTS.hip)];
/** A place beside the shin: how far up from the ankle to the knee, to the outside, and to the front. */
const onShin = (share: number, out: number, front: number): Vec3 => add(between(ANKLE, KNEE, share), [out, -front * 0.19, front]);

/** Skin, bone and what is left of the calf. The shin bone has a sharp edge in front. */
const SHIN = bunch([
  // What is between the bones, so that nothing is open.
  chain([[0, 0.062, 0.042], 0.0215], [onShin(0.1, 0.001, -0.0005), 0.0205], [onShin(0.35, 0.002, -0.0015), 0.0208], [onShin(0.65, 0.0015, -0.003), 0.0265], [onShin(0.95, 0, 0), 0.0325]),
  chain([onShin(0, -0.012, 0.003), 0.0148], [onShin(0.28, -0.0085, 0.009), 0.0126], [onShin(0.6, -0.006, 0.013), 0.0146], [onShin(0.86, -0.003, 0.015), 0.0188], [onShin(0.98, 0, 0.007), 0.0262]),
  chain([onShin(0.12, -0.0065, 0.0165), 0.0052], [onShin(0.45, -0.0035, 0.0238), 0.0052], [onShin(0.8, -0.0015, 0.0308), 0.0062], [onShin(0.88, -0.001, 0.0302), 0.0088]),
  chain([onShin(0, 0.0215, -0.005), 0.0092], [onShin(0.5, 0.0165, -0.006), 0.0088], [onShin(0.9, 0.0235, -0.007), 0.0118]),
  chain([onShin(0.3, -0.005, -0.0125), 0.0118], [onShin(0.52, -0.0095, -0.0185), 0.0178], [onShin(0.7, -0.0122, -0.0208), 0.0222], [onShin(0.95, -0.0135, -0.0165), 0.0172]),
  chain([onShin(0.38, 0.0065, -0.0125), 0.0115], [onShin(0.6, 0.0108, -0.0165), 0.0185], [onShin(0.76, 0.0125, -0.0175), 0.0205], [onShin(0.95, 0.0135, -0.0155), 0.0165]),
], 0.013);
const KNEE_CAP = onShin(1.035, 0.0005, 0.0332);
const THIGH = bunch([
  stick(onShin(1.04, -0.0195, -0.002), 0.0246, onShin(1.04, 0.0185, -0.002), 0.0236),
  chain([onShin(1.03, 0, 0.0025), 0.0305], [between(KNEE, HIP, 0.28), 0.0385], [between(KNEE, HIP, 0.62), 0.052]),
  stick(onShin(1.01, 0, 0.0305), 0.0072, onShin(0.885, -0.001, 0.0312), 0.0078),
], 0.016);

/** From the instep to the balls of the toes, and how thick the bones are there. */
const LONG_BONES: readonly (readonly [from: Vec3, ra: number, to: Vec3, rb: number])[] = [
  [[-0.0135, 0.045, 0.113], 0.0135, [-0.0262, 0.0188, 0.186], 0.0138], [[-0.005, 0.047, 0.114], 0.0112, [-0.0076, 0.0188, 0.193], 0.0104], [[0.004, 0.0425, 0.112], 0.0108, [0.0085, 0.0175, 0.187], 0.0099],
  [[0.0118, 0.0352, 0.107], 0.0106, [0.0225, 0.0164, 0.177], 0.0096], [[0.019, 0.026, 0.099], 0.0106, [0.0352, 0.0146, 0.162], 0.01],
];
const FOOT = bunch([
  // Heel, ankle and instep.
  stick([-0.0015, 0.034, 0.0335], 0.0285, [0.0005, 0.0315, 0.043], 0.0272), chain([[0, 0.104, 0.0485], 0.0225], [[0, 0.068, 0.0525], 0.0252], [[-0.0035, 0.0625, 0.082], 0.0202]),
  ...LONG_BONES.map(([from, ra, to, rb]) => chain([[from[0] * 0.55, 0.062, 0.078], 0.0165], [from, ra], [between(from, to, 0.55), (ra + rb) * 0.42], [to, rb])),
  // Where it stands on the ground: along the outside, and below the toes.
  chain([[0.012, 0.0205, 0.05], 0.0178], [[0.0265, 0.0145, 0.112], 0.0128], [[0.0335, 0.0125, 0.156], 0.0112]),
  // The sole, which is higher on the inside.
  chain([[0.003, 0.0265, 0.052], 0.0205], [[0.01, 0.0245, 0.105], 0.0168], [[0.0125, 0.0165, 0.165], 0.0132]), chain([[-0.0085, 0.034, 0.066], 0.0165], [[-0.008, 0.0345, 0.112], 0.0145], [[-0.0115, 0.0185, 0.17], 0.0135]), chain([[-0.0245, 0.0125, 0.182], 0.0122], [[0.005, 0.0108, 0.183], 0.0106], [[0.031, 0.0108, 0.161], 0.0106]),
], 0.012);
const ACHILLES = bunch([
  // Thin skin between the tendon and the bone.
  chain([[0, 0.07, 0.024], 0.0078], [[0, 0.115, 0.0305], 0.0072], [[0, 0.165, 0.0425], 0.0088]),
  curve(3, [[-0.0005, 0.047, 0.0125], 0.0105], [[-0.0002, 0.078, 0.0125], 0.0072], [[0, 0.118, 0.0195], 0.0066], [[-0.001, 0.176, 0.0325], 0.0088], [onShin(0.36, -0.001, -0.0145), 0.0115])], 0.004);

const nail = (half: number, beyond: number, seed: number): Finger["nail"] => ({ half, beyond, seed });
const toe = (joints: readonly Vec3[], thick: readonly number[], back: Vec3, own: Finger["nail"]): Finger => ({ joints, thick, waist: 0.88, back: unit(back), nail: own });
/** They clutch the floor, and none lies straight beside the next one. */
export const TOES: readonly Finger[] = [
  toe([LONG_BONES[0]![2], [-0.0228, 0.0172, 0.2215], [-0.0188, 0.0128, 0.2462]], [0.0128, 0.0118, 0.0104], [-0.1, 1, 0.12], nail(0.0078, 0.0012, 0.6)),
  toe([LONG_BONES[1]![2], [-0.0056, 0.0272, 0.2135], [-0.0042, 0.0182, 0.2305], [-0.0042, 0.0088, 0.2388]], [0.0092, 0.0082, 0.0074, 0.0068], [0, 0.75, 0.66], nail(0.0049, 0.0018, 2.2)),
  toe([LONG_BONES[2]![2], [0.0114, 0.0248, 0.2045], [0.0132, 0.0165, 0.2205], [0.0126, 0.0083, 0.2278]], [0.0088, 0.0078, 0.007, 0.0065], [0.1, 0.75, 0.66], nail(0.0046, 0.0008, 3.9)),
  toe([LONG_BONES[3]![2], [0.0268, 0.0226, 0.1922], [0.0282, 0.0148, 0.2066], [0.0266, 0.0079, 0.2136]], [0.0084, 0.0074, 0.0066, 0.0062], [0.12, 0.78, 0.62], nail(0.0042, 0.0016, 5.1)),
  toe([LONG_BONES[4]![2], [0.041, 0.0192, 0.1748], [0.0422, 0.0126, 0.1866], [0.0386, 0.0074, 0.1926]], [0.0082, 0.0072, 0.0064, 0.006], [0.3, 0.85, 0.42], nail(0.0036, 0.0004, 6.7)),
];

const soleless: Distance = (x, y, z) => {
  let all = grown(9, x, y, z, SHIN, 0.001);
  all = grown(all, x, y, z, THIGH, 0.012);
  if (y > 0.45) return blend(all, egg(x, y, z, KNEE_CAP, [0.0198, 0.0235, 0.0112]), 0.012);
  all = grown(all, x, y, z, ACHILLES, 0.012);
  if (y > 0.16) return all;
  all = grown(all, x, y, z, FOOT, 0.016);
  // The ankle bones: the outer one lies lower and further back.
  all = blend(all, ball(x, y, z, [-0.0252, 0.0955, 0.051], 0.0122), 0.009);
  return blend(all, egg(x, y, z, [0.0268, 0.0835, 0.0405], [0.0108, 0.0148, 0.0112]), 0.009);
};
/** The cords that pull the toes up, from the front of the ankle on. */
const PULLERS = cords(soleless, [0, -0.86, -0.5], 0.0026, LONG_BONES.map(([, , to], i) => ([[0, -0.0014], [0.18, 0.0009], [0.45, 0.0013], [0.75, 0.0014], [0.96, 0.0004]] as const).map(([share, out]) => [
  between([-0.0075 + i * 0.0032, 0.1, 0.078], [to[0], 0.03, to[2]], share), i === 0 ? out + 0.0006 : out,
] as const)));
const TOE_BONES: { flesh: ReturnType<typeof fingerOf>; nail: Distance }[] = TOES.map((one) => ({ flesh: fingerOf(one), nail: nailOf(one) }));

export const leg: Distance = (wx, wy, wz) => {
  const dx = wx - HEEL[0];
  const dz = wz - HEEL[2];
  const x = dx * OUT[0] + dz * OUT[2];
  const z = dx * AHEAD[0] + dz * AHEAD[2];
  let all = soleless(x, wy, z);
  if (wy > 0.15) return all;
  all = grown(all, x, wy, z, PULLERS, 0.004);
  let toes = 9;
  for (let i = 0; i < TOE_BONES.length; i++) toes = grown(toes, x, wy, z, TOE_BONES[i]!.flesh, 0.0014);
  all = blend(all, toes, 0.006);
  // It stands on the floor with its whole weight.
  all = carve(all, wy - 0.0006, 0.005);
  for (let i = 0; i < TOE_BONES.length; i++) all = Math.min(all, TOE_BONES[i]!.nail(x, wy, z));
  return all;
};
