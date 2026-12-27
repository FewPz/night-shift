import { join } from "node:path";
import { CACHE } from "../sources";

/** Pages with signs. The game has a layer for each of them. */
export const PAGES = 4;
/** Drawn larger and then made smaller, which keeps thin letters even. */
export const OVERSIZE = 2;
/** Empty pixels around every drawing, so that small copies of a page do not mix neighbours. */
export const BLEED = 4;
export const FOLDER = join(CACHE, "signs");
export const LAYOUT = join(FOLDER, "layout.json");
export const pageFile = (page: number): string => join(FOLDER, `page${page + 1}.png`);

/** What the slopes of a drawing come from. Everything else is as flat as a board. */
export type Relief = "paper" | "cloth";

/** Where a drawing is on its page, in pixels. */
export interface Drawn {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rough: number;
  relief?: Relief;
}
