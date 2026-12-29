import { type Ref, useImperativeHandle, useRef } from "react";

export interface LabelHandle {
  /** Says what lies there and what it is good for, over a place in pixels from the upper left. */
  show(name: string, tells: string, x: number, y: number): void;
  hide(): void;
}

/** What E would take. It is written without React, because it moves with the camera in every frame. */
export function ThingLabel({ ref }: { ref: Ref<LabelHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const [name, tells] = [useRef<HTMLElement>(null), useRef<HTMLSpanElement>(null)];
  useImperativeHandle(ref, () => ({
    show(what, does, x, y) {
      if (name.current!.textContent !== what) name.current!.textContent = what;
      if (tells.current!.textContent !== does) tells.current!.textContent = does;
      root.current!.style.translate = `calc(${x.toFixed(1)}px - 50%) calc(min(${y.toFixed(1)}px, 76vh) - 100%)`;
      root.current!.dataset["shown"] = "";
    },
    hide() {
      delete root.current?.dataset["shown"];
    },
  }), [name, tells]);
  return (
    <div ref={root} className="thing-label">
      <b ref={name} />
      <span ref={tells} />
    </div>
  );
}
