import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type ShaderMaterial } from "three";
import { afloatMaterial, type AfloatUniforms, spread } from "./afloat";
import { FALLS, fallOf, GROWS, type Leak, LEAKS, SPLASHES } from "./places";

/** The drop itself, what jumps up where it lands, and the ring. */
const [JUMPS, PARTS] = [6, 8];

const VERTEX = /* glsl */ `
// Where it comes from and the height of the floor, seconds of its beat, how far that is ahead, which part of it this is, and a number of its own.
attribute vec4 aFrom;
attribute vec4 aBeat;
// Whether it is blood, and how far from each other they come down.
attribute vec2 aKind;
varying vec2 vAt;
varying vec4 vColor;
varying float vRing;
void main() {
  gl_Position = GONE;
  float time = seconds + aBeat.y;
  float number = floor(time / aBeat.x);
  float t = time - number * aBeat.x - ${GROWS.toFixed(2)};
  vec2 own = vec2(chance(mod(number, 97.0) * 3.7 + aBeat.w * 91.0), chance(mod(number, 89.0) * 5.3 + aBeat.w * 57.0));
  vec3 place = aFrom.xyz;
  place.xz += aKind.y * sqrt(own.x) * vec2(cos(own.y * 6.2832), sin(own.y * 6.2832));
  if (distance(place, cameraPosition) > 18.0) return;
  float falls = sqrt(2.0 * (aFrom.y - aFrom.w) / ${FALLS.toFixed(1)});
  float part = aBeat.z;
  bool blood = aKind.x > 0.5;
  vec2 size = vec2(blood ? 0.0026 : 0.0021);
  vec3 up = vec3(0.0, 1.0, 0.0);
  float share = 1.0;
  vRing = 0.0;
  if (part < 0.5) {
    if (t >= falls) return;
    if (t < 0.0) {
      // It grows until it is too heavy.
      float grown = 1.0 + t / ${GROWS.toFixed(2)};
      size *= grown;
      size.y *= 1.0 + 0.7 * grown * grown;
      place.y -= size.y;
    } else {
      place.y -= ${(FALLS / 2).toFixed(1)} * t * t;
      // What the eye sees of something that falls is a line.
      size.y += min(0.09, ${(FALLS * 0.0085).toFixed(4)} * t);
    }
  } else {
    float since = t - falls;
    if (since < 0.0 || since > ${SPLASHES.toFixed(2)}) return;
    place.y = aFrom.w;
    if (part < ${(JUMPS + 0.5).toFixed(1)}) {
      float turn = 6.2832 * (part / ${JUMPS.toFixed(1)} + own.x) + own.y;
      float luck = chance(part * 7.1 + own.x * 13.0);
      float strength = min(1.0, falls * 1.4);
      vec3 way = vec3(cos(turn) * (0.16 + 0.42 * luck), (blood ? 0.55 : 0.8) + 0.55 * chance(part + own.y * 9.0), sin(turn) * (0.16 + 0.42 * luck)) * strength;
      place += way * since - vec3(0.0, ${(FALLS / 2).toFixed(1)} * since * since, 0.0);
      if (place.y < aFrom.w) return;
      size *= 0.35 + 0.35 * luck;
    } else {
      float goes = since / ${SPLASHES.toFixed(2)};
      vRing = 1.0;
      vAt = position.xy;
      float radius = 0.012 + 0.15 * sqrt(goes);
      place += vec3(position.x, 0.0, position.y) * radius;
      place.y += 0.006;
      vColor = vec4(lightOn(place) * (blood ? vec3(0.03, 0.006, 0.006) : vec3(0.07)) * (1.0 - goes) * (1.0 - goes), 0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
      return;
    }
  }
  vec4 seen = viewMatrix * vec4(place, 1.0);
  // Thinner than a pixel, it is only fainter.
  float wide = pixelsOf(size.x * 2.0, -seen.z);
  if (wide < 1.3) { share = wide / 1.3; size *= 1.3 / wide; }
  vec3 across = normalize(cross(up, cameraPosition - place));
  place += across * position.x * size.x + up * position.y * size.y;
  vAt = position.xy;
  vec3 light = lightOn(place) * RECIPROCAL_PI;
  vColor = blood ? vec4((vec3(0.16, 0.004, 0.005) * light + light * 0.018) * share, share) : vec4(light * 0.55 * share, 0.22 * share);
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec4 vColor;
varying float vRing;
void main() {
  float far = length(vAt);
  float shape = vRing > 0.5 ? smoothstep(0.12, 0.0, abs(far - 0.86)) : smoothstep(1.0, 0.55, far);
  gl_FragColor = vec4(shown(vColor.rgb), vColor.a) * shape;
}
`;

/** Water out of taps and through ceilings, and blood where the story of the building left some. */
export function drops(uniforms: AfloatUniforms, leaks: readonly Leak[] = LEAKS): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  // Of those that fall far and often, several are in the air at once.
  const streams = leaks.flatMap((leak) => {
    const count = Math.ceil((GROWS + fallOf(leak) + SPLASHES) / leak.every);
    return Array.from({ length: count }, (_, i) => ({ leak, beat: leak.every * count, ahead: leak.ahead + i * leak.every }));
  });
  const parts = streams.flatMap(({ leak, beat, ahead }, i) =>
    Array.from({ length: leak.rings ? PARTS : PARTS - 1 }, (_, part) => ({ leak, beat, ahead, part, own: OWN[i % OWN.length]! })));
  const { index, attributes: { position } } = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(index).setAttribute("position", position!);
  const attribute = (size: number, of: (part: (typeof parts)[number]) => readonly number[]) => new InstancedBufferAttribute(Float32Array.from(parts.flatMap(of)), size);
  geometry.setAttribute("aFrom", attribute(4, ({ leak: { from, floor } }) => [...from, floor]));
  geometry.setAttribute("aBeat", attribute(4, ({ beat, ahead, part, own }) => [beat, ahead, part, own]));
  geometry.setAttribute("aKind", attribute(2, ({ leak: { blood, apart } }) => [Number(blood), apart]));
  const mesh = new Mesh(geometry, afloatMaterial(uniforms, VERTEX, FRAGMENT, { side: 2 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
const OWN = spread(199, 2.9);
