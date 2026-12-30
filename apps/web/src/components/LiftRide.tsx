import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { filesLoaded, onFileLoaded } from "../lib/files-loaded";
import "../styles/ride.css";
import { Phrases } from "./Phrases";
import { type RideStep, shuffled, stopOf, STOREYS, TIPS, wayOf } from "./ride";

/** Milliseconds that the doors need, see `ride.css`. Nobody waits for them. */
const OPENS_MS = 900;
/** The doors move once no picture took longer than `ms` for as long as it `lasts`, and after `most` milliseconds at the latest. */
const SMOOTH = { ms: 50, lasts: 180, most: 1500 };
/** Milliseconds for which a tip can be read, and in which it comes and goes. */
const [TIP_MS, FADES_MS] = [5000, 350];

/**
 * What somebody sees while a room is loaded: the inside of a lift on its way up. The doors open to the room. Nothing in it needs
 * the page to do anything while it moves, because the page is busy then.
 */
export function LiftRide({ step }: { step: RideStep }) {
  const files = useSyncExternalStore(onFileLoaded, filesLoaded);
  const [before] = useState(filesLoaded);
  const most = useRef(0);
  most.current = Math.max(most.current, wayOf(step, files, before));
  const [doors, setDoors] = useState<"shut" | "open" | "gone">("shut");
  const { storey, text } = stopOf(step);
  const isThere = step === "there";
  useEffect(() => {
    if (!isThere) return;
    // The browser draws the lobby for the first time now, and everything stops for that. Nobody would see the doors move.
    let timer: ReturnType<typeof setTimeout>;
    const from = performance.now();
    let [last, since] = [from, from];
    const look = (now: number) => {
      if (now - last > SMOOTH.ms) since = now;
      last = now;
      if (now - since < SMOOTH.lasts && now - from < SMOOTH.most) {
        frame = requestAnimationFrame(look);
        return;
      }
      setDoors("open");
      timer = setTimeout(() => setDoors("gone"), OPENS_MS);
    };
    let frame = requestAnimationFrame(look);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [isThere]);
  if (doors === "gone") return null;
  return (
    <section className="ride" data-there={isThere || undefined} data-open={doors === "open" || undefined} aria-label="กำลังเข้าห้อง">
      <div aria-hidden className="ride-doors">
        <div className="ride-door"><span className="ride-window" /></div>
        <div className="ride-door"><span className="ride-window" /></div>
      </div>
      <div aria-hidden className="ride-cabin">
        <span className="ride-side" />
        <span className="ride-side">
          <span className="ride-buttons">
            {[...STOREYS].reverse().map((one) => <i key={one} data-lit={one === storey || undefined}>{one}</i>)}
          </span>
        </span>
        <span className="ride-head" />
        <span className="ride-lamp" />
      </div>
      <div aria-hidden className="ride-dark" />
      <div aria-hidden className="ride-front">
        <div className="ride-sign">
          <span className="ride-storey">{storey}</span>
          <span className="ride-up"><i /><i /></span>
          <span className="ride-text">{text}</span>
          <span className="ride-way"><i style={{ transform: `scaleX(${most.current})` }} /></span>
        </div>
        <Tips />
      </div>
      <p role="status" className="sr-only">{isThere ? text : `${text} กรุณารอสักครู่`}</p>
    </section>
  );
}

/** One tip after the other. All of them are there from the beginning, so that the page has nothing to do when they change. */
function Tips() {
  const [tips] = useState(() => shuffled(TIPS));
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // The first one stays for whoever wants nothing to move.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const long = TIP_MS * tips.length;
    const moves = [...list.current!.children].map((tip, i) => tip.animate(
      [
        { opacity: 0, offset: 0 }, { opacity: 1, offset: FADES_MS / long }, { opacity: 1, offset: (TIP_MS - FADES_MS) / long },
        { opacity: 0, offset: TIP_MS / long }, { opacity: 0, offset: 1 },
      ],
      { duration: long, delay: i * TIP_MS, iterations: Infinity, fill: "backwards" },
    ));
    return () => moves.forEach((move) => move.cancel());
  }, [tips]);
  return (
    <ul ref={list} className="ride-tips">
      {tips.map((tip) => <li key={tip}><Phrases text={tip} /></li>)}
    </ul>
  );
}
