import { PARTS, type Part } from "@night-shift/shared";
import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, MathUtils, Quaternion, Sphere, Sprite, SpriteMaterial, Vector3 } from "three";
import { RACK } from "../building/furniture/rack";
import { PARTS as FINISHES } from "../building/finishes";
import { softSpot } from "../boxes/lamp-glow";
import { type MeshData, MeshWriter, type Vec3 } from "../building/mesh";
import { box, tube } from "../building/shapes";
import type { BuildingUniforms } from "../building/uniforms";
import { MATERIALS, type MaterialName } from "../figure/format";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";

// The drives and cables that bring a server back. They are the ones that lie in an equipment box, taken out of its model.

/** The bones of an equipment box that they hang on. */
const BONES: Record<Part, string> = { usb: "usb1", lan: "lan" };
/** Half the length of a drive from its middle to the front of its case. What comes after that goes into the socket. */
const CASE = 0.018;
/** The way of a cable from the socket of a rack to the port where the network goes on. */
const CORD: readonly Vec3[] = [
  [RACK.sockets.lan[0], RACK.sockets.lan[1], RACK.sockets.lan[2] + 0.012], [0.151, 1.394, 0.306], [0.163, 1.352, 0.338], [0.205, 1.352, 0.345], [0.243, 1.44, 0.318],
  [0.25, 1.6, 0.302], [0.232, 1.73, 0.306], [0.204, 1.778, 0.292], [RACK.port[0], RACK.port[1], RACK.port[2] + 0.012],
];

const REACH = new Sphere(new Vector3(), 0.2);
const AROUND = new Quaternion(0, 1, 0, 0);

/** A drive or a cable that lies somewhere, with its middle at the middle of the `group`. A drive has its plug to +z, and without its tag nothing hangs on it. */
export class PartView {
  private readonly puppet: Puppet;
  readonly group: Group;

  constructor(readonly kind: Part, figure: Figure, building: BuildingUniforms, light: LightAround, tagged = true) {
    const bone = figure.bones.findIndex(({ name }) => name === BONES[kind]);
    const { body } = figure;
    const [skin, material] = [body.getAttribute("skinIndex"), body.getAttribute("aMaterial")];
    const isPart = (corner: number) => skin.getX(corner) === bone && (tagged || material.getX(corner) !== MATERIALS.indexOf("paper"));
    this.puppet = new Puppet({ ...figure, body: only(body, isPart) }, building, light, REACH);
    this.group = this.puppet.group;
    const [x, y, z] = figure.bones[bone]!.at;
    this.puppet.bones["base"]!.position.set(-x, -y, -z);
  }

  /** `from` is where its light is measured. */
  shine(from?: Vector3): void {
    this.puppet.shine(from);
  }
}

/** The drive and the cable in the sockets of a rack, once somebody has brought them. The rack looks to +z. */
export class Plugged {
  private readonly usb: PartView;
  private readonly cord: Puppet;

  constructor(private readonly rack: Group, figure: Figure, building: BuildingUniforms, light: LightAround) {
    this.usb = new PartView("usb", figure, building, light, false);
    this.cord = new Puppet(cordOf(figure), building, light, new Sphere(new Vector3(0.2, 1.55, 0.35), 0.45));
    rack.getWorldPosition(this.cord.group.position);
    rack.getWorldQuaternion(this.cord.group.quaternion);
    // Its plug looks into the rack.
    this.usb.group.quaternion.copy(this.cord.group.quaternion).multiply(AROUND);
  }

  get groups(): readonly Group[] {
    return [this.usb.group, this.cord.group];
  }

  /** `out` is how far each of them is out of its socket, in metres. One that nobody has brought is not there. Their light is measured in `front`. */
  update(out: Readonly<Record<Part, number | undefined>>, front: Vector3): void {
    const { usb, cord } = this;
    usb.group.visible = out.usb !== undefined;
    cord.group.visible = out.lan !== undefined;
    const [x, y, z] = RACK.sockets.usb;
    this.rack.localToWorld(usb.group.position.set(x, y, z + CASE + (out.usb ?? 0)));
    cord.bones["plug"]!.position.z = out.lan ?? 0;
    if (usb.group.visible) usb.shine(front);
    if (cord.group.visible) cord.shine(front);
  }
}

/** Where somebody who drops both parts leaves each of them, in metres beside themselves, and how high it lies. */
const DROPPED: Record<Part, readonly [x: number, y: number, z: number]> = { usb: [-0.24, 0.008, 0.16], lan: [0.22, 0.007, -0.14] };
/** Metres from which nobody needs a light to see it. */
const [NEAR, SHINES] = [1.2, 3];

/** Where a part lies that somebody has dropped. */
export interface Dropped {
  kind: Part;
  x: number;
  y: number;
  z: number;
}

/** Drives and cables on the floor, with a soft light over each of them, so that they can be found in the dark. */
export class LooseParts {
  readonly group = new Group();
  private readonly all: { part: PartView; light: Sprite; shown: Dropped | undefined }[];

  constructor(count: number, figure: Figure, building: BuildingUniforms, light: LightAround) {
    const glow = new SpriteMaterial({ map: softSpot(), color: "#9fd0ff", blending: AdditiveBlending, depthWrite: false, fog: false });
    this.all = Array.from({ length: count }, (_, i) => ({ part: new PartView(PARTS[i % PARTS.length]!, figure, building, light), light: new Sprite(glow.clone()), shown: undefined }));
    for (const { part, light } of this.all) this.group.add(part.group, light);
  }

  update(dropped: Iterable<Dropped>, eyes: Vector3, seconds: number): void {
    const rest = new Set(this.all);
    for (const { kind, x, y, z } of dropped) {
      const free = [...rest].find(({ part }) => part.kind === kind);
      if (!free) continue;
      rest.delete(free);
      const { part, light } = free;
      const [aside, high, along] = DROPPED[kind];
      part.group.position.set(x + aside, y + high, z + along);
      part.group.rotation.y = x * 7 + z * 3;
      part.shine();
      light.position.copy(part.group.position).y += 0.05;
      light.scale.setScalar(0.42);
      light.material.opacity = (0.3 + 0.16 * Math.sin(seconds * 2.4)) * MathUtils.smoothstep(eyes.distanceTo(light.position), NEAR, SHINES);
      part.group.visible = light.visible = true;
    }
    for (const { part, light } of rest) part.group.visible = light.visible = false;
  }
}

/** Some of the triangles of a body. They share their corners with it. */
function only(body: BufferGeometry, isWanted: (corner: number) => boolean): BufferGeometry {
  const piece = new BufferGeometry();
  for (const [name, attribute] of Object.entries(body.attributes)) piece.setAttribute(name, attribute);
  return piece.setIndex(Array.from(body.index!.array).filter(isWanted));
}

/** A cable from the socket to the switch, in the colours of the one from the box. Its lower end hangs on the bone `plug`. */
function cordOf(figure: Figure): Figure {
  const path = new CatmullRomCurve3(CORD.map((point) => new Vector3(...point))).getPoints(44).map((point) => point.toArray() as Vec3);
  const ends = [CORD[0]!, CORD.at(-1)!];
  const pieces: [material: MaterialName, data: MeshData][] = [
    ["cable", MeshWriter.model((mesh) => tube(mesh, FINISHES.steel, path, 0.0034, { sides: 7, caps: false }))],
    ["plastic", MeshWriter.model((mesh) => {
      for (const [x, y, z] of ends) box(mesh, FINISHES.steel, [x - 0.0062, y - 0.0055, z - 0.014], [x + 0.0062, y + 0.0055, z + 0.013], { soft: 0.0015 });
    })],
  ];
  const { body } = figure;
  const [skin, kinds, spots] = [body.getAttribute("skinIndex"), body.getAttribute("aMaterial"), body.getAttribute("aSpot")];
  const lan = figure.bones.findIndex(({ name }) => name === BONES.lan);
  const [position, normal, spot, place, material, bones, shares, index]: number[][] = [[], [], [], [], [], [], [], []];
  for (const [name, data] of pieces) {
    const number = MATERIALS.indexOf(name);
    const like = Array.from({ length: skin.count }, (_, i) => i).find((i) => skin.getX(i) === lan && kinds.getX(i) === number)!;
    const first = material!.length;
    for (let i = 0; i < data.position.length / 3; i++) {
      const at = data.position.subarray(i * 3, i * 3 + 3);
      // The hand that holds its lower end takes the rest of it along, less and less.
      const along = MathUtils.clamp((at[1]! - CORD[0]![1]) / 0.3, 0, 1);
      const held = name === "plastic" ? Number(along < 0.5) : 1 - MathUtils.smoothstep(along, 0, 1);
      position!.push(...at);
      normal!.push(...data.normal.subarray(i * 4, i * 4 + 4));
      spot!.push(spots.getX(like), spots.getY(like));
      place!.push(data.uv[i * 2]!, data.uv[i * 2 + 1]!);
      material!.push(number);
      bones!.push(0, 1, 0, 0);
      shares!.push(1 - held, held, 0, 0);
    }
    index!.push(...Array.from(data.index, (corner) => corner + first));
  }
  const geometry = new BufferGeometry()
    .setIndex(index!)
    .setAttribute("position", new BufferAttribute(new Float32Array(position!), 3))
    .setAttribute("normal", new BufferAttribute(new Int16Array(normal!), 4, true))
    .setAttribute("aSpot", new BufferAttribute(new Float32Array(spot!), 2))
    .setAttribute("aPlace", new BufferAttribute(new Float32Array(place!), 2))
    .setAttribute("aMaterial", new BufferAttribute(new Uint8Array(material!), 1))
    .setAttribute("skinIndex", new BufferAttribute(new Uint8Array(bones!), 4))
    .setAttribute("skinWeight", new BufferAttribute(new Float32Array(shares!), 4));
  return { ...figure, body: geometry, bones: [{ name: "port", parent: -1, at: [0, 0, 0] }, { name: "plug", parent: 0, at: [0, 0, 0] }] };
}
