import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  PlaneGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import { ball, merge, part, tube } from "./geometry-parts";

// "Night Shift", our own ghost: an operator who died on duty in the server room. The face is
// gone, and a broken monitor shows something in its place. Origin on the floor, facing -z.

const COLORS = {
  gown: "#8f979b",
  gownShadow: "#4f585e",
  skin: "#79868a",
  nail: "#1c1f22",
  hair: "#07080a",
  casing: "#14181c",
  cable: "#2b6cb8",
  darkCable: "#0c0f13",
  plug: "#aeb9c2",
};

/** Repeatable noise in 0..1, so that every ghost is torn in the same places. */
const noise = (index: number) => {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Heights in metres. The spine bends forward, so parts higher up also sit further in front. */
export const GHOST_JOINTS = {
  shoulderX: 0.2,
  shoulderY: 1.4,
  shoulderZ: -0.1,
  elbowDrop: 0.4,
  headY: 1.56,
  headZ: -0.24,
  /** Where the hair hangs from, measured from the middle of the head. */
  hairY: 0.17,
  trailY: 1,
} as const;

const spineZ = (y: number) => -0.16 * Math.max(0, (y - 0.7) / 0.75) ** 1.6;

/** A stained work gown that ends in uneven shreds above the floor. */
function buildGown(): BufferGeometry {
  const columns = 72;
  const rows = 18;
  const top = 1.47;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const down = row / rows;
    for (let column = 0; column <= columns; column++) {
      const step = column % columns;
      const angle = (step / columns) * Math.PI * 2;
      // Shreds: neighbouring columns end at different heights.
      const hem = 0.12 + noise(Math.floor(step / 3)) * 0.42 + noise(step) * 0.1;
      const y = top - (top - hem) * down;
      const chest = 0.07 + 0.14 * Math.min(1, down * 5);
      const waist = 0.055 * Math.exp(-(((y - 0.98) / 0.16) ** 2));
      const flare = 0.13 * Math.max(0, (0.95 - y) / 0.95);
      const fold = Math.sin(angle * 9 + noise(row) * 0.6) * 0.022 * Math.min(1, down * 2);
      const radius = chest - waist + flare + fold;
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius * 0.68 + spineZ(y));
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const gown = part(geometry, COLORS.gown);

  // Darken towards the hem, with blotches, as if it had soaked something up.
  const position = gown.getAttribute("position");
  const color = gown.getAttribute("color");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const blotch = 0.5 + 0.5 * Math.sin(position.getX(i) * 23 + y * 11) * Math.sin(y * 17 + position.getZ(i) * 19);
    const shade = Math.min(1, 0.22 + 0.75 * Math.min(1, Math.max(0, y - 0.15)) - blotch * 0.2 * (1.5 - y));
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  return gown;
}

const cableTube = (points: Vector3[], radius: number) =>
  new TubeGeometry(new CatmullRomCurve3(points), points.length * 7, radius, 7);

/** LAN cables bound round the body. */
const buildWrappedCables = (): BufferGeometry[] =>
  [0, 1].map((strand) => {
    const points = Array.from({ length: 30 }, (_, i) => {
      const progress = i / 29;
      const angle = progress * Math.PI * 2 * (strand ? -2.6 : 3.2) + strand * 2;
      const y = 0.72 + progress * 0.66 + Math.sin(angle * 1.7) * 0.035;
      const radius = 0.215 - 0.05 * Math.exp(-(((y - 0.98) / 0.16) ** 2));
      return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius * 0.74 + spineZ(y));
    });
    return part(cableTube(points, 0.011), strand ? COLORS.darkCable : COLORS.cable);
  });

/** Loose ends that drag on the floor behind it. */
const buildTrailingCables = (): BufferGeometry[] =>
  [-0.17, -0.07, 0.05, 0.15].flatMap((x, i) => {
    const reach = 0.4 + noise(i + 40) * 0.45;
    const end = new Vector3(x * 2 + (noise(i + 9) - 0.5) * 0.3, 0.02, 0.1 + reach);
    const cable = cableTube(
      [
        new Vector3(x, 1.12 - noise(i) * 0.3, 0.09),
        new Vector3(x * 1.4, 0.55, 0.24),
        new Vector3(x * 1.5, 0.08, 0.2 + reach * 0.4),
        end,
      ],
      0.012,
    );
    return [
      part(cable, i % 2 ? COLORS.darkCable : COLORS.cable),
      part(new CapsuleGeometry(0.016, 0.03, 3, 6), COLORS.plug, {
        at: [end.x, end.y, end.z],
        turn: [Math.PI / 2, 0, 0],
      }),
    ];
  });

/** Same origin as the head. Separate, because it swings. */
const buildHair = (): BufferGeometry[] =>
  Array.from({ length: 46 }, (_, i) => {
    // From one side of the face, round the back, to the other side.
    const around = -2.3 + (i / 45) * 4.6;
    const x = Math.sin(around) * 0.165;
    const z = Math.cos(around) * 0.14 + 0.02;
    const length = 0.5 + noise(i + 70) * 0.42;
    return part(
      cableTube(
        [
          new Vector3(x * 0.35, 0.2, z * 0.35),
          new Vector3(x * 0.95, 0.14, z * 0.95),
          new Vector3(x * 1.12, -0.12, z * 1.05),
          new Vector3(x * 1.05 + (noise(i) - 0.5) * 0.05, 0.12 - length, z * 1.1 + 0.02),
        ],
        0.013 + noise(i + 20) * 0.008,
      ),
      COLORS.hair,
    );
  });

/** Origin at the middle of the monitor. The face plane is separate, because it glows. */
function buildHead(): BufferGeometry {
  // A few wet strands across the screen, leaving gaps for the eyes to look through.
  const veil = [-0.115, -0.092, -0.012, 0.014, 0.098, 0.122].map((x, i) =>
    part(
      cableTube(
        [
          new Vector3(x * 0.4, 0.19, -0.04),
          new Vector3(x * 0.9, 0.13, -0.112),
          new Vector3(x + (noise(i + 3) - 0.5) * 0.03, -0.05, -0.122),
          new Vector3(x * 0.95, -0.24 - noise(i + 5) * 0.22, -0.1),
        ],
        0.0065 + noise(i + 11) * 0.004,
      ),
      COLORS.hair,
    ),
  );
  return merge([
    part(ball(0.15), COLORS.casing, { at: [0, 0.02, 0.02], scale: [1, 1.12, 0.72] }),
    part(ball(0.165), COLORS.hair, { at: [0, 0.06, 0.035], scale: [1, 0.95, 0.88] }),
    ...veil,
  ]);
}

/** Origin at the shoulder, hanging down. Far too thin, and far too long. */
const buildUpperArm = () =>
  merge([
    part(ball(0.056), COLORS.gown, { scale: [1.1, 0.9, 1] }),
    part(tube(0.05, 0.062, 0.2), COLORS.gown, { at: [0, -0.1, 0] }),
    part(tube(0.03, 0.022, GHOST_JOINTS.elbowDrop), COLORS.skin, {
      at: [0, -GHOST_JOINTS.elbowDrop / 2, 0],
    }),
  ]);

/** Origin at the elbow, hanging down, ending in long clawed fingers. */
function buildForearm(): BufferGeometry {
  const fingers = [-0.036, -0.013, 0.011, 0.034].flatMap((z, i) => {
    const length = 0.15 - Math.abs(i - 1.3) * 0.018;
    const spread = z * 5;
    return [
      part(new CapsuleGeometry(0.0085, length, 4, 7), COLORS.skin, {
        at: [0, -0.47 - length / 2, z + spread * 0.05],
        turn: [-spread * 0.6, 0, 0],
      }),
      part(new ConeGeometry(0.009, 0.07, 7), COLORS.nail, {
        at: [0, -0.5 - length, z * 1.25 + spread * 0.09],
        turn: [Math.PI - spread * 0.6, 0, 0],
      }),
    ];
  });
  return merge([
    part(ball(0.03), COLORS.skin),
    part(tube(0.026, 0.017, 0.42), COLORS.skin, { at: [0, -0.21, 0] }),
    part(ball(0.036), COLORS.skin, { at: [0, -0.45, 0], scale: [0.45, 1.3, 1.1] }),
    part(new CapsuleGeometry(0.0085, 0.07, 4, 7), COLORS.skin, {
      at: [0, -0.47, -0.055],
      turn: [0.75, 0, 0],
    }),
    ...fingers,
  ]);
}

/** What the broken screen shows: hollow eyes with a pinprick of light and a mouth torn open. */
function drawFace(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const light = context.createRadialGradient(size / 2, 230, 30, size / 2, 250, 300);
    light.addColorStop(0, "#d9f1ff");
    light.addColorStop(0.45, "#6fb4d8");
    light.addColorStop(1, "#04121c");
    context.fillStyle = light;
    context.fillRect(0, 0, size, size);

    context.fillStyle = "#010203";
    context.filter = "blur(5px)";
    for (const [x, y, tilt, height] of [
      [158, 205, 0.22, 74],
      [354, 196, -0.3, 86],
    ] as const) {
      context.beginPath();
      context.ellipse(x, y, 52, height, tilt, 0, Math.PI * 2);
      context.fill();
      // What ran down from the eyes.
      context.fillRect(x - 13, y + 40, 9, 150);
      context.fillRect(x + 9, y + 40, 6, 95);
    }
    context.beginPath();
    context.ellipse(258, 392, 66, 104, 0.06, 0, Math.PI * 2);
    context.fill();
    context.filter = "none";

    context.fillStyle = "#c9d4d6";
    for (let i = 0; i < 8; i++) {
      const x = 212 + i * 12;
      const inset = Math.abs(i - 3.5) * 5;
      context.fillRect(x, 304 + inset, 9, 20 + noise(i) * 12);
      context.fillRect(x + 2, 462 - inset - noise(i + 8) * 10, 8, 18);
    }
    context.fillStyle = "#ffffff";
    for (const [x, y] of [[164, 214], [348, 206]] as const) {
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.fill();
    }

    context.fillStyle = "rgba(0, 0, 0, 0.3)";
    for (let y = 0; y < size; y += 6) context.fillRect(0, y, size, 2);
    context.strokeStyle = "rgba(240, 250, 255, 0.75)";
    context.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      context.beginPath();
      context.moveTo(402, 96);
      const angle = i * 0.9 + 0.4;
      context.lineTo(402 + Math.cos(angle) * 60, 96 + Math.sin(angle) * 55);
      context.lineTo(402 + Math.cos(angle + 0.2) * 190, 96 + Math.sin(angle + 0.2) * 170);
      context.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function build() {
  return {
    body: merge([
      buildGown(),
      part(tube(0.035, 0.045, 0.2), COLORS.skin, { at: [0, 1.48, -0.17], turn: [-0.5, 0, 0] }),
      ...buildWrappedCables(),
    ]),
    trail: merge(buildTrailingCables()),
    head: buildHead(),
    hair: merge(buildHair()),
    face: new PlaneGeometry(0.25, 0.29),
    upperArm: buildUpperArm(),
    forearm: buildForearm(),
    faceTexture: drawFace(),
  };
}

let cached: ReturnType<typeof build> | undefined;

/** Built once and shared by every ghost on screen. */
export function getNightShiftParts() {
  cached ??= build();
  return cached;
}
