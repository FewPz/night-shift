import { SURVIVOR_COUNT } from "@night-shift/shared";
import { type Ref, useImperativeHandle, useRef } from "react";
import { write } from "./SearchPrompt";

/** Where a noise came from or a way out is, as the screen shows it. */
export interface AlarmState {
  kind: "box" | "rack" | "closet" | "exit" | "card" | "screen";
  /** On the screen, in pixels. */
  x: number;
  y: number;
  /** The way to it from there in degrees, clockwise from the top, if it is not on the screen. */
  way: number | undefined;
  /** The room, and how many metres away it is. */
  room: string;
  far: number;
}

/** There is one alarm for every survivor, counted from 0 on. */
export interface AlarmsHandle {
  show(number: number, alarm: AlarmState): void;
  hide(number: number): void;
  /** Tells it in words. */
  tell(news: string): void;
}

/**
 * What the ghost gets to see when the lid of a box slips out of somebody's hands, sparks fly out of a server, or a closet creaks: that
 * they did, and where. In the finale, survivors see the ways out in the same way, and
 * everybody sees the cards of those who have died like that, see `CardMarks`.
 */
export function BoxAlarms({ ref }: { ref: Ref<AlarmsHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const news = useRef<HTMLParagraphElement>(null);

  useImperativeHandle(ref, () => ({
    show(number, { kind, x, y, way, room, far }) {
      const element = root.current?.children[number] as HTMLElement | undefined;
      if (!element) return;
      write(element, "data-shown", "");
      write(element, "data-kind", kind);
      write(element, "data-aside", String(way !== undefined));
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (way !== undefined) element.querySelector<SVGElement>(".alarm-arrow")!.style.rotate = `${way.toFixed(1)}deg`;
      const text = `${room} ${far} ม.`;
      const label = element.querySelector(".alarm-place")!;
      if (label.textContent !== text) label.textContent = text;
    },
    hide(number) {
      root.current?.children[number]?.removeAttribute("data-shown");
    },
    tell(words) {
      const element = news.current;
      if (!element) return;
      element.textContent = words;
      // Begins the animation again.
      element.classList.remove("alarm-news-shown");
      void element.offsetWidth;
      element.classList.add("alarm-news-shown");
    },
  }), []);

  return (
    <>
      <div ref={root}>
        {Array.from({ length: SURVIVOR_COUNT }, (_, i) => (
          <div key={i} className="alarm">
            <svg viewBox="-50 -50 100 100" aria-hidden>
              <circle r="30" className="alarm-wave" />
              <circle r="30" className="alarm-wave" />
              <circle r="27" className="alarm-ground" />
              <path className="alarm-box" fillRule="evenodd" d="M-14 0H14V11A3 3 0 0 1 11 14H-11A3 3 0 0 1 -14 11ZM-3 3V7H3V3ZM-15.4 -3.4 11 -13.6 12.6 -9.4 -13.8 0.8Z" />
              <path className="alarm-rack" fillRule="evenodd" d="M-12 -17H12V-7H-12ZM-12 -5H12V5H-12ZM-12 7H12V17H-12ZM-8 -14V-10H-4V-14ZM-8 -2V2H-4V-2ZM-8 10V14H-4V10Z" />
              <path className="alarm-closet" fillRule="evenodd" d="M-12 -17H12V17H-12ZM-0.9 -14.4V14.4H0.9V-14.4ZM-9.2 -11.4V-9.2H-3.6V-11.4ZM-9.2 -7.2V-5H-3.6V-7.2ZM3.6 -11.4V-9.2H9.2V-11.4ZM3.6 -7.2V-5H9.2V-7.2ZM3.4 0V4.4H5.2V0Z" />
              <path className="alarm-exit" fillRule="evenodd" d="M-15 -16H5V-9H1V-12H-11V12H1V9H5V16H-15ZM4 -7 16 0 4 7V2.6H-6V-2.6H4Z" />
              <path className="alarm-card" fillRule="evenodd" d="M-17 -11H17V11H-17ZM-13 -7V7H-4V-7ZM0 -6V-3H13V-6ZM0 -1V1.4H13V-1ZM0 4V6.4H8V4ZM-8.5 -5A2.4 2.4 0 1 1 -8.5 -0.2A2.4 2.4 0 1 1 -8.5 -5ZM-12 6C-12 2.6 -5 2.6 -5 6Z" />
              <path className="alarm-screen" fillRule="evenodd" d="M-17 -13H17V9H-17ZM-14 -10V6H14V-10ZM-6 11H6V14H-6ZM0 -8 6 -1.5H2V4H-2V-1.5H-6Z" />
              <path className="alarm-arrow" d="M0 -48 9 -34H-9Z" />
            </svg>
            <p className="alarm-place" />
          </div>
        ))}
      </div>
      <p ref={news} role="status" className="alarm-news" />
    </>
  );
}
