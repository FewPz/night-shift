import { IT_BUILDING } from "@night-shift/shared/map";
import { PLAN_SHEET } from "../../../apps/web/src/game/building/plan-sheet";
import type { Item } from "./kit";

// The escape plan in the corridors, drawn from the walls of the map. It shows all floors
// beside each other, north at the top.

const { data } = IT_BUILDING;
type Span = readonly [from: number, to: number];
const n = (value: number) => value.toFixed(2);
const area = ([x0, x1]: Span, [z0, z1]: Span, look: string) => `<rect x="${n(x0)}" y="${n(z0)}" width="${n(x1 - x0)}" height="${n(z1 - z0)}" ${look}/>`;

const TINTS: readonly (readonly [test: RegExp, color: string])[] = [
  [/^toilet/, "#cfe3ee"], [/^(m0|m2|20|30|pb)/, "#f3e7b5"], [/^(auditorium|common|inter|111|creative|peer)/, "#e4ecd2"], [/^(m1|227|31|32|33)/, "#f1dccb"],
];
const LABELS: Record<string, string> = {
  common: "107", auditorium: "หอประชุม", inter: "211", creative: "LAB 2", pb1: "PB 1", pb2: "PB 2", pb4: "PB 4", 313: "313-315", 325: "324-325", 332: "332-333", 322: "", lobby: "โถง", "toilet-1": "WC", "toilet-m": "WC", "toilet-2": "WC", "toilet-3": "WC", m13: "", m15: "M15", m17: "", m19: "M19",
};
const UNNAMED = /corridor|passage|foyer|atrium|stairs|hall|balcony|peer/;

interface Floor {
  title: string;
  /** Heights of the floors that belong on this sheet. */
  levels: Span;
  routes: readonly (readonly (readonly [number, number])[])[];
  exits: readonly (readonly [number, number, string])[];
}
const FLOORS: readonly Floor[] = [
  {
    title: "ชั้น 1 และชั้นลอย", levels: [-0.5, 1.3],
    routes: [
      [[10.5, 42], [10.5, 61]], [[23.5, 33], [23.5, 51.3], [12.6, 51.3]], [[10.5, 40], [10.5, 23], [14, 18], [21, 18], [21.2, 13]],
      [[10.5, 3], [10.5, 16], [19, 16]], [[-7, 16], [7.5, 16]], [[29, 26], [22.8, 18.5]],
    ],
    exits: [[21.2, 10.2, "ประตูหน้า"], [10.5, 65.4, "ทางหนีไฟ"]],
  },
  {
    title: "ชั้น 2", levels: [4.7, 5],
    routes: [[[10.5, 3], [10.5, 60]], [[23.5, 31.5], [23.5, 52.1], [12.6, 52.1]], [[14.5, 27], [12, 29]], [[14, 16], [12, 17.5]]],
    exits: [[10.5, 65.4, "ทางหนีไฟ"], [10.5, -3.1, "ทางหนีไฟ"]],
  },
  {
    title: "ชั้น 3", levels: [8.6, 8.9],
    routes: [[[10.5, 29], [10.5, 60]], [[10.5, 24], [10.5, 2]], [[23.5, 15.5], [23.5, 52.1], [12.6, 52.1]], [[14.5, 27], [12, 28]], [[16.3, 43], [12, 44.2]]],
    exits: [[10.5, 65.4, "ทางหนีไฟ"], [10.5, -3.1, "ทางหนีไฟ"]],
  },
];

function drawFloor({ title, levels: [low, high], routes, exits }: Floor): string {
  const here = (y: number) => y >= low && y <= high;
  const floor = data.slabs.filter(({ top }) => here(top)).map(({ x, z }) => area(x, z, `fill="#fbfaf6"`));
  const rooms = data.rooms.filter(({ y }) => here(y)).map(({ id, x, z }) => {
    const tint = TINTS.find(([test]) => test.test(id))?.[1];
    return tint ? area(x, z, `fill="${tint}"`) : "";
  });
  const stairs = data.ramps.filter(({ id, y }) => /stairs/.test(id) && (here(y[0]) || here(y[1]))).map(({ x, z, up }) => {
    const across = up === "east" || up === "west";
    const [from, to] = across ? x : z;
    const steps = Array.from({ length: Math.floor((to - from) / 0.9) + 1 }, (_, i) => from + i * 0.9);
    return `${area(x, z, `fill="#fbfaf6" stroke="#54585c" stroke-width=".14"`)}<path d="${steps.map((at) => (across ? `M${n(at)} ${z[0]} V${z[1]}` : `M${x[0]} ${n(at)} H${x[1]}`)).join(" ")}" stroke="#54585c" stroke-width=".16"/>`;
  });
  const shafts = data.blocks.filter(({ y }) => y[0] <= low + 0.5 && y[1] > high + 1).map(({ x, z }) => `${area(x, z, `fill="#5b6066"`)}<path d="M${x[0]} ${z[0]} L${x[1]} ${z[1]} M${x[1]} ${z[0]} L${x[0]} ${z[1]}" stroke="#aab0b5" stroke-width=".2"/>`);

  const walls: string[] = [];
  const holes: string[] = [];
  for (const { from, to, y, h, open } of data.walls) {
    if (!here(y) && !here(y - 0.15)) continue;
    const line = `M${from.join(" ")} L${to.join(" ")}`;
    // Railings are lower than a person.
    walls.push(h > 2 ? `<path d="${line}" stroke-width=".42"/>` : `<path d="${line}" stroke-width=".16"/>`);
    for (const { kind, at, w } of open ?? []) {
      const across = from[1] === to[1];
      const gap = across ? `M${n(at - w / 2)} ${from[1]} H${n(at + w / 2)}` : `M${from[0]} ${n(at - w / 2)} V${n(at + w / 2)}`;
      const window = /window/i.test(kind);
      holes.push(`<path d="${gap}" stroke="#fbfaf6" stroke-width="${window ? 0.2 : 0.6}"/>`);
    }
  }
  const glass = low < 0 ? data.curtains.map(({ points }) => `<path d="M${points.map((point) => point.join(" ")).join(" L")}" stroke="#3d7fae" stroke-width=".4"/>`) : [];

  const names = data.rooms.filter(({ id, y }) => here(y) && !UNNAMED.test(id)).map(({ id, x, z }) => {
    const label = LABELS[id] ?? id.toUpperCase();
    const size = label.length > 5 ? 1.9 : x[1] - x[0] < 6 ? 1.5 : 2.5;
    return `<text x="${(x[0] + x[1]) / 2}" y="${(z[0] + z[1]) / 2 + size * 0.36 - (id === "creative" ? 1.4 : 0)}" font-size="${size}" text-anchor="middle" font-weight="700" fill="#24282c">${label}</text>`;
  });
  const ways = routes.map((points) => {
    const [a, b] = [points[points.length - 2]!, points[points.length - 1]!];
    const turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    return `<path d="M${points.map((point) => point.join(" ")).join(" L")}" fill="none" stroke="#12924f" stroke-width=".62" stroke-dasharray="1.5 .7"/><path transform="translate(${b.join(" ")}) rotate(${turn.toFixed(0)})" d="M1.3 0 L-.9 -1.25 V1.25 Z" fill="#12924f"/>`;
  });
  const doors = exits.map(([x, z, name]) => `<rect x="${x - 4.4}" y="${z - 1.5}" width="8.8" height="2.7" fill="#12924f"/><text x="${x}" y="${z + 0.5}" font-size="1.85" font-weight="700" text-anchor="middle" fill="#fff">${name}</text>`);
  const tools = data.fixtures.filter(({ kind, y }) => (kind === "extinguisher" || kind === "hoseCabinet") && here(y)).map(({ kind, at: [x, z] }) =>
    kind === "extinguisher" ? `<circle cx="${x}" cy="${z}" r=".85" fill="#c4201c"/>` : `<rect x="${x - 0.8}" y="${z - 0.8}" width="1.6" height="1.6" fill="#c4201c"/>`);
  return `<g><text x="24" y="-2" font-size="3.2" font-weight="700" text-anchor="middle" fill="#24282c">${title}</text>
    ${[...floor, ...rooms, ...shafts].join("")}<g fill="none">${stairs.join("")}</g><g fill="none" stroke="#24282c" stroke-linecap="square">${walls.join("")}</g><g fill="none">${holes.join("")}${glass.join("")}</g>${ways.join("")}${names.join("")}${tools.join("")}${doors.join("")}</g>`;
}

/** Somebody tried to get one room off the plan with a key. */
const SCRATCHES = "M1.2 45 L8 55 M2 44.6 L8.4 52.6 M7.6 45 L1.4 55.6 M8.2 46.6 L2.6 56 M1 49 L8.4 50.6 M1.6 52 L8 48.4 M3.2 45 L6.6 56 M5 44.6 L4.2 56 M1 47 L7.6 54.4";
const legend = [
  [`<circle cx="1.5" cy="0" r=".95" fill="#c4201c"/>`, "ถังดับเพลิง"], [`<rect x=".6" y="-.9" width="1.8" height="1.8" fill="#c4201c"/>`, "สายฉีดน้ำ"],
  [`<path d="M-.6 0 H2.6" stroke="#12924f" stroke-width=".62"/><path d="M3.8 0 L1.6 -1.25 V1.25 Z" fill="#12924f"/>`, "เส้นทางหนีไฟ"], [`<path d="M.2 -.9 H3 V.9 H.2 Z M.9 -.9 V.9 M1.6 -.9 V.9 M2.3 -.9 V.9" fill="none" stroke="#54585c" stroke-width=".2"/>`, "บันได"],
] as const;

export const PLAN: Item = {
  name: "plan", size: [1.35, 0.75], density: 460, unit: 0.01, rough: 0.28,
  html: `<div class="full" style="background:#eceae2">
    <svg viewBox="0 0 ${PLAN_SHEET.size.join(" ")}" class="full" style="width:100%;height:100%">
      <rect width="162" height="9.4" fill="#0f7f45"/><text x="3" y="6.7" font-size="5.6" font-weight="700" fill="#fff">แผนผังอาคารและเส้นทางหนีไฟ</text><text x="159" y="6.4" font-size="3.5" text-anchor="end" fill="#fff">FIRE ESCAPE PLAN</text>
      ${FLOORS.map((floor, i) => `<g transform="translate(${PLAN_SHEET.floors[i]!.join(" ")}) scale(${PLAN_SHEET.scale})">${drawFloor(floor)}</g>`).join("")}
      <g transform="translate(${PLAN_SHEET.floors[1].join(" ")}) scale(${PLAN_SHEET.scale})"><path d="${SCRATCHES}" stroke="#efeee8" stroke-width=".34" fill="none"/><path d="${SCRATCHES}" transform="translate(.22 .16)" stroke="#8c8a80" stroke-width=".12" fill="none"/></g>
      <g transform="translate(141.2 57)">${legend.map(([icon, text], i) => `<g transform="translate(0 ${i * 4.1})">${icon}<text x="5" y="1" font-size="2.7" fill="#24282c">${text}</text></g>`).join("")}
        <text x="-.4" y="19.4" font-size="2.7" font-weight="700" fill="#24282c">จุดรวมพล</text><text x="-.4" y="22.9" font-size="2.7" fill="#24282c">ลานหน้าอาคาร</text><text x="-.4" y="28.4" font-size="2.2" fill="#54585c">ห้ามใช้ลิฟต์</text></g>
    </svg></div>`,
};
