import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NoBlending, PlaneGeometry, type ShaderMaterial } from "three";
import { AIR_GLSL } from "../building/air";
import { afloatMaterial, type AfloatUniforms, spread } from "./afloat";
import { DRAUGHTS, GUSTS } from "./places";

const VERTEX = /* glsl */ `
// The corner and the size of the room that it moves in, how high it rises, and whether it is a leaf.
attribute vec3 aLow;
attribute vec3 aRoom;
attribute vec2 aKind;
attribute vec4 aOwn;
varying vec2 vSpot;
varying vec3 vLight;
varying vec3 vAt;
flat varying vec4 vOwn;

mat3 turned(vec3 axis, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  vec3 a = axis * (1.0 - c);
  return mat3(a.x * axis + vec3(c, axis.z * s, -axis.y * s), a.y * axis + vec3(-axis.z * s, c, axis.x * s), a.z * axis + vec3(axis.y * s, -axis.x * s, c));
}

void main() {
  bool isLeaf = aKind.y > 0.5;
  vec3 middle;
  // A sheet lies flat at first: its width along x, and its height along z.
  vec3 corner;
  mat3 turn;
  float bent;
  float flies = 1.0;
  vec2 size = isLeaf ? vec2(0.045, 0.07) * (0.7 + 0.6 * aOwn.z) : vec2(0.21, 0.297);
  if (isLeaf) {
    // The wind takes them along, in gusts, and they come back on the other side.
    float blown = seconds + 1.6 * sin(seconds * 0.31 + aOwn.w * 2.0) + 0.7 * sin(seconds * 0.83 + aOwn.w);
    vec3 at = aOwn.xyz * aRoom + vec3(0.9 + 0.8 * aOwn.y, -0.42 - 0.3 * aOwn.x, 0.55 + 0.5 * aOwn.z) * blown;
    vec3 share = fract(at / aRoom);
    middle = aLow + share * aRoom + vec3(0.25, 0.12, 0.25) * sin(seconds * (1.1 + aOwn.zxy) + aOwn.xyz * 30.0);
    vec3 edge = abs(share - 0.5) * 2.0;
    size *= smoothstep(1.0, 0.9, max(edge.x, max(edge.y, edge.z)));
    float spins = seconds * (1.3 + 2.2 * aOwn.x) + aOwn.y * 60.0;
    turn = turned(normalize(aOwn.xyz - 0.45), spins) * turned(vec3(0.0, 1.0, 0.0), spins * 0.6);
    bent = 0.5;
  } else {
    // It lies for a while, and then a draught carries it to another place.
    float every = 8.0 + 9.0 * aOwn.x;
    float time = seconds / every + aOwn.y * 60.0;
    float number = floor(time);
    float lasts = (2.4 + 2.2 * aOwn.z) / every;
    float goes = clamp((time - number) / lasts, 0.0, 1.0);
    vec2 from = vec2(chance(mod(number, 211.0) + aOwn.w * 61.0), chance(mod(number, 197.0) * 1.31 + aOwn.w * 83.0));
    vec2 to = vec2(chance(mod(number + 1.0, 211.0) + aOwn.w * 61.0), chance(mod(number + 1.0, 197.0) * 1.31 + aOwn.w * 83.0));
    float along = goes * goes * (3.0 - 2.0 * goes);
    flies = sin(goes * 3.14159);
    float luck = chance(number * 0.37 + aOwn.z * 17.0);
    vec2 way = (to - from) * aRoom.xz;
    vec2 aside = normalize(vec2(-way.y, way.x) + 1e-4);
    middle = vec3(aLow.x + from.x * aRoom.x + way.x * along, aLow.y, aLow.z + from.y * aRoom.z + way.y * along);
    middle.xz += aside * 0.35 * sin(goes * 9.0 + luck * 6.0) * flies;
    middle.y += 0.004 + 0.003 * aOwn.w + aKind.x * (0.35 + 0.65 * luck) * pow(flies, 1.4) * (1.0 + 0.2 * sin(goes * 13.0)) + 0.12 * min(1.0, flies * 6.0);
    float heading = mix(chance(number + aOwn.x * 9.0), chance(number + 1.0 + aOwn.x * 9.0), along) * 6.2832;
    // It turns over so many times on the way, and always ends up lying flat.
    float rolls = 6.2832 * (1.0 + floor(luck * 2.99)) * along + 0.7 * sin(goes * 12.0) * flies;
    vec3 axis = vec3(aside.x, 0.0, aside.y);
    turn = turned(axis, rolls) * turned(vec3(0.0, 1.0, 0.0), heading);
    bent = 0.05 + 1.1 * flies * (0.6 + 0.4 * sin(goes * 17.0 + aOwn.x * 9.0));
  }
  // It is bent along its height, like the edge of a wheel.
  float at = position.y * size.y;
  float curve = bent / (isLeaf ? 0.07 : 0.3);
  corner = vec3(position.x * size.x, (1.0 - cos(at * curve)) / curve, sin(at * curve) / curve);
  vec3 facing = turn * vec3(0.0, cos(at * curve), -sin(at * curve));
  vec3 place = middle + turn * corner;
  vAt = place;
  vSpot = position.xy + 0.5;
  vOwn = aOwn;
  vec3 light = lightOn(middle);
  // Most of it comes from above, and some goes through.
  light *= 0.55 + 0.45 * abs(facing.y);
  if (isLeaf) light = vec3(0.3, 0.37, 0.48) + lightAfloat(middle, 5.0) * 90.0;
  vec3 color = isLeaf ? mix(vec3(0.16, 0.09, 0.03), vec3(0.2, 0.16, 0.05), aOwn.w) : mix(vec3(0.5, 0.47, 0.4), vec3(0.62, 0.6, 0.55), aOwn.w);
  vLight = color * light * RECIPROCAL_PI;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
  if (size.x <= 0.0 || distance(middle, cameraPosition) > (isLeaf ? 45.0 : 26.0)) gl_Position = GONE;
}
`;
const FRAGMENT = /* glsl */ `
varying vec2 vSpot;
varying vec3 vLight;
varying vec3 vAt;
flat varying vec4 vOwn;
${AIR_GLSL}
float speck(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(speck(cell), speck(cell + vec2(1, 0)), part.x), mix(speck(cell + vec2(0, 1)), speck(cell + vec2(1, 1)), part.x), part.y);
}
void main() {
  vec3 light = vLight;
  #ifdef LEAVES
    // Pointed at both ends, with a vein in the middle.
    vec2 at = vSpot * 2.0 - 1.0;
    float edge = 0.9 * pow(max(0.0, 1.0 - abs(at.y)), 0.65) * (0.85 + 0.15 * sin(at.y * 22.0));
    if (abs(at.x) > edge) discard;
    light *= mix(0.6, 1.0, smoothstep(0.0, 0.12, abs(at.x)));
  #else
    // Lines of writing, some of them short, on the side that was printed. From far away they are only grey.
    float ragged = cloud(vSpot * 14.0 + vOwn.xy * 50.0);
    vec2 side = min(vSpot, 1.0 - vSpot);
    if (min(side.x, side.y) < 0.035 * smoothstep(0.55, 0.9, ragged)) discard;
    float lines = vSpot.y * 34.0;
    float line = floor(lines);
    float ends = 0.45 + 0.43 * speck(vec2(line, vOwn.x * 90.0));
    float words = step(0.2, speck(vec2(floor(vSpot.x * 46.0 + speck(vec2(line, 3.0)) * 9.0), line)));
    float inked = step(0.12, vSpot.x) * step(vSpot.x, ends) * step(0.1, vSpot.y) * step(vSpot.y, 0.9) * step(0.12, speck(vec2(line, vOwn.y * 40.0)));
    float sharp = smoothstep(0.9, 0.3, fwidth(lines));
    float ink = mix(0.3, words * smoothstep(0.2, 0.3, fract(lines)) * smoothstep(0.75, 0.65, fract(lines)), sharp) * inked;
    if (gl_FrontFacing) light *= 1.0 - 0.72 * ink;
    light *= mix(vec3(1.0), vec3(0.55, 0.47, 0.36), smoothstep(0.45, 0.85, cloud(vSpot * 3.0 + vOwn.zw * 30.0)) * 0.8);
  #endif
  gl_FragColor = vec4(throughHaze(shown(light), vAt), 1.0);
}
`;

type Sheet = readonly [low: readonly number[], room: readonly number[], rises: number];

function make(uniforms: AfloatUniforms, sheets: readonly Sheet[], areLeaves: boolean): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const { index, attributes: { position } } = new PlaneGeometry(1, 1, 1, areLeaves ? 2 : 6);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(index).setAttribute("position", position!);
  const attribute = (size: number, values: readonly number[]) => new InstancedBufferAttribute(Float32Array.from(values), size);
  geometry.setAttribute("aLow", attribute(3, sheets.flatMap(([low]) => low)));
  geometry.setAttribute("aRoom", attribute(3, sheets.flatMap(([, room]) => room)));
  geometry.setAttribute("aKind", attribute(2, sheets.flatMap(([, , rises]) => [rises, Number(areLeaves)])));
  geometry.setAttribute("aOwn", new InstancedBufferAttribute(spread(sheets.length * 4, areLeaves ? 11.3 : 13.7), 4));
  // They are cut out of their squares and cover what is behind them, so they are drawn like everything else.
  const material = afloatMaterial(uniforms, VERTEX, FRAGMENT, { side: DoubleSide, transparent: false, depthWrite: true, blending: NoBlending });
  if (areLeaves) material.defines = { LEAVES: "" };
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Sheets of paper that a draught takes along through halls and corridors. */
export const papers = (uniforms: AfloatUniforms) =>
  make(uniforms, DRAUGHTS.flatMap(({ x, z, floor, rises, count }) => Array.from({ length: count }, (): Sheet => [[x[0], floor, z[0]], [x[1] - x[0], 0, z[1] - z[0]], rises])), false);

/** Leaves in the wind outside. */
export const leaves = (uniforms: AfloatUniforms) =>
  make(uniforms, GUSTS.flatMap(({ low, high, count }) => Array.from({ length: count }, (): Sheet => [low, high.map((value, k) => value - low[k]!), 0])), true);
