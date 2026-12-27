import { randomFrom } from "../surface";
import type { Item } from "./kit";

// What is painted or glued on whole walls, and the face of the clocks.

const full = (box: string, content: string, style = "") => `<svg viewBox="${box}" preserveAspectRatio="none" class="full" style="width:100%;height:100%;${style}">${content}</svg>`;
const n = (value: number) => value.toFixed(1);

const clock: Item = {
  name: "clock", size: [0.3156, 0.3156], density: 600, rough: 0.3,
  html: `<div class="full" style="background:#e6dfc9">${full("-100 -100 200 200", `
    <circle r="96" fill="none" stroke="#cfc6ab" stroke-width="7"/>
    ${Array.from({ length: 60 }, (_, i) => `<path transform="rotate(${i * 6})" d="M0 -92 V${i % 5 === 0 ? -82 : -87.5}" stroke="#1d1c1a" stroke-width="${i % 5 === 0 ? 3.6 : 1.4}"/>`).join("")}
    ${Array.from({ length: 12 }, (_, i) => { const a = ((i + 1) / 6) * Math.PI; return `<text x="${n(Math.sin(a) * 67)}" y="${n(-Math.cos(a) * 67 + 9.4)}" text-anchor="middle" font-size="27" font-weight="700" fill="#1d1c1a">${i + 1}</text>`; }).join("")}
    <text y="38" text-anchor="middle" font-size="8.5" fill="#55524a">QUARTZ</text>`)}
    <div class="full" style="background:radial-gradient(circle at 62% 74%,rgba(120,84,30,.28),rgba(120,84,30,0) 46%),radial-gradient(circle,rgba(0,0,0,0) 58%,rgba(70,52,20,.3) 72%)"></div></div>`,
};

/** Things from a computer room, each in a box of 100 by 100. */
const DOODLES: readonly string[] = [
  "M14 16 L86 13 L88 62 L15 65 Z M22 24 L79 21 L81 55 L23 57 Z M44 65 L42 80 M58 64 L60 79 M28 83 L74 80",
  "M26 20 L78 18 L80 56 L25 58 Z M12 78 L25 58 M80 56 L92 76 M12 78 L92 76 L90 82 L14 84 Z M42 68 L62 67",
  "M50 88 C24 88 26 40 50 38 C76 40 76 88 50 88 M50 38 V60 M33 60 H69 M50 38 C50 20 30 30 34 12",
  "M10 36 L90 32 L92 68 L12 72 Z M20 45 h6 M34 44 h6 M48 44 h6 M62 43 h6 M76 42 h6 M21 55 h6 M35 54 h6 M49 54 h6 M63 53 h6 M77 52 h6 M34 64 L68 62",
  "M12 44 C34 18 66 18 88 42 M26 56 C40 40 60 40 74 55 M39 67 C46 59 54 59 61 67 M50 78 a2.6 2.6 0 1 0 .1 0",
  "M50 34 a16 16 0 1 0 .1 0 M50 20 V30 M50 70 V81 M20 50 H31 M69 50 H81 M29 29 L37 37 M63 63 L72 72 M71 29 L63 37 M37 63 L28 72 M44 20 H56 M44 81 H56",
  "M28 72 C8 72 8 46 28 48 C28 26 58 22 62 42 C84 36 92 70 72 72 Z M50 84 V62 M42 70 L50 61 L58 70",
  "M36 62 C16 40 34 14 52 15 C74 16 82 42 63 62 L62 72 H38 Z M40 79 H60 M44 86 H56 M43 46 L50 56 L57 45 M50 56 V71",
  "M30 18 H70 V58 H60 V70 H40 V58 H30 Z M38 18 V32 M46 18 V32 M54 18 V32 M62 18 V32 M50 70 C50 88 74 74 78 92",
  "M32 40 H68 V84 H32 Z M39 40 V22 H61 V40 M46 28 V33 M54 28 V33",
  "M28 28 H72 V72 H28 Z M38 38 H62 V62 H38 Z M36 28 V16 M50 28 V16 M64 28 V16 M36 72 V84 M50 72 V84 M64 72 V84 M28 36 H16 M28 50 H16 M28 64 H16 M72 36 H84 M72 50 H84 M72 64 H84",
  "M38 20 C24 22 36 46 20 50 C36 54 24 80 38 82 M62 20 C76 22 64 46 80 50 C64 54 76 80 62 82 M46 50 h.5 M54 50 h.5",
  "M50 32 C32 32 30 80 50 82 C70 80 68 32 50 32 M50 34 V81 M34 48 L20 40 M33 60 H17 M36 72 L22 82 M66 48 L80 40 M67 60 H83 M64 72 L78 82 M44 32 L36 18 M56 32 L64 18",
  "M22 38 L70 36 L66 82 L28 83 Z M69 46 C88 42 88 70 67 70 M36 28 C30 20 42 18 36 8 M52 27 C46 19 58 17 52 7",
  "M24 36 H76 V72 H24 Z M50 36 V22 M50 22 a4 4 0 1 0 .1 -.1 M38 50 a4 4 0 1 0 .1 0 M62 50 a4 4 0 1 0 .1 0 M38 65 H62 M24 48 H14 V60 M76 48 H86 V60 M36 72 V84 M64 72 V84",
  "M20 24 H74 L82 32 V80 H20 Z M34 24 V42 H64 V24 M54 28 V38 M30 80 V54 H72 V80 M38 62 H64 M38 71 H58",
  "M18 28 C18 16 82 16 82 28 V72 C82 86 18 86 18 72 Z M18 28 C18 41 82 41 82 28 M18 44 C18 57 82 57 82 44 M18 59 C18 72 82 72 82 59",
  "M30 46 H70 V82 H30 Z M37 46 V32 C37 14 63 14 63 32 V46 M50 60 a4 4 0 1 0 .1 0 M50 67 V74",
  "M34 12 H66 V88 H34 Z M34 22 H66 M34 78 H66 M46 83 H54 M40 34 H58 M40 44 H60 M40 54 H52",
  "M14 26 H86 V78 H14 Z M14 37 H86 M21 31.5 h.5 M28 31.5 h.5 M35 31.5 h.5 M26 50 L36 57 L26 64 M42 66 H56",
  "M20 24 H48 L56 33 H84 V78 H20 Z M20 42 H84",
  "M26 84 L64 46 M58 38 L72 52 M64 46 C58 28 76 16 88 22 L78 33 L84 40 L92 32 C98 44 84 56 70 52 M26 84 a5 5 0 1 1 -.1 -.1",
  "M16 30 H84 V66 H46 L30 82 V66 H16 Z M32 48 h.5 M50 48 h.5 M68 48 h.5",
  "M10 84 L34 50 L50 62 L86 20 M70 20 H86 V37",
  "M18 62 V50 C18 14 82 14 82 50 V62 M18 54 H30 V80 H18 Z M70 54 H82 V80 H70 Z",
  "M28 36 H72 C92 36 94 78 80 76 C70 75 68 62 60 62 H40 C32 62 30 75 20 76 C6 78 8 36 28 36 Z M30 43 V55 M24 49 H36 M66 46 h.5 M73 52 h.5",
  "M18 56 H82 V74 H18 Z M30 56 L24 26 M70 56 L76 26 M30 65 h.5 M40 65 h.5 M50 65 h.5 M42 40 C46 34 54 34 58 40",
  "M30 40 V18 H70 V40 M18 40 H82 V68 H18 Z M30 58 H70 V84 H30 Z M38 66 H62 M38 74 H56 M72 48 h.5",
];
const FILLERS = ["M50 38 V62 M38 50 H62", "M42 42 L58 58 M58 42 L42 58", "M50 42 a8 8 0 1 0 .1 0", "M34 54 Q42 40 50 52 T66 50", "M50 36 L54 47 L65 48 L56 55 L60 66 L50 59 L40 66 L44 55 L35 48 L46 47 Z", "M40 50 h.5 M50 50 h.5 M60 50 h.5"];

/**
 * A wall that students drew full. One of the drawings is by somebody else: a person without a
 * face in front of a screen, and a cable that has gone around them more than once.
 */
function doodleWall(): string {
  const random = randomFrom(5);
  const [columns, lines] = [6, 5];
  const seat = { x: 3, y: 2 };
  const parts: string[] = [];
  let next = 0;
  for (let y = 0; y < lines; y++) {
    for (let x = 0; x < columns; x++) {
      if ((x === seat.x || x === seat.x + 1) && y === seat.y) continue;
      const size = 0.72 + random() * 0.24;
      const place = `translate(${n(x * 100 + 50 + (random() - 0.5) * 16)} ${n(y * 97 + 50 + (random() - 0.5) * 14)}) rotate(${n((random() - 0.5) * 30)}) scale(${size.toFixed(2)}) translate(-50 -50)`;
      parts.push(`<path transform="${place}" d="${DOODLES[next++ % DOODLES.length]}" stroke-width="${n(2.5 / size + random() * 1.2)}"/>`);
      if (x === columns - 1 || y === lines - 1) continue;
      parts.push(`<path transform="translate(${n(x * 100 + 98 + (random() - 0.5) * 14)} ${n(y * 97 + 96 + (random() - 0.5) * 14)}) scale(.55) translate(-50 -50)" d="${FILLERS[Math.floor(random() * FILLERS.length)]}" stroke-width="4"/>`);
    }
  }
  const other = `<g transform="translate(${seat.x * 100 + 6} ${seat.y * 97 - 2})" stroke="#dfe9e6" stroke-width="3.4">
    <path d="M118 28 L182 24 L186 72 L120 74 Z M150 74 L149 88 M128 90 L176 88"/>
    <path d="M58 14 C40 14 36 46 56 50 C76 50 80 16 58 14 M40 58 C24 62 22 84 24 96 M76 58 C88 62 98 74 116 78 M40 58 C48 54 68 54 76 58 M36 96 L38 74"/>
    <path d="M150 88 C140 104 96 100 78 84 C60 70 30 72 28 80 C28 90 84 90 86 74 C84 62 34 62 34 70 C36 80 74 78 78 66 C76 50 44 52 42 46 C46 40 72 44 74 36 C70 28 46 30 42 26" stroke-width="2.4"/></g>`;
  return `<g fill="none" stroke="#f0f7f5" stroke-linecap="round" stroke-linejoin="round">${parts.join("")}${other}</g>`;
}
const doodles: Item = {
  name: "doodles", size: [2.7, 2.2], density: 190, unit: 0.1, rough: 0.8,
  html: `<div class="full" style="background:#1f908e">
    <div class="full" style="background:radial-gradient(ellipse at 30% 25%,rgba(255,255,255,.1),rgba(255,255,255,0) 55%),radial-gradient(ellipse at 82% 80%,rgba(255,255,255,.12),rgba(255,255,255,0) 50%)"></div>
    ${full("0 0 600 489", doodleWall(), "filter:url(#chalk)")}</div>`,
};

/** Triangles of flat colour. Neighbours share their corners. */
function triangles(columns: number, lines: number, seed: number): string {
  const random = randomFrom(seed);
  const points = Array.from({ length: lines + 1 }, (_, y) => Array.from({ length: columns + 1 }, (_, x) => {
    const loose = (at: number, last: number) => (at === 0 || at === last ? 0 : (random() - 0.5) * 0.72);
    return [((x + loose(x, columns)) / columns) * 460, ((y + loose(y, lines)) / lines) * 220] as const;
  }));
  const blues = ["#0d2f63", "#123f80", "#17539f", "#1f6bbd", "#3a8bd0", "#6fb0de", "#a8cfe6", "#dde8ec"];
  const parts: string[] = [];
  for (let y = 0; y < lines; y++) {
    for (let x = 0; x < columns; x++) {
      const [a, b, c, d] = [points[y]![x]!, points[y]![x + 1]!, points[y + 1]![x + 1]!, points[y + 1]![x]!];
      for (const corners of random() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
        // Dark below on the left, light above on the right, with some that do not care.
        const middle = corners.reduce((sum, [px, py]) => sum + px / 460 - py / 220, 0) / 6 + 0.5;
        const tone = Math.round(Math.max(0, Math.min(7, middle * 5.2 + 0.6 + (random() - 0.5) * 3.6)));
        const path = corners.map((point) => point.map(n).join(" ")).join(" L");
        parts.push(`<path d="M${path} Z" fill="${blues[tone]}" stroke="${blues[tone]}" stroke-width=".5"/>`);
      }
    }
  }
  return parts.join("");
}
const polygons: Item = { name: "polygons", size: [4.6, 2.2], density: 100, unit: 0.1, rough: 0.55, html: `<div class="full" style="background:#17539f">${full("0 0 460 220", triangles(13, 6, 9))}</div>` };

/** A tree that is wired like a circuit board, with a letter in five of its leaves. */
function wires(): string {
  const random = randomFrom(23);
  const parts: string[] = [];
  const letters = [["T", 118, 470], ["H", 300, 250], ["I", 508, 148], ["N", 716, 262], ["K", 886, 480]] as const;
  letters.forEach(([letter, x, y], i) => {
    const foot = 440 + i * 30;
    const reach = Math.abs(x - foot);
    // Up, slanted, and up again, the way that tracks run on a board.
    parts.push(`<path d="M${foot} 1000 V${y + reach + 96} L${x} ${y + 96} V${y + 62}"/>`);
    parts.push(`<circle cx="${x}" cy="${y}" r="62"/><text x="${x}" y="${y + 31}" text-anchor="middle" font-size="88" font-weight="700" fill="#fff" stroke="none">${letter}</text>`);
  });
  // Smaller tracks end in a hole of the board.
  const small = (path: string, x: number, y: number) => parts.push(`<path d="${path} V${n(y + 16)}" stroke-width="9"/><circle cx="${x}" cy="${n(y)}" r="16" stroke-width="9"/>`);
  for (const [x, y, up] of [[240, 688, 120], [300, 748, 96], [764, 698, 120], [704, 758, 96]] as const) small(`M${x} ${y}`, x, y - up - random() * 30);
  for (const [x, y, side] of [[300, 346, -92], [300, 346, 90], [716, 358, -88], [716, 358, 98], [508, 244, -96], [508, 244, 98]] as const) {
    small(`M${x} ${y} L${x + side} ${y - Math.abs(side)}`, x + side, y - Math.abs(side) - 34 - random() * 30);
  }
  return `<g fill="none" stroke="#fff" stroke-width="13" stroke-linejoin="round" stroke-linecap="round">${parts.join("")}</g>`;
}
const thinking: Item = { name: "thinking", size: [1.4, 1.4], density: 200, unit: 0.05, rough: 0.5, html: `<div class="full" style="background:#c74c2d">${full("0 0 1000 1000", wires())}</div>` };

/** Squares of coloured film on frosted glass. */
function squares(): string {
  const random = randomFrom(41);
  const [columns, lines] = [68, 18];
  const colors = ["#eef2f3", "#c9dcea", "#8fbbdc", "#4f93c8", "#2470b3", "#174f8d", "#10386a"];
  const parts: string[] = [];
  for (let y = 0; y < lines; y++) {
    for (let x = 0; x < columns; x++) {
      const swell = Math.sin(x * 0.19 + 0.6) * 0.5 + Math.sin(x * 0.07 + y * 0.32) * 0.5;
      const tone = Math.round(Math.max(0, Math.min(6, 2.2 + swell * 2 + (y / lines - 0.5) * 3 + (random() - 0.5) * 4.2)));
      parts.push(`<rect x="${x * 5 + 0.3}" y="${y * 5 + 0.3}" width="4.4" height="4.4" fill="${colors[tone]}"/>`);
    }
  }
  return parts.join("");
}
const mosaic: Item = { name: "mosaic", size: [3.4, 0.9], density: 140, unit: 0.1, rough: 0.4, html: `<div class="full" style="background:#dfe6e8">${full("0 0 340 90", squares())}</div>` };

const stripes: Item = {
  name: "stripes", size: [0.7, 3.2], density: 110, unit: 0.1, rough: 0.7,
  html: `<div class="full" style="background:#d6d7d6">${full("0 0 70 320", `<path d="M4 0 H24 V320 H4 Z" fill="#164a8c"/><path d="M29 0 H43 V320 H29 Z" fill="#2f7cc0"/><path d="M48 0 H66 V320 H48 Z" fill="#86b9de"/>`)}</div>`,
};

export const PICTURES: readonly Item[] = [clock, doodles, polygons, thinking, mosaic, stripes];
