import { type Ref, useImperativeHandle, useRef } from "react";
import { write } from "./SearchPrompt";

export interface BarHandle {
  /** Says what the player does, and how far they are, from 0 to 1. `done` is what it says at the end. */
  show(does: string, share: number, done?: string): void;
  hide(): void;
}

/** The keys that end whatever it is, as they lie on the keyboard. */
export const WalkKeys = () => <span className="walk-keys">{["W", "A", "S", "D"].map((key) => <kbd key={key}>{key}</kbd>)}</span>;

/** How far the player is with what they stand still for. It is moved without React, because it moves in every frame. */
export function OpeningBar({ ref }: { ref: Ref<BarHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const paint = useRef<HTMLDivElement>(null);
  const [text, percent] = [useRef<HTMLSpanElement>(null), useRef<HTMLElement>(null)];

  useImperativeHandle(ref, () => ({
    show(does, share, done = does) {
      const element = root.current;
      if (!element) return;
      write(element, "data-shown", "");
      write(element, "data-open", String(share === 1));
      paint.current!.style.clipPath = `inset(0 ${((1 - share) * 100).toFixed(2)}% 0 0)`;
      for (const [part, words] of [[text, share === 1 ? done : does], [percent, `${Math.round(share * 100)}%`]] as const) {
        if (part.current!.textContent !== words) part.current!.textContent = words;
      }
    },
    hide() {
      root.current?.removeAttribute("data-shown");
    },
  }), [text, percent]);

  return (
    <div ref={root} className="opening" aria-hidden>
      <p className="opening-head">
        <span ref={text} />
        <b ref={percent}>0%</b>
      </p>
      <div className="opening-track">
        <div ref={paint} className="opening-paint" />
      </div>
      <p className="opening-hint">
        <WalkKeys /> ยกเลิก
      </p>
    </div>
  );
}
