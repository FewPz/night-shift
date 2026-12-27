import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Building blocks for characters modelled in code. Parts are coloured per vertex and merged,
// so that a whole limb is one draw call.

interface Placement {
  at?: [number, number, number];
  turn?: [number, number, number];
  scale?: [number, number, number];
}

export function part(
  source: BufferGeometry,
  color: string,
  { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }: Placement = {},
): BufferGeometry {
  // Extrusions and lathes differ in indexing and UVs, and merging needs them all alike.
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute("uv");
  geometry.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...turn)),
      new Vector3(...scale),
    ),
  );
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

export const merge = (parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts);

export const ball = (radius: number) => new SphereGeometry(radius, 18, 14);
export const tube = (top: number, bottom: number, height: number) =>
  new CylinderGeometry(top, bottom, height, 18, 1);

/** Half-width by height, bottom to top. */
export type Profile = readonly (readonly [radius: number, y: number])[];

export const lathe = (profile: Profile) =>
  new LatheGeometry(
    profile.map(([radius, y]) => new Vector2(radius, y)),
    28,
  );

export function radiusAt(profile: Profile, y: number): number {
  for (let i = 1; i < profile.length; i++) {
    const [lowRadius, lowY] = profile[i - 1]!;
    const [highRadius, highY] = profile[i]!;
    if (y <= highY) return lowRadius + ((y - lowY) / (highY - lowY)) * (highRadius - lowRadius);
  }
  return profile.at(-1)![0];
}
