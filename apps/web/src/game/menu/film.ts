import {
  type Camera, Data3DTexture, type DepthTexture, type Effect, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, NoBlending, RedFormat, RepeatWrapping, ShaderMaterial,
  Vector2, Vector3, type WebGLRenderer, WebGLRenderTarget,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { BEAM_GLSL, type Beam, type BeamUniforms, readBeams } from "./beams";

/** Places along every line of sight where the light in the air is looked at. */
const STEPS = 16;
/** Grain changes as often as the pictures of a film. */
const PICTURES_A_SECOND = 24;
const CLOUD_SIZE = 32;
/** The halo is made from a picture that is always this high, so that it looks the same on every screen. */
const HALO_HEIGHT = 240;

const PLAIN = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Makes the picture small and soft. Lamps are held back, or a single pixel of one would flicker as a blot. */
const SOFTEN = /* glsl */ `
varying vec2 vAt;
uniform sampler2D picture;
uniform vec2 pixel;
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) sum += min(texture2D(picture, vAt + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * pixel).rgb, vec3(12.0));
  gl_FragColor = vec4(sum * 0.25, 1.0);
}
`;

const DEVELOP = /* glsl */ `
varying vec2 vAt;
uniform sampler2D picture;
uniform sampler2D halo;
uniform highp sampler2D depth;
uniform highp sampler3D clouds;
uniform mat4 toWorld;
uniform vec3 eye;
uniform float seconds;
uniform vec2 frame;
${BEAM_GLSL}

float speck(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** Smoke that hangs in the room, thicker in one place than in another. */
float smoke(vec3 at) {
  return 0.45 + 0.75 * texture(clouds, at * 0.22 + vec3(0.012, -0.006, 0.009) * seconds).r + 0.35 * texture(clouds, at * 0.71 - vec3(0.02, 0.013, -0.01) * seconds).r;
}

/** What the air between the eye and the wall sends back of one beam. */
vec3 inTheAir(Beam beam, mat4 onto, highp sampler2DShadow shadows, vec3 way, float far, float start) {
  vec3 to = beam.at - eye;
  float along = dot(to, way);
  float aside = dot(to, to) - along * along;
  float inside = beam.reach * beam.reach - aside;
  if (inside <= 0.0 || beam.color.g <= 0.0) return vec3(0.0);
  // Close to the lamp there is much more light, so that is where most of the places are.
  float middle = sqrt(aside + 0.35);
  float from = atan((max(along - sqrt(inside), 0.0) - along) / middle);
  float till = atan((min(along + sqrt(inside), far) - along) / middle);
  if (till <= from) return vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 at = eye + way * (along + middle * tan(mix(from, till, (float(i) + start) / float(${STEPS}))));
    vec3 away = at - beam.at;
    float distant = length(away);
    float share = inCone(beam, away / distant) * smoothstep(beam.near, beam.near * 2.0, distant);
    if (share <= 0.0) continue;
    vec4 spot = onto * vec4(at, 1.0);
    float edge = 1.0 - distant / beam.reach;
    sum += share * texture(shadows, spot.xyz / spot.w) * smoke(at) * edge * edge;
  }
  return beam.color * beam.haze * sum * (till - from) / (float(${STEPS}) * middle);
}

vec4 cubic(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  vec3 o = vec3(s.x, s.y - 4.0 * s.x, s.z - 4.0 * s.y + 6.0 * s.x);
  return vec4(o, 6.0 - o.x - o.y - o.z) / 6.0;
}
/** Reads a small picture without showing its pixels. */
vec3 smoothly(vec2 at, float level) {
  vec2 size = vec2(textureSize(halo, int(level)));
  vec2 spot = at * size - 0.5;
  vec2 part = fract(spot);
  spot -= part;
  vec4 x = cubic(part.x);
  vec4 y = cubic(part.y);
  vec4 s = vec4(x.xz + x.yw, y.xz + y.yw);
  vec4 o = (spot.xxyy + vec2(-0.5, 1.5).xyxy + vec4(x.yw, y.yw) / s) / size.xxyy;
  vec2 share = vec2(s.x / (s.x + s.y), s.z / (s.z + s.w));
  return mix(
    mix(textureLod(halo, o.yw, level).rgb, textureLod(halo, o.xw, level).rgb, share.x),
    mix(textureLod(halo, o.yz, level).rgb, textureLod(halo, o.xz, level).rgb, share.x), share.y
  );
}

void main() {
  vec3 color = texture2D(picture, vAt).rgb;
  float number = floor(mod(seconds * ${PICTURES_A_SECOND.toFixed(1)}, 977.0));

  vec4 end = toWorld * vec4(vec3(vAt, texture2D(depth, vAt).r) * 2.0 - 1.0, 1.0);
  vec3 way = end.xyz / end.w - eye;
  float far = length(way);
  float start = speck(gl_FragCoord.xy + number * vec2(11.0, 23.0));
  color += inTheAir(beams[0], onto[0], shadows0, way / far, far, start) + inTheAir(beams[1], onto[1], shadows1, way / far, far, start);

  // Light that spreads in the lens around everything bright.
  vec3 around = vec3(0.0);
  float weights = 0.0;
  for (int i = 0; i < 5; i++) {
    float weight = 1.0 / (1.0 + float(i) * 0.45);
    around += smoothly(vAt, float(i)) * weight;
    weights += weight;
  }
  color = mix(color, around / weights, 0.07);

  color *= 1.0 - 0.65 * smoothstep(0.1, 0.41, length((vAt - 0.5) * frame));

  float fleck = speck(gl_FragCoord.xy + number * vec2(37.0, 17.0)) + speck(gl_FragCoord.yx + 91.7 + number * vec2(13.0, 29.0)) - 1.0;
  gl_FragColor = vec4(max(vec3(0.0), color * (1.0 + fleck * 0.05) + fleck * 0.00022), 1.0);
}
`;

/** Chance in three dimensions, which repeats without a seam. */
function drawClouds(): Data3DTexture {
  const chance = (i: number) => {
    const value = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const texture = new Data3DTexture(Uint8Array.from({ length: CLOUD_SIZE ** 3 }, (_, i) => chance(i) * 255), CLOUD_SIZE, CLOUD_SIZE, CLOUD_SIZE);
  texture.format = RedFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const pass = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) =>
  new ShaderMaterial({ vertexShader: PLAIN, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending });

/** What a camera makes of a dark room: light that hangs in the dusty air, a halo around lamps, dark corners and grain. */
export class Film implements Effect {
  readonly needsDepthTexture = true;
  /** Smoke and grain stand still as long as this does. */
  seconds = 0;
  private readonly quad = new FullScreenQuad();
  private readonly small = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  private readonly softenValues = { picture: { value: null as WebGLRenderTarget["texture"] | null }, pixel: { value: new Vector2() } };
  private readonly values = {
    picture: { value: null as WebGLRenderTarget["texture"] | null }, halo: { value: this.small.texture }, depth: { value: null as DepthTexture | null }, clouds: { value: drawClouds() },
    toWorld: { value: new Matrix4() }, eye: { value: new Vector3() }, seconds: { value: 0 }, frame: { value: new Vector2() },
  };
  private readonly soften: ShaderMaterial;
  private readonly develop: ShaderMaterial;

  constructor(
    private readonly camera: Camera,
    private readonly beams: readonly [Beam, Beam],
    private readonly air: BeamUniforms,
  ) {
    this.soften = pass(SOFTEN, this.softenValues);
    this.develop = pass(DEVELOP, { ...this.values, ...air });
  }

  setDepthTexture(texture: DepthTexture): void {
    this.values.depth.value = texture;
  }

  setSize(width: number, height: number): void {
    const wide = Math.max(1, Math.round((HALO_HEIGHT * width) / height));
    this.small.setSize(wide, HALO_HEIGHT);
    this.softenValues.pixel.value.set(0.25 / wide, 0.25 / HALO_HEIGHT);
  }

  render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    const { values, softenValues, camera } = this;
    softenValues.picture.value = values.picture.value = readBuffer.texture;
    values.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    values.eye.value.setFromMatrixPosition(camera.matrixWorld);
    // Width and height of what one sees from one metre away. The same things are in the dark corners whatever shape the page has.
    const { elements } = camera.projectionMatrixInverse;
    values.frame.value.set(elements[0]!, elements[5]!).multiplyScalar(2);
    values.seconds.value = this.seconds;
    readBeams(this.beams, this.air);
    this.draw(renderer, this.soften, this.small);
    this.draw(renderer, this.develop, writeBuffer);
  }

  dispose(): void {
    this.quad.dispose();
    this.small.dispose();
    this.soften.dispose();
    this.develop.dispose();
    this.values.clouds.value.dispose();
  }

  private draw(renderer: WebGLRenderer, material: ShaderMaterial, target: WebGLRenderTarget): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}
