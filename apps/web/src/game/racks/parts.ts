import type { Part } from "@night-shift/shared";
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, type Group, MathUtils, Quaternion, Sphere, Vector3 } from "three";
import { RACK } from "../building/furniture/rack";
import { PARTS as FINISHES } from "../building/finishes";
import { type MeshData, MeshWriter, type Vec3 } from "../building/mesh";
import { box, tube } from "../building/shapes";
import type { BuildingUniforms } from "../building/uniforms";
import { MATERIALS, type MaterialName } from "../figure/format";
import type { LightAround } from "../figure/light-around";
import type { Figure } from "../figure/load";
import { Puppet } from "../figure/puppet";
import { THINGS, ThingView } from "../things/thing-view";

/** Half the length of a drive from its middle to the front of its case. What comes after that goes into the socket. */
const CASE = 0.018;
/** The way of a cable from the socket of a rack, down through the hand that plugs it in, to the port where the network goes on. */
const CORD: readonly Vec3[] = [
  [RACK.sockets.lan[0], RACK.sockets.lan[1], RACK.sockets.lan[2] + 0.012], [0.151, 1.393, 0.306], [0.152, 1.353, 0.334], [0.17, 1.322, 0.345], [0.206, 1.336, 0.343], [0.243, 1.44, 0.322],
  [0.25, 1.6, 0.302], [0.232, 1.73, 0.306], [0.204, 1.778, 0.292], [RACK.port[0], RACK.port[1], RACK.port[2] + 0.012],
];

const AROUND = new Quaternion(0, 1, 0, 0);
const [IN_PLACE, spot] = [new Vector3(), new Vector3()];

/** The drive and the cable in the sockets of a rack, once somebody has brought them. The rack looks to +z. */
export class Plugged {
  private readonly usb: ThingView;
  private readonly cord: Puppet;

  constructor(private readonly rack: Group, figure: Figure, building: BuildingUniforms, light: LightAround) {
    this.usb = new ThingView("usb", figure, building, light, false);
    this.cord = new Puppet(cordOf(figure), building, light, new Sphere(new Vector3(0.2, 1.55, 0.35), 0.45));
  }

  /** Called whenever the rack has moved. */
  place(): void {
    const { rack, usb, cord } = this;
    rack.getWorldQuaternion(cord.group.quaternion);
    // Its plug looks into the rack.
    usb.group.quaternion.copy(cord.group.quaternion).multiply(AROUND);
  }

  get groups(): readonly Group[] {
    return [this.usb.group, this.cord.group];
  }

  /** Shows one of them, so big from 0 to 1, and so far from its socket in metres. */
  show(part: Part, size: number, off: Vector3 = IN_PLACE): void {
    const { rack, usb, cord } = this;
    const { group } = part === "usb" ? usb : cord;
    group.visible = size > 0;
    if (!group.visible) return;
    group.scale.setScalar(size);
    const [x, y, z] = RACK.sockets[part];
    spot.set(x, y, z).add(off);
    if (part === "usb") spot.z += CASE;
    else {
      cord.bones["plug"]!.position.copy(off);
      // Its plug stays where it is while it grows.
      spot.multiplyScalar(1 - size);
    }
    rack.localToWorld(group.position.copy(spot));
  }

  /** Their light is measured in `front`. */
  shine(front: Vector3): void {
    for (const one of [this.usb, this.cord]) if (one.group.visible) one.shine(front);
  }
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
  const lan = figure.bones.findIndex(({ name }) => name === THINGS.lan.bone);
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
