import { type Bone, Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { MakeThing } from "../things/load-things";
import type { ThingKind, ThingView } from "../things/thing-view";
import { Ribbons } from "./ribbons";

type Point = readonly [x: number, y: number, z: number];

/**
 * Where things are carried: where they touch the shirt, as a bone sees it, how far they are turned there, in radians, and how
 * large they are. The first one is tied to the back, and the others hang on both sides of the belt.
 */
const PLACES: readonly { bone: "chest" | "hips"; at: Point; turn: number; share: number }[] = [
  { bone: "chest", at: [0, 0.03, 0.09], turn: -0.5, share: 1 },
  { bone: "hips", at: [0.11, 0.05, 0.09], turn: 0.3, share: 0.5 },
  { bone: "hips", at: [-0.11, 0.05, 0.09], turn: -0.3, share: 0.5 },
];
/** Where the strap that holds it lies on the shirt, as the chest sees it: from the right shoulder across the chest to the left side, and back up behind what it holds. */
const STRAP: readonly Point[] = [
  [0.119, 0.232, 0.003], [0.078, 0.18, -0.091], [0.019, 0.108, -0.113], [-0.021, 0.059, -0.109], [-0.063, 0.006, -0.128], [-0.123, -0.064, -0.11],
  [-0.19, -0.142, -0.018], [-0.135, -0.077, 0.088], [-0.069, -0.001, 0.106], [-0.027, 0.051, 0.104], [0.013, 0.101, 0.106], [0.083, 0.186, 0.101],
];
/** The same as pieces with a begin, a bend and an end. They only go half of the way to where they bend, so that has to be further out. */
const PIECES: readonly Vector3[] = STRAP.flatMap((_, i) => {
  if (i % 2 === 1) return [];
  const [from, over, to] = [0, 1, 2].map((k) => new Vector3(...STRAP[(i + k) % STRAP.length]!)) as [Vector3, Vector3, Vector3];
  return [from, over.multiplyScalar(2).addScaledVector(from, -0.5).addScaledVector(to, -0.5), to];
});
/** Seconds until something is on their back that they have just picked up. */
const COMES = 0.25;

/** What somebody carries. It goes along with a body that has moved already. For looks only. */
export class OnBack {
  /** The most important thing comes first. */
  carries: readonly ThingKind[] = [];
  private readonly strap: Ribbons;
  private readonly views = new Map<ThingKind, ThingView>();
  /** What was at each of the places last, and how far it has got there, from 0 to 1. */
  private readonly before: { kind: ThingKind | undefined; there: number }[] = PLACES.map(() => ({ kind: undefined, there: 0 }));

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly make: MakeThing,
  ) {
    this.strap = new Ribbons(PIECES.length / 3, {
      uniforms: {}, shines: false, wide: "0.009",
      paint: /* glsl */ `void main() { gl_FragColor = vec4(vec3(0.05, 0.043, 0.034) * (0.3 + 0.7 * sqrt(max(0.0, 1.0 - vAt.y * vAt.y))), 1.0); }`,
    });
    this.shown = false;
    // Its places are in the world, wherever it hangs.
    bones["chest"]!.add(this.strap.mesh);
  }

  /** Whether the person can be seen, until the next update. */
  set shown(value: boolean) {
    if (value) return;
    for (const { group } of this.views.values()) group.visible = false;
    this.strap.mesh.visible = false;
  }

  /** `from` is where the light on it is measured. */
  update(from: Vector3, delta: number): void {
    this.shown = false;
    PLACES.forEach(({ bone, at: [x, y, z], turn, share }, i) => {
      const [kind, before] = [this.carries[i], this.before[i]!];
      if (kind !== before.kind) Object.assign(before, { kind, there: 0 });
      if (!kind) return;
      before.there = Math.min(1, before.there + delta / COMES);
      const view = this.viewOf(kind);
      if (view.group.parent !== this.bones[bone]!) this.bones[bone]!.add(view.group);
      view.group.visible = true;
      view.show(spot.set(x, y, z + view.deep * share), way.setFromEuler(angles.set(0, Math.PI, turn)), share * MathUtils.smootherstep(before.there, 0, 1));
      view.shine(from);
    });
    if (this.carries.length === 0) return;
    const chest = this.bones["chest"]!;
    chest.updateWorldMatrix(true, false);
    this.strap.points.forEach((point, i) => chest.localToWorld(point.copy(PIECES[i]!)));
    this.strap.mesh.visible = true;
  }

  private viewOf(kind: ThingKind): ThingView {
    let view = this.views.get(kind);
    if (!view) this.views.set(kind, (view = this.make(kind)));
    return view;
  }
}

const [spot, way, angles] = [new Vector3(), new Quaternion(), new Euler(0, 0, 0, "ZYX")];
