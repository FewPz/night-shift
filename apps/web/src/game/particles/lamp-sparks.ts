import { IT_BUILDING } from "@night-shift/shared/map";
import { Group, type Vector3 } from "three";
import type { BuildingView } from "../building/building-view";
import { type SparkSource, Sparks } from "../racks/sparks";

/** Out of the end of a tube, down into the room. */
const LAMP: SparkSource = { count: 38, from: [[-0.12, -0.04, -0.03], [0.12, 0, 0.03]], way: [[-1, -1.5, -0.9], [1, 0.6, 1.3]], floor: -3 };

/** How dark a lamp has to have been and how bright it is all of a sudden, as shares of its usual light. */
const [OUT, BACK] = [0.4, 0.8];
/** Metres to a lamp that is worth it, and seconds until the same one may do it again, and until any of them may. */
const [NEAR, RESTS, PAUSE] = [17, 6, 1.4];

type Failing = Pick<BuildingView, "failing" | "burning">;

/** Lamps that fail come back with a bang, and sparks fall out of them. */
export class LampSparks {
  readonly group = new Group();
  private readonly pool = Array.from({ length: 3 }, () => ({ sparks: new Sparks(LAMP), since: Number.NEGATIVE_INFINITY }));
  private readonly states: { dark: boolean; last: number }[];
  private next = 0;
  private last = Number.NEGATIVE_INFINITY;

  constructor(private readonly building: Failing) {
    this.states = building.failing.map(() => ({ dark: false, last: Number.NEGATIVE_INFINITY }));
    this.group.add(...this.pool.map(({ sparks }) => sparks.mesh));
  }

  /** On the clock of the scene, in which the lamps flicker as well. */
  update(seconds: number, eye: Vector3): void {
    this.building.failing.forEach(({ at, zone }, i) => {
      const state = this.states[i]!;
      const burns = this.building.burning(zone);
      if (burns < OUT) state.dark = true;
      if (!state.dark || burns < BACK) return;
      state.dark = false;
      const far = Math.hypot(at[0] - eye.x, (at[1] - eye.y) * 2, at[2] - eye.z);
      if (far > NEAR || seconds - state.last < RESTS || seconds - this.last < PAUSE) return;
      state.last = this.last = seconds;
      const one = this.pool[this.next++ % this.pool.length]!;
      one.since = seconds;
      one.sparks.moveTo(at, IT_BUILDING.data.rooms[zone - 1]!.y);
    });
    for (const { sparks, since } of this.pool) sparks.update(seconds - since);
  }
}
