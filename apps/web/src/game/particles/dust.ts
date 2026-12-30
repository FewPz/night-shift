import { BufferAttribute, BufferGeometry, Points, type ShaderMaterial } from "three";
import { afloatMaterial, type AfloatUniforms, measure, spread } from "./afloat";

/** Finer dust close by, and more of it further away. It is always around the eye, and what leaves the box on one side comes in on the other. */
const BOXES = [
  { count: 1100, size: [5.4, 3.2, 5.4], metres: [0.0022, 0.0072] },
  { count: 4200, size: [16, 6.5, 16], metres: [0.005, 0.02] },
] as const;

const vec = (values: readonly number[]) => `vec${values.length}(${values.map((value) => value.toFixed(4)).join(", ")})`;

const VERTEX = /* glsl */ `
attribute vec4 aOwn;
varying vec3 vLight;
void main() {
  bool isNear = aOwn.w > 1.0;
  vec3 box = isNear ? ${vec(BOXES[0].size)} : ${vec(BOXES[1].size)};
  vec2 sizes = isNear ? ${vec(BOXES[0].metres)} : ${vec(BOXES[1].metres)};
  // The air creeps through the building and curls, and what floats in it sinks slowly.
  vec3 at = position * box + vec3(0.075, -0.026, 0.05) * (0.45 + aOwn.xyz) * seconds;
  at += vec3(0.24, 0.13, 0.24) * sin(seconds * (0.16 + 0.42 * aOwn.yzx) + aOwn.xyz * 40.0);
  vec3 off = mod(at - cameraPosition + box * 0.5, box) - box * 0.5;
  vec3 place = cameraPosition + off;
  vec4 seen = viewMatrix * vec4(place, 1.0);
  float far = length(off);
  gl_Position = projectionMatrix * seen;
  float wide = pixelsOf(mix(sizes.x, sizes.y, aOwn.x * aOwn.x * aOwn.x), -seen.z);
  gl_PointSize = clamp(wide, 1.6, 18.0);
  vec3 edge = abs(off) / (box * 0.5);
  float share = smoothstep(1.0, 0.72, max(edge.x, max(edge.y, edge.z))) * smoothstep(0.22, 0.75, far);
  // One that is smaller than a pixel is only fainter. Flakes turn, and shine when they lie flat.
  share *= min(1.0, wide * wide / 2.56) * (0.3 + 0.7 * pow(abs(sin(seconds * (0.3 + 0.8 * aOwn.z) + aOwn.y * 30.0)), 3.0));
  if (share <= 0.002 || -seen.z < 0.1) { gl_Position = GONE; return; }
  vLight = (lightAfloat(place, 1.0) * 46.0 + around * 0.07) * vec3(1.0, 0.92, 0.8) * share;
}
`;
const FRAGMENT = /* glsl */ `
varying vec3 vLight;
void main() {
  gl_FragColor = vec4(shown(vLight) * smoothstep(1.0, 0.2, length(gl_PointCoord - 0.5) * 2.0), 0.0);
}
`;

/** Dust that floats everywhere in the building, and shows where a lamp, a torch or the moon shines through it. */
export function dust(uniforms: AfloatUniforms): Points<BufferGeometry, ShaderMaterial> {
  const count = BOXES[0].count + BOXES[1].count;
  const own = spread(count * 4, 9.1);
  // The last number says which of the two boxes it belongs to.
  for (let i = 0; i < count; i++) own[i * 4 + 3] = i < BOXES[0].count ? 2 : 0;
  const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(spread(count * 3, 1.7), 3)).setAttribute("aOwn", new BufferAttribute(own, 4));
  const points = new Points(geometry, afloatMaterial(uniforms, VERTEX, FRAGMENT));
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.onBeforeRender = (renderer) => measure(uniforms, renderer);
  return points;
}
