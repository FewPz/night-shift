import { Color, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, type Vector3, Vector4 } from "three";
import { type LightAround, SIDES } from "./light-around";

/** So many can be in the air at once. New ones take the place of the oldest. */
const MOST = 768;

type Range = readonly [least: number, most: number];
interface Manner {
  count: number;
  /** Seconds that one of them lasts, and metres a second. */
  lasts: Range;
  speed: Range;
  /** How far they go apart, where 1 is as far as they go ahead. */
  apart: number;
  /** Half their size in metres, and how many times as large they get. */
  size: Range;
  grows: number;
  /** Metres a second that they get faster downwards, and how much the air holds them back. */
  falls: number;
  slows: number;
  /** Those that shine add their light to what is behind them. The others cover it. */
  shines: number;
  colors: readonly (readonly [r: number, g: number, b: number])[];
  square?: boolean;
  /** They have no light of their own. */
  lit?: boolean;
  /** Seconds until the last of them has begun, and metres around the place where they do. */
  over?: number;
  around?: number;
  /** Metres that they sway to the sides. */
  sways?: number;
  /** In which share of their time they appear, how dense they are then, and how much they look like smoke. */
  comes?: number;
  dense?: number;
  wisps?: number;
}
const MANNERS = {
  /** Keys that somebody throws, or that fly out of a keyboard. */
  keys: { count: 22, lasts: [0.7, 1.3], speed: [5, 8.5], apart: 0.2, size: [0.006, 0.0095], grows: 1, falls: 9.8, slows: 0.4, shines: 0, square: true, colors: [[0.5, 0.47, 0.39], [0.5, 0.47, 0.39], [0.13, 0.13, 0.14], [0.42, 0.1, 0.07], [0.09, 0.3, 0.32]] },
  /** Air out of a can. */
  mist: { count: 34, lasts: [0.35, 0.75], speed: [3.5, 7.5], apart: 0.17, size: [0.03, 0.06], grows: 6, falls: -0.2, slows: 4, shines: 0.75, colors: [[0.15, 0.165, 0.18]] },
  /** What comes out of the ghost when something hits it: broken pieces of its picture. */
  shock: { count: 30, lasts: [0.2, 0.6], speed: [0.8, 3.6], apart: 1.6, size: [0.006, 0.022], grows: 0.4, falls: 1.5, slows: 2.5, shines: 1, square: true, colors: [[0.6, 0.85, 1.3], [1.2, 0.3, 0.35], [0.25, 1, 1.1]] },
  /** What somebody falls apart into who has died, and what rises from their card. */
  pixels: { count: 26, lasts: [0.9, 2.2], speed: [0.1, 0.8], apart: 1.1, size: [0.006, 0.017], grows: 0.3, falls: -0.5, slows: 1.2, shines: 1, square: true, over: 0.12, around: 0.3, sways: 0.06, comes: 0.06, colors: [[0.12, 0.75, 1], [0.35, 1, 1.05], [0.6, 0.9, 1.2]] },
  bits: { count: 1, lasts: [0.9, 1.6], speed: [0.12, 0.3], apart: 0.3, size: [0.003, 0.007], grows: 0.3, falls: -0.1, slows: 0.8, shines: 1, square: true, around: 0.1, sways: 0.03, comes: 0.15, colors: [[0.12, 0.75, 1], [0.35, 1, 1.05]] },
  /** Glowing dust where a fire comes up. */
  embers: { count: 40, lasts: [0.5, 1.4], speed: [0.6, 2.6], apart: 1.1, size: [0.004, 0.009], grows: 0.3, falls: -1.6, slows: 1.4, shines: 1, colors: [[1.6, 0.6, 0.12], [1.3, 0.35, 0.05]] },
  /** What a fire leaves of somebody: grey flakes that rise, and turn over in the air. */
  ash: { count: 9, lasts: [1.4, 3.6], speed: [0.1, 0.75], apart: 0.95, size: [0.003, 0.015], grows: 0.7, falls: -0.22, slows: 0.9, shines: 0, square: true, lit: true, over: 0.15, around: 0.3, sways: 0.3, comes: 0.08, colors: [[0.09, 0.087, 0.084], [0.035, 0.034, 0.033], [0.012, 0.012, 0.012], [0.05, 0.048, 0.046]] },
  sparks: { count: 6, lasts: [0.8, 2.4], speed: [0.3, 1.3], apart: 0.7, size: [0.004, 0.01], grows: 0.3, falls: -0.7, slows: 1.1, shines: 1, over: 0.15, around: 0.2, sways: 0.16, colors: [[2.6, 0.9, 0.16], [2, 0.5, 0.06]] },
  /** What trickles out of a gap that has not been open for years: grains, and the veil that they leave behind. */
  grit: { count: 14, lasts: [0.35, 0.6], speed: [0.1, 0.5], apart: 0.5, size: [0.0011, 0.0024], grows: 1, falls: 9.8, slows: 1, shines: 0, lit: true, over: 0.35, around: 0.05, dense: 1.6, colors: [[0.36, 0.31, 0.24], [0.24, 0.2, 0.16]] },
  dust: { count: 4, lasts: [0.7, 1.5], speed: [0.1, 0.35], apart: 0.6, size: [0.022, 0.04], grows: 3, falls: 0.35, slows: 3, shines: 0, lit: true, over: 0.3, around: 0.05, sways: 0.01, comes: 0.15, dense: 0.42, wisps: 1, colors: [[0.42, 0.33, 0.23]] },
  /** Flakes of rust that spring off, and lie there for a moment. */
  rust: { count: 4, lasts: [0.8, 1.6], speed: [0.3, 1], apart: 0.9, size: [0.0014, 0.0032], grows: 1, falls: 9.8, slows: 1.2, shines: 0, square: true, lit: true, over: 0.12, around: 0.03, colors: [[0.24, 0.11, 0.045], [0.16, 0.075, 0.035], [0.31, 0.16, 0.07]] },
  /** Dust that is thrown up by a knock. */
  cloud: { count: 8, lasts: [0.8, 1.9], speed: [0.4, 1.9], apart: 0.6, size: [0.04, 0.085], grows: 3.6, falls: 0.05, slows: 3.2, shines: 0, lit: true, over: 0.06, around: 0.08, sways: 0.02, comes: 0.08, dense: 0.2, wisps: 1, colors: [[0.42, 0.33, 0.23], [0.34, 0.27, 0.2]] },
  /** Over hot soup, and what falls back into it. */
  steam: { count: 1, lasts: [1, 1.7], speed: [0.1, 0.18], apart: 0.35, size: [0.014, 0.028], grows: 3.6, falls: -0.12, slows: 1, shines: 0, lit: true, over: 0.05, around: 0.026, sways: 0.022, comes: 0.35, dense: 0.3, wisps: 1, colors: [[0.55, 0.55, 0.55]] },
  drops: { count: 3, lasts: [0.2, 0.35], speed: [0.02, 0.2], apart: 0.8, size: [0.0018, 0.003], grows: 1, falls: 9.8, slows: 0.5, shines: 0, lit: true, over: 0.14, around: 0.01, dense: 3, colors: [[0.62, 0.36, 0.12]] },
  /** Cold air that sinks from ice. */
  vapour: { count: 1, lasts: [0.8, 1.2], speed: [0.05, 0.14], apart: 0.9, size: [0.018, 0.03], grows: 2.8, falls: 0.4, slows: 1.2, shines: 0, lit: true, over: 0.05, around: 0.055, sways: 0.012, comes: 0.2, dense: 0.42, wisps: 1, colors: [[0.4, 0.49, 0.58]] },
  /** Somebody feels better: something warm is around them, and rises. */
  glow: { count: 1, lasts: [0.9, 1.1], speed: [0.05, 0.05], apart: 0, size: [0.75, 0.9], grows: 1.15, falls: 0, slows: 1, shines: 1, comes: 0.5, dense: 0.09, colors: [[1, 0.56, 0.2]] },
  motes: { count: 4, lasts: [0.9, 1.9], speed: [0.15, 0.5], apart: 0.25, size: [0.008, 0.017], grows: 0.5, falls: -0.12, slows: 0.6, shines: 1, over: 0.1, around: 0.36, sways: 0.04, comes: 0.25, dense: 1.6, colors: [[1, 0.6, 0.2], [1, 0.74, 0.36]] },
} satisfies Record<string, Manner>;
export type BurstKind = keyof typeof MANNERS;
const KINDS = Object.keys(MANNERS) as BurstKind[];

const VERTEX = /* glsl */ `
#include <common>
#include <lights_pars_begin>
// Where it begins and when, which way it goes and for how long, its colour and half its size.
attribute vec4 aFrom;
attribute vec4 aWay;
attribute vec4 aLook;
// Of which kind it is, a number of its own, and how high the floor is. Then the light where it began.
attribute vec3 aOwn;
attribute vec3 aLight;
uniform float seconds;
uniform vec4 manners[${KINDS.length * 3}];
varying vec2 vAt;
varying vec3 vColor;
varying float vLeft;
varying float vOwn;
flat varying vec4 vLooks;
flat varying vec2 vMore;
void main() {
  int kind = int(aOwn.x + 0.5) * 3;
  // Falls, slows down, grows, and sways.
  vec4 flight = manners[kind];
  // Shines, is square, how dense it is, and in which time it appears.
  vLooks = manners[kind + 1];
  // Is lit, and looks like smoke.
  vMore = manners[kind + 2].xy;
  float age = seconds - aFrom.w;
  float t = age / aWay.w;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (t < 0.0 || t >= 1.0) return;
  vec3 at = aFrom.xyz + aWay.xyz * (1.0 - exp(-flight.y * age)) / flight.y;
  at.y -= 0.5 * flight.x * age * age;
  at.xz += flight.w * t * sin(age * vec2(2.3, 1.9) + aOwn.y * vec2(40.0, 70.0));
  float size = aLook.w * mix(1.0, flight.z, 1.0 - (1.0 - t) * (1.0 - t));
  bool lies = at.y < aOwn.z + size * (1.0 - vMore.y);
  if (lies) at.y = aOwn.z + size * 0.5;
  // Those that are square tumble, until they lie still.
  float turn = vLooks.y > 0.5 ? aOwn.y * 6.28 + (lies ? 0.0 : age * (6.0 + 14.0 * aOwn.y)) : 0.0;
  float squashed = vLooks.y > 0.5 && vLooks.x < 0.5 ? (lies ? 0.45 : 0.45 + 0.55 * abs(cos(turn * 1.7))) : 1.0;
  vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(position.x, position.y * squashed) * size;
  vec4 seen = viewMatrix * vec4(at, 1.0);
  vec3 light = vec3(1.0);
  if (vMore.x > 0.5) {
    light = aLight;
    #if NUM_SPOT_LIGHTS > 0
      IncidentLight lamp;
      for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
        getSpotLightInfo(spotLights[i], seen.xyz, lamp);
        light += lamp.color;
      }
    #endif
    light *= RECIPROCAL_PI;
  }
  // Smoke is thicker than it looks, and would be cut off where it goes through something.
  seen.xyz *= 1.0 - min(0.5, vMore.y * size / length(seen.xyz));
  seen.xy += corner;
  vAt = position.xy;
  vColor = aLook.rgb * light;
  vLeft = 1.0 - t;
  vOwn = aOwn.y;
  gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vColor;
varying float vLeft;
varying float vOwn;
flat varying vec4 vLooks;
flat varying vec2 vMore;
float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x), mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
}
void main() {
  bool isSquare = vLooks.y > 0.5;
  float far = length(vAt);
  float shape = isSquare ? 1.0 : pow(max(0.0, 1.0 - far), 1.5);
  if (vMore.y > 0.0) {
    // It comes apart while it fades.
    vec2 at = vAt * 1.5 + vOwn * vec2(37.0, 91.0) + vec2(0.0, vLeft);
    float thick = 0.6 * cloud(at) + 0.4 * cloud(at * 2.7 + 5.0);
    shape = max(0.0, 1.0 - far * far) * smoothstep(0.62 - 0.45 * vLeft, 1.05 - 0.25 * vLeft, thick + 0.35 * (1.0 - far));
  }
  // The top of a key is brighter than its sides.
  float top = isSquare && vLooks.x < 0.5 ? (max(abs(vAt.x), abs(vAt.y)) < 0.66 ? 1.0 : 0.55) : 1.0;
  float goes = vLooks.x > 0.5 || vMore.y > 0.0 ? 0.7 : 0.2;
  float share = min(1.0, shape * vLooks.z) * smoothstep(0.0, goes, vLeft) * smoothstep(0.0, vLooks.w, 1.0 - vLeft);
  vec3 color = vColor;
  if (vMore.x > 0.5) {
    #ifdef TONE_MAPPING
      color = toneMapping(color);
    #endif
    color = linearToOutputTexel(vec4(color, 1.0)).rgb;
  }
  gl_FragColor = vec4(color * top * share, share * (1.0 - vLooks.x));
}`;

const between = ([least, most]: Range) => least + (most - least) * Math.random();

/** Little things that fly apart. One is enough for everybody. For looks only. */
export class Bursts {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly now = { value: 0 };
  private readonly attributes: Record<"aFrom" | "aWay" | "aLook" | "aOwn" | "aLight", InstancedBufferAttribute>;
  private next = 0;
  /** When the last of them is gone. */
  private ends = 0;
  private readonly around = Array.from({ length: SIDES }, () => new Color());

  /** `light` is what shines on those that have none of their own. */
  constructor(private readonly light?: LightAround) {
    const { index, attributes: { position } } = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(index).setAttribute("position", position!);
    const attribute = (size: number) => new InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(DynamicDrawUsage);
    this.attributes = { aFrom: attribute(4), aWay: attribute(4), aLook: attribute(4), aOwn: attribute(3), aLight: attribute(3) };
    for (const [name, one] of Object.entries(this.attributes)) geometry.setAttribute(name, one);
    const manners = KINDS.flatMap((kind) => {
      const { falls, slows, grows, shines, square = false, lit = false, sways = 0, comes = 0.001, dense = 1, wisps = 0 }: Manner = MANNERS[kind];
      return [new Vector4(falls, slows, grows, sways), new Vector4(shines, Number(square), dense, comes), new Vector4(Number(lit), wisps)];
    });
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), seconds: this.now, manners: { value: manners } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, lights: true,
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    // Their places are in the shader only.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** Seconds on the clock of the scene. */
  update(seconds: number): void {
    this.now.value = seconds;
    this.mesh.visible = seconds < this.ends;
  }

  /** Lets some of them fly from a place, along `way`, which is one metre long. `share` is how many of the usual number there are. */
  burst(kind: BurstKind, from: Vector3, way: Vector3, floor: number, share = 1): void {
    const { count, lasts, speed, apart, size, colors, lit, over = 0.03, around = 0 }: Manner = MANNERS[kind];
    const { aFrom, aWay, aLook, aOwn, aLight } = this.attributes;
    const aside = (far: number) => (Math.random() + Math.random() - 1) * far;
    const light = sum.setRGB(0, 0, 0);
    if (lit && this.light) {
      this.light.read(from, this.around);
      for (const side of this.around) light.add(side);
      light.multiplyScalar(1 / SIDES);
    }
    // A part of one is one now and then.
    for (let left = count * share; left > Math.random(); left--) {
      const fast = between(speed);
      const [begins, long] = [this.now.value + Math.random() * over, between(lasts)];
      const [r, g, b] = colors[Math.floor(Math.random() * colors.length)]!;
      aFrom.setXYZW(this.next, from.x + aside(around), from.y + aside(around), from.z + aside(around), begins);
      aWay.setXYZW(this.next, (way.x + aside(apart)) * fast, (way.y + aside(apart)) * fast, (way.z + aside(apart)) * fast, long);
      aLook.setXYZW(this.next, r, g, b, between(size));
      aOwn.setXYZ(this.next, KINDS.indexOf(kind), Math.random(), floor);
      aLight.setXYZ(this.next, light.r, light.g, light.b);
      this.next = (this.next + 1) % MOST;
      this.ends = Math.max(this.ends, begins + long);
    }
    this.mesh.visible = true;
    for (const one of Object.values(this.attributes)) one.needsUpdate = true;
  }
}

const sum = new Color();
