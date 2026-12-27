// What every page needs that is drawn in a browser without a window.
import { sourcePath } from "../sources";

/** Without the last setting, letters below six pixels are not made any smaller. */
export const ARGS = ["--disable-lcd-text", "--force-color-profile=srgb", "--blink-settings=minimumLogicalFontSize=1"];

/** One of the downloaded files, to put into a page. */
export const embedded = async (file: string, type: string): Promise<string> =>
  `data:${type};base64,${Buffer.from(await Bun.file(sourcePath(file)).arrayBuffer()).toString("base64")}`;

/** Sarabun for what is printed, and Mali for what somebody wrote by hand. */
export async function fontFaces(): Promise<string> {
  const font = async (family: string, weight: number, file: string) =>
    `@font-face{font-family:${family};font-weight:${weight};src:url(${await embedded(`fonts/${file}.ttf`, "font/ttf")})}`;
  return (await Promise.all([font("Sarabun", 400, "Sarabun-Regular"), font("Sarabun", 700, "Sarabun-Bold"), font("Mali", 400, "Mali-Regular")])).join("\n");
}

/** Runs in the browser. Letters of a font are all the same, but those of a hand never are. */
export function loosenHands(): void {
  let state = 7;
  const about = (amount: number) => {
    state = (state * 16807) % 2147483647;
    return (state / 2147483647 - 0.5) * amount;
  };
  const letters = new Intl.Segmenter("th", { granularity: "grapheme" });
  for (const hand of document.querySelectorAll(".pen")) {
    const texts: Text[] = [];
    for (const walker = document.createTreeWalker(hand, NodeFilter.SHOW_TEXT); walker.nextNode(); ) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      const parts = Array.from(letters.segment(text.data), ({ segment }) => {
        if (!segment.trim()) return segment;
        const letter = document.createElement("span");
        letter.textContent = segment;
        letter.style.cssText = `display:inline-block;transform:translateY(${about(0.09)}em) rotate(${about(9)}deg) scale(${1 + about(0.14)})`;
        return letter;
      });
      text.replaceWith(...parts);
    }
  }
}
