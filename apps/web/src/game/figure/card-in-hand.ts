import { type Bone, type Group, MathUtils, Quaternion, Vector3 } from "three";
import { type Hands, type Point, pointing } from "./hand";
import { newPlace, placeOf } from "./limb";

/** How the right arm holds a card: up in front of them, or out to a screen. The wrist is seen from the shoulder. */
interface Holding {
  wrist: Point;
  fingers: Point;
  thumb: Point;
  elbow: Point;
}
const CARRIES: Holding = { wrist: [0, -0.16, -0.29], fingers: [-0.3, 0.75, -0.6], thumb: [-0.75, 0.2, 0.6], elbow: [0.6, -1, 0.3] };
const SHOWS: Holding = { wrist: [-0.06, 0.05, -0.46], fingers: [-0.1, 0.75, -0.7], thumb: [-0.8, 0.2, 0.5], elbow: [0.6, -1, 0.1] };
/** Seconds to lift the arm and to lower it, and to hold it out. */
const [LIFTS, LOWERS, REACHES] = [0.35, 0.3, 0.6];
/** From where the fingers touch the card up to its middle, in metres, and how far it leans back, in radians. */
const [ABOVE, LEANS] = [0.03, 0.22];
const UP = new Vector3(0, 1, 0);

/** The card of a friend in the right hand of whoever takes it to a screen. It changes a body that already stands or walks. For looks only. */
export class CardInHand {
  private bears = 0;
  private out = 0;
  private readonly place = newPlace();
  private readonly turns: readonly [Quaternion, Quaternion];

  constructor(
    private readonly bones: Readonly<Record<string, Bone>>,
    private readonly hands: Hands,
  ) {
    this.turns = [CARRIES, SHOWS].map(({ fingers, thumb }) => hands.R.turnOf(pointing(new Vector3(...fingers), new Vector3(...thumb), new Quaternion()), new Quaternion())) as [Quaternion, Quaternion];
  }

  /** `carries` says whether they have one and a hand for it, and `shows` whether they hold it out to a screen. */
  update(carries: boolean, shows: boolean, delta: number): void {
    this.bears = MathUtils.clamp(this.bears + (carries ? delta / LIFTS : -delta / LOWERS), 0, 1);
    this.out = MathUtils.clamp(this.out + (shows ? delta : -delta) / REACHES, 0, 1);
    if (this.bears === 0) return;
    const { bones, place } = this;
    const out = MathUtils.smoothstep(this.out, 0, 1);
    placeOf(bones["chest"]!, place);
    const shoulder = goal.copy(bones["armR"]!.position).applyQuaternion(place.turn).add(place.at);
    // It turns with the chest, but does not lean over with it.
    pole.set(0, 0, -1).applyQuaternion(place.turn);
    ahead.setFromAxisAngle(UP, Math.atan2(-pole.x, -pole.z));
    shoulder.add(pole.set(...CARRIES.wrist).lerp(spot.set(...SHOWS.wrist), out).applyQuaternion(ahead));
    turn.copy(this.turns[0]).slerp(this.turns[1], out).premultiply(ahead);
    this.hands.R.reach(shoulder, turn, pole.set(...CARRIES.elbow).lerp(spot.set(...SHOWS.elbow), out).applyQuaternion(ahead), MathUtils.smoothstep(this.bears, 0, 1));
    this.hands.R.grasp("pinches", 0.75);
  }

  /** Writes where in the world the middle of the card is, and how it is turned. Everything else has to be in its place. */
  read(group: Group, at: Vector3, to: Quaternion): void {
    const hand = this.bones["handR"]!;
    hand.updateWorldMatrix(true, false);
    hand.localToWorld(this.hands.R.spot([0.118, 0.02, 0.05], at));
    to.setFromAxisAngle(UP, group.rotation.y).multiply(turn.setFromAxisAngle(pole.set(1, 0, 0), LEANS));
    at.add(pole.copy(UP).applyQuaternion(to).multiplyScalar(ABOVE));
  }
}

const [goal, spot, pole] = [new Vector3(), new Vector3(), new Vector3()];
const [ahead, turn] = [new Quaternion(), new Quaternion()];
