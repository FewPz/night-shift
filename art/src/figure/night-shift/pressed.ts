// Where the cables lie on bare skin. They pressed a pale groove into it, and the blood stands on both sides of it.
import { add, cross, dot, scale, subtract, unit, type Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { step } from "../../noise";
import { color, over, peak } from "../brushes";
import type { Dab } from "../sheet";
import type { Distance } from "../solid";
import { JOINTS, LEFT, RIGHT } from "./body";
import { cloud } from "./dead";
import { insideOf, type Strand } from "./lines";

const BLOODLESS = color("#c9c0a4");
const BRUISE = color("#4a2437");
const CHAFED = color("#5a211a");

/** The middle of a limb at a place along it, which way it goes there, and what it is wound around: at most so far from the middle. */
interface Limb { at: (along: number) => readonly [middle: Vec3, way: Vec3]; front: Vec3; reach: number }
const NAPE_BELOW: Vec3 = [0, 1.44, -0.012];
const NAPE_WAY = unit(subtract([0, 1.52, -0.145], NAPE_BELOW));
const SHIN = unit(subtract(JOINTS.ankle, JOINTS.knee));
const arm = ({ shoulder, upper, elbow, fore }: typeof LEFT): Limb => ({
  at: (along) => (along < 0.34 ? [add(shoulder, upper, along), upper] : [add(elbow, fore, along - 0.34), fore]), front: [0, 0, -1], reach: 0.07,
});
const LIMBS = {
  neck: { at: (along) => [add(NAPE_BELOW, NAPE_WAY, along), NAPE_WAY], front: [0, -1, 0], reach: 0.085 },
  chest: { at: (height) => [[0, height, 0.05 - (height - 1.28) * 0.417], [0, 1, 0]], front: [0, 0, -1], reach: 0.16 },
  armL: arm(LEFT), armR: arm(RIGHT),
  shin: { at: (along) => [add(JOINTS.knee, SHIN, along), SHIN], front: [0, 0, -1], reach: 0.09 },
} satisfies Record<string, Limb>;

/** A place on the skin of a limb. Turns are counted from its front over the right side of the body, as the cables count them. */
export function onLimb(shape: Distance, name: keyof typeof LIMBS, along: number, turn: number): Vec3 {
  const { at, front, reach } = LIMBS[name];
  const [middle, way] = at(along);
  const ahead = unit(add(front, way, -dot(front, way)));
  const across = unit(cross(ahead, way));
  const out = add(scale(ahead, Math.cos(turn * 2 * Math.PI)), across, Math.sin(turn * 2 * Math.PI) * Math.sign(across[0]));
  let far = reach;
  for (let i = 0; i < 40 && far > 0; i++) {
    const space = shape(...add(middle, out, far));
    if (space < 0.0002) break;
    far -= space;
  }
  return add(middle, out, far);
}
/** The line of a cable that is wound around a limb through these places. */
export const wound = (shape: Distance, name: keyof typeof LIMBS, way: readonly (readonly [along: number, turn: number])[]): Strand => {
  const points = way.slice(1).flatMap(([along, turn], i) => {
    const [along0, turn0] = way[i]!;
    const count = Math.ceil(Math.abs(turn - turn0) * 40 + Math.abs(along - along0) * 60);
    return Array.from({ length: count }, (_, n) => onLimb(shape, name, along0 + ((along - along0) * n) / count, turn0 + ((turn - turn0) * n) / count));
  });
  return { points, thick: points.map(() => 0) };
};

export interface Pressed { height: Distance; paint: (dab: Dab, at: Vec3) => void }
/** `firmly` is how hard they press, from 0 to 1. */
export function pressed(cables: readonly Strand[], firmly = 1): Pressed {
  const beside = insideOf(cables, 0.013);
  return {
    height: (x, y, z) => {
      const far = -beside(x, y, z);
      return far > 0.012 ? 0 : firmly * (0.0005 * peak(far, 0.0068, 0.0026) - 0.0009 * step(0.005, 0.002, far));
    },
    paint: (dab, at) => {
      const far = -beside(...at);
      if (far > 0.0125) return;
      const [x, y, z] = at;
      const uneven = cloud(x * 120, y * 120, z * 120, 91);
      over(dab, BRUISE, firmly * peak(far, 0.0066 + 0.002 * (uneven - 0.5), 0.0028) * (0.3 + 0.62 * step(0.25, 0.7, uneven)));
      over(dab, BLOODLESS, firmly * step(0.0046, 0.0026, far) * 0.62);
      // It rubbed whenever he moved.
      over(dab, CHAFED, firmly * peak(far, 0.0042, 0.0014) * step(0.55, 0.75, cloud(x * 85, y * 85, z * 85, 92)) * 0.85);
    },
  };
}
