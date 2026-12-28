import { type Ref, useImperativeHandle, useRef } from "react";

export interface ActionHandle {
  /** Says what a key does here. Without a key it is only a remark. */
  show(key: string, does: string): void;
  hide(): void;
}

/** What E does right now, apart from boxes. It is written without React, because it is asked for in every frame. */
export function ActionHint({ ref }: { ref: Ref<ActionHandle> }) {
  const root = useRef<HTMLParagraphElement>(null);
  const [key, does] = [useRef<HTMLElement>(null), useRef<HTMLSpanElement>(null)];
  useImperativeHandle(ref, () => ({
    show(code, text) {
      if (key.current!.textContent !== code) key.current!.textContent = code;
      if (does.current!.textContent !== text) does.current!.textContent = text;
      root.current!.dataset["shown"] = "";
    },
    hide() {
      delete root.current!.dataset["shown"];
    },
  }), [key, does]);
  return (
    <p ref={root} className="action-hint">
      <kbd ref={key} />
      <span ref={does} />
    </p>
  );
}
