import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, ShaderMaterial, SRGBColorSpace, Vector3 } from "three";
import { RACK, rackLamps } from "../building/furniture/rack";
import { leaning, type Placement, standing, type Vec3 } from "../building/mesh";
import { AREAS, loadLetters, paintRack, PICTURE, type RackShown } from "./rack-picture";

/** What a corner belongs to. The little lamps have numbers from 1 on. */
const [PAINTED, SCREEN, BAR_HALO, SCREEN_HALO] = [0, -1, -2, -3];
/** How far the light in the haze around the bar and the screen reaches, in metres. */
const HALO = 0.14;
/** Half the width of a little lamp, in metres. */
const LAMP = 0.0036;
/** Seconds for which the picture on the screen slips aside after a miss. */
const SHAKES = 0.7;

const VERTEX = /* glsl */ `
attribute float aKind;
varying vec2 vAt;
varying float vKind;
void main() {
  vAt = uv;
  vKind = aKind;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform sampler2D picture;
uniform vec3 light;
uniform float seconds;
uniform float shaken;
uniform float runs;
uniform float dark;
varying vec2 vAt;
varying float vKind;
float random(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  vec3 color;
  // What covers the plastic behind it. Halos only add light.
  float covers = 1.0;
  if (vKind > 0.5) {
    float own = random(vKind);
    float other = random(vKind + 0.5);
    // Busy when the server runs, and slow when it does not. No lamp flashes three times in a second.
    float beat = sin(seconds * mix(1.3, 7.0, runs) * (0.5 + 0.5 * own) + own * 40.0) + 0.7 * sin(seconds * mix(0.9, 5.0, runs) * (0.4 + 0.6 * other) + other * 40.0);
    vec3 waits = own < 0.34 ? vec3(1.0, 0.36, 0.03) : vec3(0.0);
    vec3 goes = own < 0.68 ? vec3(0.08, 1.0, 0.3) : vec3(0.12, 0.42, 1.0);
    covers = 1.0 - smoothstep(0.6, 1.0, length(vAt * 2.0 - 1.0));
    color = (mix(waits, goes, runs) * step(-0.25, beat) * (1.0 - dark) * 2.2 + 0.006) * covers;
  } else if (vKind < -1.5) {
    vec2 beside = abs(vAt) - (vKind < -2.5 ? vec2(${(RACK.screen.size[0] / 2).toFixed(3)}, ${(RACK.screen.size[1] / 2).toFixed(3)}) : vec2(${(RACK.bar.size[0] / 2).toFixed(3)}, ${(RACK.bar.size[1] / 2).toFixed(3)}));
    float near = max(0.0, 1.0 - length(max(beside, 0.0)) / ${HALO.toFixed(3)});
    // It is weaker in front of what shines than around it.
    color = light * near * near * near * (max(beside.x, beside.y) < 0.0 ? 0.03 : 0.16);
    covers = 0.0;
  } else {
    vec2 at = vAt;
    float shine = 1.0;
    if (vKind < -0.5) {
      // Lines slip aside for a moment, and light runs down over all of them.
      float row = floor(at.y * 90.0);
      at.x += shaken * 0.09 * sin(row * 1.7 + seconds * 9.0) * step(0.45, random(row));
      shine = 0.84 + 0.16 * sin(at.y * ${(PICTURE.height * 1.6).toFixed(1)}) + 0.1 * smoothstep(0.9, 1.0, fract(at.y + seconds * 0.12));
    } else shine = 1.0 - 0.85 * dark;
    color = texture2D(picture, at).rgb * shine;
  }
  gl_FragColor = vec4(color, covers);
  // The grade of the picture lifts what is black, and would show the edges of the halos.
  if (covers > 0.0) {
    #include <tonemapping_fragment>
  }
  #include <colorspace_fragment>
}`;

/** Everything on a rack that glows. Its front looks to +z. */
export class RackFace {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** What its light looks like right now. */
  readonly light = new Color();
  private readonly brush: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private painted = "";

  constructor() {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [PICTURE.width, PICTURE.height];
    this.brush = canvas.getContext("2d")!;
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    const uniforms = { picture: { value: this.texture }, light: { value: this.light }, seconds: { value: 0 }, shaken: { value: 0 }, runs: { value: 0 }, dark: { value: 0 } };
    // What covers something and what only adds light can be drawn together, because the colours are multiplied already.
    this.mesh = new Mesh(geometry(), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false }));
    this.mesh.renderOrder = 3;
    void loadLetters().then(() => (this.painted = ""));
  }

  /** `sparked` is how many seconds ago a command was missed, and `dark` how much of its light is gone. */
  update(shown: RackShown, seconds: number, sparked: number, dark: number): void {
    const key = JSON.stringify(shown);
    if (key !== this.painted) {
      this.painted = key;
      paintRack(this.brush, shown);
      this.texture.needsUpdate = true;
    }
    const { uniforms } = this.mesh.material;
    uniforms["seconds"]!.value = seconds;
    uniforms["shaken"]!.value = Math.max(0, 1 - sparked / SHAKES);
    uniforms["runs"]!.value = Number(shown.needs === "nothing");
    uniforms["dark"]!.value = dark;
  }
}

function geometry(): BufferGeometry {
  const [places, uvs, kinds, index]: number[][] = [[], [], [], []];
  const { bar, screen, signs } = RACK;
  const quad = ({ x, y, z, at }: Placement, [w, h]: readonly [number, number], out: number, [left, right, low, high]: readonly number[], kind: number) => {
    const first = kinds!.length;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      for (let k = 0; k < 3; k++) places!.push(at[k]! + (x[k]! * a * w) / 2 + (y[k]! * b * h) / 2 + z[k]! * out);
      uvs!.push(a < 0 ? left! : right!, b < 0 ? low! : high!);
      kinds!.push(kind);
    }
    index!.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const areaOf = ([x, y, w, h]: readonly [number, number, number, number]) => [x / PICTURE.width, (x + w) / PICTURE.width, 1 - (y + h) / PICTURE.height, 1 - y / PICTURE.height];
  const WHOLE = [0, 1, 0, 1];
  // The screen leans back around its foot.
  const lean = leaning(screen.foot, 0, screen.lean);
  const middle = new Vector3(...lean.at).addScaledVector(new Vector3(...lean.y), screen.raised[1]);
  const glass = { ...lean, at: middle.toArray() as Vec3 };
  quad(glass, screen.size, screen.raised[2], areaOf(AREAS.screen), SCREEN);
  quad(standing(bar.at), bar.size, 0, areaOf(AREAS.bar), PAINTED);
  quad(standing(signs.usb), signs.size, 0, areaOf(AREAS.usb), PAINTED);
  quad(standing(signs.lan), signs.size, 0, areaOf(AREAS.lan), PAINTED);
  rackLamps().forEach((at, i) => quad(standing(at), [2 * LAMP, 2 * LAMP], 0.0004, WHOLE, i + 1));
  for (const [place, [w, h], out, kind] of [[standing(bar.at), bar.size, 0.012, BAR_HALO], [glass, screen.size, screen.raised[2] + 0.012, SCREEN_HALO]] as const) {
    const [wide, high] = [w / 2 + HALO, h / 2 + HALO];
    quad(place, [2 * wide, 2 * high], out, [-wide, wide, -high, high], kind);
  }
  return new BufferGeometry()
    .setIndex(index!)
    .setAttribute("position", new Float32BufferAttribute(places!, 3))
    .setAttribute("uv", new Float32BufferAttribute(uvs!, 2))
    .setAttribute("aKind", new Float32BufferAttribute(kinds!, 1));
}
