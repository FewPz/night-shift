import type { BoxKind } from "@night-shift/shared/map";
import { type Ref, useId, useImperativeHandle, useRef } from "react";
import { PlugsIcon, TrunkIcon } from "./icons";

export interface PromptHandle {
  /** Shows the icon of a kind of box above a place on the screen, in pixels, and which share of the work is done already. */
  show(kind: BoxKind, worked: number, x: number, y: number): void;
  hide(): void;
}

/** All of it is drawn in this box, with the place that it stands on at the bottom. */
const VIEW = "-14 0 228 190";
const PAINT = "#ece6d2";
/** The ring begins at the left of the key and ends at its right. Like in any stencil, bridges hold its inside. */
const RING = "M84.9 113.8A53 53 0 1 1 115.1 113.8";
const BRIDGES = "M100 63L46 71M100 63V6M100 63L154 71";

/** An attribute that is written makes the browser spray all of it again, even if it says the same as before. */
export function write(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

/**
 * What floats above a box that can be searched, sprayed like the stencils on the walls of the
 * building. It is moved without React, because it moves in every frame.
 */
export function SearchPrompt({ ref }: { ref: Ref<PromptHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const goesOn = useRef<SVGTextElement>(null);
  const id = useId();

  useImperativeHandle(ref, () => ({
    show(kind, worked, x, y) {
      const element = root.current;
      if (!element) return;
      write(element, "data-kind", worked > 0 ? "begun" : kind);
      const text = `ค้นต่อ ${Math.round(worked * 100)}%`;
      if (goesOn.current && goesOn.current.textContent !== text) goesOn.current.textContent = text;
      write(element, "data-box", kind);
      write(element, "data-shown", "");
      // It never leaves the screen, also when the box below somebody's nose does.
      element.style.transform = `translate(clamp(0px, ${x.toFixed(1)}px - 50%, 100vw - 100%), clamp(0px, ${y.toFixed(1)}px - 100%, 99vh - 100%))`;
    },
    hide() {
      root.current?.removeAttribute("data-shown");
    },
  }), []);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={root} className="group absolute top-0 left-0 h-[max(21vh,170px)] opacity-0 transition-opacity duration-150 will-change-transform data-shown:opacity-100 motion-reduce:transition-none">
        <svg viewBox={VIEW} className="h-full overflow-visible" aria-hidden>
          <defs>
            <filter id={`${id}worn`} x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="4" result="wobble" />
              <feDisplacementMap in="SourceGraphic" in2="wobble" scale="2" xChannelSelector="R" yChannelSelector="G" result="cut" />
              <feTurbulence type="fractalNoise" baseFrequency="0.2" numOctaves="4" seed="12" />
              <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 6.4" result="paint" />
              <feComposite in="cut" in2="paint" operator="in" />
            </filter>
            <filter id={`${id}soot`} x="-20%" y="-20%" width="140%" height="140%">
              <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="4" seed="2" result="wobble" />
              <feDisplacementMap in="SourceGraphic" in2="wobble" scale="16" xChannelSelector="R" yChannelSelector="G" />
              <feGaussianBlur stdDeviation="1.6" />
            </filter>
            <filter id={`${id}roller`} x="-20%" y="-10%" width="140%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency="0.012 0.3" numOctaves="3" seed="5" result="streaks" />
              <feDisplacementMap in="SourceGraphic" in2="streaks" scale="44" xChannelSelector="R" yChannelSelector="A" />
              <feGaussianBlur stdDeviation="0.7" />
            </filter>
            <mask id={`${id}bridges`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="184">
              <rect width="200" height="184" fill="#fff" />
              <path d={BRIDGES} stroke="#000" strokeWidth="4.5" />
            </mask>
          </defs>
          <g fill="#060807" opacity="0.8">
            <path d="M39 64A61 61 0 1 1 122 121V138H78V121A61 61 0 0 1 39 64Z" filter={`url(#${id}soot)`} />
            <g filter={`url(#${id}roller)`}>
              <path className="hidden group-data-[kind=general]:block" d="M38 147H162V181H38Z" />
              <path className="hidden group-data-[kind=begun]:block" d="M24 147H176V181H24Z" />
              <path className="hidden group-data-[kind=equipment]:block" d="M-6 147H206V181H-6Z" />
            </g>
          </g>
          <g fill={PAINT} filter={`url(#${id}worn)`}>
            <path d={RING} fill="none" stroke={PAINT} strokeWidth="2.2" opacity="0.6" mask={`url(#${id}bridges)`} />
            <g className="hidden group-data-[box=general]:block">
              <TrunkIcon />
            </g>
            <g className="hidden group-data-[box=equipment]:block">
              <PlugsIcon />
            </g>
            <path fillRule="evenodd" d="M90 101H110A5 5 0 0 1 115 106V125.5H85V106A5 5 0 0 1 90 101ZM94 106.5V121.5H106.5V118.2H97.8V115.6H105V112.5H97.8V109.8H106.2V106.5ZM85 127.6H115V128.6A5 5 0 0 1 110 133.6H90A5 5 0 0 1 85 128.6Z" />
          </g>
          <g fill={PAINT} filter={`url(#${id}worn)`} textAnchor="middle" fontSize="27" className="font-bold">
            <text x="100" y="173" className="hidden group-data-[kind=general]:block">ค้นกล่อง</text>
            <text x="100" y="173" className="hidden group-data-[kind=equipment]:block">ค้นกล่องอุปกรณ์</text>
            <text ref={goesOn} x="100" y="173" className="hidden group-data-[kind=begun]:block" />
          </g>
        </svg>
      </div>
    </div>
  );
}
