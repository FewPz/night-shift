import { LEAST_PLAYERS, MATCH_PLAYER_COUNT, PUBLIC_ROOM } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Connection } from "../game/hud/MatchHud";
import { PerkIcon } from "../game/hud/PerkIcon";
import { Portrait } from "../game/hud/Portrait";
import type { MatchSession, RosterEntry } from "../game/match/match-session";
import type { NamesHandle } from "../game/scene/MatchScene";
import { PERK_TEXT } from "../lib/perk-text";
import { ROLE_TEXT } from "../lib/role-text";
import { savePerk } from "../lib/storage";
import { KeyList, TypingSign, useInvite } from "./MatchMenu";
import { Perks } from "./Perks";
import { Volumes } from "./Volumes";

interface LobbyProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** The number of the picture that everybody has, by their ids. */
  faces: ReadonlyMap<string, number>;
  isPublic: boolean;
  /** Seconds until the match begins, or 0 as long as somebody is not ready. In a public room, until whoever is not ready has to go. */
  startsIn: number;
  /** Something else is in front of it. */
  covered: boolean;
  names: Ref<NamesHandle>;
}

/** What is on the screen before a match, in front of the line-up. The match begins once everybody is ready, or in a public room when the time is up. */
export function Lobby({ session, roster, faces, isPublic, startsIn, covered, names }: LobbyProps) {
  const self = roster.find((player) => player.isSelf);
  const role = self?.role ?? "survivor";
  const taken = roster.some((player) => player.role === "ghost" && !player.isSelf);
  const here = roster.filter(({ connected }) => connected);
  const least = isPublic ? PUBLIC_ROOM.least : LEAST_PLAYERS;
  useEffect(() => {
    if (!covered) session.arrive();
  }, [session, covered]);
  const [open, setOpen] = useState(false);
  const [invite, copyInvite] = useInvite(session.code);
  const tags = useRef(new Map<string, HTMLElement>());
  useImperativeHandle(names, () => ({
    place(id, x, y) {
      const tag = tags.current.get(id);
      if (tag) tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    },
  }), []);

  return (
    <div data-role={role} className="menu lobby">
      <ul className="lobby-names" aria-label="ผู้เล่น">
        {roster.map(({ id, name, isSelf, ready, connected, role: plays, perk }) => (
          <li
            key={id}
            ref={(tag) => {
              if (tag) tags.current.set(id, tag);
              return () => void tags.current.delete(id);
            }}
            data-self={isSelf || undefined}
            data-away={!connected || undefined}
          >
            {plays === "survivor" && perk && <span className="lobby-perk"><PerkIcon perk={perk} />{PERK_TEXT[perk]}</span>}
            <span className="lobby-name">
              {name}
              {isSelf && " (คุณ)"}
              {!connected && " หลุด"}
            </span>
            {ready && <span className="lobby-check" role="img" aria-label="พร้อมแล้ว" />}
          </li>
        ))}
      </ul>

      <header className="lobby-top">
        {startsIn > 0 && (
          <p role="timer" className="lobby-count">
            00:{String(startsIn).padStart(2, "0")}
          </p>
        )}
        <p role="status">
          {startsIn > 0 && !(isPublic && self?.ready)
            ? isPublic ? "กดพร้อมก่อนหมดเวลา" : "กำลังจะเริ่ม"
            : here.length < least
              ? `รอผู้เล่นอีกอย่างน้อย ${least - here.length} คน`
              : `พร้อมแล้ว ${here.filter(({ ready }) => ready).length} จาก ${here.length} คน`}
        </p>
      </header>

      <section className="lobby-role" aria-label="บทของคุณ">
        <Portrait role={role} face={faces.get(session.selfId) ?? 0} lost={0} signal={self?.signal ?? 3} />
        <p>{ROLE_TEXT[role]}</p>
        <button type="button" disabled={taken} onClick={() => session.setRole(role === "ghost" ? "survivor" : "ghost")}>
          {taken ? "มีคนเป็นเวรดึกแล้ว" : `เล่นเป็น${ROLE_TEXT[role === "ghost" ? "survivor" : "ghost"]}`}
        </button>
      </section>

      {role === "survivor" && (
        <Perks
          chosen={self?.perk ?? ""}
          onChoose={(perk) => {
            savePerk(perk);
            session.setPerk(perk);
          }}
        />
      )}

      {open && (
        <div id="lobby-settings" className="lobby-settings">
          <div className="frame">
            {role === "survivor" && <TypingSign />}
            <Volumes />
          </div>
          <KeyList role={role} />
        </div>
      )}

      <nav className="lobby-strip">
        <button type="button" aria-expanded={open} aria-controls="lobby-settings" onClick={() => setOpen(!open)}>
          ตั้งค่า
        </button>
        <button type="button" onClick={copyInvite}>
          <span className="room-code">{session.code}</span>
          <span className="room-hint">{invite}</span>
        </button>
      </nav>

      <Link to="/" className="lobby-leave">
        กลับหน้าแรก
      </Link>
      <div className="lobby-go">
        <p>
          ผู้เล่น {roster.length}/{MATCH_PLAYER_COUNT}
        </p>
        <button type="button" className="lobby-ready" data-ready={self?.ready || undefined} onClick={() => session.setReady(!self?.ready)}>
          {self?.ready ? "ยกเลิก" : "พร้อม"}
        </button>
      </div>
      <Connection session={session} />
    </div>
  );
}
