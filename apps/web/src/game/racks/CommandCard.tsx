import { type Ref, useImperativeHandle, useRef } from "react";
import { write } from "../boxes/SearchPrompt";
import type { CommandShown } from "../match/own-repair";

/** The longest command has as many keys. */
const MOST = 8;
const END_TEXT = { "": "กดให้ทันก่อนหมดเวลา", typed: "ผ่าน", fast: "เร็วมาก +5%", missed: "พลาด −10% ผีได้ยินแล้ว" } as const;

export interface CardHandle {
  show(command: CommandShown): void;
  hide(): void;
}

/** A command that has to be typed, with every key on a scrap of paper of its own. It is written without React, because its time runs in every frame. */
export function CommandCard({ ref }: { ref: Ref<CardHandle> }) {
  const [root, keys, time] = [useRef<HTMLDivElement>(null), useRef<HTMLParagraphElement>(null), useRef<HTMLSpanElement>(null)];
  const text = useRef<HTMLParagraphElement>(null);

  useImperativeHandle(ref, () => ({
    show({ text: command, covered, typed, left, end }) {
      if (!root.current || !keys.current) return;
      write(root.current, "data-shown", "");
      write(root.current, "data-end", end);
      for (const [i, key] of [...keys.current.children].entries()) {
        const isCovered = covered.includes(i);
        const letter = isCovered ? "?" : (command[i] ?? "").toUpperCase();
        if (key.textContent !== letter) key.textContent = letter;
        write(key as HTMLElement, "data-state", i < typed ? "typed" : i === typed && end === "missed" ? "missed" : isCovered ? "covered" : i === typed ? "next" : "");
      }
      time.current!.style.scale = `${left.toFixed(3)} 1`;
      if (text.current!.textContent !== END_TEXT[end]) text.current!.textContent = END_TEXT[end];
    },
    hide() {
      root.current?.removeAttribute("data-shown");
    },
  }), [root, keys, time]);

  return (
    <div ref={root} className="command" aria-hidden>
      <p ref={keys} className="command-keys">
        {Array.from({ length: MOST }, (_, i) => (
          <kbd key={i} />
        ))}
      </p>
      <span className="command-time">
        <span ref={time} />
      </span>
      <p ref={text} className="command-end" />
    </div>
  );
}
