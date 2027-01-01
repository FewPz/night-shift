import { SURVIVOR_COUNT } from "@night-shift/shared";
import { type Ref, useImperativeHandle, useRef } from "react";
import "../../styles/pins.css";
import type { PinIcon } from "../../lib/pin-text";
import { write } from "../boxes/SearchPrompt";
import type { Side } from "../scene/pin-side";

/** What is written beside a pin. It stays the same from one picture to the next, unlike its place. */
export interface PinFace {
  icon: PinIcon;
  says: string;
  tells: string;
  /** Another mark is at the same place, see `CardMarks` and `WaysOut`, so this one is over it. */
  over: boolean;
}

/** Everybody can set one pin. They are counted from 0 on. */
export interface PinsHandle {
  /** At a place in pixels from the upper left, and so many metres away. */
  show(number: number, face: PinFace, at: { x: number; y: number }, side: Side, far: number): void;
  hide(number: number): void;
}

const tell = (element: Element, text: string) => {
  if (element.textContent !== text) element.textContent = text;
};

/** What survivors have pinned for each other: what it is, how far away, and who shows it. At the edge of the screen only the circle and the distance are left. It is moved without React, because it moves in every frame. */
export function PinMarks({ ref }: { ref: Ref<PinsHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    show(number, { icon, says, tells, over }, { x, y }, side, far) {
      const element = root.current?.children[number] as HTMLElement | undefined;
      if (!element) return;
      write(element, "data-icon", icon);
      write(element, "data-over", String(over));
      write(element, "data-side", side);
      write(element, "data-shown", "");
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const [name, distance, last] = element.lastElementChild!.children as unknown as [Element, Element, Element];
      tell(name, says);
      tell(distance, `${far} ม.`);
      tell(last, tells);
    },
    hide(number) {
      root.current?.children[number]?.removeAttribute("data-shown");
    },
  }), []);
  return (
    <div ref={root} className="pins">
      {Array.from({ length: SURVIVOR_COUNT }, (_, i) => (
        <div key={i} className="pin">
          <span className="pin-circle"><i /></span>
          <p>
            <b />
            <span />
            <small />
          </p>
        </div>
      ))}
    </div>
  );
}
