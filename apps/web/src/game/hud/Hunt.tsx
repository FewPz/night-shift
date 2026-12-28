import { useEffect, useRef } from "react";
import type { MatchSession } from "../match/match-session";

/** Seconds until the edges are red, and until nothing is left of it. */
export const [COMES, GOES] = [0.3, 2.5];
/** How often a second it beats, like a heart, and how much. Slow enough for everybody's eyes. */
export const [BEATS, STRENGTH] = [1.3, 0.16];

/**
 * The edges of the screen turn red while the ghost sees somebody, more so the more blood seek it has, and everything goes
 * dark while it is under the floor. Its picture breaks up while it is stunned. All of that is painted without React, in every
 * frame. `blurred` says that somebody has sprayed at it: there is dust on its screen.
 */
export function Hunt({ session, blurred }: { session: MatchSession; blurred: boolean }) {
  const edges = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const stun = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const beat = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : STRENGTH;
    let [red, last] = [0, performance.now()];
    let frame = requestAnimationFrame(function draw(now) {
      const delta = Math.max(0, now - last) / 1000;
      last = now;
      const goal = session.sees ? 0.5 + 0.5 * session.seek : 0;
      red += Math.max(-delta / GOES, Math.min(delta / COMES, goal - red));
      edges.current!.style.opacity = (red * (1 - beat * (0.5 + 0.5 * Math.cos((now / 1000) * BEATS * 2 * Math.PI)))).toFixed(3);
      const { screen, emerges } = session.haunting;
      under.current!.toggleAttribute("data-dark", screen !== "" && !emerges);
      stun.current!.toggleAttribute("data-on", (session.bodyOf(session.selfId)?.stun ?? 0) > 0);
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [session]);
  return (
    <>
      <div ref={edges} className="hud-hunt" />
      <div ref={under} className="hud-under" />
      <div className="hud-dust" data-on={blurred || undefined} />
      <div ref={stun} className="hud-stun" />
    </>
  );
}
