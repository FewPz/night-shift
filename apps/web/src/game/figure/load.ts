import type { Look } from "@night-shift/shared";
import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, NoColorSpace, type Texture, type WebGLRenderer } from "three";
import { fetchPacked } from "../../lib/fetch-packed";
import { loadTexture } from "../building/textures";
import { BEND_BYTES, type Bone, type FigureInfo, VERTEX_BYTES } from "./format";

const files = import.meta.glob<string>("../../assets/figures/*", { query: "?url", import: "default", eager: true });
const urlOf = (name: string) => {
  const url = files[`../../assets/figures/${name}`];
  if (!url) throw new Error(`missing figure ${name}`);
  return url;
};

export interface Figure {
  bones: Bone[];
  /** The body, and the hair, which needs a material that can be seen through at its ends. */
  body: BufferGeometry;
  hair: BufferGeometry;
  /** Which joints change the shape of the body when they are bent, and by which angle for all of it, in the order of its morph targets. */
  bends: { joint: string; angle: number }[];
  color: Texture;
  slope: Texture;
  relief: number;
}

/** A model as it was downloaded. */
interface Model extends Pick<Figure, "color" | "slope"> {
  info: FigureInfo;
  vertices: DataView;
  corners: Uint16Array;
  bent: DataView;
}
const models = new Map<string, Promise<Model>>();
const figures = new Map<string, Promise<Figure>>();

/** Loads a model once. Every canvas can use it. Students of both looks are one model, of which each of them wears its own parts. */
export async function loadFigure(name: string, renderer: WebGLRenderer, look: Look = "trousers"): Promise<Figure> {
  const key = `${name} ${look}`;
  if (!models.has(name)) models.set(name, load(name, renderer));
  if (!figures.has(key)) figures.set(key, models.get(name)!.then((model) => dressed(model, look)));
  return figures.get(key)!;
}

function dressed({ info, vertices, corners, bent, color, slope }: Model, look: Look): Figure {
  const worn = <Thing extends { look?: Look }>(things: readonly Thing[]) => things.filter((thing) => (thing.look ?? look) === look);
  const own = { ...info, bones: worn(info.bones), parts: worn(info.parts) };
  const [body, hair] = [false, true].map((isHair) => geometryOf(own, vertices, corners, bent, isHair)) as [BufferGeometry, BufferGeometry];
  return { bones: own.bones, body, hair, bends: body.userData["bends"], color, slope, relief: info.relief };
}

async function load(name: string, renderer: WebGLRenderer): Promise<Model> {
  const [file, color, slope] = await Promise.all([
    fetchPacked(urlOf(`${name}.bin`)), loadTexture(urlOf(`${name}.color.ktx2`), renderer), loadTexture(urlOf(`${name}.slope.ktx2`), renderer),
  ]);
  slope.colorSpace = NoColorSpace;
  for (const texture of [color, slope]) {
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
  }
  const headLength = new DataView(file).getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, headLength))) as FigureInfo;
  const count = info.parts.reduce((sum, { vertices }) => sum + vertices[1], 0);
  const vertices = new DataView(file, 4 + headLength, count * VERTEX_BYTES);
  const cornerCount = info.parts.reduce((sum, { corners }) => sum + corners[1], 0);
  const corners = new Uint16Array(file, 4 + headLength + count * VERTEX_BYTES, cornerCount);
  const bent = new DataView(file, corners.byteOffset + corners.byteLength);
  return { info, vertices, corners, bent, color, slope };
}

const OTHER_SIDE = { L: "R", R: "L" } as const;
/** The name of the bone or joint on the other side of the body. */
const mirrored = (name: string) => name.replace(/[LR]$/, (side) => OTHER_SIDE[side as "L" | "R"]);

/** How far the threads of the left side are from those of the right, so that their dirt differs. */
const OTHER_CLOTH = [0.43, 0.29] as const;

/** Everything that is hair, or everything that is not, with the mirror images added. */
function geometryOf({ bones, parts, reach, cloth }: FigureInfo, vertices: DataView, corners: Uint16Array, bent: DataView, isHair: boolean): BufferGeometry {
  const wanted = parts.filter(({ material }) => (material === "hair") === isHair).flatMap((part) => (part.mirrored ? [{ part, side: 1 }, { part, side: -1 }] : [{ part, side: 1 }]));
  const count = wanted.reduce((sum, { part }) => sum + part.vertices[1], 0);
  const total = wanted.reduce((sum, { part }) => sum + part.corners[1], 0);
  const position = new Float32Array(count * 3);
  const normal = new Int8Array(count * 4);
  const spot = new Uint16Array(count * 2);
  const place = new Float32Array(count * 2);
  const material = new Uint8Array(count);
  const bone = new Uint8Array(count * 4);
  const share = new Uint8Array(count * 4);
  const index = count > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  // The bones of the other side.
  const other = bones.map(({ name }) => {
    const twin = bones.findIndex((candidate) => candidate.name === mirrored(name));
    return twin < 0 ? bones.findIndex((candidate) => candidate.name === name) : twin;
  });

  const bends: Figure["bends"] = [];
  const moves: BufferAttribute[] = [];
  const turns: BufferAttribute[] = [];

  let [first, at] = [0, 0];
  for (const { part, side } of wanted) {
    if (part.bend) {
      const { joint, angle, first: from } = part.bend;
      const [by, tilt] = [new Float32Array(count * 3), new Float32Array(count * 3)];
      for (let i = 0; i < part.vertices[1] * 3; i++) {
        const [byte, k] = [from + Math.floor(i / 3) * BEND_BYTES, i % 3];
        const flip = k === 0 ? side : 1;
        by[first * 3 + i] = (bent.getInt16(byte + k * 2, true) / 32767) * reach * flip;
        tilt[first * 3 + i] = (bent.getInt8(byte + 6 + k) / 127) * 2 * flip;
      }
      moves.push(new BufferAttribute(by, 3));
      turns.push(new BufferAttribute(tilt, 3));
      bends.push({ joint: side < 0 ? mirrored(joint) : joint, angle });
    }
    for (let i = 0; i < part.vertices[1]; i++) {
      const from = (part.vertices[0] + i) * VERTEX_BYTES;
      const to = first + i;
      for (let k = 0; k < 3; k++) {
        const flip = k === 0 ? side : 1;
        position[to * 3 + k] = (vertices.getInt16(from + k * 2, true) / 32767) * reach * flip;
        normal[to * 4 + k] = vertices.getInt8(from + 8 + k) * flip;
      }
      material[to] = vertices.getInt16(from + 6, true);
      for (let k = 0; k < 2; k++) {
        spot[to * 2 + k] = vertices.getUint16(from + 12 + k * 2, true);
        place[to * 2 + k] = (vertices.getInt16(from + 16 + k * 2, true) / 32767) * cloth + (side < 0 ? OTHER_CLOTH[k]! : 0);
      }
      for (let k = 0; k < 4; k++) {
        const number = vertices.getUint8(from + 20 + k);
        bone[to * 4 + k] = side < 0 ? other[number]! : number;
        share[to * 4 + k] = vertices.getUint8(from + 24 + k);
      }
    }
    for (let i = 0; i < part.corners[1]; i++) {
      // Mirrored triangles go the other way around.
      const from = side < 0 ? i - (i % 3) + (2 - (i % 3)) : i;
      index[at++] = corners[part.corners[0] + from]! + first;
    }
    first += part.vertices[1];
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 4, true));
  geometry.setAttribute("aSpot", new BufferAttribute(spot, 2, true));
  geometry.setAttribute("aPlace", new BufferAttribute(place, 2));
  geometry.setAttribute("aMaterial", new BufferAttribute(material, 1));
  geometry.setAttribute("skinIndex", new BufferAttribute(bone, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(share, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  if (bends.length > 0) {
    geometry.morphAttributes.position = moves;
    geometry.morphAttributes.normal = turns;
    geometry.morphTargetsRelative = true;
  }
  geometry.userData["bends"] = bends;
  geometry.computeBoundingSphere();
  return geometry;
}

