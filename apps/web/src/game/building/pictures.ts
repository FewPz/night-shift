import type { MapData, Picture } from "@night-shift/shared/map";
import { type Finish, PARTS } from "./finishes";
import { storeyAt } from "./light-map";
import { type MeshWriter, standing, type Vec3 } from "./mesh";
import { PLAN_SHEET } from "./plan-sheet";
import { box, cylinder, lathe, tube } from "./shapes";
import { disc, sign } from "./signs";
import { randomFrom, shuffled, spaceAt } from "./spaces";

// Everything flat that hangs on a wall.

const STICKER: Finish = { layer: "plastic", color: "#c4201c", rough: 0.9, wear: 0.4 };
const SILHOUETTE: Finish = { layer: "paintedMetal", color: "#1a1a1c" };
const FELT: Finish = { layer: "velvet", color: "#2f5f58" };
/** What everybody walks past and leans on. */
const WORN: Record<string, number> = { doodles: 1.3 };

export function hangPictures(data: MapData, mesh: MeshWriter): void {
  data.pictures.forEach((picture, i) => {
    const { art, at, y, size, turn, text } = picture;
    const angle = (turn * Math.PI) / 180;
    const room = spaceAt(data, at[0] + Math.sin(angle) * 0.3, y - 0.3, at[1] + Math.cos(angle) * 0.3);
    mesh.thing(room, () =>
      mesh.within(standing([at[0], y, at[1]], turn), () => {
        const build = SPECIAL[art];
        if (build) build(mesh, size, randomFrom(i + 5), picture);
        // The mosaic is cut off where its window ends.
        else sign(mesh, text ? `${art}|${text}` : art, size, { out: 0.003, thick: 0.004, edge: PARTS.whitePlastic, part: [0, art === "mosaic" ? Math.min(1, size[0] / 3.4) : 1], ...(WORN[art] && { look: { wear: WORN[art] } }) });
      }),
      art !== "banner",
    );
  });
}

const SPECIAL: Record<string, (mesh: MeshWriter, size: Picture["size"], random: () => number, picture: Picture) => void> = {
  man: (mesh, size) => figure(mesh, size, false),
  woman: (mesh, size) => figure(mesh, size, true),

  notices(mesh, [w, h], random) {
    box(mesh, FELT, [-w / 2 + 0.03, -h / 2 + 0.03, 0], [w / 2 - 0.03, h / 2 - 0.03, 0.012], { step: 0.4 });
    for (const way of [-1, 1]) {
      box(mesh, PARTS.aluminium, [Math.min(way * w, way * (w - 0.06)) / 2, -h / 2, 0], [Math.max(way * w, way * (w - 0.06)) / 2, h / 2, 0.024], { soft: 0.004, step: 0.6 });
      box(mesh, PARTS.aluminium, [-w / 2 + 0.03, Math.min(way * h, way * (h - 0.06)) / 2, 0], [w / 2 - 0.03, Math.max(way * h, way * (h - 0.06)) / 2, 0.024], { soft: 0.004, step: 0.6 });
    }
    // Sheets of A4 in uneven rows, with gaps where some were taken down.
    const columns = Math.floor((w - 0.14) / 0.255);
    const rows = Math.floor((h - 0.1) / 0.34);
    const order = shuffled(Array.from({ length: 12 }, (_, i) => i), random);
    let next = 0;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (random() < 0.2) continue;
        const x = (column - (columns - 1) / 2) * 0.255 + (random() - 0.5) * 0.03;
        const y = ((rows - 1) / 2 - row) * 0.34 + (random() - 0.5) * 0.03;
        const lean = (random() - 0.5) * 0.09;
        const [c, s] = [Math.cos(lean), Math.sin(lean)];
        const page = order[next++ % order.length]!;
        mesh.within({ x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], at: [x, y, 0.0125 + next * 0.0002] }, () => {
          sign(mesh, `notice-${page + 1}`, [0.21, 0.297]);
          const pin: Finish = { layer: "plastic", color: ["#b3261e", "#1e58b3", "#d9b21f", "#2c7d3a"][Math.floor(random() * 4)]! };
          for (const px of random() < 0.6 ? [0] : [-0.09, 0.09]) {
            mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [px, 0.135, 0.004] }, () => lathe(mesh, pin, [[0.0045, 0], [0.0045, 0.004], [0.0025, 0.006], [0.004, 0.012], [0, 0.0125]], { sides: 8 }));
          }
        });
      }
    }
  },

  poster(mesh, size, _random, { text }) {
    sign(mesh, `poster|${text ?? ""}`, size, { out: 0.002 });
    // Held by tape that has turned yellow.
    const tape: Finish = { layer: "plastic", color: "#c9b98c", rough: 0.6 };
    for (const [x, y, lean] of [[-1, 1, 0.7], [1, 1, -0.8], [-1, -1, -0.7], [1, -1, 0.75]] as const) {
      const [c, s] = [Math.cos(lean), Math.sin(lean)];
      mesh.within({ x: [c, s, 0], y: [-s, c, 0], z: [0, 0, 1], at: [(x * size[0]) / 2, (y * size[1]) / 2, 0.0034] }, () =>
        mesh.grid(tape, [-0.045, 0.011, 0], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [0, 0.09], [0, 0.022]),
      );
    }
  },

  plan(mesh, [w, h], _random, { at, y }) {
    box(mesh, PARTS.aluminium, [-w / 2, -h / 2, 0], [w / 2, h / 2, 0.018], { soft: 0.004, step: 0.5 });
    sign(mesh, "plan", [w - 0.05, h - 0.05], { out: 0.0185, look: { rough: 2, wear: 0.9, color: "#cbc6b6" } });
    // A sticker shows where this one hangs.
    const { size, scale, floors } = PLAN_SHEET;
    const [left, top] = floors[storeyAt(y - 1.8)]!;
    const [x, down] = [((left + at[0] * scale) / size[0] - 0.5) * (w - 0.05), (0.5 - (top + at[1] * scale) / size[1]) * (h - 0.05)];
    const spot = (dx: number, dy: number) => ({ at: [x + dx, down + dy, 0.0212] as Vec3, normal: [0, 0, 1] as Vec3, uv: [dx, dy] as [number, number] });
    const rim = Array.from({ length: 14 }, (_, i) => spot(Math.cos((i / 7) * Math.PI) * 0.0095, Math.sin((i / 7) * Math.PI) * 0.0095));
    mesh.shape(STICKER, [spot(0, 0), ...rim], rim.flatMap((_, i) => [0, i + 1, ((i + 1) % 14) + 1]));
    mesh.shape(STICKER, [spot(0, 0), spot(0.05, 0.029), spot(0.024, 0.029)], [0, 1, 2]);
    sign(mesh, "here", [0.124, 0.038], { x: x + 0.082, y: down + 0.047, out: 0.0206 });
  },

  clock(mesh, [w]) {
    const r = w / 2;
    mesh.within({ x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, 0, 0] }, () => {
      lathe(mesh, PARTS.blackPlastic, [[r, 0], [r, 0.035], [r - 0.006, 0.041], [r - 0.016, 0.041], [r - 0.018, 0.03]], { sides: 36 });
      lathe(mesh, PARTS.whitePlastic, [[r - 0.018, 0.03], [0, 0.03]], { sides: 36 });
    });
    disc(mesh, "clock", r - 0.019, 0.0305);
    // It stopped at 02:14.
    for (const [length, width, angle, z] of [[0.09, 0.008, 1.169, 0.034], [0.135, 0.005, 1.466, 0.036]] as const) {
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      mesh.within({ x: [c, -s, 0], y: [s, c, 0], z: [0, 0, 1], at: [0, 0, z] }, () => box(mesh, SILHOUETTE, [-width / 2, -0.02, 0], [width / 2, length, 0.001]));
    }
  },

  banner(mesh, [w, h], random, { text }) {
    // Cloth that sags between its cords.
    const pieces = 24;
    const name = `banner|${text ?? ""}`;
    const phase = random() * 6;
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [i / pieces, (i + 1) / pieces];
      const wave = (t: number) => Math.sin(t * 19 + phase) * 0.012 + Math.sin(t * 7) * 0.02;
      const turn = (-Math.atan2(wave(b) - wave(a), w / pieces) * 180) / Math.PI;
      mesh.within(standing([((a + b) / 2 - 0.5) * w, -0.03 * Math.sin(Math.PI * ((a + b) / 2)), 0.03 + (wave(a) + wave(b)) / 2], turn), () =>
        sign(mesh, name, [w / pieces + 0.001, h], { out: 0, part: [a, b], look: { rough: 1.5 } }),
      );
    }
    for (const x of [-1, -0.33, 0.33, 1]) {
      for (const y of [-1, 1]) tube(mesh, PARTS.whitePlastic, [[(x * w) / 2.03, (y * h) / 2.1, 0.03], [(x * w) / 2.03, (y * h) / 2 + y * 0.16, 0.01]], 0.003, { sides: 5, caps: false });
    }
  },
};

/** The figures that mark toilets, cut from steel. */
function figure(mesh: MeshWriter, [w, h]: Picture["size"], dress: boolean): void {
  const flat = { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0], at: [0, h * 0.42, 0.004] } as const;
  mesh.within(flat, () => cylinder(mesh, SILHOUETTE, [0, 0, 0], h * 0.075, 0.008, 28));
  const point = (x: number, y: number): Vec3 => [x * w, y * h, 0.012];
  const parts: Vec3[][] = dress
    ? [
        [point(-0.17, 0.32), point(0.17, 0.32), point(0.36, -0.14), point(-0.36, -0.14)],
        [point(-0.15, -0.14), point(-0.02, -0.14), point(-0.02, -0.5), point(-0.15, -0.5)],
        [point(0.02, -0.14), point(0.15, -0.14), point(0.15, -0.5), point(0.02, -0.5)],
        [point(-0.2, 0.32), point(-0.12, 0.26), point(-0.36, -0.02), point(-0.44, 0.04)],
        [point(0.12, 0.26), point(0.2, 0.32), point(0.44, 0.04), point(0.36, -0.02)],
      ]
    : [
        [point(-0.24, 0.32), point(0.24, 0.32), point(0.2, -0.06), point(-0.2, -0.06)],
        [point(-0.2, -0.06), point(-0.02, -0.06), point(-0.02, -0.5), point(-0.2, -0.5)],
        [point(0.02, -0.06), point(0.2, -0.06), point(0.2, -0.5), point(0.02, -0.5)],
        [point(-0.38, 0.31), point(-0.27, 0.32), point(-0.27, -0.04), point(-0.38, -0.04)],
        [point(0.27, 0.32), point(0.38, 0.31), point(0.38, -0.04), point(0.27, -0.04)],
      ];
  for (const corners of parts) {
    mesh.shape(SILHOUETTE, corners.map((at) => ({ at, normal: [0, 0, 1], uv: [at[0], at[1]] })), [0, 1, 2, 0, 2, 3]);
  }
}
