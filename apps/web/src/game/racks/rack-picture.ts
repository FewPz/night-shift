import type { RackNeed } from "@night-shift/shared";
import { RACK } from "../building/furniture/rack";

// What can be read on a server rack: its screen, the line of light over it, and the signs over its two sockets. They share one
// picture, which is painted again whenever something changes.

/** What a rack shows. */
export interface RackShown {
  needs: RackNeed;
  /** How far the repair is, in percent. */
  done: number;
  /** Somebody works on it. */
  held: boolean;
  /** A command was missed a moment ago, or the ghost was there. */
  sparks: boolean;
  /** The share of the repair that it cost. */
  lost: number;
}

export const PICTURE = { width: 512, height: 384 } as const;
/** Where everything is on the picture, in pixels: left, top, width and height. */
export const AREAS = { screen: [0, 0, 512, 320], bar: [0, 326, 512, 22], usb: [0, 350, 120, 34], lan: [130, 350, 120, 34] } as const;

const [AMBER, GREEN, ICE, FAINT] = ["#ff9a1f", "#2af07c", "#d5e9ff", "#34342c"];
const PIECES = 10;
/** What scrolls over the screen during a repair. Nobody has to read it. */
const LINES = ["fsck /dev/sda1", "mount -a", "raid: rebuild md0", "eth0: link up", "dhcpd: started", "slapd: reindex", "nfsd: export /home", "named: zone ok", "cron: resume", "httpd: worker 12"];

type Brush = CanvasRenderingContext2D;

/** Nothing on the page may have needed these letters yet. */
export const loadLetters = () => Promise.all(["400", "700"].map((weight) => document.fonts.load(`${weight} 20px Sarabun`, "ก")));

export function paintRack(brush: Brush, shown: RackShown): void {
  const { needs, done, sparks } = shown;
  brush.shadowBlur = 0;
  brush.fillStyle = "#000";
  brush.fillRect(0, 0, PICTURE.width, PICTURE.height);
  const color = sparks ? ICE : needs === "nothing" || (needs === "repair" && shown.held) ? GREEN : AMBER;
  paintScreen(brush, shown, color);

  const [x, y, w, h] = AREAS.bar;
  const lit = needs === "nothing" ? PIECES : needs === "repair" ? Math.floor((done / 100) * PIECES) : 0;
  for (let i = 0; i < PIECES; i++) {
    brush.fillStyle = sparks ? FAINT : i < lit ? GREEN : AMBER;
    brush.fillRect(x + (i * w) / PIECES + 3, y, w / PIECES - 6, h);
  }
  const isIn = { usb: needs !== "usb", lan: needs === "repair" || needs === "nothing" };
  for (const part of ["usb", "lan"] as const) {
    const [left, top, wide, high] = AREAS[part];
    write(brush, part.toUpperCase(), left + wide / 2, top + high / 2 + 1, 30, isIn[part] ? GREEN : needs === part ? AMBER : FAINT, "center");
  }
}

function paintScreen(brush: Brush, { needs, done, held, sparks, lost }: RackShown, color: string): void {
  const [left, top, wide, high] = AREAS.screen;
  brush.fillStyle = "#030605";
  brush.fillRect(left, top, wide, high);
  brush.shadowColor = color;
  brush.shadowBlur = 12;
  if (sparks) {
    warning(brush, 128, 168, color);
    write(brush, "ขัดข้อง", 226, 146, 66, color);
    write(brush, `−${100 * lost}%`, 226, 222, 58, color);
  } else if (needs === "usb" || needs === "lan") {
    // It points to the socket, which is right above the screen.
    const at = (RACK.sockets[needs][0] / RACK.screen.size[0] + 0.5) * wide;
    shape(brush, color, [[at, 14], [at + 26, 48], [at - 26, 48]]);
    (needs === "usb" ? drive : plug)(brush, 128, 186, color);
    write(brush, "เสียบ", 226, 146, 66, color);
    write(brush, needs === "usb" ? "USB" : "สาย LAN", 226, 222, 66, color);
  } else if (needs === "repair") {
    write(brush, `${done}%`, wide / 2, 118, 128, color, "center");
    write(brush, held ? "กำลังซ่อม" : "รอซ่อมต่อ", wide / 2, 218, 52, color, "center");
    brush.shadowBlur = 0;
    for (let i = 0; i < 2; i++) write(brush, `> ${LINES[(Math.floor(done / 3) + i) % LINES.length]}`, 26, 268 + i * 26, 21, held ? "#2a9a58" : "#8a5a18", "left", "400");
  } else {
    tick(brush, 128, 162, color);
    write(brush, "ออนไลน์", 226, 166, 66, color);
  }
  brush.shadowBlur = 0;
}

/** `y` is the middle of the line. */
function write(brush: Brush, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left", weight = "700"): void {
  brush.font = `${weight} ${size}px Sarabun, "Leelawadee UI", sans-serif`;
  brush.textAlign = align;
  brush.textBaseline = "middle";
  brush.fillStyle = color;
  brush.fillText(text, x, y);
}

function shape(brush: Brush, color: string, points: readonly (readonly [number, number])[]): void {
  brush.beginPath();
  for (const [x, y] of points) brush.lineTo(x, y);
  brush.fillStyle = color;
  brush.fill();
}

function line(brush: Brush, color: string, width: number, draw: () => void): void {
  brush.beginPath();
  draw();
  brush.strokeStyle = color;
  brush.lineWidth = width;
  brush.lineCap = brush.lineJoin = "round";
  brush.stroke();
}

/** A USB drive with its plug up, around a point. */
function drive(brush: Brush, x: number, y: number, color: string): void {
  brush.fillStyle = color;
  brush.beginPath();
  brush.roundRect(x - 38, y - 30, 76, 112, 14);
  brush.fill();
  line(brush, color, 9, () => brush.rect(x - 25, y - 80, 50, 48));
  for (const side of [-1, 1]) brush.fillRect(x + side * 11 - 5, y - 66, 10, 14);
}

/** The end of a network cable with its contacts up. */
function plug(brush: Brush, x: number, y: number, color: string): void {
  brush.fillStyle = color;
  brush.beginPath();
  brush.roundRect(x - 48, y - 62, 96, 92, 8);
  brush.roundRect(x - 24, y + 24, 48, 30, 6);
  brush.fill();
  line(brush, color, 17, () => {
    brush.moveTo(x, y + 54);
    brush.bezierCurveTo(x, y + 92, x - 40, y + 76, x - 62, y + 100);
  });
  brush.shadowBlur = 0;
  brush.fillStyle = "#030605";
  for (let i = 0; i < 6; i++) brush.fillRect(x - 38 + i * 13.2, y - 52, 7, 30);
  brush.fillRect(x - 17, y + 2, 34, 10);
}

function tick(brush: Brush, x: number, y: number, color: string): void {
  line(brush, color, 13, () => brush.arc(x, y, 66, 0, 7));
  line(brush, color, 17, () => {
    brush.moveTo(x - 30, y + 3);
    brush.lineTo(x - 8, y + 27);
    brush.lineTo(x + 34, y - 25);
  });
}

function warning(brush: Brush, x: number, y: number, color: string): void {
  line(brush, color, 13, () => {
    brush.moveTo(x, y - 74);
    brush.lineTo(x + 78, y + 62);
    brush.lineTo(x - 78, y + 62);
    brush.closePath();
  });
  line(brush, color, 15, () => {
    brush.moveTo(x, y - 24);
    brush.lineTo(x, y + 14);
    brush.moveTo(x, y + 38);
    brush.lineTo(x, y + 39);
  });
}
