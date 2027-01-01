import { bloodOf, EXITS_FOR_THE_LAST, FULL_HEALTH, PARTS, type RackNeed, RACKS_NEEDED, SECONDS_PER_SERVER } from "@night-shift/shared";
import { IT_BUILDING, roomAt, toVec3 } from "@night-shift/shared/map";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import frame from "../../assets/hud/frame.webp";
import { PERK_TEXT } from "../../lib/perk-text";
import { behindThai } from "../../lib/thing-text";
import { isOut, type MatchSession, type RosterEntry } from "../match/match-session";
import { HeldCard, Hopes } from "./CardHud";
import { GhostTricks } from "./GhostTricks";
import { Held, ThingPicture } from "./Held";
import { Hunt } from "./Hunt";
import { PerkIcon } from "./PerkIcon";
import { ink, Portrait } from "./Portrait";

/** Milliseconds for which news stay on the screen. */
const NEWS_MS = 6000;

/** What a player has to know about themselves and the others during a match. */
export function MatchHud({ session, faces }: { session: MatchSession; faces: ReadonlyMap<string, number> }) {
  const { roster, phase, running, needs } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const self = roster.find(({ isSelf }) => isSelf);
  if (phase !== "playing" || !self) return null;
  const isIn = !isOut(self.life);
  return (
    <>
      <div className="hud" data-role={self.role}>
        {self.role === "ghost" ? <Hunt session={session} blurred={self.blurred} /> : (
          <>
            <div className="hud-dark" style={{ opacity: 1 - self.health / FULL_HEALTH.survivor }} />
            <div className="hud-closet" data-state={self.hidden ? "in" : self.doing === "hides" ? "enters" : undefined} />
            <Fallen session={session} self={self} roster={roster} />
          </>
        )}
        <TimeLeft session={session} servers={Math.min(running.length, RACKS_NEEDED)} />
        <Servers session={session} needs={needs} finale={session.finale} warns={self.role === "survivor"} />
        <Team roster={roster} faces={faces} />
        <div className="hud-self">
          {isIn && <Self session={session} player={self} face={faces.get(self.id)!} />}
          {self.role === "ghost" && self.health > 0 && <GhostTricks session={session} blocked={self.blocked} wipes={self.wipes} />}
          {self.role === "survivor" && isIn && (
            <>
              {self.card ? <HeldCard session={session} owner={roster.find(({ id }) => id === self.card)} /> : <Held item={self.item} left={self.left} rest={self.rest} />}
              <Parts of={self} />
            </>
          )}
        </div>
        {self.role === "survivor" && isIn && self.perk && (
          <p className="hud-perk">
            <span className="ink" style={ink(frame)}><PerkIcon perk={self.perk} /></span>
            {PERK_TEXT[self.perk]}
          </p>
        )}
        <Connection session={session} />
      </div>
      <News self={self} running={running} isLast={session.lastStand && !session.finale} />
    </>
  );
}

/** How much is left, and for a moment how much more it is because one of the `servers` runs again. */
function TimeLeft({ session, servers }: { session: MatchSession; servers: number }) {
  const [left, setLeft] = useState(session.secondsLeft);
  useEffect(() => {
    const timer = setInterval(() => setLeft(session.secondsLeft), 200);
    return () => clearInterval(timer);
  }, [session]);
  return (
    <p role="timer" className="hud-time">
      เหลือเวลา <b>{minutes(left)}</b>
      {servers > 0 && <ins key={servers}>+{minutes(SECONDS_PER_SERVER)}</ins>}
    </p>
  );
}

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const NEED_TEXT: Readonly<Record<RackNeed, string>> = { usb: "ยังไม่มีใครเริ่ม", lan: "ขาดสาย LAN", repair: "รอซ่อม", nothing: "กลับมาแล้ว" };

/** Milliseconds for which the picture of a server blinks after the ghost was there. */
const SPOILED_MS = 4000;

/** One picture for every server, which tells how far it is, and how many of them run. Everybody sees the same, but it only `warns` survivors that the ghost has undone something. */
function Servers({ session, needs, finale, warns }: { session: MatchSession; needs: ReadonlyMap<string, RackNeed>; finale: boolean; warns: boolean }) {
  const [spoiled, setSpoiled] = useState<{ rack: string }>();
  useEffect(() => {
    if (!warns) return;
    return session.onRackSparked(({ rack, by }) => session.isGhost(by) && setSpoiled({ rack }));
  }, [session, warns]);
  useEffect(() => {
    if (!spoiled) return;
    const timer = setTimeout(() => setSpoiled(undefined), SPOILED_MS);
    return () => clearTimeout(timer);
  }, [spoiled]);
  const all = [...needs];
  return (
    <div className="hud-servers" data-over={finale || undefined}>
      <ul>{all.map(([id, need]) => <li key={id} data-needs={need} data-spoiled={spoiled?.rack === id || undefined} aria-label={`เซิร์ฟเวอร์${NEED_TEXT[need]}`} />)}</ul>
      <p>{finale ? "ประตูหนีเปิดแล้ว" : <>เซิร์ฟเวอร์ <b>{all.filter(([, need]) => need === "nothing").length} | {RACKS_NEEDED}</b></>}</p>
    </div>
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

/** What somebody carries for the servers. Their own place for a part can also be seen while it is empty. The item of a friend is among it. */
function Parts({ of: player }: { of: RosterEntry }) {
  const shown = PARTS.filter((part) => player.isSelf || player[part]);
  const item = !player.isSelf && player.item;
  return (shown.length > 0 || item) && (
    <ul className="hud-parts">
      {item && <li><ThingPicture kind={item} /></li>}
      {shown.map((part) => (
        <li key={part} data-empty={!player[part] || undefined}>
          <ThingPicture kind={part} missing={!player[part]} />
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
export function Connection({ session }: { session: MatchSession }) {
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

const LIFE_TEXT = { up: "", dead: "ตายแล้ว", escaped: "หนีแล้ว" } as const;

/** The survivors, as those see each other. The ghost only sees who bleeds, and does not get to know their names. */
function Team({ roster, faces }: { roster: readonly RosterEntry[]; faces: ReadonlyMap<string, number> }) {
  const isGhost = roster.some(({ isSelf, role }) => isSelf && role === "ghost");
  return (
    <ul className="hud-team">
      {roster.filter(({ role, isSelf }) => role === "survivor" && !isSelf).map((player) => {
        const { id, name, health, life, connected, signal, hidden, hasCard } = player;
        const lost = 1 - health / FULL_HEALTH.survivor;
        return (
          <li key={id} data-life={life}>
            <Portrait role="survivor" face={faces.get(id)!} lost={isGhost ? bloodOf(lost) : lost} signal={signal} />
            {!isGhost && <span>{name}</span>}
            <small>{!connected ? "หลุด" : hidden && !isGhost ? "ซ่อนอยู่" : hasCard && !isGhost ? "รอกู้คืน" : LIFE_TEXT[life]}</small>
            {!isGhost && <Parts of={player} />}
          </li>
        );
      })}
    </ul>
  );
}

/** For whoever is dead, or only watches. */
function Fallen({ session, self, roster }: { session: MatchSession; self: RosterEntry; roster: readonly RosterEntry[] }) {
  if (self.id === session.victim) return <Message>คุณตายแล้ว</Message>;
  if (self.life === "dead" && self.hasCard) return <Hopes session={session} self={self} roster={roster} />;
  if (self.doing === "returns") return <Message>เพื่อนกู้คืนคุณกลับมาแล้ว</Message>;
  if (isOut(self.life)) {
    const seen = roster.find(({ id }) => id === session.watched);
    if (!seen || seen.isSelf) return <Message>คุณกำลังดูอยู่ รอเกมถัดไป</Message>;
    return <Message>{self.life === "dead" ? "คุณตายแล้ว" : "คุณหนีออกมาได้แล้ว"} กำลังดู {seen.name}</Message>;
  }
  return null;
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="hud-message">
      <p role="status">{children}</p>
    </div>
  );
}

/** Says that the match has begun, which server runs again, and that ways out have opened for the last survivor. `running` has the ids of their racks. */
function News({ self: { role, life }, running, isLast }: { self: RosterEntry; running: readonly string[]; isLast: boolean }) {
  const [news, setNews] = useState("");
  useEffect(() => setNews(serverNews(running, role) ?? (role === "ghost" ? "คุณคือเวรดึก อย่าให้ใครออกไปได้" : "เกมเริ่มแล้ว ระวังเวรดึก")), [running.length]);
  useEffect(() => {
    if (isLast) setNews(role === "ghost" ? "เหลือเหยื่อคนเดียว มีประตูหนีเปิดแล้ว" : life === "up" ? `เหลือคุณคนเดียว ประตูหนีเปิดให้ ${EXITS_FOR_THE_LAST} จุด` : "เหลือรอดคนเดียว ประตูหนีเปิดแล้ว");
  }, [isLast]);
  useEffect(() => {
    const timer = setTimeout(() => setNews(""), NEWS_MS);
    return () => clearTimeout(timer);
  }, [news]);
  return news && <p role="status" className="match-news">{news}</p>;
}

/** What everybody hears about the last server that was brought back, if there is one. */
function serverNews(running: readonly string[], role: RosterEntry["role"]): string | undefined {
  const last = IT_BUILDING.data.racks.find(({ id }) => id === running.at(-1));
  if (!last) return undefined;
  if (running.length >= RACKS_NEEDED) return `เซิร์ฟเวอร์กลับมาครบแล้ว ${role === "ghost" ? "ประตูหนีเปิด อย่าให้ใครออกไป" : "หนีออกไป หรือกำจัดเวรดึก"}`;
  return `เซิร์ฟเวอร์ที่${behindThai(roomAt(IT_BUILDING.data, toVec3(last.at))?.name ?? "")} กลับมาแล้ว เหลืออีก ${RACKS_NEEDED - running.length} เครื่อง`;
}
