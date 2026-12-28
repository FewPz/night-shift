import { DataTexture, LinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry } from "three";

/** How far it reaches around a thing, in metres. */
const MARGIN = 0.36;
/** Above the sheets of paper that lie around, and too low to be seen from the side. */
const RAISED = 0.006;
const DARKEST = 0.82;
/** What the stored light leaves on a white floor in a dim room. A torch is many times as bright. */
const STORED = 0.1;
/** Pixels for a metre. */
const DENSITY = 80;

/** Only stored light is missing beside a thing. A torch shines on the floor there as it does everywhere else. */
const TORCH_GLSL = /* glsl */ `
diffuseColor.a *= ${STORED.toFixed(4)} / (${STORED.toFixed(4)} + reflectedLight.directDiffuse.g);
outgoingLight = vec3(0.0);
#include <opaque_fragment>
`;

type Size = readonly [width: number, height: number, depth: number];

const made = new Map<string, Mesh>();

/**
 * The light that a thing takes away from the floor around it. The stored light of the building does
 * not know what comes and goes, and without this it would seem to float.
 */
export function floorShadow([width, height, depth]: Size): Mesh {
  return shadow(`floor ${width} ${height} ${depth}`, () => {
    const mesh = new Mesh(
      new PlaneGeometry(width + 2 * MARGIN, depth + 2 * MARGIN).rotateX(-Math.PI / 2),
      // How much of what is above the floor a wall of this height hides.
      shade(width + 2 * MARGIN, depth + 2 * MARGIN, width, depth, (_x, _y, far) => 1 - far / Math.hypot(far, height)),
    );
    mesh.position.y = RAISED;
    return mesh;
  });
}

/** The same for a wall that is so many metres behind it. It is seen from the front, with the thing in the middle and its foot at 0. */
export function wallShadow([width, height]: Size, gap: number): Mesh {
  return shadow(`wall ${width} ${height} ${gap}`, () => {
    const hides = (x: number, y: number) => {
      let sum = 0;
      for (const [across, sideways] of [[width / 2 - x, 1], [-width / 2 - x, -1]] as const) {
        for (const [along, upwards] of [[height / 2 - y, 1], [-height / 2 - y, -1]] as const) sum += sideways * upwards * corner(across / gap, along / gap);
      }
      return sum;
    };
    const mesh = new Mesh(new PlaneGeometry(width + 2 * MARGIN, height + MARGIN), shade(width + 2 * MARGIN, height + 2 * MARGIN, width, height, hides));
    // Without the margin below its foot.
    const { uv } = mesh.geometry.attributes;
    for (let i = 0; i < uv!.count; i++) if (uv!.getY(i) === 0) uv!.setY(i, MARGIN / (height + 2 * MARGIN));
    mesh.position.set(0, (height + MARGIN) / 2, RAISED);
    return mesh;
  });
}

function shadow(name: string, make: () => Mesh): Mesh {
  let mesh = made.get(name);
  if (!mesh) {
    mesh = make();
    mesh.receiveShadow = true;
    // After the blood and the dirt, which lie in the shadow as well.
    mesh.renderOrder = 3;
    made.set(name, mesh);
  }
  return mesh.clone();
}

/** How much of the light a rectangle takes that begins right in front of a point and reaches so far, in times its distance. */
function corner(across: number, along: number): number {
  const [a, b] = [Math.hypot(1, across), Math.hypot(1, along)];
  return ((across / a) * Math.atan(along / a) + (along / b) * Math.atan(across / b)) / (2 * Math.PI);
}

/** `hides` says how much of the light is gone at a point, measured from the middle, that is `far` beside a thing of this size. */
function shade(wide: number, high: number, width: number, height: number, hides: (x: number, y: number, far: number) => number): MeshLambertMaterial {
  const [columns, rows] = [Math.round(wide * DENSITY), Math.round(high * DENSITY)];
  const pixels = new Uint8Array(columns * rows * 4);
  for (let i = 0; i < columns * rows; i++) {
    const [x, y] = [(((i % columns) + 0.5) / columns - 0.5) * wide, ((Math.floor(i / columns) + 0.5) / rows - 0.5) * high];
    const far = Math.hypot(Math.max(0, Math.abs(x) - width / 2), Math.max(0, Math.abs(y) - height / 2));
    // Alpha maps are read from the green channel.
    pixels[i * 4 + 1] = 255 * DARKEST * hides(x, y, far) * Math.max(0, 1 - (far / MARGIN) ** 2) ** 2;
  }
  const alphaMap = new DataTexture(pixels, columns, rows);
  alphaMap.minFilter = alphaMap.magFilter = LinearFilter;
  alphaMap.needsUpdate = true;
  const material = new MeshLambertMaterial({ alphaMap, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", TORCH_GLSL);
  };
  return material;
}
