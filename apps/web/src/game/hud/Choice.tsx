import { type Ref, useImperativeHandle, useRef } from "react";
import { WalkKeys } from "../boxes/OpeningBar";

export interface ChoiceHandle {
  /** How much time is left to decide, from 1 to 0. */
  show(left: number): void;
  hide(): void;
}

/** What the ghost can do with somebody whom it holds. It is moved without React, because it moves in every frame. */
export function Choice({ ref }: { ref: Ref<ChoiceHandle> }) {
  const [root, paint] = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  useImperativeHandle(ref, () => ({
    show(left) {
      root.current!.dataset["shown"] = "";
      paint.current!.style.scale = `${Math.max(0, Math.min(1, left)).toFixed(4)} 1`;
    },
    hide() {
      delete root.current?.dataset["shown"];
    },
  }), [root, paint]);
  return (
    <div ref={root} className="choice">
      <div className="choice-left">
        <div ref={paint} />
      </div>
      <p>
        <kbd>E</kbd> สังหาร
      </p>
      <p>
        <WalkKeys /> ยกเลิก
      </p>
    </div>
  );
}
