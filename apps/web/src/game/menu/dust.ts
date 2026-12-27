import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, type Vector2 } from "three";
import { BEAM_GLSL, type BeamUniforms } from "./beams";

const COUNT = 520;
/** The part of the room in which it floats, in metres. */
const LOW = [10.4, 4.85, 25.3] as const;
const SIZE = [5.6, 3.3, 7.4] as const;

const vec3 = (values: readonly number[]) => `vec3(${values.map((value) => value.toFixed(2)).join(", ")})`;

const VERTEX = /* glsl */ `
attribute vec3 aOwn;
uniform float seconds;
uniform vec2 pixels;
varying vec3 vLight;
${BEAM_GLSL}

vec3 lightOf(Beam beam, mat4 onto, highp sampler2DShadow shadows, vec3 at) {
  vec3 away = at - beam.at;
  float distant = length(away);
  float edge = max(0.0, 1.0 - distant / (beam.reach * 1.2));
  vec4 spot = onto * vec4(at, 1.0);
  return beam.color * inCone(beam, away / distant) * edge * edge / (distant * distant + 0.3) * texture(shadows, spot.xyz / spot.w);
}

void main() {
  // It sinks, slowly, and the air pushes it around.
  vec3 at = ${vec3(LOW)} + fract(position + vec3(0.004, -0.0065, 0.003) * (0.4 + aOwn) * seconds) * ${vec3(SIZE)};
  at += sin(seconds * (0.12 + 0.2 * aOwn.yzx) + aOwn * 40.0) * 0.09;
  vec4 seen = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  float wide = (0.0022 + 0.0042 * aOwn.x * aOwn.x) * projectionMatrix[1][1] * 0.5 * pixels.y / -seen.z;
  gl_PointSize = max(wide, 1.7);
  // Flakes turn, and shine when they lie flat. One that is smaller than a pixel is only fainter.
  float turned = 0.35 + 0.65 * pow(abs(sin(seconds * (0.25 + 0.6 * aOwn.z) + aOwn.y * 30.0)), 3.0);
  float share = min(1.0, wide * wide / 2.9);
  vLight = (lightOf(beams[0], onto[0], shadows0, at) + lightOf(beams[1], onto[1], shadows1, at)) * turned * share * 0.24;
}
`;
const FRAGMENT = /* glsl */ `
varying vec3 vLight;
void main() {
  gl_FragColor = vec4(vLight * smoothstep(1.0, 0.25, length(gl_PointCoord - 0.5) * 2.0), 1.0);
}
`;

/** Dust that floats through the light of both lamps, and cannot be seen anywhere else. */
export class Dust {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly values = { seconds: { value: 0 }, pixels: { value: null as Vector2 | null } };

  /** `pixels` is the size of the picture. */
  constructor(beams: BeamUniforms, pixels: Vector2) {
    this.values.pixels.value = pixels;
    const spread = (seed: number) =>
      new BufferAttribute(Float32Array.from({ length: COUNT * 3 }, (_, i) => {
        const value = Math.sin(i * 78.233 + seed) * 43758.5453;
        return value - Math.floor(value);
      }), 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", spread(1.7));
    geometry.setAttribute("aOwn", spread(9.1));
    const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...this.values, ...beams }, blending: AdditiveBlending, transparent: true, depthWrite: false });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  update(seconds: number): void {
    this.values.seconds.value = seconds;
  }
}
