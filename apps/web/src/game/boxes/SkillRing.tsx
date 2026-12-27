import { MARK_HALF, RINGS_MS, SEARCH_KEYS, type SearchKey } from "@night-shift/shared";
import { type Ref, useId, useImperativeHandle, useRef } from "react";
import { write } from "./SearchPrompt";

/** What the ring shows. */
export interface RingState {
  /** Which check of the box it is, from 0 on. */
  index: number;
  /** How far the light has gone around the ring, from 0 to 1. */
  turn: number;
  /** The middle of both marks, as shares of the ring, and how many of them were hit. */
  marks: readonly [number, number];
  hits: number;
  missed: boolean;
}

export interface RingHandle {
  show(state: RingState): void;
  hide(): void;
}

const RADIUS = 84;
const PAINT = "#ece6d2";
const point = (turn: number, radius: number) =>
  `${(Math.sin(turn * 2 * Math.PI) * radius).toFixed(2)} ${(-Math.cos(turn * 2 * Math.PI) * radius).toFixed(2)}`;
/** A mark, in the middle at the top of the ring. It is turned to its place. */
const MARK = `M${point(-MARK_HALF, RADIUS)}A${RADIUS} ${RADIUS} 0 0 1 ${point(MARK_HALF, RADIUS)}`;

/** The check when a lid jams: a light runs around a ring, and E and Q have to be pressed when it is on their marks. */
export function SkillRing({ ref }: { ref: Ref<RingHandle> }) {
  const root = useRef<HTMLDivElement>(null);
  const light = useRef<SVGGElement>(null);
  const id = useId();

  useImperativeHandle(ref, () => ({
    show({ index, turn, marks, hits, missed }) {
      const element = root.current;
      if (!element) return;
      write(element, "data-shown", "");
      write(element, "data-index", String(index));
      write(element, "data-hits", String(hits));
      write(element, "data-missed", String(missed));
      write(light.current!, "transform", `rotate(${(turn * 360).toFixed(2)})`);
      SEARCH_KEYS.forEach((key, i) => {
        const degrees = marks[i]! * 360;
        const mark = element.querySelector(`[data-mark="${key}"]`)!;
        write(mark, "transform", `rotate(${degrees.toFixed(1)})`);
        // The letter stays upright.
        write(mark.querySelector("g")!, "transform", `translate(0 ${-RADIUS - 25}) rotate(${(-degrees).toFixed(1)})`);
      });
    },
    hide() {
      root.current?.removeAttribute("data-shown");
    },
  }), []);

  return (
    <div ref={root} className="skill-ring" aria-hidden>
      <svg viewBox="-130 -130 260 290">
        <defs>
          <filter id={`${id}worn`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="9" result="wobble" />
            <feDisplacementMap in="SourceGraphic" in2="wobble" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="cut" />
            <feTurbulence type="fractalNoise" baseFrequency="0.2" numOctaves="4" seed="3" />
            <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 6.4" result="paint" />
            <feComposite in="cut" in2="paint" operator="in" />
          </filter>
          <radialGradient id={`${id}soot`}>
            <stop offset="0.55" stopColor="#060807" stopOpacity="0.66" />
            <stop offset="1" stopColor="#060807" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle r="128" fill={`url(#${id}soot)`} />
        <circle r={RADIUS} fill="none" stroke={PAINT} strokeWidth="2.4" opacity="0.6" filter={`url(#${id}worn)`} />
        {SEARCH_KEYS.map((key) => (
          <g key={key} data-mark={key} className="ring-mark">
            <path d={MARK} fill="none" stroke="currentColor" strokeWidth="15" />
            <g>
              <Key letter={key} size={15} />
            </g>
          </g>
        ))}
        <g ref={light}>
          <path d={`M0 ${-RADIUS + 15}V${-RADIUS - 13}`} className="ring-light" />
        </g>
        {SEARCH_KEYS.map((key) => (
          <g key={key} data-next={key} className="ring-key">
            <Key letter={key} size={31} />
          </g>
        ))}
        <g className="ring-checks">
          {RINGS_MS.equipment.map((_, i) => (
            <rect key={i} data-index={i} x={i * 17 - 23} y="47" width="12" height="5" />
          ))}
        </g>
      </svg>
      <p className="ring-help">กดตอนแสงวิ่งผ่านช่อง</p>
      <p className="ring-missed">พลาด! เสียงดังไปถึงผีแล้ว</p>
    </div>
  );
}

/** The cap of a key, with the letter cut out. */
function Key({ letter, size }: { letter: SearchKey; size: number }) {
  return (
    <>
      <rect x={-size} y={-size} width={size * 2} height={size * 2} rx={size * 0.24} fill="currentColor" />
      <text y={size * 0.5} textAnchor="middle" fontSize={size * 1.45} className="font-bold" fill="#0b0d0c">
        {letter}
      </text>
    </>
  );
}
