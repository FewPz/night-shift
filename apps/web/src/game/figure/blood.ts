import { bloodOf, type Life } from "@night-shift/shared";
import { type Bone, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, SrcColorFactor, Vector3, ZeroFactor } from "three";
import { HAZE } from "../building/grade";

/** So many drops are in the air and on the floor at once. New ones take the place of the oldest. */
const MOST = 512;
/** How many fly from a blow, and how fast, in metres a second. */
const [SPLASH, SLOWEST, FASTEST] = [70, 0.6, 4.4];
/** Seconds until a stain on the floor has faded, and the pool below somebody who lies there. */
const [STAYS, POOL_STAYS] = [14, 60];
/** How far the pool gets, in metres, and in how many seconds. */
const [POOL, FILLS] = [0.55, 40];

/**
 * Every drop flies along a curve until it hits the floor, and is a stain from then on. The graphics card works out where it
 * is, so that nothing has to be done for a drop after it was let go.
 */
const DROP = /* glsl */ `
#define GRAVITY 9.8
// Where it begins and when, how fast it is and how high the floor is, and its radius in the air and on the floor with
// the seconds in which it spreads and until it is gone.
attribute vec4 aFrom;
attribute vec4 aWay;
attribute vec4 aSize;
uniform float seconds;
varying vec2 vAt;
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
float falls() { return (aWay.y + sqrt(max(0.0, aWay.y * aWay.y + 2.0 * GRAVITY * (aFrom.y - aWay.w)))) / GRAVITY; }
`;

const IN_THE_AIR = {
  vertexShader: /* glsl */ `
    ${DROP}
    void main() {
      vAt = position.xy;
      float age = seconds - aFrom.w;
      gl_Position = NOWHERE;
      if (age < 0.0 || age > falls()) return;
      vec3 at = aFrom.xyz + aWay.xyz * age - vec3(0.0, 0.5 * GRAVITY * age * age, 0.0);
      vec3 way = aWay.xyz - vec3(0.0, GRAVITY * age, 0.0);
      // The faster it is, the longer the streak that an eye sees.
      float fast = length(way);
      vec3 across = normalize(cross(way, cameraPosition - at));
      at += way * position.y * (aSize.x / max(fast, 0.01) + 0.014) + across * position.x * aSize.x;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vAt;
    void main() {
      float far = dot(vAt, vAt);
      if (far > 1.0) discard;
      gl_FragColor = vec4(mix(vec3(0.3, 0.012, 0.018), vec3(0.13, 0.0, 0.005), far), 1.0);
    }`,
};

/** It takes away the green and the blue of whatever light the floor has, also that of a torch. */
const ON_THE_FLOOR = {
  vertexShader: /* glsl */ `
    ${DROP}
    varying float vSeed;
    varying float vThick;
    void main() {
      float fall = falls();
      float age = seconds - aFrom.w - fall;
      vAt = position.xy;
      vSeed = fract(aFrom.x * 7.31 + aFrom.z * 3.77 + aFrom.w) * 40.0;
      gl_Position = NOWHERE;
      if (age < 0.0 || age > aSize.w || aSize.y == 0.0) return;
      vec2 way = aWay.xz;
      float fast = length(way);
      way = mix(vec2(sin(vSeed), cos(vSeed)), way / max(fast, 0.01), step(0.5, fast));
      vec3 at = vec3(aFrom.x + aWay.x * fall, aWay.w + 0.005, aFrom.z + aWay.z * fall);
      float wide = aSize.y * (1.0 - exp(-3.0 * age / aSize.z));
      at.xz += way * position.y * wide * (1.0 + min(fast * 0.4, 1.8)) + vec2(-way.y, way.x) * position.x * wide;
      vec4 seen = viewMatrix * vec4(at, 1.0);
      vThick = (1.0 - smoothstep(aSize.w * 0.6, aSize.w, age)) * exp(-dot(seen.xyz, seen.xyz) * ${(HAZE.density ** 2).toFixed(6)});
      gl_Position = projectionMatrix * seen;
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vAt;
    varying float vSeed;
    varying float vThick;
    void main() {
      float angle = atan(vAt.y, vAt.x);
      float edge = 0.72 + 0.1 * sin(angle * 2.0 + vSeed) + 0.07 * sin(angle * 5.0 + vSeed * 2.3) + 0.05 * sin(angle * 9.0 + vSeed * 4.1);
      float far = length(vAt) / edge;
      float thick = smoothstep(1.0, 0.86, far) * vThick;
      gl_FragColor = vec4(mix(vec3(1.0), mix(vec3(0.4, 0.03, 0.04), vec3(0.62, 0.08, 0.09), smoothstep(0.5, 0.95, far)), thick), 1.0);
    }`,
};

const between = (least: number, most: number) => least + (most - least) * Math.random();

/** Blood that flies and falls out of people, and what it leaves on the floor. One is enough for everybody. For looks only. */
export class Blood {
  readonly group = new Group();
  private readonly now = { value: 0 };
  private readonly attributes = Object.fromEntries(
    ["aFrom", "aWay", "aSize"].map((name) => [name, new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage)]),
  ) as Record<"aFrom" | "aWay" | "aSize", InstancedBufferAttribute>;
  private next = 0;
  private readonly way = new Vector3();

  constructor() {
    const { index, attributes: { position } } = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry().setIndex(index).setAttribute("position", position!);
    for (const [name, attribute] of Object.entries(this.attributes)) geometry.setAttribute(name, attribute);
    const uniforms = { seconds: this.now };
    const air = new Mesh(geometry, new ShaderMaterial({ ...IN_THE_AIR, uniforms }));
    const floor = new Mesh(geometry, new ShaderMaterial({
      ...ON_THE_FLOOR, uniforms, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
    }));
    floor.renderOrder = 3;
    this.group.add(air, floor);
    // Their places are in the shader only.
    air.frustumCulled = floor.frustumCulled = false;
    air.material.side = floor.material.side = DoubleSide;
  }

  /** Seconds on the clock of the scene. */
  update(seconds: number): void {
    this.now.value = seconds;
  }

  /** Takes all of it away. */
  clear(): void {
    this.attributes.aSize.array.fill(0);
    this.attributes.aSize.needsUpdate = true;
  }

  /** Lets go of one drop. `floor` is how high the floor is, if a stain can lie there. */
  drop(from: Vector3, way: Vector3, floor: number | undefined, size: number): void {
    this.write(from, way, floor ?? from.y - 1, [size * 0.22, floor === undefined ? 0 : size, 0.12, STAYS]);
  }

  /** A blow opens a wound at `from`, and went to `to`, which is one metre long. */
  splash(from: Vector3, to: Vector3, floor: number | undefined): void {
    for (let i = 0; i < SPLASH; i++) {
      const fast = between(SLOWEST, FASTEST);
      const { way } = this;
      way.set(between(-1, 1), between(-0.35, 0.9), between(-1, 1)).multiplyScalar(0.62).add(to).multiplyScalar(fast * 0.7);
      this.drop(from, way, floor, between(0.01, 0.04) * (1.3 - fast / FASTEST));
    }
  }

  /** Blood spreads below somebody who lies on the floor. */
  spread(at: Vector3, floor: number): void {
    this.write(this.way.copy(at).setY(floor), new Vector3(), floor, [0, POOL, FILLS, POOL_STAYS]);
  }

  private write(from: Vector3, way: Vector3, floor: number, size: readonly [number, number, number, number]): void {
    const { aFrom, aWay, aSize } = this.attributes;
    aFrom.setXYZW(this.next, from.x, from.y, from.z, this.now.value);
    aWay.setXYZW(this.next, way.x, way.y, way.z, floor);
    aSize.setXYZW(this.next, ...size);
    aFrom.needsUpdate = aWay.needsUpdate = aSize.needsUpdate = true;
    this.next = (this.next + 1) % MOST;
  }
}

/** Where the wound is that they hold, seen from the chest, and how long it takes until the next drop falls when nothing is left of them, in seconds. */
const WOUND = new Vector3(0, -0.16, -0.17);
const DRIPS = [0.06, 0.22] as const;
/** Below the belly of somebody who lies on the floor. */
const BELOW = new Vector3(0.04, 0, -0.16);
/** Where somebody falls whom the ghost has stabbed. */
const LAST = new Vector3(0.22, 0, 0.02);
/** Blood comes out of a stab along the blade, and up. */
const [OUT_OF, UPWARDS] = [0.55, 0.6];
/** Whoever is suddenly so many metres away did not walk there. */
const JUMP = 0.5;

/**
 * How one person bleeds: a splash with every blow, drops from the wound as long as they are hurt, and a pool once they lie there.
 * `lost` is how much of their health is gone, from 0 to 1. Nothing comes out of them before `bloodOf` says so.
 */
export class Bleeding {
  private readonly was = new Vector3();
  private readonly at = new Vector3();
  private readonly way = new Vector3();
  /** Stains would float over the steps of a flight of stairs. */
  private isLevel = true;
  private waits = 0;
  private life: Life = "up";

  constructor(
    private readonly blood: Blood,
    private readonly group: Group,
    private readonly bones: Readonly<Record<string, Bone>>,
  ) {}

  private get floor(): number | undefined {
    return this.isLevel ? this.group.position.y : undefined;
  }

  /** A blow hits them that comes from a place in the world. */
  hit(from: Vector3, lost: number): void {
    if (!bloodOf(lost)) return;
    this.bones["chest"]!.getWorldPosition(this.at);
    this.way.subVectors(this.group.position, from).setY(0).normalize();
    this.blood.splash(this.at, this.way, this.floor);
  }

  /** A blade goes into the belly of somebody who faces whoever has it. After the last one they fall. */
  stab(isLast: boolean): void {
    const { rotation, position } = this.group;
    this.bones["chest"]!.localToWorld(this.at.copy(WOUND));
    this.way.set(-Math.sin(rotation.y) * OUT_OF, UPWARDS, -Math.cos(rotation.y) * OUT_OF);
    this.blood.splash(this.at, this.way, this.floor);
    if (isLast && this.isLevel) this.blood.spread(this.group.localToWorld(this.at.copy(LAST)), position.y);
  }

  /** `isHeld` for somebody whom the ghost holds upright. */
  update(lost: number, life: Life, delta: number, isHeld = false): void {
    const { group, was, at, way } = this;
    const { position } = group;
    way.subVectors(position, was);
    was.copy(position);
    const far = Math.hypot(way.x, way.z);
    const walks = far < JUMP;
    if (far > 0.001) this.isLevel = !walks || Math.abs(way.y) < far * 0.1;
    way.multiplyScalar(walks ? 1 / Math.max(delta, 0.001) : 0);
    if (life === "down" && this.life === "up" && this.isLevel) this.blood.spread(group.localToWorld(at.copy(BELOW)), position.y);
    this.life = life;
    if ((life !== "up" && !isHeld) || !bloodOf(lost)) return;
    this.waits -= delta * lost;
    if (this.waits > 0) return;
    this.waits = between(...DRIPS);
    this.blood.drop(this.bones["chest"]!.localToWorld(at.copy(WOUND)), way, this.floor, between(0.018, 0.048));
  }
}
