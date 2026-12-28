import { type Object3D, Quaternion, Vector3 } from "three";
import { type Hold, newEffort, type Workable } from "../figure/at-work";
import { aiming } from "../figure/hand";

const SIDES = ["L", "R"] as const;
/** Metres from the middle of a rack to the hand that is next to its keys and to the other one, and how high above the floor each of them reaches. */
const ASIDE = { near: 0.05, far: 0.18 } as const;
const HEIGHTS = { near: [0.56, 0.66], far: [0.38, 0.54] } as const;
/** The handles of the drives, and how far one is pulled out, in metres. */
const [FACE, PULLED] = [0.268, 0.06];
/** How fast a hand gets to another drive, and pulls it and lets it go again, in shares a second. */
const [FOLLOWS, PULLS] = [9, 3.2];

/** What somebody has their hands on who kneels beside the keys of a rack: the drives of the servers under them. `side` is -1 to the left of the keys. */
export class AtDrives implements Workable {
  readonly effort = newEffort();
  private readonly at = { L: new Vector3(), R: new Vector3() };
  private readonly goals = { L: new Vector3(), R: new Vector3() };
  /** How far each hand is with its pull, from 1 to 0. */
  private readonly pull = { L: 0, R: 0 };
  private next: "L" | "R" = "L";
  /** Seconds until the next pull. */
  private pause = 0;

  constructor(
    /** The front of the rack, which looks to +z. */
    private readonly front: Object3D,
    private readonly side: -1 | 1,
    private readonly rack: Pick<Workable, "isSlammed">,
  ) {
    for (const hand of SIDES) {
      this.choose(hand);
      this.at[hand].copy(this.goals[hand]);
    }
  }

  get isSlammed(): boolean {
    return this.rack.isSlammed;
  }

  /** They pull at a drive, and take another one with the other hand. */
  tap(): void {
    this.pull[this.next] = 1;
    this.next = this.next === "L" ? "R" : "L";
    this.choose(this.next);
  }

  hold(hand: "L" | "R", out: Hold): void {
    const pulled = Math.sin(Math.PI * this.pull[hand]);
    out.at.copy(this.at[hand]).z += PULLED * pulled;
    this.front.localToWorld(out.at);
    aiming(hand, -12, 10, 35, out.turn).premultiply(this.front.getWorldQuaternion(whole));
    [out.shape, out.closes] = ["hooks", 0.35 + 0.65 * pulled];
    if (this.next !== hand) this.effort.sees.copy(out.at);
    this.effort.back = 0.4 * Math.max(...SIDES.map((side) => Math.sin(Math.PI * this.pull[side])));
  }

  /** `works` says whether somebody is there. */
  update(works: boolean, delta: number): void {
    if (!works) return;
    for (const hand of SIDES) {
      this.pull[hand] = Math.max(0, this.pull[hand] - PULLS * delta);
      this.at[hand].lerp(this.goals[hand], 1 - Math.exp(-FOLLOWS * delta));
    }
    this.pause -= delta;
    if (this.pause > 0) return;
    this.tap();
    this.pause = 0.5 + Math.random() * 1.1;
  }

  private choose(hand: "L" | "R"): void {
    const place = (hand === "R") === this.side < 0 ? "near" : "far";
    const [low, high] = HEIGHTS[place];
    this.goals[hand].set(this.side * (ASIDE[place] + (Math.random() - 0.5) * 0.05), low + (high - low) * Math.random(), FACE);
  }
}

const whole = new Quaternion();
