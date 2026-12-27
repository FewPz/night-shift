import type { BoxKind } from "@night-shift/shared/map";
import { type Ref, useImperativeHandle, useRef } from "react";
import { write } from "./SearchPrompt";

export interface BarHandle {
  /** Shows how far a box is open, from 0 to 1. */
  show(kind: BoxKind, share: number): void;
  hide(): void;
}

/** How far the box is open that the player kneels at. It is moved without React, because it moves in every frame. */
export function OpeningBar({ ref }: { ref: Ref<BarHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const paint = useRef<HTMLDivElement>(null);
  const percent = useRef<HTMLElement>(null);

  useImperativeHandle(ref, () => ({
    show(kind, share) {
      const element = root.current;
      if (!element) return;
      write(element, "data-shown", "");
      write(element, "data-kind", kind);
      write(element, "data-open", String(share === 1));
      paint.current!.style.clipPath = `inset(0 ${((1 - share) * 100).toFixed(2)}% 0 0)`;
      const text = `${Math.floor(share * 100)}%`;
      if (percent.current!.textContent !== text) percent.current!.textContent = text;
    },
    hide() {
      root.current?.removeAttribute("data-shown");
    },
  }), []);

  return (
    <div ref={root} className="opening" aria-hidden>
      <p className="opening-head">
        <span className="opening-works">กำลังเปิดกล่อง</span>
        <span className="opening-done">เปิดแล้ว</span>
        <b ref={percent}>0%</b>
      </p>
      <div className="opening-track">
        <div ref={paint} className="opening-paint" />
      </div>
      <p className="opening-hint">
        <kbd>Tab</kbd> เลิกเปิด
      </p>
    </div>
  );
}
