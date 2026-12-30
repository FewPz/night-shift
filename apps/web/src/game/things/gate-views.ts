import type { Barrier } from "@night-shift/shared";
import { type Gate, GATES } from "@night-shift/shared/map";
import { AdditiveBlending, BoxGeometry, type BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, TubeGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LINES, pulledAt } from "../match/gate-work";

/** Metres from the side of a doorway to the middle of the post there, and how high that is. */
const [INSIDE, HIGH] = [0.045, 1.42];
/** How bright the lamp on a post is, and how much brighter for somebody who carries what goes up there. */
const LAMP = { color: new Color("#b07bff"), usual: 0.35, wanted: 1.6 } as const;
/** How far a line hangs down in its middle, half as thick as it is, and how often the thread goes around it. */
const [SAGS, THICK, TURNS] = [0.035, 0.0065, 26];
/** Seconds in which it falls down when it is broken, or over. */
const FALLS = 0.45;
const [CABLE, THREAD] = [new Color("#1d4f9e"), new Color("#f2efe4")];

/** One post on the floor, with an eye for every line. */
function postOf(): BufferGeometry {
  const parts = [new BoxGeometry(0.04, HIGH, 0.04).translate(0, HIGH / 2, 0), new BoxGeometry(0.085, 0.02, 0.15).translate(0, 0.01, 0)];
  for (const high of LINES) parts.push(new BoxGeometry(0.06, 0.03, 0.06).translate(0, high, 0));
  return mergeGeometries(parts)!;
}

/** A cable from -1 to 1 along x, with white thread around it. */
function lineOf(): BufferGeometry {
  const points = Array.from({ length: 9 }, (_, i) => i / 4 - 1).map((x) => new Vector3(x, -SAGS * (1 - x * x), 0));
  const [long, round] = [150, 6];
  const tube = new TubeGeometry(new CatmullRomCurve3(points), long, THICK, round);
  const colors: number[] = [];
  for (let i = 0; i <= long; i++) for (let k = 0; k <= round; k++) colors.push(...(((i / long) * TURNS + k / round) % 1 < 0.6 ? THREAD : CABLE).toArray());
  return tube.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

interface Strung {
  readonly group: Group;
  readonly lines: readonly Mesh[];
  /** How much of the time to tie it is over, and seconds since it fell, or less than 0. */
  share: number;
  fallen: number;
}

/** What there is at every moment. */
export interface AtGates {
  /** The gates with a cable, and those where somebody ties one, with how much of the time is over. */
  tied: Iterable<string>;
  begun: Iterable<[gateId: string, share: number]>;
  /** What the player carries that goes up at a gate, and the gate where it would. */
  carries: Barrier | undefined;
  offered: string;
}

/** The posts at both sides of all gates, the cables between them, and how something would look there. */
export class GateViews {
  readonly group = new Group();
  private readonly lamps = new MeshBasicMaterial({ color: LAMP.color });
  private readonly strung = new Map<string, Strung>();
  /** What can be seen before it is there. */
  private readonly shades: Readonly<Record<Barrier, Group>>;

  constructor() {
    const steel = new MeshLambertMaterial({ color: "#8b9198", emissive: "#14171c" });
    const posts = new InstancedMesh(postOf(), steel, GATES.length * 2);
    const lamps = new InstancedMesh(new BoxGeometry(0.056, 0.07, 0.056).translate(0, HIGH + 0.035, 0), this.lamps, GATES.length * 2);
    GATES.forEach((gate, i) => {
      for (const side of [0, 1]) {
        const off = (gate.half - INSIDE) * (side ? 1 : -1);
        at.makeRotationY(turnOf(gate)).setPosition(gate.x + (gate.alongX ? off : 0), gate.y, gate.z + (gate.alongX ? 0 : off));
        posts.setMatrixAt(i * 2 + side, at);
        lamps.setMatrixAt(i * 2 + side, at);
      }
    });
    posts.receiveShadow = true;
    this.group.add(posts, lamps);

    const line = lineOf();
    const cable = new MeshLambertMaterial({ vertexColors: true, emissive: "#4b4e57" });
    const lines = (looks: MeshLambertMaterial | MeshBasicMaterial) => LINES.map((high) => {
      const mesh = new Mesh(line, looks);
      mesh.position.y = high;
      return mesh;
    });
    for (const gate of GATES) {
      const all = lines(cable);
      const group = place(new Group().add(...all), gate);
      this.group.add(group);
      this.strung.set(gate.id, { group, lines: all, share: 0, fallen: -1 });
    }
    const shine = (color: string, opacity: number) => new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    this.shades = {
      trap: new Group().add(...lines(shine("#c9a4ff", 0.75)), new Mesh(new PlaneGeometry(2, 0.75).translate(0, LINES[1], 0), shine("#b07bff", 0.07))),
      firewall: new Group().add(new Mesh(new PlaneGeometry(2, 2.1).translate(0, 1.05, 0), shine("#ff7a2a", 0.2))),
    };
    for (const shade of Object.values(this.shades)) {
      shade.visible = false;
      this.group.add(shade);
    }
  }

  update({ tied, begun, carries, offered }: AtGates, seconds: number, delta: number): void {
    this.lamps.color.copy(LAMP.color).multiplyScalar(carries ? LAMP.wanted * (0.75 + 0.25 * Math.sin(seconds * 3)) : LAMP.usual);
    const shares = new Map(begun);
    for (const id of tied) shares.set(id, 1);
    for (const [id, one] of this.strung) {
      const share = shares.get(id);
      if (share !== undefined) [one.share, one.fallen] = [share, -1];
      else if (one.share > 0) {
        one.fallen = Math.max(0, one.fallen) + delta;
        if (one.fallen > FALLS) one.share = 0;
      }
      one.group.visible = one.share > 0;
      if (one.group.visible) one.lines.forEach((line, i) => hang(line, i, one));
    }
    for (const [kind, shade] of Object.entries(this.shades)) {
      const gate = kind === carries && offered ? GATES.find(({ id }) => id === offered) : undefined;
      shade.visible = gate !== undefined;
      if (gate) place(shade, gate);
    }
  }
}

/** Puts one line where it is: between two hands, from post to post, or on its way to the floor. */
function hang(line: Mesh, i: number, { share, fallen }: Strung): void {
  const pulled = pulledAt(share, i);
  const down = Math.max(0, fallen);
  line.visible = pulled > 0.01;
  line.scale.x = pulled * (1 - 0.5 * MathUtils.smoothstep(down, 0, FALLS));
  line.position.y = Math.max(0.05, LINES[i]! - 4.9 * down * down);
}

const at = new Matrix4();
const turnOf = ({ alongX }: Gate): number => (alongX ? 0 : Math.PI / 2);
/** Everything in it goes from -1 to 1 along x, which is from post to post. */
function place(group: Group, gate: Gate): Group {
  group.position.set(gate.x, gate.y, gate.z);
  group.rotation.y = turnOf(gate);
  group.scale.x = gate.half - INSIDE;
  return group;
}
