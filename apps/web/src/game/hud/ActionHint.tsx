import { type Ref, useImperativeHandle, useRef } from "react";

export interface ActionHandle {
  /** Says what a key does here, and perhaps what another one does. Without a key it is only a remark. */
  show(key: string, does: string, otherKey?: string, otherDoes?: string): void;
  hide(): void;
}

/** What E does right now, apart from boxes. It is written without React, because it is asked for in every frame. */
export function ActionHint({ ref }: { ref: Ref<ActionHandle> }) {
  const root = useRef<HTMLParagraphElement>(null);
  useImperativeHandle(ref, () => ({
    show(...words) {
      [...root.current!.children].forEach((part, i) => {
        const text = words[i] ?? "";
        if (part.textContent !== text) part.textContent = text;
      });
      root.current!.dataset["shown"] = "";
    },
    hide() {
      delete root.current!.dataset["shown"];
    },
  }), []);
  return (
    <p ref={root} className="action-hint">
      <kbd />
      <span />
      <kbd />
      <span />
    </p>
  );
}
