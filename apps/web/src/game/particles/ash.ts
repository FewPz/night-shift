import { BufferAttribute, BufferGeometry, type IUniform, Points, type ShaderMaterial } from "three";
import { afloatMaterial, type AfloatUniforms, spread } from "./afloat";

const COUNT = 1300;

const VERTEX = /* glsl */ `
attribute vec4 aOwn;
uniform float share;
varying vec4 vColor;
varying vec3 vTurn;
void main() {
  // One in five still glows.
  bool glows = aOwn.w > 0.8;
  vec3 box = vec3(11.0, 6.0, 11.0);
  vec3 at = position * box + vec3(0.16, glows ? 0.13 : -0.3, 0.1) * (0.5 + aOwn.xyz) * seconds;
  at += vec3(0.32, 0.1, 0.32) * sin(seconds * (0.5 + 0.7 * aOwn.yzx) + aOwn.xyz * 40.0);
  vec3 off = mod(at - cameraPosition + box * 0.5, box) - box * 0.5;
  vec3 place = cameraPosition + off;
  vec4 seen = viewMatrix * vec4(place, 1.0);
  gl_Position = projectionMatrix * seen;
  float wide = pixelsOf(glows ? 0.016 : mix(0.018, 0.06, aOwn.x * aOwn.x), -seen.z);
  gl_PointSize = clamp(wide, glows ? 2.8 : 1.8, 40.0);
  vec3 edge = abs(off) / (box * 0.5);
  // More and more of them come, until all are there.
  float there = smoothstep(1.0, 0.75, max(edge.x, max(edge.y, edge.z))) * smoothstep(0.35, 0.9, length(off)) * smoothstep(0.0, 0.25, share - 0.75 * aOwn.y) * min(1.0, wide / 1.8);
  if (there <= 0.004 || -seen.z < 0.1) { gl_Position = GONE; return; }
  float turned = seconds * (1.1 + 1.5 * aOwn.z) + aOwn.y * 50.0;
  vTurn = vec3(aOwn.x * 6.28 + 0.6 * sin(turned), 0.3 + 0.7 * abs(cos(turned)), glows ? -1.0 : aOwn.z);
  vec3 grey = mix(vec3(0.08), vec3(0.42, 0.4, 0.38), aOwn.z);
  vColor = glows ? vec4(vec3(1.0, 0.4, 0.1) * (0.6 + 0.4 * sin(seconds * 1.7 + aOwn.x * 30.0)) * there, 0.0) : vec4(grey * lightOn(place) * RECIPROCAL_PI, there);
}
`;
const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec3 vTurn;
void main() {
  vec2 at = (gl_PointCoord - 0.5) * 2.0;
  if (vTurn.z < 0.0) {
    // As it is in the picture, because a light this bright would turn out white.
    gl_FragColor = vec4(vColor.rgb * smoothstep(1.0, 0.1, length(at)), 0.0);
    return;
  }
  // A flake that tumbles, and whose edge is burnt off unevenly.
  float c = cos(vTurn.x);
  float s = sin(vTurn.x);
  at = mat2(c, s, -s, c) * at;
  at.y /= vTurn.y;
  float around = atan(at.y, at.x);
  float edge = 0.72 + 0.12 * sin(around * 2.0 + vTurn.z * 40.0) + 0.09 * sin(around * 3.0 + vTurn.z * 90.0) + 0.06 * sin(around * 7.0 + vTurn.z * 20.0);
  float share = smoothstep(edge, edge - 0.25, length(at)) * vColor.a;
  gl_FragColor = vec4(shown(vColor.rgb) * share, share);
}
`;

/** Ash and embers of the finale. `share` goes from 0, where there is none, to 1. */
export function ash(uniforms: AfloatUniforms, share: IUniform<number>): Points<BufferGeometry, ShaderMaterial> {
  const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(spread(COUNT * 3, 3.3), 3)).setAttribute("aOwn", new BufferAttribute(spread(COUNT * 4, 5.9), 4));
  const material = afloatMaterial(uniforms, VERTEX, FRAGMENT);
  material.uniforms["share"] = share;
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}
