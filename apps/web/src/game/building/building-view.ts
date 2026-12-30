import { type CompiledMap, IT_BUILDING } from "@night-shift/shared/map";
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  type CompressedArrayTexture,
  DataTexture,
  FloatType,
  Group,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  Object3D,
  RGBAFormat,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from "three";
import amountsUrl from "../../assets/light/amounts.ktx2?url";
import lightUrl from "../../assets/light/light.bin?url";
import viewsUrl from "../../assets/light/views.ktx2?url";
import viewList from "../../assets/light/views.json";
import wayUrl from "../../assets/light/way.ktx2?url";
import { Air } from "./air";
import type { AirLamp } from "./air-map";
import { glassMaterial } from "./glass-material";
import { LEAF } from "./leaves";
import { LIFT_DOOR, liftLeaf } from "./lifts";
import type { Cell } from "./light-map";
import { fall, stillFalls } from "./loose-chain";
import { moodSky, moodZones } from "./mood";
import type { DrawData, GlassData, Prepared } from "./prepare";
import { skyMesh } from "./sky";
import { flickering, spaceAt, zonesOf } from "./spaces";
import { surfaceMaterial } from "./surface-material";
import { cutViews, loadStacks, loadTexture } from "./textures";
import { type BuildingUniforms, buildingUniforms } from "./uniforms";

const VIEWS = viewList as unknown as Cell[];

/** How fast lamps go out and come back when the ghost plays with them, in shares a second. */
const LAMPS_FOLLOW = 14;

/** In the finale every room is lit by an alarm: how much brighter than its lamps, the share of the other two colours, and in how many seconds it comes. */
const ALARM = { bright: 2.1, rest: 0.045, comes: 2.6 };

/** The building as three.js draws it. */
export class BuildingView {
  readonly group = new Group();
  readonly uniforms: BuildingUniforms;
  readonly air: Air;
  /** The lamps of every zone with their usual colour, how they burn if not steadily, and how much of it the ghost leaves. */
  private readonly lamps: { light: Vector3; full: Vector3; left: number; at: ((seconds: number) => number) | undefined }[];
  /** What is drawn of every place for a server rack. */
  private readonly racks: Mesh[][];
  /** The leaves of the closets, two for each of them, and the place that each one turns around. */
  private readonly leaves: { mesh: Mesh; hinge: Vector3; open: number }[] = [];
  /** What is drawn of every leaf of the lifts, and how far it is open. */
  private readonly lifts: { meshes: Mesh[]; open: number }[] = [];
  /** The chains of the ways out, the box that each one hangs in, when it came off its door, and whether it lies still since then. */
  private readonly chains: { mesh: Mesh; hangs: Box3; inside: Vector3; since: number | undefined; lies: boolean }[] = [];
  /** Numbers of the room without light, and of the one where a screen flickers, or 0. */
  private haunted = { dark: 0, wavers: 0 };
  private last = 0;
  /** Everybody still stands in the line-up. The spotlight is out then, because its beam would cross the picture. */
  waits = false;
  /** The lamps that fail again and again. */
  readonly failing: readonly AirLamp[];
  /** Enough servers run again, and the light of the rooms turns red. */
  finale = false;
  private alarmed = 0;
  /** What a scene leaves of the light of the rooms and the sky, and how much of the morning has come. Without one, all is as it is at night. */
  tonight: { rooms: number; sky: number; dawn: number } | undefined;

  constructor(
    private readonly map: CompiledMap,
    prepared: Prepared,
  ) {
    const colors = moodZones(map.data);
    this.uniforms = buildingUniforms(colors, moodSky);
    this.air = new Air(prepared.air, this.uniforms.air, this.uniforms.zoneLight.value, this.uniforms.skyLight.value);
    const flames = new Map(flickering(map.data).map(({ zone, at }) => [zone, at]));
    this.failing = prepared.air.lamps.filter(({ zone }) => map.data.rooms[zone - 1]?.light.flicker);
    this.lamps = this.uniforms.zoneLight.value.map((light, zone) => ({ light, full: light.clone(), left: 1, at: flames.get(zone) }));
    const materials = [false, true].map((charted) => surfaceMaterial(this.uniforms, colors.length, charted));
    const stained = [false, true].map((charted) => surfaceMaterial(this.uniforms, colors.length, charted, true));
    // First only how far away everything is, so that nothing is painted that something else hides.
    const distance = new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 2 });
    this.racks = map.data.racks.map(() => []);
    for (const data of prepared.meshes) {
      const mesh = new Mesh(geometryOf(data), materials[Number(data.charted)]);
      mesh.castShadow = mesh.receiveShadow = data.room !== 0;
      this.add(mesh);
      if (data.leaf !== undefined) {
        this.leaves[data.leaf] = { mesh, hinge: hingeOf(map, data.leaf), open: 0 };
        continue;
      }
      if (data.lift !== undefined) {
        this.lifts[data.lift] = { meshes: [mesh], open: 0 };
        continue;
      }
      if (data.chain !== undefined) {
        const hangs = new Box3().setFromBufferAttribute(mesh.geometry.getAttribute("position") as BufferAttribute);
        this.chains[data.chain] = { mesh, hangs, inside: new Vector3(...map.data.exits[data.chain]!.at), since: undefined, lies: true };
        continue;
      }
      const before = new Mesh(mesh.geometry, distance);
      before.renderOrder = -2;
      this.add(before);
      if (data.rack !== undefined) this.racks[data.rack]!.push(mesh, before);
    }
    this.stand([]);
    const glass = new Mesh(glassGeometry(prepared.glass), glassMaterial(this.uniforms, colors.length));
    glass.renderOrder = 1;
    this.add(glass);
    for (const data of prepared.stains) {
      const mesh = new Mesh(geometryOf(data), stained[Number(data.charted)]);
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
      this.add(mesh);
      if (data.lift !== undefined) this.lifts[data.lift]!.meshes.push(mesh);
    }
    const sky = skyMesh(this.uniforms.air, this.uniforms.dawn);
    // It is painted first, whosever camera it is.
    sky.onBeforeRender = (_renderer, _scene, camera) => this.air.gather(camera);
    this.add(sky);
  }

  private add(mesh: Mesh): void {
    // Nothing of the building ever moves, but for the leaves of the closets and lifts, and the chains of the ways out.
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
  }

  /** Takes the light of one room away, and lets the lamps of another one waver. Both are ids, or nothing. */
  haunt(darkRoom: string, waveringRoom: string): void {
    const numberOf = (id: string) => this.map.data.rooms.findIndex((room) => room.id === id) + 1;
    this.haunted = { dark: numberOf(darkRoom), wavers: numberOf(waveringRoom) };
  }

  /** Shows the server racks with these ids. The others are gone, and so is their light. */
  stand(ids: readonly string[]): void {
    const { data } = this.map;
    data.racks.forEach(({ id }, i) => {
      const stands = ids.includes(id);
      for (const mesh of this.racks[i]!) mesh.visible = stands;
      if (!stands) this.lampOf(zonesOf(data).racks + i).setScalar(0);
    });
  }

  /** Opens the leaves of a closet: 0 is shut, and 1 is as far as they go. */
  openCloset(closet: number, left: number, right = left): void {
    for (const [k, open] of [left, right].entries()) {
      const leaf = this.leaves[closet * 2 + k]!;
      if (leaf.open === open) continue;
      leaf.open = open;
      const { mesh, hinge } = leaf;
      // Its corners are stored where they are while it is shut.
      mesh.matrix.makeRotationY((k === 0 ? -1 : 1) * open * LEAF.opens).multiply(moved.makeTranslation(-hinge.x, -hinge.y, -hinge.z)).premultiply(moved.makeTranslation(hinge));
      mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /** Opens the door at one of the stops of a lift: 0 is shut, and 1 is as far as it goes. */
  openLift(lift: number, stop: number, open: number): void {
    for (const [k, way] of [-1, 1].entries()) {
      const leaf = this.lifts[liftLeaf(lift, stop, k)]!;
      if (leaf.open === open) continue;
      leaf.open = open;
      for (const mesh of leaf.meshes) {
        mesh.matrix.makeTranslation(way * open * LIFT_DOOR.slides, 0, 0);
        mesh.matrixWorldNeedsUpdate = true;
      }
    }
  }

  /** Lets the chain that holds a way out shut fall to the floor, or hangs it up again. */
  unlock(exit: number, isOpen: boolean): void {
    const chain = this.chains[exit];
    if (!chain || isOpen === (chain.since !== undefined)) return;
    Object.assign(chain, { since: isOpen ? this.last : undefined, lies: !isOpen });
    chain.mesh.matrix.identity();
    chain.mesh.matrixWorldNeedsUpdate = true;
  }

  /** How bright the lamps of a zone are right now, as a share of their usual light. */
  burning(zone: number): number {
    const { light, full } = this.lamps[zone]!;
    return light.y / Math.max(full.y, 1e-6);
  }

  /** The usual colour of the lamps of a zone, for whoever changes it. */
  lampOf(zone: number): Vector3 {
    return this.lamps[zone]!.full;
  }

  /** Lets the lamps flicker. Called once for every frame. */
  update(seconds: number): void {
    const passed = Math.max(0, Math.min(0.1, seconds - this.last));
    const share = 1 - Math.exp(-LAMPS_FOLLOW * passed);
    this.last = seconds;
    this.uniforms.seconds.value = seconds;
    for (const chain of this.chains) {
      if (chain.lies || chain.since === undefined) continue;
      fall(chain.mesh.matrix, chain.hangs, chain.inside.y, chain.inside, seconds - chain.since);
      chain.mesh.matrixWorldNeedsUpdate = true;
      chain.lies = !stillFalls(seconds - chain.since);
    }
    const { dark, wavers } = this.haunted;
    const { tonight } = this;
    this.uniforms.skyLight.value.set(...moodSky).multiplyScalar(tonight?.sky ?? 1);
    this.uniforms.dawn.value = tonight?.dawn ?? 0;
    // No scene is red.
    if (tonight) this.alarmed = 0;
    this.alarmed = Math.max(0, Math.min(1, this.alarmed + (this.finale ? passed : -passed) / ALARM.comes));
    // It breathes once in three seconds. Anything that flashes could cause seizures.
    const alarm = ALARM.bright * (0.8 + 0.2 * Math.sin(seconds * 2.1));
    const { rooms } = this.map.data;
    const { spotlight } = zonesOf(this.map.data);
    this.lamps.forEach((lamp, zone) => {
      const isOut = (zone !== 0 && zone === dark) || (this.waits && zone === spotlight);
      // Slower than three times a second, because more of it can cause seizures.
      const wanted = isOut ? 0 : zone !== 0 && zone === wavers ? 0.55 + 0.45 * Math.sin(seconds * 9) : 1;
      lamp.left += (wanted - lamp.left) * share;
      lamp.light.copy(lamp.full).multiplyScalar(lamp.left * (lamp.at?.(seconds) ?? 1) * (tonight?.rooms ?? 1));
      if (this.alarmed === 0 || zone === 0 || zone > rooms.length) return;
      const { x, y, z } = lamp.full;
      const bright = Math.max(x, y, z) * alarm * lamp.left;
      lamp.light.lerp(red.set(bright, bright * ALARM.rest, bright * ALARM.rest), this.alarmed);
    });
  }

  /** The room that a point is in. */
  roomAt(x: number, y: number, z: number): number {
    return spaceAt(this.map.data, x, y, z);
  }
}

const red = new Vector3();
const moved = new Matrix4();

/** Where a leaf of a closet hangs. */
function hingeOf({ data }: CompiledMap, leaf: number): Vector3 {
  const { at, turn } = data.closets[leaf >> 1]!;
  return new Vector3(...LEAF.hinges[leaf & 1]!).applyAxisAngle(Object3D.DEFAULT_UP, (turn * Math.PI) / 180).add(new Vector3(...at));
}

function geometryOf(data: DrawData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.position, 3));
  const facing = new InterleavedBuffer(data.normal, 4);
  geometry.setAttribute("normal", new InterleavedBufferAttribute(facing, 3, 0, true));
  geometry.setAttribute("aCorner", new InterleavedBufferAttribute(facing, 1, 3, true));
  geometry.setAttribute("aUv", new BufferAttribute(data.uv, 2));
  geometry.setAttribute("aTint", new BufferAttribute(data.tint, 4, true));
  geometry.setAttribute("aLook", new BufferAttribute(data.look, 4, true));
  geometry.setAttribute("aZones", new BufferAttribute(data.zones, 4));
  geometry.setAttribute(data.charted ? "aPlace" : "aLight", new BufferAttribute(data.light, data.charted ? 2 : 4, true));
  geometry.setIndex(new BufferAttribute(data.index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function glassGeometry(data: GlassData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.position, 3));
  geometry.setAttribute("normal", new BufferAttribute(data.normal, 4, true));
  geometry.setAttribute("aUv", new BufferAttribute(data.uv, 2));
  geometry.setAttribute("aTint", new BufferAttribute(data.tint, 4, true));
  geometry.setAttribute("aLook", new BufferAttribute(data.look, 4, true));
  geometry.setIndex(new BufferAttribute(data.index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

const views = new WeakMap<WebGLRenderer, Promise<BuildingView>>();

/** Loads the building once for every canvas. */
export function loadBuilding(renderer: WebGLRenderer): Promise<BuildingView> {
  let view = views.get(renderer);
  if (!view) {
    view = load(renderer);
    views.set(renderer, view);
  }
  return view;
}

async function load(renderer: WebGLRenderer): Promise<BuildingView> {
  const { prepared, textures } = await (parts ??= loadParts(renderer));
  const view = new BuildingView(IT_BUILDING, prepared);
  for (const [name, texture] of Object.entries(textures)) view.uniforms[name as keyof typeof textures].value = texture;
  return view;
}

/** What is the same for every canvas. The launch page loads it, and the match then has it at once. */
interface Parts {
  prepared: Prepared;
  textures: Record<"colorStack" | "slopeStack" | "views", CompressedArrayTexture> & Record<"lightMap" | "lightFrom", Texture> & { viewPlaces: DataTexture };
}
let parts: Promise<Parts> | undefined;

async function loadParts(renderer: WebGLRenderer): Promise<Parts> {
  const worker = new Worker(new URL("./geometry.worker.ts", import.meta.url), { type: "module" });
  const geometry = new Promise<Prepared>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => reject(new Error(event.message));
  }).finally(() => worker.terminate());
  worker.postMessage(lightUrl);

  const [prepared, stacks, sheet, lightMap, lightFrom] = await Promise.all([
    geometry, loadStacks(renderer), loadTexture(viewsUrl, renderer), loadTexture(amountsUrl, renderer), loadTexture(wayUrl, renderer),
  ]);
  for (const texture of [lightMap, lightFrom]) {
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  }
  return {
    prepared,
    textures: {
      colorStack: stacks.color, slopeStack: stacks.slope, views: cutViews(sheet, VIEWS.length), viewPlaces: viewPlaces(), lightMap, lightFrom,
    },
  };
}

/** Eye, lowest and highest corner of every view, in a texture because uniforms are few. */
function viewPlaces(): DataTexture {
  const places = Float32Array.from(VIEWS.flatMap(({ room, eye, min, max }) => [...eye, room, ...min, 0, ...max, 0]));
  const texture = new DataTexture(places, 3, VIEWS.length, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}
