import { FIXTURES, type FixtureKind, IT_BUILDING } from "@night-shift/shared/map";
import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DataTexture, DirectionalLight, FloatType, Group, Mesh, NearestFilter, PCFSoftShadowMap,
  PerspectiveCamera, RGBAFormat, Scene, WebGLRenderer, ACESFilmicToneMapping, Box3, Vector3,
} from "three";
import viewsUrl from "../src/assets/light/views.ktx2?url";
import viewList from "../src/assets/light/views.json";
import { FINISHES } from "../src/game/building/finishes";
import { leisure } from "../src/game/building/furniture/leisure";
import { rooms } from "../src/game/building/furniture/rooms";
import { stage } from "../src/game/building/furniture/stage";
import { storage } from "../src/game/building/furniture/storage";
import { tables } from "../src/game/building/furniture/tables";
import { glassMaterial } from "../src/game/building/glass-material";
import { type Cell, SKY_TINT } from "../src/game/building/light-map";
import { add, cross, MeshWriter, type Model, scale, unit, type Vec3 } from "../src/game/building/mesh";
import { hexToLinear } from "../src/game/building/finishes";
import { randomFrom, zoneColors } from "../src/game/building/spaces";
import { surfaceMaterial } from "../src/game/building/surface-material";
import { cutViews, loadStacks, textureLoader } from "../src/game/building/textures";
import { buildingUniforms } from "../src/game/building/uniforms";

// Shows furniture on its own, without the light of the building. Only for making it.

const MODELS = { ...tables, ...storage, ...rooms, ...leisure, ...stage };
/** Where the things stand, so that their reflections come from the middle of the lobby. */
const SPOT: Vec3 = [22, 0, 19];
const FROM_CEILING = new Set(["projector", "ceilingAc", "spotRow", "timberSlats"]);
const cells = viewList as unknown as Cell[];
const lobby = IT_BUILDING.data.rooms.findIndex(({ id }) => id === "lobby") + 1;
const view = cells.map(({ room, eye }, i) => ({ i, far: room === lobby ? Math.hypot(eye[0] - SPOT[0], eye[2] - SPOT[2]) : 1e9 })).sort((a, b) => a.far - b.far)[0]!.i;

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
renderer.setScissorTest(true);
document.body.append(renderer.domElement);

const colors = zoneColors(IT_BUILDING.data);
const uniforms = buildingUniforms(colors, SKY_TINT);
const solid = surfaceMaterial(uniforms, colors.length, false);
const glass = glassMaterial(uniforms, colors.length);

const scene = new Scene();
scene.background = new Color("#0c0e10");
const sun = new DirectionalLight("#fff4e2", 2.1);
sun.position.set(SPOT[0] - 2.6, 5.2, SPOT[2] + 3.4);
sun.target.position.set(...SPOT);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.004;
Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 0.5, far: 14 });
const back = new DirectionalLight("#9db7ff", 0.5);
back.position.set(SPOT[0] + 4, 3, SPOT[2] - 5);
back.target.position.set(...SPOT);
scene.add(sun, sun.target, back, back.target, new AmbientLight("#ffffff", 0.12));

function solidOf(model: Model): BufferGeometry {
  const count = model.owner.length;
  const geometry = new BufferGeometry();
  const position = Float32Array.from(model.position, (value, i) => value + SPOT[i % 3]!);
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(model.normal, 4, true));
  geometry.setAttribute("aUv", new BufferAttribute(model.uv, 2));
  geometry.setAttribute("aTint", new BufferAttribute(model.tint, 4, true));
  geometry.setAttribute("aLook", new BufferAttribute(model.look, 4, true));
  geometry.setAttribute("aZones", new BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => [lobby, lobby, lobby, view][i % 4]!), 4));
  geometry.setAttribute("aLight", new BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 62 : 0)), 4, true));
  geometry.setIndex(new BufferAttribute(model.index, 1));
  return geometry;
}

function glassOf({ panes }: Model): BufferGeometry | undefined {
  if (panes.length === 0) return undefined;
  const lists = { position: [] as number[], normal: [] as number[], uv: [] as number[], tint: [] as number[], look: [] as number[], index: [] as number[] };
  panes.forEach(({ look, origin, u, v, shard }, i) => {
    const normal = unit(cross(u, v));
    for (const [a, b] of [[0, 0], [1, 0], shard ? [0, 1] : [1, 1], [0, 1]] as const) {
      lists.position.push(...add(add(add(origin, scale(u, a)), scale(v, b)), SPOT));
      lists.normal.push(...normal.map((value) => value * 32767), 0);
      lists.uv.push(a * Math.hypot(...u), b * Math.hypot(...v));
      lists.tint.push(...hexToLinear(look.tint).map((value) => Math.sqrt(value) * 255), look.dark * 255);
      lists.look.push(view, view, look.smears * 255, 0);
    }
    lists.index.push(...[0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner));
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(lists.position), 3));
  geometry.setAttribute("normal", new BufferAttribute(Int16Array.from(lists.normal), 4, true));
  geometry.setAttribute("aUv", new BufferAttribute(Float32Array.from(lists.uv), 2));
  geometry.setAttribute("aTint", new BufferAttribute(Uint8Array.from(lists.tint), 4, true));
  geometry.setAttribute("aLook", new BufferAttribute(Uint8Array.from(lists.look), 4, true));
  geometry.setIndex(lists.index);
  return geometry;
}

interface Shown {
  group: Group;
  triangles: number;
  bounds: Box3;
  model: Model;
}
const made = new Map<string, Shown>();

function modelOf(kind: FixtureKind, variant: number): Model {
  const spec = MODELS[kind];
  if (!spec) throw new Error(`no model for ${kind}`);
  // The number of the variant is handed on as well.
  const build = spec.build as (mesh: MeshWriter, random: () => number, variant: number) => void;
  return MeshWriter.model((mesh) => build(mesh, randomFrom(variant * 97 + kind.length * 13 + 7), variant));
}

function shown(kind: FixtureKind, variant: number): Shown {
  const key = `${kind} ${variant}`;
  let entry = made.get(key);
  if (entry) return entry;
  const model = modelOf(kind, variant);
  const group = new Group();
  const body = new Mesh(solidOf(model), solid);
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  const panes = glassOf(model);
  if (panes) group.add(new Mesh(panes, glass));
  const { size: [w, h, d], solid: stands } = FIXTURES[kind];
  // What it stands on, or hangs on.
  const ground = MeshWriter.model((mesh) => {
    if (FROM_CEILING.has(kind)) mesh.grid(FINISHES.gridCeiling, [-3, 0, -3], [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [0, 6], [0, 6]);
    else mesh.grid(FINISHES.creamTile, [-4, 0, -4], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [0, 8], [0, 8]);
    if (!stands && !FROM_CEILING.has(kind)) mesh.grid(FINISHES.wall, [-3.4, 0, 0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 6.8], [0, 4]);
  });
  const base = new Mesh(solidOf(ground), solid);
  base.receiveShadow = true;
  group.add(base);
  const bounds = new Box3();
  for (let i = 0; i < model.position.length; i += 3) bounds.expandByPoint(new Vector3(model.position[i], model.position[i + 1], model.position[i + 2]));
  entry = { group, triangles: model.index.length / 3, bounds, model };
  made.set(key, entry);
  void [w, h, d];
  return entry;
}

interface Shot {
  kind: FixtureKind;
  variant: number;
  /** Degrees around it: 0 looks at its front, 180 at its back. */
  turn: number;
  /** Degrees above the horizon. */
  high: number;
  zoom?: number;
}

/** Draws every shot into a square of the picture. */
function sheet(shots: readonly Shot[], columns: number, w: number, h: number): string[] {
  const rows = Math.ceil(shots.length / columns);
  renderer.setSize(columns * w, rows * h);
  for (const label of document.querySelectorAll(".label")) label.remove();
  return shots.map(({ kind, variant, turn, high, zoom = 1 }, i) => {
    const entry = shown(kind, variant);
    scene.add(entry.group);
    const [column, row] = [i % columns, Math.floor(i / columns)];
    const size = entry.bounds.getSize(new Vector3());
    const middle = entry.bounds.getCenter(new Vector3()).add(new Vector3(...SPOT));
    const camera = new PerspectiveCamera(32, w / h, 0.05, 40);
    const [a, b] = [(turn * Math.PI) / 180, (high * Math.PI) / 180];
    const far = ((size.length() / 2) * 1.02) / Math.sin((16 * Math.PI) / 180) / zoom;
    camera.position.set(middle.x + Math.sin(a) * Math.cos(b) * far, middle.y + Math.sin(b) * far, middle.z + Math.cos(a) * Math.cos(b) * far);
    camera.lookAt(middle);
    const y = (rows - 1 - row) * h;
    renderer.setViewport(column * w, y, w - 2, h - 2);
    renderer.setScissor(column * w, y, w - 2, h - 2);
    renderer.render(scene, camera);
    scene.remove(entry.group);
    const label = document.createElement("div");
    label.className = "label";
    label.style.left = `${column * w}px`;
    label.style.top = `${row * h}px`;
    label.textContent = `${kind} ${variant} · ${entry.triangles} tris`;
    document.body.append(label);
    return label.textContent;
  });
}

/** Everything that can be measured about every variant. */
function report() {
  return Object.entries(MODELS).flatMap(([name, spec]) => {
    const kind = name as FixtureKind;
    const { size, solid: stands } = FIXTURES[kind];
    return Array.from({ length: spec.variants ?? 1 }, (_, variant) => {
      const { triangles, bounds } = shown(kind, variant);
      const round = (v: Vector3) => v.toArray().map((value) => Math.round(value * 1000) / 1000);
      const over = stands
        ? [bounds.max.x - size[0] / 2, -size[0] / 2 - bounds.min.x, bounds.max.z - size[2] / 2, -size[2] / 2 - bounds.min.z, bounds.max.y - size[1], -bounds.min.y]
        : [];
      return { kind, variant, triangles, min: round(bounds.min), max: round(bounds.max), over: Math.round(Math.max(0, ...over) * 1000) / 1000 };
    });
  });
}

async function start(): Promise<void> {
  const loader = textureLoader(renderer);
  const [stacks, picture] = await Promise.all([loadStacks(loader, renderer), loader.loadAsync(viewsUrl)]);
  uniforms.colorStack.value = stacks.color;
  uniforms.slopeStack.value = stacks.slope;
  uniforms.views.value = cutViews(picture, cells.length);
  const places = new DataTexture(Float32Array.from(cells.flatMap(({ room, eye, min, max }) => [...eye, room, ...min, 0, ...max, 0])), 3, cells.length, RGBAFormat, FloatType);
  places.minFilter = places.magFilter = NearestFilter;
  places.needsUpdate = true;
  uniforms.viewPlaces.value = places;
  Object.assign(window, { sheet, report, modelOf, kinds: Object.keys(MODELS), variants: (kind: FixtureKind) => MODELS[kind]?.variants ?? 1, ready: true });
}
void start();
