import { bloodOf, FULL_HEALTH, LEAST_PLAYERS, PARTS, RACKS_NEEDED } from "@night-shift/shared";
import { IT_BUILDING, roomAt, toVec3 } from "@night-shift/shared/map";
import type { MatchEnd } from "@night-shift/shared/net";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import lan from "../../assets/hud/lan.webp";
import usb from "../../assets/hud/usb.webp";
import { PART_TEXT } from "../../lib/part-text";
import type { MatchSession, RosterEntry } from "../match/match-session";
import { useNumbers } from "../match/numbers";
import { GhostTricks } from "./GhostTricks";
import { Hunt } from "./Hunt";
import { Portrait } from "./Portrait";

const END_TEXT: Record<MatchEnd, string> = {
  "ghost-left": "เวรดึกหายไป เกมนี้ถูกยกเลิก",
  "all-dead": "ไม่มีใครรอด เวรดึกชนะ",
  "time-up": "หมดเวลา จบรอบนี้",
};
const PART_PICTURES = { usb, lan } as const;
/** Milliseconds for which news stay on the screen. */
const NEWS_MS = 6000;

/** What a player has to know about themselves and the others during a match. */
export function MatchHud({ session }: { session: MatchSession }) {
  const { roster, phase, running } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const self = roster.find(({ isSelf }) => isSelf);
  const faces = useNumbers(roster);
  const plays = phase === "playing";
  return (
    <>
      <News session={session} role={self?.role} plays={plays} running={running} count={roster.filter(({ connected }) => connected).length} />
      {plays && self && (
        <div className="hud" data-role={self.role}>
          {self.role === "ghost" ? <Hunt session={session} /> : (
            <>
              <div className="hud-dark" style={{ opacity: 1 - self.health / FULL_HEALTH.survivor }} />
              <Fallen session={session} self={self} roster={roster} />
            </>
          )}
          <TimeLeft session={session} />
          <p className="hud-servers">
            เซิร์ฟเวอร์ <b>{running.length} | {RACKS_NEEDED}</b>
          </p>
          <Team roster={roster} faces={faces} />
          <div className="hud-self">
            {self.life !== "dead" && <Self session={session} player={self} face={faces.get(self.id)!} />}
            {self.role === "ghost" ? <GhostTricks session={session} /> : self.life !== "dead" && <Parts of={self} />}
          </div>
          <Connection session={session} />
        </div>
      )}
    </>
  );
}

function TimeLeft({ session }: { session: MatchSession }) {
  const [left, setLeft] = useState(session.secondsLeft);
  useEffect(() => {
    const timer = setInterval(() => setLeft(session.secondsLeft), 200);
    return () => clearInterval(timer);
  }, [session]);
  return (
    <p role="timer" className="hud-time">
      เหลือเวลา <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
    </p>
  );
}

/** Who the player is and how badly they are hurt, and around it how fast the ghost has become, or how much breath somebody has left. */
function Self({ session, player: { health, role, signal }, face }: { session: MatchSession; player: RosterEntry; face: number }) {
  const full = FULL_HEALTH[role];
  return (
    <div className="hud-portrait" role="meter" aria-label="พลังชีวิต" aria-valuemin={0} aria-valuemax={full} aria-valuenow={health}>
      <Portrait role={role} face={face} lost={1 - health / full} signal={signal} />
      <Gauge session={session} role={role} />
    </div>
  );
}

/** What somebody carries for the servers. Their own place for a part can also be seen while it is empty. */
function Parts({ of: player }: { of: RosterEntry }) {
  const shown = PARTS.filter((part) => player.isSelf || player[part]);
  return shown.length > 0 && (
    <ul className="hud-parts">
      {shown.map((part) => (
        <li key={part} data-empty={!player[part] || undefined}>
          <img src={PART_PICTURES[part]} alt={player[part] ? PART_TEXT[part] : `ยังไม่มี${PART_TEXT[part]}`} />
        </li>
      ))}
    </ul>
  );
}

/** Changes in every frame, so it is moved without React. */
function Gauge({ session, role }: { session: MatchSession; role: RosterEntry["role"] }) {
  const paint = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const { stamina, breathless } = session.breath;
      const share = role === "ghost" ? session.seek : stamina;
      paint.current!.style.setProperty("--full", share.toFixed(3));
      paint.current!.dataset["state"] = role === "ghost" ? (share > 0.99 ? "full" : "") : breathless ? "low" : "";
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [session, role]);
  return (
    <span className="gauge">
      <span ref={paint} className="gauge-paint" />
    </span>
  );
}

/** How long messages need, and how many pictures a second this computer draws. */
function Connection({ session }: { session: MatchSession }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let [frames, since] = [0, performance.now()];
    let frame = requestAnimationFrame(function count(now) {
      frames++;
      if (now - since >= 1000) {
        setText(`${Math.round(session.ping)} ms   ${Math.round((frames * 1000) / (now - since))} fps`);
        [frames, since] = [0, now];
      }
      frame = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(frame);
  }, [session]);
  return <small className="hud-connection">{text}</small>;
}

const LIFE_TEXT = { up: "", down: "ล้มอยู่", dead: "ตายแล้ว" } as const;

/** The survivors, as those see each other. The ghost only sees who bleeds, and does not get to know their names. */
function Team({ roster, faces }: { roster: readonly RosterEntry[]; faces: ReadonlyMap<string, number> }) {
  const isGhost = roster.some(({ isSelf, role }) => isSelf && role === "ghost");
  return (
    <ul className="hud-team">
      {roster.filter(({ role, isSelf }) => role === "survivor" && !isSelf).map((player) => {
        const { id, name, health, life, connected, signal } = player;
        const lost = 1 - health / FULL_HEALTH.survivor;
        return (
          <li key={id} data-life={life}>
            <Portrait role="survivor" face={faces.get(id)!} lost={isGhost ? bloodOf(lost) : lost} signal={signal} />
            {!isGhost && <span>{name}</span>}
            <small>{connected ? LIFE_TEXT[life] : "หลุด"}</small>
            {!isGhost && <Parts of={player} />}
          </li>
        );
      })}
    </ul>
  );
}

/** For whoever lies on the floor, helps somebody, or only watches. */
function Fallen({ session, self, roster }: { session: MatchSession; self: RosterEntry; roster: readonly RosterEntry[] }) {
  if (self.life === "dead") {
    const seen = roster.find(({ id }) => id === session.watched);
    return <Message>{seen && !seen.isSelf ? `คุณตายแล้ว กำลังดู ${seen.name}` : "คุณกำลังดูอยู่ รอเกมถัดไป"}</Message>;
  }
  if (self.life === "down") {
    return <Message share={self.helped / 100}>{self.helped > 0 ? "เพื่อนกำลังช่วยคุณ" : "คุณล้มแล้ว รอเพื่อนมาช่วย"}</Message>;
  }
  const friend = roster.find(({ id }) => id === self.helping);
  return friend ? <Message share={friend.helped / 100}>กำลังช่วย {friend.name}</Message> : null;
}

function Message({ children, share }: { children: ReactNode; share?: number }) {
  return (
    <div className="hud-message">
      <p role="status">{children}</p>
      {share !== undefined && share > 0 && (
        <span className="hud-bar">
          <span style={{ width: `${share * 100}%` }} />
        </span>
      )}
    </div>
  );
}

interface NewsProps {
  session: MatchSession;
  role: RosterEntry["role"] | undefined;
  plays: boolean;
  /** The ids of the racks that run. */
  running: readonly string[];
  count: number;
}

/** Says that a match begins, which server runs again, or why the match is over. */
function News({ session, role, plays, running, count }: NewsProps) {
  const [end, setEnd] = useState<MatchEnd>();
  const [old, setOld] = useState(true);
  useEffect(() => session.onMatchOver(setEnd), [session]);
  useEffect(() => {
    if (!plays && !end) return;
    setOld(false);
    const timer = setTimeout(() => setOld(true), NEWS_MS);
    return () => clearTimeout(timer);
  }, [plays, end, running.length]);
  useEffect(() => {
    if (plays) setEnd(undefined);
  }, [plays]);

  const text = plays
    ? serverNews(running) ?? (role === "ghost" ? "คุณคือเวรดึก อย่าให้ใครออกไปได้" : "เกมเริ่มแล้ว ระวังเวรดึก")
    : end && END_TEXT[end];
  if (text && !old) return <p role="status" className="match-news">{text}</p>;
  if (plays) return null;
  return <p className="match-waits">{count < LEAST_PLAYERS ? "รอผู้เล่นอีกอย่างน้อย 1 คน" : "รอเริ่มเกม กด Esc เพื่อเปิดเมนู"}</p>;
}

/** What everybody hears about the last server that was brought back, if there is one. */
function serverNews(running: readonly string[]): string | undefined {
  const last = IT_BUILDING.data.racks.find(({ id }) => id === running.at(-1));
  if (!last) return undefined;
  if (running.length >= RACKS_NEEDED) return `เซิร์ฟเวอร์กลับมาครบ ${RACKS_NEEDED} เครื่องแล้ว`;
  return `เซิร์ฟเวอร์ที่${roomAt(IT_BUILDING.data, toVec3(last.at))?.name ?? ""} กลับมาแล้ว เหลืออีก ${RACKS_NEEDED - running.length} เครื่อง`;
}
