import type { Trick } from "@night-shift/shared";
import { SCREENS } from "@night-shift/shared/map";
import { type CSSProperties, useEffect, useState } from "react";
import cables from "../../assets/hud/cables.webp";
import power from "../../assets/hud/power.webp";
import run from "../../assets/hud/run.webp";
import screen from "../../assets/hud/screen.webp";
import type { MatchSession } from "../match/match-session";
import { ink } from "./Portrait";

/** What the ghost can do, as its pictures stand on the screen. Running needs no pause, and the cables fly with the right button of the mouse. */
const SKILLS = [
  { trick: "power", name: "ตัดไฟ", picture: power, button: "Q" },
  { trick: undefined, name: "ไล่ล่า", picture: run, button: "Shift" },
  { trick: "cables", name: "สายรัด", picture: cables, button: undefined },
  { trick: "screen", name: "โผล่จากจอ", picture: screen, button: "R" },
] as const satisfies readonly { trick: Trick | undefined; name: string; picture: string; button: string | undefined }[];

/** Milliseconds for which the page says that something did not work here. */
const REFUSED_MS = 1800;

/** The skills of the ghost with their keys, and the screens that it can choose from. `blocked` says that somebody has thrown keys at it. */
export function GhostTricks({ session, blocked }: { session: MatchSession; blocked: boolean }) {
  const [pauses, setPauses] = useState<Partial<Record<Trick, { until: number; long: number }>>>({});
  const [refusedAt, setRefusedAt] = useState(Number.NEGATIVE_INFINITY);
  const [chooses, setChooses] = useState(false);
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 250);
    const detach = session.onTrickPause(({ trick, left, failed }) => {
      const time = performance.now();
      setNow(time);
      setPauses((all) => ({ ...all, [trick]: { until: time + left, long: left } }));
      setRefusedAt(failed ? time : Number.NEGATIVE_INFINITY);
    });
    return () => {
      clearInterval(timer);
      detach();
    };
  }, [session]);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "KeyQ") session.useTrick("power");
      if (!chooses) {
        if (event.code === "KeyR" && (pauses.screen?.until ?? 0) <= performance.now()) setChooses(true);
        return;
      }
      const chosen = SCREENS[Number(/^Digit([1-9])$/.exec(event.code)?.[1]) - 1];
      if (chosen) session.useTrick("screen", chosen.id);
      if (chosen || ["KeyR", "Digit0"].includes(event.code)) {
        event.preventDefault();
        setChooses(false);
      }
    };
    const click = (event: MouseEvent) => {
      if (event.button === 2 && document.pointerLockElement) session.useTrick("cables");
    };
    // It comes before everybody else, because the digits choose a stop of the lift as well.
    window.addEventListener("keydown", press, true);
    window.addEventListener("mousedown", click);
    return () => {
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("mousedown", click);
    };
  }, [session, chooses, pauses]);

  return (
    <>
      {chooses && (
        <ol className="hud-screens" aria-label="เลือกจอ">
          {SCREENS.map(({ id, name }, i) => (
            <li key={id}>
              <kbd>{i + 1}</kbd> {name}
            </li>
          ))}
          <li>
            <kbd>R</kbd> ยกเลิก
          </li>
        </ol>
      )}
      {(blocked || now - refusedAt < REFUSED_MS) && <p role="status" className="hud-refused">{blocked ? "ใช้สกิลไม่ได้ชั่วคราว" : "ใช้ตรงนี้ไม่ได้"}</p>}
      <ul className="hud-skills">
        {SKILLS.map(({ trick, name, picture, button }) => {
          const { until, long } = (trick && pauses[trick]) ?? { until: 0, long: 1 };
          const left = until - now;
          return (
            <li key={name} data-skill={trick} data-waits={left > 0 || (blocked && trick !== undefined) || undefined} data-chosen={(trick === "screen" && chooses) || undefined}>
              <span className="ink" style={ink(picture)} />
              {left > 0 && (
                <>
                  <span className="skill-pause" style={{ "--done": 1 - left / long } as CSSProperties} />
                  <b>{Math.ceil(left / 1000)}</b>
                </>
              )}
              {button ? <kbd>{button}</kbd> : <span role="img" aria-label="คลิกขวา" className="skill-mouse" />}
              <span className="sr-only">{name}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
