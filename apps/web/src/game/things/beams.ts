import { AdditiveBlending, type Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3 } from "three";

/** So many can be seen at once: one over everything that can lie around, and over the ways out. */
const MOST = 96;
/** Half as wide as the light that each of them throws on the floor, in metres. */
const POOL = 0.42;
/** Metres from the camera where it begins to fade, and where little is left of it, so that nobody is dazzled by what they stand over. */
const [NEAR, AT_IT] = [1.7, 0.7];

const VERTEX = /* glsl */ `
// Where it stands and how high it is, and its colour and half its width.
attribute vec4 aAt;
attribute vec4 aLook;
varying vec2 vAt;
varying float vLies;
varying vec3 vColor;
void main() {
  vAt = position.xy;
  vLies = position.z;
  vec3 at = aAt.xyz;
  vec3 eye = cameraPosition - at;
  vColor = aLook.rgb * mix(0.3, 1.0, smoothstep(${AT_IT}, ${NEAR}, length(eye)));
  if (vLies > 0.5) at.xz += position.xy * max(${POOL}, aLook.w * 1.4);
  else {
    // It turns to the camera, but always stands upright.
    vec2 way = normalize(eye.xz);
    at.xz += vec2(way.y, -way.x) * position.x * aLook.w;
    at.y += (position.y * 0.5 + 0.5) * aAt.w;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vLies;
varying vec3 vColor;
void main() {
  float light;
  if (vLies > 0.5) light = 0.55 * pow(max(0.0, 1.0 - length(vAt)), 2.4);
  else {
    float aside = abs(vAt.x);
    float up = vAt.y * 0.5 + 0.5;
    // A thread that is nearly white, in a soft light that has the colour.
    float thread = smoothstep(0.16, 0.02, aside);
    light = (thread * 1.1 + 0.42 * pow(1.0 - aside, 2.6)) * pow(1.0 - up, 1.5) * smoothstep(0.0, 0.02, up);
  }
  gl_FragColor = vec4(mix(vColor, vec3(dot(vColor, vec3(0.4))), 0.35 * smoothstep(0.5, 1.2, light)) * light, 1.0);
}`;

/** Thin beams of light that stand over things, brightest at their feet. All of them are drawn at once. */
export class Beams {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private readonly look = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  private count = 0;

  constructor() {
    // One sheet that stands, and one that lies on the floor.
    const corners = [0, 1].flatMap((lies) => [-1, -1, lies, 1, -1, lies, 1, 1, lies, -1, 1, lies]);
    const geometry = new InstancedBufferGeometry().setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]).setAttribute("position", new Float32BufferAttribute(corners, 3));
    geometry.setAttribute("aAt", this.at).setAttribute("aLook", this.look);
    // Haze is not laid over it: it is light that comes through the haze.
    this.mesh = new Mesh(geometry as InstancedBufferGeometry, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }));
    // Their places are in the shader only.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.geometry.instanceCount = 0;
  }

  /** Takes all of them away. */
  clear(): void {
    this.count = this.mesh.geometry.instanceCount = 0;
  }

  /** One more of them. `wide` is half its width, in metres like `high`, and `bright` goes from 0 to 1. */
  add({ x, y, z }: Pick<Vector3, "x" | "y" | "z">, { r, g, b }: Color, bright: number, high = 1.15, wide = 0.13): void {
    if (this.count === MOST) return;
    this.at.setXYZW(this.count, x, y, z, high);
    this.look.setXYZW(this.count, r * bright, g * bright, b * bright, wide);
    this.at.needsUpdate = this.look.needsUpdate = true;
    this.mesh.geometry.instanceCount = ++this.count;
  }
}
