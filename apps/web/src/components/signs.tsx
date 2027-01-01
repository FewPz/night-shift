import type { ComponentProps } from "react";

/** Drawn like the pictures on the signs of the building: white, heavy, with square ends. */
const PICTURES = {
  door: (
    <>
      <path d="M8 46V5h32v41" fill="none" stroke="currentColor" strokeWidth="4" />
      <path fillRule="evenodd" d="M12 8l19 6v34L12 42zM24.5 26v6h3v-6z" />
    </>
  ),
  keypad: (
    <>
      <path
        fillRule="evenodd"
        d="M5 3h30v36H5zM10 8v6h5V8zM17.5 8v6h5V8zM25 8v6h5V8zM10 17v6h5v-6zM17.5 17v6h5v-6zM25 17v6h5v-6zM10 26v6h5v-6zM17.5 26v6h5v-6zM25 26v6h5v-6z"
      />
      <path
        d="M25 27.5a3.5 3.5 0 0 1 7 0V35h9a4 4 0 0 1 4 4v9H28l-8-9 3-3 2 1.5z"
        stroke="var(--color-sign)"
        strokeWidth="3"
        paintOrder="stroke"
      />
    </>
  ),
  leave: (
    <>
      <path d="M22 5H8v38h14" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M17 20h14v-9l14 13-14 13v-9H17z" />
    </>
  ),
  building: (
    <path fillRule="evenodd" d="M5 46V12L24 3l19 9v34H28V35h-8v11zM12 16v6h6v-6zM21 16v6h6v-6zM30 16v6h6v-6zM12 26v6h6v-6zM21 26v6h6v-6zM30 26v6h6v-6z" />
  ),
  people: (
    <>
      <circle cx="24" cy="12" r="6.5" />
      <path d="M14 44V27a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v17z" />
      <circle cx="8.5" cy="17" r="5" />
      <path d="M1 44V31a6 6 0 0 1 6-6h4v19z" />
      <circle cx="39.5" cy="17" r="5" />
      <path d="M47 44V31a6 6 0 0 0-6-6h-4v19z" />
    </>
  ),
};

type Picture = keyof typeof PICTURES;

export function SignField({ picture }: { picture: Picture }) {
  return (
    <span className="sign-field">
      <svg viewBox="0 0 48 48" aria-hidden className="sign-picture" fill="currentColor">
        {PICTURES[picture]}
      </svg>
    </span>
  );
}

/** A sign like those beside the doors: a picture on blue, and where it leads. */
export function DoorSign({
  picture,
  className = "",
  children,
  ...button
}: ComponentProps<"button"> & { picture: Picture }) {
  return (
    <button type="button" className={`lit sign ${className}`} {...button}>
      <SignField picture={picture} />
      <span className="sign-name">{children}</span>
    </button>
  );
}

interface SlideSignProps {
  picture?: Picture;
  caption: string;
  words: readonly [string, string];
  /** Which of the two words can be read. */
  shown: 0 | 1;
  /** Engraved in the cover: what sliding it does. */
  action: string;
  className?: string;
  disabled?: boolean;
  onSlide: () => void;
}

/** A sign with a cover that hides one of its two words, like "free" and "occupied" on the door of a meeting room. */
export function SlideSign({ picture, caption, words, shown, action, className = "", disabled, onSlide }: SlideSignProps) {
  return (
    <button type="button" disabled={disabled} onClick={onSlide} className={`lit sign ${className}`}>
      {picture && <SignField picture={picture} />}
      <span className="slide-caption">{caption}</span>
      <span className="slide" data-shown={shown}>
        {words.map((word, i) => (
          <span key={word} aria-hidden={i !== shown} className="slide-word">
            {word}
          </span>
        ))}
        <span className="slide-cover">{action}</span>
      </span>
    </button>
  );
}
