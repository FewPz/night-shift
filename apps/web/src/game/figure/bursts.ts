import { CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, type Vector3 } from "three";

/** So many can be in the air at once. New ones take the place of the oldest. */
const MOST = 384;

interface Manner {
  count: number;
  /** Seconds that one of them lasts, and metres a second, from the least to the most. */
  lasts: readonly [number, number];
  speed: readonly [number, number];
  /** How far they go apart, where 1 is as far as they go ahead. */
  apart: number;
  /** Half their size in metres, and how many times as large they get. */
  size: readonly [number, number];
  grows: number;
  /** Metres a second that they get faster downwards, and how much the air holds them back. */
  falls: number;
  slows: number;
  /** Those that shine add their light to what is behind them. The others cover it. */
  shines: number;
  square: boolean;
  colors: readonly (readonly [r: number, g: number, b: number])[];
}
const MANNERS = {
  /** Keys that somebody throws, or that fly out of a keyboard. */
  keys: { count: 22, lasts: [0.7, 1.3], speed: [5, 8.5], apart: 0.2, size: [0.006, 0.0095], grows: 1, falls: 9.8, slows: 0.4, shines: 0, square: true, colors: [[0.5, 0.47, 0.39], [0.5, 0.47, 0.39], [0.13, 0.13, 0.14], [0.42, 0.1, 0.07], [0.09, 0.3, 0.32]] },
  /** Air out of a can. */
  mist: { count: 34, lasts: [0.35, 0.75], speed: [3.5, 7.5], apart: 0.17, size: [0.03, 0.06], grows: 6, falls: -0.2, slows: 4, shines: 0.75, square: false, colors: [[0.15, 0.165, 0.18]] },
  /** What comes out of the ghost when something hits it: broken pieces of its picture. */
  shock: { count: 30, lasts: [0.2, 0.6], speed: [0.8, 3.6], apart: 1.6, size: [0.006, 0.022], grows: 0.4, falls: 1.5, slows: 2.5, shines: 1, square: true, colors: [[0.6, 0.85, 1.3], [1.2, 0.3, 0.35], [0.25, 1, 1.1]] },
  /** Glowing dust where a fire comes up. */
  embers: { count: 40, lasts: [0.5, 1.4], speed: [0.6, 2.6], apart: 1.1, size: [0.004, 0.009], grows: 0.3, falls: -1.6, slows: 1.4, shines: 1, square: false, colors: [[1.6, 0.6, 0.12], [1.3, 0.35, 0.05]] },
} satisfies Record<string, Manner>;
export type BurstKind = keyof typeof MANNERS;

const VERTEX = /* glsl */ `
// Where it begins and when, which way it goes and for how long, its colour and half its size.
attribute vec4 aFrom;
attribute vec4 aWay;
attribute vec4 aLook;
// How it falls, slows down and grows, and how high the floor is.
attribute vec4 aFlight;
// Whether it shines, whether it is square, and a number of its own.
attribute vec3 aKind;
uniform float seconds;
varying vec2 vAt;
varying vec3 vColor;
varying vec3 vKind;
varying float vLeft;
void main() {
  float age = seconds - aFrom.w;
  float t = age / aWay.w;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (t < 0.0 || t >= 1.0) return;
  vec3 at = aFrom.xyz + aWay.xyz * (1.0 - exp(-aFlight.y * age)) / aFlight.y;
  at.y -= 0.5 * aFlight.x * age * age;
  float size = aLook.w * mix(1.0, aFlight.z, 1.0 - (1.0 - t) * (1.0 - t));
  bool lies = at.y < aFlight.w + size;
  if (lies) at.y = aFlight.w + size * 0.5;
  // Those that are square tumble, until they lie still.
  float turn = aKind.y > 0.5 ? aKind.z * 6.28 + (lies ? 0.0 : age * (6.0 + 14.0 * aKind.z)) : 0.0;
  float squashed = aKind.y > 0.5 && aKind.x < 0.5 ? (lies ? 0.45 : 0.45 + 0.55 * abs(cos(turn * 1.7))) : 1.0;
  vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(position.x, position.y * squashed) * size;
  vec4 seen = viewMatrix * vec4(at, 1.0);
  seen.xy += corner;
  vAt = position.xy;
  vColor = aLook.rgb;
  vKind = aKind;
  vLeft = 1.0 - t;
  gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying vec3 vColor;
varying vec3 vKind;
varying float vLeft;
void main() {
  float far = length(vAt);
  float shape = vKind.y > 0.5 ? 1.0 : pow(max(0.0, 1.0 - far), 1.5);
  // The top of a key is brighter than its sides.
  float top = vKind.y > 0.5 && vKind.x < 0.5 ? (max(abs(vAt.x), abs(vAt.y)) < 0.66 ? 1.0 : 0.55) : 1.0;
  float share = shape * smoothstep(0.0, vKind.x > 0.5 ? 0.7 : 0.2, vLeft);
  gl_FragColor = vec4(vColor * top * share, share * (1.0 - vKind.x));
}`;

const between = ([least, most]: readonly [number, number]) => least + (most - least) * Math.random();

/** Little things that fly apart. One is enough for everybody. For looks only. */
export class Bursts {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly now = { value: 0 };
  private readonly attributes: Record<"aFrom" | "aWay" | "aLook" | "aFlight" | "aKind", InstancedBufferAttribute>;
  private next = 0;

  constructor() {
    const { index, attributes: { position } } = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(index).setAttribute("position", position!);
    const attribute = (size: number) => new InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(DynamicDrawUsage);
    this.attributes = { aFrom: attribute(4), aWay: attribute(4), aLook: attribute(4), aFlight: attribute(4), aKind: attribute(3) };
    for (const [name, one] of Object.entries(this.attributes)) geometry.setAttribute(name, one);
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms: { seconds: this.now }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    // Their places are in the shader only.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** Seconds on the clock of the scene. */
  update(seconds: number): void {
    this.now.value = seconds;
  }

  /** Lets some of them fly from a place, along `way`, which is one metre long. `share` is how many of the usual number there are. */
  burst(kind: BurstKind, from: Vector3, way: Vector3, floor: number, share = 1): void {
    const { count, lasts, speed, apart, size, grows, falls, slows, shines, square, colors }: Manner = MANNERS[kind];
    const { aFrom, aWay, aLook, aFlight, aKind } = this.attributes;
    const aside = () => (Math.random() + Math.random() - 1) * apart;
    for (let i = 0; i < count * share; i++) {
      const fast = between(speed);
      const [r, g, b] = colors[Math.floor(Math.random() * colors.length)]!;
      aFrom.setXYZW(this.next, from.x, from.y, from.z, this.now.value + Math.random() * 0.03);
      aWay.setXYZW(this.next, (way.x + aside()) * fast, (way.y + aside()) * fast, (way.z + aside()) * fast, between(lasts));
      aLook.setXYZW(this.next, r, g, b, between(size));
      aFlight.setXYZW(this.next, falls, slows, grows, floor);
      aKind.setXYZ(this.next, shines, Number(square), Math.random());
      this.next = (this.next + 1) % MOST;
    }
    for (const one of Object.values(this.attributes)) one.needsUpdate = true;
  }
}
