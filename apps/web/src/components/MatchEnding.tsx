import type { MatchEnd } from "@night-shift/shared";
import type { MatchResult, Phase } from "@night-shift/shared/net";
import { type CSSProperties, useCallback, useEffect, useState } from "react";
import type { MatchSession } from "../game/match/match-session";
import type { Playing } from "../game/scene/EndScene";
import { lastsFor, sceneOf } from "../game/scene/ending";

/** Milliseconds for which the page says who has won, before it shows what everybody has earned. */
const VERDICT_MS = 2600;
/** What it says then, and below that. */
const VERDICTS: Readonly<Record<MatchEnd, readonly [string, string]>> = {
  "ghost-left": ["เวรดึกหายไป", "เกมนี้ถูกยกเลิก"],
  "ghost-beaten": ["เวรดึกถูกกำจัด", "ผู้รอดชีวิตชนะ"],
  escaped: ["หนีพ้นแล้ว", "มีคนหนีออกไปได้"],
  "all-dead": ["ไม่มีใครรอด", "เวรดึกชนะ"],
  "time-up": ["หมดเวลา", "ไม่มีใครได้ออกไปคืนนี้"],
};

/** What is shown after a match: a scene, who has won, and what everybody has earned. */
export interface Ending {
  result: MatchResult;
  stage: "scene" | "verdict" | "results";
  scene: Playing | undefined;
  /** Goes on to what everybody has earned. */
  skip: () => void;
  close: () => void;
}

/** Follows what is shown after a match on this page, until it is closed or the next match begins. */
export function useEnding(session: MatchSession, phase: Phase): Ending | undefined {
  const [now, setNow] = useState<Pick<Ending, "result" | "stage" | "scene">>();
  const goTo = useCallback((stage: Ending["stage"]) => setNow((last) => last && { ...last, stage }), []);
  const close = useCallback(() => setNow(undefined), []);
  const skip = useCallback(() => goTo("results"), [goTo]);
  useEffect(() => session.onMatchOver((result) => {
    // Nobody can click on anything without their mouse.
    document.exitPointerLock();
    const name = sceneOf(result);
    const scene = name && { name, look: result.last ?? "trousers", since: performance.now() };
    // A match that was cancelled has no end that is worth a word.
    setNow({ result, scene, stage: scene ? "scene" : result.end === "ghost-left" ? "results" : "verdict" });
  }), [session]);
  useEffect(() => {
    if (phase === "intro") setNow(undefined);
  }, [phase]);
  const [stage, scene] = [now?.stage, now?.scene];
  useEffect(() => {
    if (!stage || stage === "results") return;
    const isScene = stage === "scene" && scene;
    const timer = setTimeout(() => goTo(isScene ? "verdict" : "results"), isScene ? lastsFor(scene.name) * 1000 : VERDICT_MS);
    return () => clearTimeout(timer);
  }, [stage, scene, goTo]);
  return now && { ...now, skip, close };
}

/** Lies over the scene after a match, which comes out of the dark and goes back there, and says who has won. */
export function MatchEnding({ ending: { result, stage, scene, skip } }: { ending: Ending }) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      event.preventDefault();
      skip();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [skip]);
  const [verdict, more] = VERDICTS[result.end];
  return (
    <section
      className="ending"
      aria-label="ตอนจบ"
      data-stage={stage}
      data-end={result.end}
      style={{ "--lasts": `${scene ? lastsFor(scene.name) : 0}s` } as CSSProperties}
    >
      <div key={stage} className="ending-dark" />
      {stage === "verdict" && (
        <p role="status" className="ending-verdict">
          <strong>{verdict}</strong>
          <span>{more}</span>
        </p>
      )}
      <button type="button" className="ending-skip" onClick={skip}>
        <kbd>Space</kbd> ข้าม
      </button>
    </section>
  );
}
