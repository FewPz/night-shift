import { randomFrom } from "../surface";
import type { Relief } from "./layout";

/** A drawing on the sign pages. In its HTML, 1em is as long as `unit` on the finished object. */
export interface Item {
  name: string;
  /** Width and height in metres, as the building uses it. */
  size: readonly [w: number, h: number];
  /** Pixels per metre that it deserves. Everything is scaled together until it fits. */
  density: number;
  /** Metres for 1em, a centimetre unless it says otherwise. */
  unit?: number;
  rough: number;
  relief?: Relief;
  html: string;
}

export const A4 = [0.21, 0.297] as const;

/** An ordinary sheet of A4 from the office printer. */
export const sheet = (name: string, html: string, options: Partial<Item> = {}): Item => ({
  name, size: A4, density: 1000, rough: 0.86, relief: "paper", html, ...options,
});

const round = (value: number) => Math.round(value * 100) / 100;

/** A signature nobody can read. Every seed is another person's hand, and often another pen. */
export function signature(seed: number, width = 4): string {
  const random = randomFrom(seed * 97 + 5);
  const about = (middle: number, by: number) => middle + (random() - 0.5) * 2 * by;
  const points: [x: number, y: number][] = [];
  const kind = seed % 5;
  let x = 10;
  if (kind === 0) {
    // One large letter and waves that get lazier.
    points.push([14, 32], [9, about(9, 4)], [24, 14], [15, 40]);
    for (let i = 0; i < 7; i++) points.push([(x += about(9, 3)) + 12, about(17 + i * 1.6, 3)], [x + 15, about(32, 2)]);
    points.push([x + 46, about(24, 5)]);
  } else if (kind === 1) {
    // Tall loops, one after another.
    for (let i = 0; i < 4; i++) points.push([(x += about(15, 3)), 36], [x + 16, about(10 + i * 3, 4)], [x + 5, about(8 + i * 3, 3)], [x + 7, 36]);
    points.push([x + 40, 31]);
  } else if (kind === 2) {
    // Two initials, underlined on the way back.
    points.push([12, 38], [20, 6], [28, 36], [32, about(20, 3)], [44, 34], [50, 8], [52, 38], [64, about(20, 4)], [72, 34], [92, 28], [60, 44], [6, 46], [104, about(41, 2)]);
  } else if (kind === 3) {
    // Nearly a line, with one peak.
    points.push([6, 32], [18, about(24, 3)], [28, 34], [40, 28], [52, 4], [54, 46], [60, 26], [74, 30], [86, about(26, 3)], [122, 27]);
  } else {
    // Round, and closed again.
    points.push([40, 12], [12, about(20, 4)], [18, 42], [52, 36], [50, 12], [26, 16], [48, 40], [68, about(18, 4)], [74, 34], [86, 20], [92, 34], [118, about(14, 4)]);
  }
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const curves = points.slice(1).map((end, i) => {
    const [before, start, after] = [at(i - 1), at(i), at(i + 2)];
    const c = [start[0] + (end[0] - before[0]) / 5, start[1] + (end[1] - before[1]) / 5, end[0] - (after[0] - start[0]) / 5, end[1] - (after[1] - start[1]) / 5];
    return `C${c.map(round).join(" ")} ${round(end[0])} ${round(end[1])}`;
  });
  const wide = Math.max(...points.map(([px]) => px)) + 6;
  const color = ["#20357e", "#1b2b6b", "#222329", "#2a4aa5"][Math.floor(random() * 4)]!;
  return `<svg style="width:${round(width * about(0.88, 0.14))}em;height:${round(width * 0.36)}em;display:inline-block;transform:rotate(${round(about(-3, 4))}deg)" viewBox="0 0 ${round(wide)} 50" preserveAspectRatio="none"><path d="M${at(0).map(round).join(" ")} ${curves.join(" ")}" fill="none" stroke="${color}" stroke-width="${round(about(1.25, 0.3))}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/** A line drawn by hand across the box that it is in. */
export function stroke(seed: number, { color = "#1d2f86", width = 2.2, times = 1 } = {}): string {
  const random = randomFrom(seed);
  const lines = Array.from({ length: times }, () => {
    const y = () => round(10 + (random() - 0.5) * 7);
    return `M${round(1 + random() * 4)} ${y()} C30 ${y()} 62 ${y()} ${round(95 + random() * 5)} ${y()}`;
  });
  return `<svg class="over" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="${lines.join(" ")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Table rows. A cell may bring its own attributes: ["text", "style=…"]. */
export type Cell = string | readonly [text: string, attributes: string];
export const rows = (cells: readonly (readonly Cell[])[], tag: "td" | "th" = "td"): string =>
  cells.map((row) => `<tr>${row.map((cell) => (typeof cell === "string" ? `<${tag}>${cell}</${tag}>` : `<${tag} ${cell[1]}>${cell[0]}</${tag}>`)).join("")}</tr>`).join("");

/** The lines of writing paper, all in centimetres. */
export function ruled(first: number, step: number, last: number, color = "#94b2c6"): string {
  const lines = Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, i) => `M0 ${round(first + i * step)} H21`);
  return `<svg viewBox="0 0 21 29.7" class="over"><path d="${lines.join(" ")}" stroke="${color}" stroke-width=".07"/><path d="M2.5 0 V29.7" stroke="#cf8f8a" stroke-width=".07"/></svg>`;
}

/** Where the sheet was folded, from top to bottom between 0 and 1. */
export const folds = (...at: readonly number[]): string =>
  at.map((y) => `<i class="fold" style="top:${y * 100}%"></i>`).join("");

/** An ink stamp with two or three short lines. */
export const stamp = (lines: readonly string[], style: string, color = "#4b3a9a"): string =>
  `<div class="stamp" style="color:${color};border-color:${color};${style}">${lines.map((line, i) => `<div style="${i === 0 ? "font-weight:700" : "font-size:.85em"}">${line}</div>`).join("")}</div>`;

export const STYLE = /* css */ `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { width: 1024px; height: 1024px; position: relative; overflow: hidden; background: #777; font-family: Sarabun; line-height: 1.38; color: #111; }
.item { position: absolute; overflow: hidden; background: #fff; }
.item > .full, .full { position: absolute; inset: 0; }
.sheet { background: #f6f5f1; }
.sheet::after { content: ""; position: absolute; inset: 0; background: var(--paper) var(--shift) / 34em 34em; mix-blend-mode: multiply; filter: brightness(1.11) contrast(1.3); }
.fold { position: absolute; left: 0; right: 0; height: .5em; margin-top: -.25em; background: linear-gradient(rgba(0,0,0,0), rgba(0,0,0,.13) 46%, rgba(255,255,255,.75) 54%, rgba(255,255,255,0)); }
.toner { filter: url(#toner); }
.faint { filter: url(#faint); }
.soak { position: absolute; border: .1em solid rgba(138,98,40,.5); background: rgba(170,128,58,.13); border-radius: 48% 52% 60% 40%; filter: url(#stain); mix-blend-mode: multiply; }
.c { text-align: center; } .r { text-align: right; } .b { font-weight: 700; }
p { text-align: justify; }
table { border-collapse: collapse; width: 100%; }
td, th { border: .035em solid #1a1a1a; padding: .06em .25em; text-align: center; font-weight: 400; position: relative; white-space: nowrap; }
th { font-weight: 700; background: #dcdcda; }
.pen { font-family: Mali; color: #1d3a96; position: absolute; line-height: 1.3; filter: url(#pen); white-space: nowrap; }
.stamp { position: absolute; border: .09em solid; border-radius: .25em; padding: .12em .45em; text-align: center; line-height: 1.3; opacity: .78; filter: url(#stamp); mix-blend-mode: multiply; white-space: nowrap; }
.over { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
svg { overflow: visible; }
`;

/** Filters that take the perfection out of what a computer draws. */
export const FILTERS = `<svg width="0" height="0" style="position:absolute">
<filter id="toner" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".03 .045" numOctaves="4" seed="8"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.8 0 0 0 1.78"/><feComposite in="SourceGraphic" operator="in"/></filter>
<filter id="faint" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="4" seed="21"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2 0 0 0 1.72"/><feComposite in="SourceGraphic" operator="in"/></filter>
<filter id="stamp" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".16" numOctaves="3" seed="4" result="n"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4 0 0 0 3.15" result="m"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/><feComposite in2="m" operator="in"/></filter>
<filter id="pen" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="6" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.7" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="chalk" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="12" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.6 0 0 0 2.15" result="g"/><feComposite in="d" in2="g" operator="in"/></filter>
<filter id="stain" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="31" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="26" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation=".7"/></filter>
<filter id="brush" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="14" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/><feMorphology in="d" operator="dilate" radius=".55" result="f"/><feTurbulence type="fractalNoise" baseFrequency=".02 .03" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 0 0 0 3.9" result="m"/><feComposite in="f" in2="m" operator="in" result="wet"/><feTurbulence type="fractalNoise" baseFrequency=".4" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4 0 0 0 2.75" result="g"/><feComposite in="d" in2="g" operator="in" result="dry"/><feMerge><feMergeNode in="dry"/><feMergeNode in="wet"/></feMerge></filter>
<filter id="photo" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="3.2"/></filter>
</svg>`;
