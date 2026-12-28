import { AdditiveBlending, type Bone, type BufferGeometry, Color, DataTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { MATERIALS } from "../figure/format";
import type { Figure } from "../figure/load";

/** Half the width of the light on the plastic around a lamp, in metres. */
const REACH = 0.034;
/** In front of the lens. */
const RAISED = 0.002;
const COLORS: Record<string, string> = { base: "#37d873", amber: "#ff9a1c" };

let glow: { geometry: PlaneGeometry; materials: Record<string, MeshBasicMaterial> } | undefined;

/**
 * Lays a soft light around the little lamps of a figure, which are only a pixel or two from across a
 * room. It hangs on the bone of its lamp, and goes out together with it.
 */
export function addLampGlow({ bones, body }: Figure, on: Readonly<Record<string, Bone>>): void {
  glow ??= make();
  for (const [name, material] of Object.entries(glow.materials)) {
    const number = bones.findIndex((bone) => bone.name === name);
    const lens = middleOfLamp(body, number);
    if (!lens) continue;
    const light = new Mesh(glow.geometry, material);
    light.position.copy(lens).sub(new Vector3(...bones[number]!.at));
    light.position.z -= RAISED;
    light.renderOrder = 3;
    on[name]!.add(light);
  }
}

/** Where the glowing part that hangs on a bone is, measured from where the figure stands. */
function middleOfLamp(body: BufferGeometry, bone: number): Vector3 | undefined {
  const [position, material, skin] = [body.getAttribute("position"), body.getAttribute("aMaterial"), body.getAttribute("skinIndex")];
  const [sum, corner] = [new Vector3(), new Vector3()];
  let count = 0;
  for (let i = 0; i < position.count; i++) {
    if (material.getX(i) !== MATERIALS.indexOf("glow") || skin.getX(i) !== bone) continue;
    sum.add(corner.fromBufferAttribute(position, i));
    count++;
  }
  return count > 0 ? sum.divideScalar(count) : undefined;
}

/** A round spot that gets darker towards its edge. */
export function softSpot(): DataTexture {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const far = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) / (size / 2);
    pixels.fill(255 * Math.max(0, 1 - far) ** 1.6, i * 4, i * 4 + 4);
  }
  const map = new DataTexture(pixels, size, size);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

function make(): NonNullable<typeof glow> {
  const map = softSpot();
  const materials = Object.fromEntries(
    // Haze is not laid over it: it is light that comes through the haze.
    Object.entries(COLORS).map(([name, color]) => [name, new MeshBasicMaterial({ color: new Color(color), map, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false })]),
  );
  // It looks to where the fronts of figures look.
  return { geometry: new PlaneGeometry(REACH * 2, REACH * 2).rotateY(Math.PI), materials };
}
