import { type Bone, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import type { Vec3 } from "../building/mesh";
import { Ground } from "./footing";
import { newPlace, placeOf } from "./limb";

const { clamp, lerp, smoothstep } = MathUtils;

/** Longest step that is taken at once, in seconds, how far a leg can get in it, in metres, and how often the threads are pulled straight in each. */
const [STEP, STRIDE, PULLS] = [1 / 100, 0.025, 4];
/** Steps in which it goes along to where the body is before anybody sees it, and in which it comes to rest there. */
const [GOES, RESTS] = [60, 60];
const GRAVITY = 9.8;
/** How strongly it goes back to the shape that it was sewn in, for every metre that it is away from it, up to so many metres. */
const [SHAPE, BENT] = [34, 0.12];
/** How fast it comes to rest on the body that carries it, and how much the air holds it back. */
const [CALM, AIR] = [3.4, 0.9];
/** So much narrower it gets when its pleats are pushed together, and so much wider when they open, below the hips and at its hem. Knees that are far apart open them more, as they only hold so strongly. */
const [SHUT, OPEN, PLEATS] = [0.72, [1.15, 1.55], 0.5] as const;
/** Nothing of it comes nearer to the hips than this share of the cloth between them, at its sides, and so much more in front and less behind. Otherwise it would slide up over a raised knee. */
const NEAR = [0.65, 0.1] as const;
/** How far it goes along with slow legs that it lies on, and with fast ones, on which it slides. They are slow and fast at so many metres per second. */
const [CLINGS, SPEEDS] = [[0.8, 0.3], [1, 4]] as const;
/** How much of its speed it loses on the floor. */
const RUBS = 0.6;
/** The lowest that it gets. */
const FLOOR = 0.012;

/** Something that is as broad as the body, from a place on one bone down to a place on the next, and how thick it is at both, with half a pleat on it. */
interface Plate {
  from: string;
  at: Vec3;
  to: string;
  end: Vec3;
  thick: readonly [above: number, below: number];
}
/** What is in it: hips, thighs and shins. Cloth hangs over both legs and not between them, so each pair is one plate. */
const INSIDE: readonly Plate[] = [
  { from: "hips", at: [0.07, 0, 0.012], to: "hips", end: [0.07, -0.07, 0.03], thick: [0.094, 0.094] },
  { from: "leg", at: [-0.014, -0.01, 0.006], to: "knee", end: [0, 0.02, 0.012], thick: [0.112, 0.095] },
  { from: "knee", at: [0, 0, 0.022], to: "foot", end: [0, 0.03, 0.004], thick: [0.095, 0.08] },
];
/** Between the legs it hangs through a little, so plates are thinner there. */
const THIN = 0.65;
/** What is on the wrong side of a plate, no further than so many metres, comes back through it, but only so many metres at once, and less in this share of the plate at its edges. */
const [DEEP, BACK, EDGE] = [0.2, 0.04, 0.2];
/** Legs that are nearer than this to one another have no clear front, and none at all when they cross. In metres, times the width of the hips. */
const CROSSED = 0.15 * 0.14;
/** A long step turns a plate, and what hangs behind it then belongs beside the leg that is further back. So far it turns at most, as a tangent, and so many metres past its line it is clear on which side something belongs. */
const [TURNS, CLEAR] = [0.75, 0.04];
/** Numbers for a plate: its left upper corner, the ways from there to the right and down, and what has to be added to them for the last corner. */
const PLATE = 12;

const UP = new Vector3(0, 1, 0);
/** The floor of somebody who has not moved yet. */
const HOME = new Ground();
const [here, upright] = [newPlace(), new Quaternion()];
const corners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()] as const;
const [v, across, down, out] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const basis = new Matrix4();
/** Which share of the way from a place, by the length of that way, is nearest to a point. */
const nearest = (x: number, y: number, z: number, lx: number, ly: number, lz: number) => clamp((x * lx + y * ly + z * lz) / Math.max(lx * lx + ly * ly + lz * lz, 1e-9), 0, 1);

/**
 * A skirt that hangs by its own weight. It is a net of knots around the legs, of which the first ring stays on the hips. The others
 * hang on nothing, and are put in their places when everything else is in its own.
 */
export class Skirt {
  /** Its knots, ring after ring, and how many a ring has. */
  private readonly bones: readonly Bone[];
  private readonly around: number;
  /** Where they are on the standing figure and where they are now, as the figure sees it, and what undoes how the cloth lies there at rest. */
  private readonly made: readonly Vector3[];
  private readonly now: readonly Vector3[];
  private readonly rests: readonly Quaternion[];
  private readonly home: Vector3;
  /** Everything from here on is on the floor that the figure walks over. Where they are, where they were a step before, and how fast they are. */
  private readonly at: Float64Array;
  private readonly was: Float64Array;
  private readonly speed: Float64Array;
  /** Where their shape wants them, and where it wanted them in the frame before. */
  private readonly wants: Float64Array;
  private readonly wanted: Float64Array;
  /** The plates now, in the frame before, and in the step between them. */
  private readonly plates = new Float64Array(INSIDE.length * PLATE);
  private readonly before = new Float64Array(INSIDE.length * PLATE);
  private readonly inside = new Float64Array(INSIDE.length * PLATE);
  /** Metres to the next one around, to the one above, and to the hips, at least and at most. */
  private readonly wide: readonly number[];
  private readonly long: readonly number[];
  private readonly near: readonly number[];
  private readonly whole: readonly number[];
  /** Which knots of a ring belong to the right of both legs, 1, or to the left, -1. The others belong in front of them or behind. Legs can be so fast that they would go through. */
  private readonly sides: readonly number[];
  /** The way to the back, as the hips see it, as long as they are wide. */
  private readonly back = new Vector3();
  /** What a knot lies on, counted from 1 on, and where on it, to the right and down. */
  private readonly lain: Uint8Array;
  private readonly spots: Float64Array;
  private hangs = false;

  constructor(private readonly all: Readonly<Record<string, Bone>>) {
    const names = Object.keys(all).filter((name) => name.startsWith("skirt"));
    this.around = names.filter((name) => name.startsWith("skirt0-")).length;
    this.bones = names.map((_, i) => all[`skirt${Math.floor(i / this.around)}-${i % this.around}`]!);
    this.home = all["hips"]!.position.clone();
    this.made = this.bones.map((bone) => placeOf(bone, here).at.clone());
    this.now = this.made.map((at) => at.clone());
    this.rests = this.made.map((_, i) => this.lies(i, new Quaternion()).invert());
    const { made, around, bones: { length } } = this;
    [this.at, this.was, this.speed, this.wants, this.wanted] = [1, 2, 3, 4, 5].map(() => new Float64Array(length * 3)) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array];
    this.wide = made.map((at, i) => at.distanceTo(made[this.beside(i, 1)]!));
    this.long = made.map((at, i) => (i < around ? 0 : at.distanceTo(made[i - around]!)));
    this.whole = made.map((_, i) => this.long.reduce((sum, long, k) => (k <= i && (i - k) % around === 0 ? sum + long : sum), 0));
    this.sides = made.slice(0, around).map(({ x, z }) => (Math.abs(z) < 0.03 ? Math.sign(x) : 0));
    this.near = this.whole.map((far, i) => far * (NEAR[0] - (this.sides[i % around] ? 0 : NEAR[1] * Math.sign(made[i % around]!.z))));
    this.lain = new Uint8Array(length);
    this.spots = new Float64Array(length * 2);
    this.carry(HOME);
  }

  /** Follows a body that has moved already. */
  update(ground: Ground, delta: number): void {
    const { at, wanted, plates, before } = this;
    if (!this.hangs) {
      // From how somebody stands who has not moved yet.
      this.carry(HOME);
      at.set(wanted);
      for (let step = 1; step <= GOES + RESTS; step++) this.swing(Math.min(1, step / GOES), STEP, 0, CLINGS[0]);
      for (let i = 0; i < at.length; i += 3) ground.toFloor(v.fromArray(at, i)).toArray(at, i);
      this.carry(ground);
      this.hangs = true;
    }
    this.carry(ground);
    const time = Math.min(delta, 0.1);
    const far = plates.reduce((most, now, i) => Math.max(most, Math.abs(now - before[i]!)), 0);
    const steps = time > 0 ? Math.ceil(Math.max(time / STEP, far / STRIDE)) : 0;
    // Who jumps into another pose would throw it off with a real step.
    const step = Math.max(time / steps, 1 / 300);
    const clings = lerp(...CLINGS, smoothstep(far / time, ...SPEEDS));
    for (let k = 1; k <= steps; k++) this.swing(k / steps, step, 1 / (step * steps), clings);
    this.pose(ground);
  }

  private beside(i: number, by: number): number {
    const { around } = this;
    return i - (i % around) + (((i % around) + by + around) % around);
  }

  /** How the cloth lies at a knot, by where the ones beside it are. */
  private lies(i: number, to: Quaternion): Quaternion {
    const { around, now } = this;
    down.subVectors(now[i < around ? i : i - around]!, now[i + around < now.length ? i + around : i]!).normalize();
    across.subVectors(now[this.beside(i, 1)]!, now[this.beside(i, -1)]!);
    across.addScaledVector(down, -across.dot(down)).normalize();
    return to.setFromRotationMatrix(basis.makeBasis(across, down, out.crossVectors(across, down)));
  }

  /** Works out where hips and legs are now. */
  private carry(ground: Ground): void {
    const { made, wants, wanted, around, plates, before, all, home } = this;
    wanted.set(wants);
    before.set(plates);
    INSIDE.forEach(({ from, at, to, end }, i) => {
      const [left, right, below, last] = corners;
      for (const [name, [x, y, z], ...pair] of [[from, at, left, right], [to, end, below, last]] as const) {
        pair.forEach((corner, k) => {
          placeOf(all[name + "LR"[k]!] ?? all[name]!, here);
          ground.toFloor(corner.set(k ? x : -x, y, z).applyQuaternion(here.turn).add(here.at));
        });
      }
      last.sub(below).sub(right.sub(left));
      [left, right, below.sub(left), last].forEach((part, k) => part.toArray(plates, i * PLATE + k * 3));
    });
    placeOf(all["hips"]!, here);
    // It hangs down the way it was made however the hips lean, until they lie on the floor.
    v.set(1, 0, 0).applyQuaternion(here.turn);
    upright.setFromAxisAngle(UP, Math.atan2(-v.z, v.x));
    upright.slerp(here.turn, 1 - smoothstep(v.set(0, 1, 0).applyQuaternion(here.turn).y, 0.3, 0.8));
    made.forEach((at, i) => {
      const top = made[i % around]!;
      v.subVectors(top, home).applyQuaternion(here.turn).add(here.at);
      if (i >= around) v.add(across.subVectors(at, top).applyQuaternion(upright));
      ground.toFloor(v).toArray(wants, i * 3);
    });
  }

  /** Takes a step, which ends after a share of this frame. `rate` is one over the seconds that the frame takes, or 0 if nothing moves. */
  private swing(share: number, time: number, rate: number, clings: number): void {
    const { at, was, speed, wants, wanted, around, wide, long, near, whole, plates, before, inside, back, lain, spots } = this;
    const { length } = wide;
    for (let k = 0; k < inside.length; k++) inside[k] = lerp(before[k]!, plates[k]!, share);
    across.fromArray(inside, 3);
    back.crossVectors(down.fromArray(inside, 6), across).setLength(across.length());
    was.set(at);
    const keeps = Math.exp(-(CALM + AIR) * time);
    const along = (rate * CALM) / (CALM + AIR);
    for (let n = 0; n < length * 3; n += 3) {
      const x = lerp(wanted[n]!, wants[n]!, share) - at[n]!;
      const y = lerp(wanted[n + 1]!, wants[n + 1]!, share) - at[n + 1]!;
      const z = lerp(wanted[n + 2]!, wants[n + 2]!, share) - at[n + 2]!;
      if (n < around * 3) {
        at[n] = at[n]! + x;
        at[n + 1] = at[n + 1]! + y;
        at[n + 2] = at[n + 2]! + z;
        continue;
      }
      // What lies on a leg stays there.
      const back = lain[n / 3] ? 0 : SHAPE * Math.min(1, BENT / Math.max(Math.sqrt(x * x + y * y + z * z), 1e-6)) * time;
      for (let k = 0; k < 3; k++) {
        const goes = (wants[n + k]! - wanted[n + k]!) * along;
        const by = k === 0 ? x * back : k === 1 ? y * back - GRAVITY * time : z * back;
        at[n + k] = at[n + k]! + (goes + (speed[n + k]! + by - goes) * keeps) * time;
      }
    }
    lain.fill(0);
    for (let pull = 0; pull < PULLS; pull++) {
      for (let i = around; i < length; i++) {
        const [above, next] = [i - around, this.beside(i, 1)];
        const [wideHere, longHere] = [wide[i]!, long[i]!];
        this.hold(i % around, i, near[i]!, whole[i]!, 1);
        this.hold(above, i, longHere * 0.75, longHere, 1);
        this.hold(i, next, wideHere * SHUT, wideHere * lerp(...OPEN, i / length), PLEATS);
        const most = Math.hypot(wideHere * 1.25, longHere);
        this.hold(above, next, longHere * 0.8, most, 0.5);
        this.hold(next - around, i, longHere * 0.8, most, 0.5);
        // It bends in large folds only.
        this.hold(i, this.beside(i, 2), wideHere * 1.35, 9, 0.3);
        if (i >= around * 2) this.hold(i - around * 2, i, longHere * 1.65, 9, 0.25);
      }
    }
    for (let i = around; i < length; i++) this.clear(i, this.beside(i, 1), i - around, this.beside(i, 1) - around, 1);
    for (let i = length - around; i < length; i++) this.clear(i, this.beside(i, 1), i, this.beside(i, 1), 1);
    for (let i = around; i < length; i++) this.clear(i, i, i, i, 0.5);
    for (let i = around; i < length; i++) {
      const plate = (lain[i]! - 1) * PLATE;
      for (let k = 0; k < 3; k++) {
        const n = i * 3 + k;
        let fast = (at[n]! - was[n]!) / time;
        if (plate >= 0) {
          const goes = (part: number) => (plates[plate + part + k]! - before[plate + part + k]!) * rate;
          const [right, below] = [spots[i * 2]!, spots[i * 2 + 1]!];
          fast = lerp(fast, goes(0) + goes(3) * right + (goes(6) + goes(9) * right) * below, clings);
          at[n] = was[n]! + fast * time;
        }
        if (k !== 1 && at[i * 3 + 1]! <= FLOOR) fast *= 1 - RUBS;
        speed[n] = fast;
      }
    }
  }

  /** Brings two knots between two distances. The first ring does not move. */
  private hold(a: number, b: number, least: number, most: number, strength: number): void {
    const { at, around } = this;
    const [i, j] = [a * 3, b * 3];
    const [x, y, z] = [at[j]! - at[i]!, at[j + 1]! - at[i + 1]!, at[j + 2]! - at[i + 2]!];
    const far = Math.sqrt(x * x + y * y + z * z);
    if (far >= least && far <= most) return;
    const by = ((far - clamp(far, least, most)) / Math.max(far, 1e-6)) * strength;
    const free = a < around ? 0 : b < around ? 1 : 0.5;
    at[i] = at[i]! + x * by * free;
    at[i + 1] = at[i + 1]! + y * by * free;
    at[i + 2] = at[i + 2]! + z * by * free;
    at[j] = at[j]! - x * by * (1 - free);
    at[j + 1] = at[j + 1]! - y * by * (1 - free);
    at[j + 2] = at[j + 2]! - z * by * (1 - free);
  }

  /** Pushes the middle of four knots, of which some can be the same, out of the body and up from the floor. */
  private clear(a: number, b: number, c: number, d: number, strength: number): void {
    const { at, inside, back, made, around, sides } = this;
    const x = (at[a * 3]! + at[b * 3]! + at[c * 3]! + at[d * 3]!) / 4;
    const y = (at[a * 3 + 1]! + at[b * 3 + 1]! + at[c * 3 + 1]! + at[d * 3 + 1]!) / 4;
    const z = (at[a * 3 + 2]! + at[b * 3 + 2]! + at[c * 3 + 2]! + at[d * 3 + 2]!) / 4;
    let px = x, py = y, pz = z;
    // Between two of them it is in front or behind.
    const one = (sides[a % around] ? b : a) % around;
    const [side, home] = [sides[one]!, made[one]!];
    for (let k = 0; k < inside.length; k += PLATE) {
      const qx = px - inside[k]!, qy = py - inside[k + 1]!, qz = pz - inside[k + 2]!;
      let right = 0.5, below = 0.5, rx = 0, ry = 0, rz = 0, dx = 0, dy = 0, dz = 0;
      // The nearest place on it is found by going down and to the right by turns.
      for (let turn = 0; turn < 2; turn++) {
        dx = inside[k + 6]! + inside[k + 9]! * right;
        dy = inside[k + 7]! + inside[k + 10]! * right;
        dz = inside[k + 8]! + inside[k + 11]! * right;
        below = nearest(qx - inside[k + 3]! * right, qy - inside[k + 4]! * right, qz - inside[k + 5]! * right, dx, dy, dz);
        rx = inside[k + 3]! + inside[k + 9]! * below;
        ry = inside[k + 4]! + inside[k + 10]! * below;
        rz = inside[k + 5]! + inside[k + 11]! * below;
        right = nearest(qx - inside[k + 6]! * below, qy - inside[k + 7]! * below, qz - inside[k + 8]! * below, rx, ry, rz);
      }
      const ox = qx - inside[k + 6]! * below - rx * right, oy = qy - inside[k + 7]! * below - ry * right, oz = qz - inside[k + 8]! * below - rz * right;
      const far = Math.sqrt(ox * ox + oy * oy + oz * oz);
      if (far > DEEP) continue;
      const { thick } = INSIDE[k / PLATE]!;
      const least = lerp(thick[0], thick[1], below) * (1 - (1 - THIN) * 4 * right * (1 - right));
      // The way to where it belongs: straight out of the plate, or past one of the legs.
      const apart = rx * inside[3]! + ry * inside[4]! + rz * inside[5]!;
      const faces = side ? 0 : home.x * clamp((rx * back.x + ry * back.y + rz * back.z) / Math.max(apart, 1e-6), -TURNS, TURNS) - home.z;
      const front = Math.sign(faces);
      const nx = front ? (ry * dz - rz * dy) * front : rx * side, ny = front ? (rz * dx - rx * dz) * front : ry * side, nz = front ? (rx * dy - ry * dx) * front : rz * side;
      const long = Math.sqrt(nx * nx + ny * ny + nz * nz);
      let wx = ox, wy = oy, wz = oz, by = least / Math.max(far, 1e-6) - 1;
      if (right > 0 && right < 1 && below > 0 && below < 1 && long > 1e-3 && (side || ox * nx + oy * ny + oz * nz < 0)) {
        [wx, wy, wz] = [nx, ny, nz];
        const inner = Math.min(below, 1 - below, side ? EDGE : Math.min(right, 1 - right)) / EDGE;
        by = Math.min(BACK * clamp(Math.min(inner, apart / CROSSED, side ? 1 : Math.abs(faces) / CLEAR), 0, 1), side ? thick[1] + long * (side > 0 ? 1 - right : right) : least + far) / long;
      }
      if (by <= 0) continue;
      px += wx * by;
      py += wy * by;
      pz += wz * by;
      if (a === b && a === c) {
        this.lain[a] = k / PLATE + 1;
        this.spots[a * 2] = right;
        this.spots[a * 2 + 1] = below;
      }
    }
    py = Math.max(py, FLOOR);
    if (px === x && py === y && pz === z) return;
    for (const knot of [a, b, c, d]) {
      if (knot < around) continue;
      at[knot * 3] = at[knot * 3]! + (px - x) * strength;
      at[knot * 3 + 1] = at[knot * 3 + 1]! + (py - y) * strength;
      at[knot * 3 + 2] = at[knot * 3 + 2]! + (pz - z) * strength;
    }
  }

  private pose(ground: Ground): void {
    const { bones, now, at, around, rests } = this;
    now.forEach((place, i) => ground.fromFloor(place.fromArray(at, i * 3)));
    for (let i = around; i < bones.length; i++) {
      bones[i]!.position.copy(now[i]!);
      this.lies(i, bones[i]!.quaternion).multiply(rests[i]!);
    }
  }
}
