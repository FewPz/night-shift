import { useEffect, useRef, useState } from "react";
import { Backdrop } from "../game/menu/Backdrop";
import { fieldsOf, secondsUntil } from "../lib/opening";
import type { Opening } from "../routes/soon";
import teaser from "../soon/teaser.mp4";
import { SlideSign } from "./signs";
import "../styles/soon.css";

/** How long the page gets dark before the game opens. Not everybody comes at the same moment, which the server would feel. */
const FADE_MS = 2600;
const SPREAD_MS = 2000;

/** Counts down with the clock of the server, also after the computer has slept. */
function useSecondsLeft({ time, now }: Opening): number {
  const [left, setLeft] = useState(() => secondsUntil(time, now));
  useEffect(() => {
    const ahead = Date.now() - now;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const rest = time - (Date.now() - ahead);
      setLeft(secondsUntil(time, time - rest));
      // A little after the next whole second, because timers may be early.
      if (rest > 0) timer = setTimeout(tick, (rest % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  }, [time, now]);
  return left;
}

/** One number on two plates. The upper one falls over the lower one when it changes. */
function Flap({ digit }: { digit: string }) {
  const [shown, setShown] = useState<{ digit: string; before?: string }>({ digit });
  if (shown.digit !== digit) setShown({ digit, before: shown.digit });
  const { before } = shown;
  return (
    <span className="flap">
      <span className="flap-half flap-top"><b>{digit}</b></span>
      <span className="flap-half flap-bottom"><b>{before ?? digit}</b></span>
      {before !== undefined && (
        // A new key lets the plates fall again.
        <span key={digit}>
          <span className="flap-half flap-top flap-falls"><b>{before}</b></span>
          <span className="flap-half flap-bottom flap-lands"><b>{digit}</b></span>
        </span>
      )}
    </span>
  );
}

/** The teaser, over and over. Until it runs, and wherever it may not, the still picture of the launch page is there. */
function Film({ muted }: { muted: boolean }) {
  const film = useRef<HTMLVideoElement>(null);
  const [runs, setRuns] = useState(false);

  useEffect(() => {
    const video = film.current!;
    // Browsers only start a film by themselves while it is silent, and React does not write `muted` into the HTML.
    video.muted = true;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Telephones that save energy refuse. The switch for the sound starts it there.
    video.play().catch(() => {});
  }, []);
  useEffect(() => {
    const video = film.current!;
    video.muted = muted;
    if (!muted) video.play().catch(() => {});
  }, [muted]);

  return (
    <div aria-hidden className="night">
      <Backdrop role="survivor" />
      <video ref={film} src={teaser} loop playsInline preload="auto" className="soon-film" data-runs={runs || undefined} onPlaying={() => setRuns(true)} />
    </div>
  );
}

/** What is at the address before the game is open: the teaser, with a countdown where the way in will be. */
export function ComingSoon({ opening }: { opening: Opening }) {
  const left = useSecondsLeft(opening);
  const [muted, setMuted] = useState(true);
  const isOver = left === 0;

  useEffect(() => {
    if (!isOver) return;
    // A whole new page, which only the server gives out.
    const timer = setTimeout(() => location.replace("/"), FADE_MS + Math.random() * SPREAD_MS);
    return () => clearTimeout(timer);
  }, [isOver]);

  const { weekday, day, year, clock } = opening;
  return (
    <>
      <Film muted={muted} />
      <main className="menu soon-page">
        <h1 className="title">
          <span className="sr-only">เวรดึก</span>
        </h1>

        <div className="soon-sound frame">
          <SlideSign caption="เสียง" words={["ปิด", "เปิด"]} shown={muted ? 0 : 1} action="สลับ" onSlide={() => setMuted(!muted)} />
        </div>

        <section className="soon frame">
          <div className="lit sign soon-head">
            <span className="soon-word">Coming Soon</span>
            <span className="soon-when">
              {isOver ? "ถึงเวลาเข้าเวรแล้ว" : (
                <>
                  <span className="phrase">{`${weekday}ที่ ${day} ${year}`}</span>{" "}
                  <span className="phrase">{`เวลา ${clock} น.`}</span>
                </>
              )}
            </span>
          </div>
          <div role="timer" aria-label="เวลาที่เหลือก่อนเปิดเกม" className="soon-fields">
            {fieldsOf(left).map(({ name, digits }) => (
              <div key={name} className="lit sign soon-field">
                <span className="sr-only">{`${digits} ${name}`}</span>
                <span aria-hidden className="soon-digits">
                  {[...digits].map((digit, i) => <Flap key={i} digit={digit} />)}
                </span>
                <span aria-hidden className="soon-name">{name}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
      <div aria-hidden className="soon-dark" data-dark={isOver || undefined} style={{ transitionDuration: `${FADE_MS}ms` }} />
    </>
  );
}
