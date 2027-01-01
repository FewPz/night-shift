import { AdditiveBlending, BoxGeometry, type Camera, CanvasTexture, Color, Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, type Quaternion, SRGBColorSpace, type Vector3 } from "three";
import type { Bursts } from "../figure/bursts";
import type { Beams } from "./beams";

/** As large as it floats over the floor, in metres. Whoever carries it has it so many times as large. */
const [WIDE, HIGH, THICK] = [0.3, 0.19, 0.004];
export const IN_HAND = 0.52;
/** Metres above the floor where its middle floats, how far it goes up and down, and how fast it does that and turns, in radians a second. */
export const CARD_FLOATS = 0.62;
const [SWAYS, BOBS, TURNS] = [0.05, 1.7, 0.9];
/** The colour of whoever is in it. */
export const SOUL = new Color("#59d8ff");
/** The light over a card on the floor: how bright it is, how high and half its width, in metres. */
const BEAM = { bright: 0.9, high: 2.1, wide: 0.24 };
/** Seconds between two bits that rise from it. */
const BITS = 0.16;
/** So many seconds before it goes out it begins to flicker, slowly. */
const LATE = 15;

/** How many pixels of its picture are in a metre. */
const FINE = 1700;
let pictures: { card: CanvasTexture; halo: CanvasTexture } | undefined;

/** The glowing student card in which somebody is caught who has died. All of them look alike, so that it tells nobody whose it is. */
export class CardView {
  readonly group = new Group();
  private readonly card: Mesh<BoxGeometry, MeshBasicMaterial>;
  private readonly halo: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private bit = 0;

  constructor() {
    pictures ??= { card: drawCard(), halo: drawHalo() };
    this.card = new Mesh(new BoxGeometry(WIDE, HIGH, THICK), new MeshBasicMaterial({ map: pictures.card, alphaTest: 0.5 }));
    this.halo = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: pictures.halo, color: SOUL, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    this.halo.renderOrder = 4;
    this.group.add(this.card, this.halo);
    this.group.visible = false;
  }

  hide(): void {
    this.group.visible = false;
  }

  /** It floats over a place on the floor. `share` is how much of it is there yet, and `left` in how many seconds it goes out. */
  float({ x, y, z }: Pick<Vector3, "x" | "y" | "z">, share: number, left: number, seconds: number, camera: Camera, beams: Beams, bursts: Bursts): void {
    if (share <= 0) return this.hide();
    this.group.position.set(x, y + CARD_FLOATS * MathUtils.lerp(0.4, 1, share) + SWAYS * Math.sin(seconds * BOBS), z);
    this.card.rotation.set(0.12 * Math.sin(seconds * 1.1), seconds * TURNS, 0.1 * Math.sin(seconds * 0.8));
    const bright = share * breath(left, seconds);
    this.show(share, bright, camera);
    beams.add({ x, y, z }, SOUL, BEAM.bright * bright, BEAM.high, BEAM.wide);
    this.rise(seconds, y, bursts);
  }

  /** Somebody holds it. */
  hold(at: Vector3, turn: Quaternion, left: number, seconds: number, floor: number, camera: Camera, bursts: Bursts): void {
    this.group.position.copy(at);
    this.card.quaternion.copy(turn);
    this.show(IN_HAND, breath(left, seconds), camera);
    this.rise(seconds, floor, bursts);
  }

  private show(size: number, bright: number, camera: Camera): void {
    this.group.visible = true;
    this.card.scale.setScalar(Math.max(0.001, size));
    this.card.material.color.setScalar(0.35 + 0.65 * bright);
    this.halo.scale.setScalar(0.95 * Math.max(0.001, size));
    this.halo.material.opacity = 0.42 * bright;
    this.halo.quaternion.copy(camera.quaternion);
  }

  private rise(seconds: number, floor: number, bursts: Bursts): void {
    if (seconds - this.bit < BITS) return;
    this.bit = seconds;
    bursts.burst("bits", this.group.position, UP, floor);
  }
}

const UP = { x: 0, y: 1, z: 0 } as Vector3;

/** It breathes, and more so when little time is left. That stays far below three times a second. */
export const breath = (left: number, seconds: number): number => (left > LATE ? 0.88 + 0.12 * Math.sin(seconds * 2.4) : 0.6 + 0.4 * Math.sin(seconds * 2 * Math.PI * 1.3));

/** A student card of no university: somebody made of pixels, lines that nobody can read, and a code. */
function drawCard(): CanvasTexture {
  const canvas = document.createElement("canvas");
  const [w, h] = [(canvas.width = Math.round(WIDE * FINE)), (canvas.height = Math.round(HIGH * FINE))];
  const brush = canvas.getContext("2d")!;
  brush.beginPath();
  brush.roundRect(2, 2, w - 4, h - 4, 26);
  brush.clip();
  const ground = brush.createLinearGradient(0, 0, w, h);
  ground.addColorStop(0, "#0e4f73");
  ground.addColorStop(1, "#062538");
  brush.fillStyle = ground;
  brush.fillRect(0, 0, w, h);
  brush.fillStyle = "#7fe6ff";
  brush.fillRect(0, 0, w, 62);
  brush.fillStyle = "#04202f";
  brush.font = `700 40px ${fontOf()}`;
  brush.textBaseline = "middle";
  brush.fillText("บัตรนักศึกษา", 26, 34);
  // Whoever is in there.
  brush.fillStyle = "#02141f";
  brush.fillRect(28, 86, 150, 190);
  drawSomebody(brush, 28, 86, 150, 190, 1);
  for (const [y, wide, color] of [[98, 240, "#d9f8ff"], [140, 200, "#7fc9e2"], [172, 262, "#7fc9e2"], [204, 150, "#7fc9e2"]] as const) {
    brush.fillStyle = color;
    brush.fillRect(204, y, Math.min(wide, w - 232), y === 98 ? 24 : 14);
  }
  brush.fillStyle = "#d9f8ff";
  for (let x = 204, i = 0; x < w - 34; i++) {
    const wide = 3 + ((i * 7) % 5);
    brush.fillRect(x, 240, wide, 36);
    x += wide + 3 + ((i * 5) % 6);
  }
  brush.strokeStyle = "#a8f1ff";
  brush.lineWidth = 8;
  brush.beginPath();
  brush.roundRect(5, 5, w - 10, h - 10, 24);
  brush.stroke();
  return textureOf(canvas);
}

/** Head and shoulders out of so many squares. From the first `share` of 1 on all of them are there, and below that they come from the bottom up. */
export function drawSomebody(brush: CanvasRenderingContext2D, x: number, y: number, wide: number, high: number, share: number): void {
  const [across, down] = [15, 19];
  const [w, h] = [wide / across, high / down];
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      const [u, v] = [(column + 0.5) / across - 0.5, (row + 0.5) / down];
      const head = (u / 0.21) ** 2 + ((v - 0.34) / 0.2) ** 2 < 1;
      const body = v > 0.62 && Math.abs(u) < 0.42 * Math.min(1, Math.sqrt((v - 0.6) / 0.14));
      const chance = (Math.sin(row * 12.9898 + column * 78.233) * 43758.5453) % 1;
      if ((!head && !body && !(v > 0.5 && Math.abs(u) < 0.09)) || 1 - v + 0.25 * Math.abs(chance) > share * 1.25) continue;
      brush.fillStyle = `hsl(${190 + 14 * chance} 100% ${66 + 18 * Math.abs(chance)}%)`;
      brush.fillRect(x + column * w + 0.6, y + row * h + 0.6, w - 1.2, h - 1.2);
    }
  }
}

function drawHalo(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const brush = canvas.getContext("2d")!;
  const light = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, bright] of [[0, 0.8], [0.25, 0.42], [0.55, 0.12], [1, 0]] as const) light.addColorStop(at, `rgb(255 255 255 / ${bright})`);
  brush.fillStyle = light;
  brush.fillRect(0, 0, 128, 128);
  return textureOf(canvas);
}

/** The font of the page, which has Thai letters. */
export const fontOf = (): string => getComputedStyle(document.body).fontFamily || "sans-serif";

function textureOf(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
