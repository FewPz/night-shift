import { type Fire, FIREWALL } from "@night-shift/shared";
import { AdditiveBlending, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import type { Bursts } from "../figure/bursts";

/** Metres between the sheets that a wall of fire is made of, and how far its light reaches on the floor around it. */
const [APART, GLOW] = [FIREWALL.thick / 2, 1.3];
/** Metres that its flames go into the wall on each side, because they get thinner towards their ends. */
const INTO = 0.22;
/** Shares a second in which it comes up and goes out. */
const [COMES, GOES] = [7, 3];

const NOISE = /* glsl */ `
float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x), mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
}`;
/** How far it goes to each side, in metres, and how much of it is there, from 0 to 1. */
const UNIFORMS = /* glsl */ `
uniform float wide;
uniform float strength;
uniform float seconds;
varying vec2 vAt;`;

const WALL = {
  vertexShader: /* glsl */ `
    ${UNIFORMS}
    void main() {
      vAt = vec2(position.x * wide, position.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, position.z, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    ${UNIFORMS}
    uniform float sheet;
    ${NOISE}
    void main() {
      float up = vAt.y / ${FIREWALL.high.toFixed(1)};
      vec2 at = vec2(vAt.x * 1.9 + sheet * 7.3, vAt.y * 1.15 - seconds * (2.3 + sheet * 0.35));
      at.x += 0.35 * cloud(vec2(vAt.y * 1.8 - seconds * 2.6, sheet * 5.0 + vAt.x * 0.6));
      float flames = 0.55 * cloud(at) + 0.3 * cloud(at * 2.3 + 9.0) + 0.15 * cloud(at * 5.1 + 3.0);
      // It has no straight edge anywhere.
      float ends = smoothstep(0.02, 0.5, wide - abs(vAt.x) + 0.5 * (flames - 0.5));
      // It comes up from the floor, and is not as high everywhere.
      float left = 1.0 - (up + 0.3 * cloud(vec2(vAt.x * 1.4 + sheet * 3.0, seconds * 0.9))) / max(strength, 0.01);
      float fire = smoothstep(0.2, 0.85, flames * 1.15 + left * 0.55 - 0.42) * ends * smoothstep(0.0, 0.3, left) * smoothstep(-0.02, 0.22, vAt.y + 0.12 * flames);
      // The wall in it is made of bricks, as on the sign of every firewall.
      float row = floor(vAt.y / 0.3);
      vec2 brick = vec2(fract(vAt.x / 0.6 + 0.5 * mod(row, 2.0)) * 0.6, fract(vAt.y / 0.3) * 0.3);
      vec2 near = min(brick, vec2(0.6, 0.3) - brick);
      float joint = (1.0 - smoothstep(0.006, 0.024, min(near.x, near.y))) * ends * smoothstep(0.0, 0.3, 1.0 - up / max(strength, 0.01)) * (sheet == 1.0 ? 1.0 : 0.0);
      vec3 color = mix(vec3(0.7, 0.07, 0.005), vec3(1.0, 0.44, 0.08), fire * fire) * fire * 0.62 + vec3(1.2, 0.46, 0.1) * joint * (0.2 + 0.6 * flames);
      gl_FragColor = vec4(color * strength, 1.0);
    }`,
};
const FLOOR = {
  vertexShader: /* glsl */ `
    ${UNIFORMS}
    void main() {
      vAt = position.xz * vec2(wide + ${GLOW.toFixed(1)}, ${GLOW.toFixed(1)});
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt.x, 0.02, vAt.y, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    ${UNIFORMS}
    ${NOISE}
    void main() {
      float far = length(vec2(max(0.0, abs(vAt.x) - wide), vAt.y)) / ${GLOW.toFixed(1)};
      float light = pow(max(0.0, 1.0 - far), 2.2) * (0.75 + 0.25 * cloud(vec2(seconds * 5.0, vAt.x)));
      gl_FragColor = vec4(vec3(0.75, 0.24, 0.045) * light * strength, 1.0);
    }`,
};

interface Wall {
  id: string;
  group: Group;
  uniforms: Record<"wide" | "strength" | "seconds", { value: number }>;
}

/** Walls of fire. There is no lamp in them: three.js would build every shader again for one more. */
export class Flames {
  readonly group = new Group();
  private readonly walls: Wall[] = [];
  private readonly sheet = new PlaneGeometry(2, FIREWALL.high).translate(0, FIREWALL.high / 2, 0);
  private readonly ground = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  constructor(private readonly bursts: Bursts) {
    // One from the start, so that the graphics card has met it before a match begins.
    this.free();
  }

  update(fires: Iterable<[id: string, fire: Fire]>, seconds: number, delta: number): void {
    const burning = new Set<string>();
    for (const [id, { x, y, z, alongX, alongZ, half }] of fires) {
      burning.add(id);
      if (this.walls.some((wall) => wall.id === id)) continue;
      const wall = this.free();
      wall.id = id;
      wall.uniforms.wide.value = half + INTO;
      wall.group.position.set(x, y, z);
      wall.group.rotation.y = Math.atan2(-alongZ, alongX);
      for (let i = -2; i <= 2; i++) this.bursts.burst("embers", from.set(x + (alongX * half * i) / 2.5, y + 0.1, z + (alongZ * half * i) / 2.5), up, y, 0.5);
    }
    for (const { id, group, uniforms: { strength, seconds: time } } of this.walls) {
      const burns = burning.has(id);
      strength.value += ((burns ? 1 : 0) - strength.value) * (1 - Math.exp(-(burns ? COMES : GOES) * delta));
      time.value = seconds;
      group.visible = strength.value > 0.02;
    }
  }

  /** A wall that nothing burns in any more. */
  private free(): Wall {
    const old = this.walls.find(({ group, uniforms }) => !group.visible && uniforms.strength.value <= 0.02);
    if (old) return old;
    const uniforms = { wide: { value: 1 }, strength: { value: 0 }, seconds: { value: 0 } };
    const looks = { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide };
    const group = new Group();
    for (let i = 0; i < 3; i++) {
      const mesh = new Mesh(this.sheet, new ShaderMaterial({ ...WALL, ...looks, uniforms: { ...uniforms, sheet: { value: i } } }));
      mesh.position.z = (i - 1) * APART;
      group.add(mesh);
    }
    group.add(new Mesh(this.ground, new ShaderMaterial({ ...FLOOR, ...looks, uniforms })));
    for (const mesh of group.children) {
      // How wide it is, is in the shader only.
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
    }
    group.visible = false;
    this.group.add(group);
    const wall = { id: "", group, uniforms };
    this.walls.push(wall);
    return wall;
  }
}

const [from, up] = [new Vector3(), new Vector3(0, 1, 0)];
