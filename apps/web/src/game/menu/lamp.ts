import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import { leaning } from "../building/mesh";

/** Where the ceiling came down in front of the lifts, a grid lamp hangs from its cables. The same place as in `building/lamps.ts`. */
const { x, y, z, at } = leaning([13.16, 7.35, 29.26], 17, 21, -16);
const PLACE = new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)).setPosition(...at);

/** From one end of the lamp to the other, in metres. */
const LONG = 1.16;
/** How far its tubes are from the middle. The first one burns, the second one only glows at its ends. */
const TUBES = [0.4, 0.13, -0.14, -0.41] as const;
const BURNING = new Color(9, 8.7, 7.3);
const EMBERS = new Color(1.5, 0.42, 0.07);

const chance = (i: number) => {
  const value = Math.sin(i * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

/** The plastic sheet below the tubes: bright beside the one that burns, yellow with age, and full of dust and dead insects. */
function drawSheet(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const brush = canvas.getContext("2d")!;
  const place = (metres: number) => (0.5 + metres / LONG) * size;
  brush.fillStyle = "#1b1a15";
  brush.fillRect(0, 0, size, size);
  const glow = brush.createLinearGradient(0, place(TUBES[0] - 0.42), 0, place(TUBES[0] + 0.42));
  for (const [stop, color] of [[0, "#1b1a1500"], [0.28, "#4a463766"], [0.44, "#a39c7fcc"], [0.5, "#fff6d8"], [0.56, "#a39c7fcc"], [0.72, "#4a463766"], [1, "#1b1a1500"]] as const) glow.addColorStop(stop, color);
  brush.fillStyle = glow;
  brush.fillRect(0, 0, size, size);
  // Dust has gathered in clouds, and thickest along the edges.
  for (let i = 0; i < 90; i++) {
    const [left, top, radius] = [chance(i) * size, chance(i + 200) * size, 8 + chance(i + 400) * 34];
    const cloud = brush.createRadialGradient(left, top, 0, left, top, radius);
    cloud.addColorStop(0, `rgb(12 11 8 / ${0.08 + chance(i + 600) * 0.2})`);
    cloud.addColorStop(1, "rgb(12 11 8 / 0)");
    brush.fillStyle = cloud;
    brush.fillRect(0, 0, size, size);
  }
  brush.fillStyle = "#0b0a08";
  for (let i = 0; i < 46; i++) {
    brush.beginPath();
    brush.ellipse(chance(i + 800) * size, place(TUBES[0]) + (chance(i + 900) - 0.5) * 90 * chance(i + 950), 0.8 + chance(i + 1000) * 1.5, 0.7, chance(i + 1100) * 3, 0, Math.PI * 2);
    brush.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** What still works of the lamp in front of the lifts: its housing is gone, and one of its tubes burns. */
export class HangingLamp {
  readonly group = new Group();
  private readonly burning = new MeshBasicMaterial();
  private readonly embers = new MeshBasicMaterial();
  private readonly sheet = new MeshBasicMaterial({ map: drawSheet() });

  constructor() {
    this.group.matrixAutoUpdate = false;
    this.group.matrix.copy(PLACE);
    const dead = new MeshStandardMaterial({ color: "#8f918a", roughness: 0.4 });
    const steel = new MeshStandardMaterial({ color: "#5d5f5a", roughness: 0.6, metalness: 0.4 });
    const sheet = this.add(new PlaneGeometry(LONG + 0.03, LONG + 0.03).rotateX(-Math.PI / 2), this.sheet);
    sheet.position.y = 0.004;
    TUBES.forEach((aside, i) => {
      const tube = this.add(new CylinderGeometry(0.013, 0.013, LONG - 0.1, 10).rotateZ(Math.PI / 2), i === 0 ? this.burning : dead);
      tube.position.set(0, 0.032, aside);
      for (const end of [-1, 1]) {
        this.add(new BoxGeometry(0.03, 0.05, 0.05), steel).position.set((end * (LONG - 0.06)) / 2, 0.028, aside);
        if (i === 1) this.add(new CylinderGeometry(0.0135, 0.0135, 0.07, 10).rotateZ(Math.PI / 2), this.embers).position.set((end * (LONG - 0.18)) / 2, 0.032, aside);
      }
    });
    this.add(new BoxGeometry(0.42, 0.04, 0.06), steel).position.set(-0.1, 0.03, 0);
    this.level = 1;
  }

  /** How bright it burns, from 0 to 1. A tube that goes out glows red for a moment. */
  set level(level: number) {
    this.burning.color.lerpColors(EMBERS, BURNING, level).multiplyScalar(level);
    this.embers.color.copy(EMBERS).multiplyScalar(level);
    this.sheet.color.setScalar(level * 0.8);
  }

  private add(geometry: BoxGeometry | CylinderGeometry | PlaneGeometry, material: Material): Mesh {
    const mesh = new Mesh(geometry, material);
    this.group.add(mesh);
    return mesh;
  }
}
