import { type CompiledMap, IT_BUILDING } from "@night-shift/shared/map";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CompressedArrayTexture,
  DataArrayTexture,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  type MeshStandardMaterial,
  RGBAFormat,
  type WebGLRenderer,
} from "three";
import type { DrawData, Prepared } from "./prepare";
import { spaceAt, zonesOf } from "./spaces";
import { type BuildingUniforms, buildingUniforms, surfaceMaterial } from "./surface-material";
import { loadStacks, textureLoader } from "./textures";

/** The building as three.js draws it. */
export class BuildingView {
  readonly group = new Group();
  readonly uniforms: BuildingUniforms;
  private readonly rooms: { mesh: Mesh; room: number }[] = [];
  private readonly zones: number;

  constructor(
    private readonly map: CompiledMap,
    prepared: Prepared,
  ) {
    const { count, street, screens, exits } = zonesOf(map.data);
    this.zones = count;
    this.uniforms = buildingUniforms(count);
    const materials = { charted: surfaceMaterial(this.uniforms, count, true), own: surfaceMaterial(this.uniforms, count, false) };
    for (const data of prepared.meshes) {
      const mesh = new Mesh(geometryOf(data), data.charted ? materials.charted : materials.own);
      mesh.castShadow = mesh.receiveShadow = data.room !== 0;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.rooms.push({ mesh, room: data.room });
    }
    const color = new Color();
    map.data.rooms.forEach(({ light, x, z, y }, i) => {
      color.set(light.tint);
      this.uniforms.zoneLight.value[i + 1]!.set(color.r, color.g, color.b);
      this.uniforms.roomMin.value[i + 1]!.set(x[0], y, z[0]);
      this.uniforms.roomMax.value[i + 1]!.set(x[1], y + 3.6, z[1]);
      this.uniforms.roomEye.value[i + 1]!.set((x[0] + x[1]) / 2, y + 1.6, (z[0] + z[1]) / 2);
    });
    this.uniforms.zoneLight.value[street]!.set(1, 0.62, 0.3);
    this.uniforms.zoneLight.value[screens]!.set(0.72, 0.86, 1);
    this.uniforms.zoneLight.value[exits]!.set(0.16, 1, 0.42);
  }

  /** The room that the camera is in. */
  roomAt(x: number, y: number, z: number): number {
    return spaceAt(this.map.data, x, y, z);
  }

  get zoneCount(): number {
    return this.zones;
  }
}

function geometryOf(data: DrawData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(data.position, 3));
  geometry.setAttribute("normal", new BufferAttribute(data.normal, 4, true));
  geometry.setAttribute("aUv", new BufferAttribute(data.uv, 2));
  geometry.setAttribute("aTint", new BufferAttribute(data.tint, 4, true));
  geometry.setAttribute("aLook", new BufferAttribute(data.look, 4, true));
  geometry.setAttribute("aZones", new BufferAttribute(data.zones, 4));
  geometry.setAttribute(data.charted ? "aPlace" : "aLight", new BufferAttribute(data.light, data.charted ? 2 : 4, true));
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
  const worker = new Worker(new URL("./geometry.worker.ts", import.meta.url), { type: "module" });
  const geometry = new Promise<Prepared>((resolve, reject) => {
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (event) => reject(new Error(event.message));
  }).finally(() => worker.terminate());
  worker.postMessage(undefined);

  const loader = textureLoader(renderer);
  const [prepared, stacks] = await Promise.all([geometry, loadStacks(loader, renderer)]);
  loader.dispose();
  const view = new BuildingView(IT_BUILDING, prepared);
  view.uniforms.colorStack.value = stacks.color;
  view.uniforms.slopeStack.value = stacks.slope;
  const flat = (r: number, g: number, b: number, a: number) => {
    const texture = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1, RGBAFormat);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };
  view.uniforms.lightMap.value ??= flat(70, 0, 0, 0);
  view.uniforms.lightFrom.value ??= flat(128, 128, 120, 128);
  if (!view.uniforms.reflections.value) {
    const grey = new DataArrayTexture(new Uint8Array(4 * view.zoneCount).fill(40), 1, 1, view.zoneCount);
    grey.needsUpdate = true;
    view.uniforms.reflections.value = grey as unknown as CompressedArrayTexture;
  }
  return view;
}

export type { MeshStandardMaterial };
