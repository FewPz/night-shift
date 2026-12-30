import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Sphere, Vector3 } from "three";
import type { Vec3 } from "../building/mesh";

/** Where sparks fly from and how fast, each from the least to the most. The floor is so far below what they fly out of. */
export interface SparkSource {
  count: number;
  from: readonly [least: Vec3, most: Vec3];
  way: readonly [least: Vec3, most: Vec3];
  floor: number;
}
/** Out of the front of a rack, which looks to +z. */
const RACK: SparkSource = { count: 80, from: [[-0.25, 0.95, 0.3], [0.25, 1.9, 0.3]], way: [[-1.4, -0.5, 0.5], [1.4, 2.1, 2.7]], floor: 0 };

/** Seconds after which the last of them has gone out. */
const LONGEST = 1.5;

const VERTEX = /* glsl */ `
uniform float since;
uniform vec3 lowest;
uniform vec3 highest;
uniform vec3 slowest;
uniform vec3 fastest;
uniform float ground;
varying vec3 vColor;
varying float vAside;
float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
/** Where a spark is so many seconds after it flew off. On the floor it hops once more. */
vec3 at(float spark, float t) {
  vec3 from = mix(lowest, highest, vec3(random(spark), random(spark + 0.1), random(spark + 0.8)));
  vec3 way = mix(slowest, fastest, vec3(random(spark + 0.2), random(spark + 0.3), random(spark + 0.4) * random(spark + 0.5)));
  vec3 place = from + way * t;
  place.y -= 4.9 * t * t;
  float below = ground + 0.01 - place.y;
  if (below > 0.0) place.y += below + min(0.12, below * 0.3);
  return place;
}
void main() {
  float spark = position.x;
  float lasts = 0.35 + 0.8 * random(spark + 0.6);
  float t = since - 0.22 * random(spark + 0.7);
  float left = 1.0 - t / lasts;
  if (t < 0.0 || left < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 here = (modelMatrix * vec4(at(spark, t), 1.0)).xyz;
  vec3 before = (modelMatrix * vec4(at(spark, max(0.0, t - 0.02)), 1.0)).xyz;
  vec3 across = cross(here - before, cameraPosition - here);
  vec3 place = mix(before, here, position.y) + across / max(length(across), 1e-5) * position.z * 0.0024;
  // White at first, and then the colour of iron that cools down.
  vColor = mix(vec3(1.0, 0.3, 0.03), vec3(0.85, 0.95, 1.3), left * left) * 2.4 * left;
  vAside = position.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAside;
void main() {
  gl_FragColor = vec4(vColor * (1.0 - vAside * vAside), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Sparks that fly out of something that breaks, and out of the front of a rack if nothing else is said. */
export class Sparks {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  constructor({ count, from, way, floor }: SparkSource = RACK) {
    const [corners, index]: [number[], number[]] = [[], []];
    for (let i = 0; i < count; i++) {
      corners.push(i + 1, 0, -1, i + 1, 0, 1, i + 1, 1, -1, i + 1, 1, 1);
      index.push(...[0, 1, 2, 2, 1, 3].map((corner) => i * 4 + corner));
    }
    const geometry = new BufferGeometry().setIndex(index).setAttribute("position", new Float32BufferAttribute(corners, 3));
    geometry.boundingSphere = new Sphere(new Vector3(0, (from[1][1] + floor) / 2, 0), 3 + (from[1][1] - floor) / 2);
    const uniforms = {
      since: { value: 0 }, ground: { value: floor },
      lowest: { value: new Vector3(...from[0]) }, highest: { value: new Vector3(...from[1]) }, slowest: { value: new Vector3(...way[0]) }, fastest: { value: new Vector3(...way[1]) },
    };
    this.mesh = new Mesh(geometry, new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  /** For those that come out of another thing every time: where that is, and how high the floor is there. */
  moveTo([x, y, z]: Vec3, floor: number): void {
    this.mesh.position.set(x, y, z);
    // They never fly the same way twice.
    this.mesh.rotation.y = Math.random() * 2 * Math.PI;
    this.mesh.material.uniforms["ground"]!.value = floor - y;
  }

  /** `since` is how many seconds ago they flew off. */
  update(since: number): void {
    this.mesh.visible = since < LONGEST;
    this.mesh.material.uniforms["since"]!.value = since;
  }
}
