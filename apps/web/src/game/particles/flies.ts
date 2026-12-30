import { BufferAttribute, BufferGeometry, Points, type ShaderMaterial } from "three";
import { afloatMaterial, type AfloatUniforms, spread } from "./afloat";
import { type Swarm, SWARMS } from "./places";

const VERTEX = /* glsl */ `
attribute vec4 aOwn;
// Radius and height of the swarm.
attribute vec2 aRoom;
varying vec4 vColor;
varying vec2 vWay;
/** They fly in curls that never repeat. */
vec3 flight(float t) {
  vec3 curl = vec3(sin(t * 2.1 + aOwn.x * 40.0) + 0.6 * sin(t * 4.7 + aOwn.y * 40.0), sin(t * 3.3 + aOwn.z * 40.0) + 0.5 * sin(t * 6.1 + aOwn.x * 90.0), cos(t * 2.7 + aOwn.w * 40.0) + 0.6 * sin(t * 5.3 + aOwn.z * 70.0));
  return vec3(curl.x * aRoom.x / 1.6, aRoom.y * (0.52 + 0.3 * curl.y), curl.z * aRoom.x / 1.6);
}
vec3 whereAt(float t) {
  // Now and then one sits down, and sits still.
  float lap = floor(t / 4.0);
  float part = t / 4.0 - lap;
  float sits = step(0.6, chance(lap + aOwn.x * 50.0)) * smoothstep(0.0, 0.12, part) * smoothstep(0.75, 0.62, part);
  float turn = 6.2832 * chance(lap * 1.7 + aOwn.y * 30.0);
  vec3 seat = vec3(cos(turn), 0.0, sin(turn)) * aRoom.x * 0.55 * chance(lap * 2.3 + aOwn.z * 30.0);
  return position + mix(flight(t), seat, sits);
}
void main() {
  float t = seconds * (0.85 + 0.5 * aOwn.w) + aOwn.z * 100.0;
  vec3 place = whereAt(t);
  vec4 seen = viewMatrix * vec4(place, 1.0);
  gl_Position = GONE;
  if (-seen.z < 0.12 || -seen.z > 11.0) return;
  gl_Position = projectionMatrix * seen;
  float wide = pixelsOf(0.021, -seen.z);
  gl_PointSize = clamp(wide, 2.0, 60.0);
  vec4 before = viewMatrix * vec4(whereAt(t - 0.02), 1.0);
  vWay = normalize(seen.xy - before.xy + vec2(1e-5, 0.0));
  float share = min(1.0, wide * wide / 4.0) * smoothstep(11.0, 8.0, -seen.z);
  vColor = vec4(vec3(0.02, 0.021, 0.026) * lightOn(place) * RECIPROCAL_PI, share);
}
`;
const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec2 vWay;
void main() {
  vec2 at = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
  at = vec2(dot(at, vWay), dot(at, vec2(-vWay.y, vWay.x)));
  float body = smoothstep(1.0, 0.6, length(at / vec2(0.6, 0.27)));
  // Its wings are too fast to be seen as more than a shimmer.
  float wings = 0.3 * smoothstep(1.0, 0.5, length((abs(at) - vec2(0.05, 0.45)) / vec2(0.3, 0.42)));
  float share = max(body, wings) * vColor.a;
  gl_FragColor = vec4(shown(vColor.rgb * (body > wings ? 1.0 : 6.0)) * share, share);
}
`;

/** Flies, over everything that nobody has cleaned away. */
export function flies(uniforms: AfloatUniforms, swarms: readonly Swarm[] = SWARMS): Points<BufferGeometry, ShaderMaterial> {
  const each = swarms.flatMap((swarm) => Array.from({ length: swarm.count }, () => swarm));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(each.flatMap(({ at }) => at)), 3));
  geometry.setAttribute("aRoom", new BufferAttribute(Float32Array.from(each.flatMap(({ wide, high }) => [wide, high])), 2));
  geometry.setAttribute("aOwn", new BufferAttribute(spread(each.length * 4, 7.7), 4));
  const points = new Points(geometry, afloatMaterial(uniforms, VERTEX, FRAGMENT));
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}
