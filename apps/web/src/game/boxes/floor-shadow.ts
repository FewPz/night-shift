import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { DataTexture, LinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry } from "three";

/** How far it reaches around a box, in metres. */
const MARGIN = 0.36;
/** Above the sheets of paper that lie around, and too low to be seen from the side. */
const RAISED = 0.006;
const DARKEST = 0.82;
/** What the stored light leaves on a white floor in a dim room. A torch is many times as bright. */
const STORED = 0.1;
/** Pixels for a metre. */
const DENSITY = 80;

/** Only stored light is missing beside a box. A torch shines on the floor there as it does everywhere else. */
const TORCH_GLSL = /* glsl */ `
diffuseColor.a *= ${STORED.toFixed(4)} / (${STORED.toFixed(4)} + reflectedLight.directDiffuse.g);
outgoingLight = vec3(0.0);
#include <opaque_fragment>
`;

const made = new Map<BoxKind, Mesh>();

/**
 * The light that a box takes away from the floor around it. The stored light of the building does
 * not know the boxes, and without this they would seem to float.
 */
export function floorShadow(kind: BoxKind): Mesh {
  let shadow = made.get(kind);
  if (!shadow) {
    const [width, height, depth] = BOX_SIZES[kind];
    const material = new MeshLambertMaterial({ alphaMap: draw(width, height, depth), transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", TORCH_GLSL);
    };
    shadow = new Mesh(new PlaneGeometry(width + 2 * MARGIN, depth + 2 * MARGIN).rotateX(-Math.PI / 2), material);
    shadow.receiveShadow = true;
    shadow.position.y = RAISED;
    // After the blood and the dirt, which lie in the shadow as well.
    shadow.renderOrder = 3;
    made.set(kind, shadow);
  }
  return shadow.clone();
}

function draw(width: number, height: number, depth: number): DataTexture {
  const [columns, rows] = [Math.round((width + 2 * MARGIN) * DENSITY), Math.round((depth + 2 * MARGIN) * DENSITY)];
  const pixels = new Uint8Array(columns * rows * 4);
  const beside = (pixel: number, size: number) => Math.max(0, Math.abs((pixel + 0.5) / DENSITY - MARGIN - size / 2) - size / 2);
  for (let i = 0; i < columns * rows; i++) {
    const far = Math.hypot(beside(i % columns, width), beside(Math.floor(i / columns), depth));
    // How much of what is above the floor a wall of this height hides.
    const hidden = 1 - far / Math.hypot(far, height);
    // Alpha maps are read from the green channel.
    pixels[i * 4 + 1] = 255 * DARKEST * hidden * Math.max(0, 1 - (far / MARGIN) ** 2) ** 2;
  }
  const texture = new DataTexture(pixels, columns, rows);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
