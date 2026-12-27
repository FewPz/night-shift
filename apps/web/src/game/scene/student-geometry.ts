import type { Look } from "@night-shift/shared";
import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, SphereGeometry } from "three";
import { ball, lathe, merge, type Profile, part, radiusAt, tube } from "./geometry-parts";

// Original, generic students in a Thai university uniform. No real faces, and no emblems on
// the tie, the belt buckle or the shirt.

const COLORS = {
  skin: "#d9a988",
  lips: "#b8705f",
  shirt: "#eef1f4",
  seam: "#cfd6dc",
  button: "#aeb6bd",
  tie: "#141c33",
  black: "#17181c",
  blackBelt: "#0c0c0e",
  brownBelt: "#8a4f28",
  buckle: "#c9ccd0",
  hair: "#14100f",
  eyeWhite: "#f3f1ee",
  iris: "#2a1a12",
  leatherShoe: "#0b0b0d",
  sneaker: "#e9ebee",
  sole: "#c4c8cc",
};

/** Joint positions in metres, shared with the animated skeleton in Student.tsx. */
export const JOINTS = {
  hipX: 0.082,
  hipY: 0.92,
  kneeDrop: 0.43,
  shoulderY: 1.345,
  elbowDrop: 0.27,
  waistY: 1.0,
  neckY: 1.48,
  /** Where long hair hangs from, measured from the base of the neck. */
  hairY: 0.17,
} as const;

const SHOULDER_X: Record<Look, number> = { trousers: 0.196, skirt: 0.166 };

/** One merged, vertex-coloured mesh per moving part, to keep a full room cheap to draw. */
export interface StudentGeometry {
  shoulderX: number;
  torso: BufferGeometry;
  head: BufferGeometry;
  /** Long hair that swings. Same origin as the head. */
  hair: BufferGeometry | null;
  upperArm: BufferGeometry;
  /** Modelled for the right side. The left arm mirrors it. */
  forearm: BufferGeometry;
  thigh: BufferGeometry;
  shin: BufferGeometry;
  skirt: BufferGeometry | null;
}

const TORSO: Record<Look, { profile: Profile; width: number; depth: number }> = {
  trousers: {
    profile: [
      [0.142, 0.98],
      [0.15, 1.06],
      [0.168, 1.18],
      [0.184, 1.29],
      [0.18, 1.35],
      [0.142, 1.405],
      [0.064, 1.455],
    ],
    width: 1.14,
    depth: 0.68,
  },
  skirt: {
    profile: [
      [0.128, 0.98],
      [0.136, 1.06],
      [0.15, 1.18],
      [0.158, 1.29],
      [0.153, 1.35],
      [0.122, 1.405],
      [0.056, 1.455],
    ],
    width: 1.12,
    depth: 0.7,
  },
};

/** A strip lying on the front of the torso, such as a tie. Points run from top to bottom. */
function frontStrip(
  look: Look,
  points: readonly (readonly [halfWidth: number, y: number])[],
  lift: number,
): BufferGeometry {
  const { profile, depth } = TORSO[look];
  const corners = points.map(([halfWidth, y]) => ({
    halfWidth,
    y,
    z: -(radiusAt(profile, y) * depth + lift),
  }));
  const positions: number[] = [];
  for (let i = 1; i < corners.length; i++) {
    const top = corners[i - 1]!;
    const bottom = corners[i]!;
    positions.push(-top.halfWidth, top.y, top.z, top.halfWidth, top.y, top.z);
    positions.push(bottom.halfWidth, bottom.y, bottom.z);
    positions.push(-top.halfWidth, top.y, top.z, bottom.halfWidth, bottom.y, bottom.z);
    positions.push(-bottom.halfWidth, bottom.y, bottom.z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

function buildTorso(look: Look): BufferGeometry {
  const { profile, width, depth } = TORSO[look];
  const isSkirt = look === "skirt";
  const waist = radiusAt(profile, JOINTS.waistY);
  const collarZ = -(radiusAt(profile, 1.43) * depth);
  const shoulderX = SHOULDER_X[look];
  const parts = [
    // Slopes from the neck to the arms, so that the sleeves do not look plugged in.
    ...[-1, 1].map((side) =>
      part(new CapsuleGeometry(isSkirt ? 0.05 : 0.056, shoulderX * 0.62, 6, 16), COLORS.shirt, {
        at: [side * shoulderX * 0.62, JOINTS.shoulderY + 0.024, 0],
        turn: [0, 0, side * (Math.PI / 2 - 0.36)],
        scale: [1, 1, 1.05],
      }),
    ),
    part(lathe(profile), COLORS.shirt, { scale: [width, 1, depth] }),
    part(tube(0.05, 0.056, 0.1), COLORS.skin, { at: [0, 1.485, 0.004] }),
    // Collar: a band round the neck and two points folded over it.
    part(tube(0.06, 0.07, 0.045), COLORS.shirt, { at: [0, 1.458, 0.004] }),
    ...[-1, 1].map((side) =>
      part(new BoxGeometry(0.062, 0.05, 0.012), COLORS.shirt, {
        at: [side * 0.036, 1.436, collarZ + 0.024],
        turn: [-0.65, side * 0.25, side * 0.55],
      }),
    ),
    part(tube(waist + 0.01, waist + 0.012, 0.04), isSkirt ? COLORS.brownBelt : COLORS.blackBelt, {
      at: [0, JOINTS.waistY, 0],
      scale: [width, 1, depth],
    }),
    part(new BoxGeometry(0.05, 0.036, 0.012), COLORS.buckle, {
      at: [0, JOINTS.waistY, -((waist + 0.014) * depth) - 0.002],
    }),
    part(frontStrip(look, [[0.016, 1.42], [0.016, 1.3], [0.016, 1.15], [0.016, 1.02]], 0.003), COLORS.seam),
    part(new BoxGeometry(0.066, 0.004, 0.006), COLORS.seam, {
      at: [-0.085, 1.295, -(radiusAt(profile, 1.3) * depth) * 0.89 - 0.003],
      turn: [0, 0.32, 0],
    }),
  ];
  if (isSkirt) {
    for (const y of [1.37, 1.29, 1.21, 1.13, 1.05]) {
      parts.push(
        part(ball(0.0065), COLORS.button, { at: [0, y, -(radiusAt(profile, y) * depth) - 0.005] }),
      );
    }
  } else {
    parts.push(
      part(
        frontStrip(
          look,
          [[0.013, 1.42], [0.019, 1.36], [0.025, 1.24], [0.033, 1.11], [0.001, 1.065]],
          0.012,
        ),
        COLORS.tie,
      ),
      part(new BoxGeometry(0.036, 0.034, 0.024), COLORS.tie, {
        at: [0, 1.43, collarZ - 0.002],
        turn: [-0.3, 0, 0],
      }),
      part(
        lathe([[0.02, 0.83], [0.11, 0.86], [0.138, 0.91], [0.146, 0.96], [0.146, 1.0]]),
        COLORS.black,
        { scale: [1.12, 1, 0.76] },
      ),
    );
  }
  return merge(parts);
}

/** Middle of the face, above the base of the neck. */
const FACE_Y = 0.125;

/** Origin at the base of the neck. */
function buildHead(look: Look): BufferGeometry {
  const centerY = FACE_Y;
  const skull = new SphereGeometry(0.1, 28, 22);
  const position = skull.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    // Narrow towards the chin and lengthen the face a little.
    const jaw = y < 0 ? 1 + (y / 0.1) * 0.3 : 1;
    position.setXYZ(i, position.getX(i) * 0.9 * jaw, y * 1.22, position.getZ(i) * 0.98 * (0.4 + 0.6 * jaw));
  }
  skull.computeVertexNormals();

  const face = [
    part(skull, COLORS.skin, { at: [0, centerY, 0] }),
    part(ball(0.0125), COLORS.skin, { at: [0, centerY - 0.018, -0.097], scale: [0.85, 1.35, 1] }),
    part(new CapsuleGeometry(0.0045, 0.026, 4, 8), COLORS.lips, {
      at: [0, centerY - 0.056, -0.083],
      turn: [0, 0, Math.PI / 2],
    }),
  ];
  for (const side of [-1, 1]) {
    face.push(
      part(ball(0.022), COLORS.skin, { at: [side * 0.09, centerY - 0.005, 0.008], scale: [0.45, 1.1, 0.75] }),
      part(ball(0.0135), COLORS.eyeWhite, { at: [side * 0.034, centerY + 0.014, -0.083], scale: [1.15, 0.68, 0.6] }),
      part(ball(0.0078), COLORS.iris, { at: [side * 0.034, centerY + 0.014, -0.0895], scale: [1, 1.05, 0.45] }),
      part(new CapsuleGeometry(0.0034, 0.026, 4, 8), COLORS.hair, {
        at: [side * 0.035, centerY + 0.037, -0.088],
        turn: [0, side * 0.35, Math.PI / 2 - side * 0.08],
      }),
    );
  }
  return merge([...face, ...(look === "skirt" ? longHair(centerY) : shortHair(centerY))]);
}

/** Part of a sphere from the crown down, tilted so that the forehead stays free. */
const hairCap = (radius: number, reach: number) =>
  new SphereGeometry(radius, 28, 16, 0, Math.PI * 2, 0, reach);

function shortHair(centerY: number): BufferGeometry[] {
  const fringe = [-0.062, -0.038, -0.013, 0.012, 0.037, 0.06].map((x, i) =>
    part(new CapsuleGeometry(0.0165, 0.034, 4, 10), COLORS.hair, {
      at: [x, centerY + 0.083 - Math.abs(x) * 0.25, -0.072 + Math.abs(x) * 0.32],
      turn: [0.55, 0, 0.55 - i * 0.05],
    }),
  );
  return [
    part(hairCap(0.106, 1.62), COLORS.hair, {
      at: [0, centerY + 0.014, 0.008],
      turn: [0.5, 0, 0],
      scale: [0.93, 1.16, 1.03],
    }),
    ...fringe,
  ];
}

function longHair(centerY: number): BufferGeometry[] {
  const locks = [-1, 1].map((side) =>
    // From the parting down the side of the face.
    part(new CapsuleGeometry(0.02, 0.075, 4, 10), COLORS.hair, {
      at: [side * 0.047, centerY + 0.078, -0.066],
      turn: [0.35, 0, side * 0.85],
      scale: [1, 1, 0.65],
    }),
  );
  return [
    part(hairCap(0.108, 1.62), COLORS.hair, {
      at: [0, centerY + 0.013, 0.008],
      turn: [0.42, 0, 0],
      scale: [0.95, 1.15, 1.05],
    }),
    ...locks,
  ];
}

const hangingHair = (centerY: number): BufferGeometry[] => [
  part(new CapsuleGeometry(0.09, 0.24, 6, 20), COLORS.hair, {
    at: [0, centerY - 0.115, 0.066],
    turn: [-0.06, 0, 0],
    scale: [1.02, 1, 0.42],
  }),
  ...[-1, 1].map((side) =>
    part(new CapsuleGeometry(0.024, 0.24, 4, 12), COLORS.hair, {
      at: [side * 0.092, centerY - 0.085, 0.004],
      turn: [0.04, 0, side * 0.04],
      scale: [0.6, 1, 1.25],
    }),
  ),
];

/** Origin at the shoulder, hanging down. */
function buildUpperArm(look: Look): BufferGeometry {
  if (look === "skirt") {
    return merge([
      part(ball(0.054), COLORS.shirt, { scale: [1, 0.95, 1] }),
      part(tube(0.053, 0.061, 0.17), COLORS.shirt, { at: [0, -0.085, 0] }),
      part(tube(0.0625, 0.0625, 0.016), COLORS.seam, { at: [0, -0.165, 0] }),
      part(tube(0.038, 0.034, 0.16), COLORS.skin, { at: [0, -JOINTS.elbowDrop + 0.07, 0] }),
    ]);
  }
  return merge([
    part(ball(0.06), COLORS.shirt, { scale: [1, 0.95, 1] }),
    part(tube(0.058, 0.049, JOINTS.elbowDrop), COLORS.shirt, { at: [0, -JOINTS.elbowDrop / 2, 0] }),
  ]);
}

/** Origin at the elbow, hanging down, with the palm towards the body. */
function buildForearm(look: Look): BufferGeometry {
  const isSkirt = look === "skirt";
  const sleeve = isSkirt
    ? [
        part(ball(0.034), COLORS.skin),
        part(tube(0.034, 0.024, 0.265), COLORS.skin, { at: [0, -0.1325, 0] }),
      ]
    : [
        part(ball(0.049), COLORS.shirt),
        part(tube(0.049, 0.038, 0.21), COLORS.shirt, { at: [0, -0.105, 0] }),
        part(tube(0.041, 0.041, 0.04), COLORS.seam, { at: [0, -0.215, 0] }),
      ];
  const size = isSkirt ? 0.88 : 1;
  const fingers = [-0.024, -0.008, 0.008, 0.024].map((z, i) =>
    part(new CapsuleGeometry(0.0085, 0.05 - Math.abs(i - 1.4) * 0.007, 4, 8), COLORS.skin, {
      at: [-0.004, -0.335 * (isSkirt ? 0.98 : 1), z * size],
      turn: [0, 0, 0.12],
    }),
  );
  return merge([
    ...sleeve,
    part(ball(0.036), COLORS.skin, { at: [0, -0.275, 0], scale: [0.5 * size, 1.15 * size, 1 * size] }),
    part(new CapsuleGeometry(0.0095, 0.035, 4, 8), COLORS.skin, {
      at: [-0.008, -0.28, -0.036 * size],
      turn: [0.5, 0, 0],
    }),
    ...fingers,
  ]);
}

/** Origin at the hip, hanging down. */
function buildThigh(look: Look): BufferGeometry {
  const isSkirt = look === "skirt";
  const color = isSkirt ? COLORS.skin : COLORS.black;
  const [top, bottom] = isSkirt ? [0.066, 0.05] : [0.088, 0.067];
  return merge([
    part(ball(top), color),
    part(tube(top, bottom, JOINTS.kneeDrop), color, { at: [0, -JOINTS.kneeDrop / 2, 0] }),
  ]);
}

/** Origin at the knee, hanging down to the sole of the shoe. */
function buildShin(look: Look): BufferGeometry {
  const isSkirt = look === "skirt";
  const floor = -(JOINTS.hipY - JOINTS.kneeDrop);
  const length = -floor - 0.07;
  const leg = isSkirt
    ? [
        part(ball(0.05), COLORS.skin),
        part(tube(0.05, 0.032, length), COLORS.skin, { at: [0, -length / 2, 0] }),
        part(tube(0.036, 0.036, 0.035), COLORS.sneaker, { at: [0, floor + 0.095, 0] }),
      ]
    : [
        part(ball(0.067), COLORS.black),
        part(tube(0.067, 0.059, length + 0.02), COLORS.black, { at: [0, -length / 2 - 0.01, 0] }),
      ];
  const shoe = isSkirt ? COLORS.sneaker : COLORS.leatherShoe;
  return merge([
    ...leg,
    part(new CapsuleGeometry(0.042, 0.15, 6, 14), shoe, {
      at: [0, floor + 0.043, -0.052],
      turn: [Math.PI / 2, 0, 0],
      scale: [1, 1, isSkirt ? 0.92 : 0.8],
    }),
    part(new CapsuleGeometry(0.044, 0.152, 4, 14), isSkirt ? COLORS.sole : COLORS.leatherShoe, {
      at: [0, floor + 0.012, -0.052],
      turn: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.27],
    }),
  ]);
}

const PLEATS = 26;

/** A pleated skirt to below the knee. Origin at the waist. */
function buildSkirt(): BufferGeometry {
  const columns = PLEATS * 4;
  const rows = 8;
  const length = 0.6;
  const waist = radiusAt(TORSO.skirt.profile, JOINTS.waistY) + 0.006;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    const down = row / rows;
    const base = waist + 0.055 * Math.sqrt(down) + 0.065 * down;
    for (let column = 0; column <= columns; column++) {
      const turn = column / columns;
      // A sawtooth gives knife pleats: a wide face, then a sharp fold back.
      const saw = (turn * PLEATS) % 1;
      const fold = saw < 0.75 ? saw / 0.75 : (1 - saw) / 0.25;
      const radius = base + (fold - 0.5) * (0.006 + 0.022 * down);
      const angle = turn * Math.PI * 2;
      positions.push(Math.cos(angle) * radius * 1.1, -down * length, Math.sin(angle) * radius * 0.86);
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
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return part(flat, COLORS.black);
}

const cache = new Map<Look, StudentGeometry>();

/** Built once per look and shared by every student wearing it. */
export function getStudentGeometry(look: Look): StudentGeometry {
  let geometry = cache.get(look);
  if (!geometry) {
    geometry = {
      shoulderX: SHOULDER_X[look],
      torso: buildTorso(look),
      head: buildHead(look),
      hair: look === "skirt" ? merge(hangingHair(FACE_Y)) : null,
      upperArm: buildUpperArm(look),
      forearm: buildForearm(look),
      thigh: buildThigh(look),
      shin: buildShin(look),
      skirt: look === "skirt" ? buildSkirt() : null,
    };
    cache.set(look, geometry);
  }
  return geometry;
}
