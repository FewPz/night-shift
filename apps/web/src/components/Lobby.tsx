import { LEAST_PLAYERS, MATCH_PLAYER_COUNT, PUBLIC_ROOM } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { type Ref, type RefObject, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Connection } from "../game/hud/MatchHud";
import { PerkIcon } from "../game/hud/PerkIcon";
import type { MatchSession, RosterEntry } from "../game/match/match-session";
import { type Room, WHOLE_PAGE } from "../game/scene/line-up";
import type { NamesHandle } from "../game/scene/MatchScene";
import { PERK_TEXT } from "../lib/perk-text";
import { ROLE_TEXT } from "../lib/role-text";
import { savePerk } from "../lib/storage";
import { KeyList, TypingSign, useInvite } from "./MatchMenu";
import { Perks } from "./Perks";
import { SlideSign } from "./signs";
import { PenTick } from "./Ticks";
import { Volumes } from "./Volumes";
import "../styles/lobby.css";

interface LobbyProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  isPublic: boolean;
  /** Seconds until the match begins, or 0 as long as somebody is not ready. In a public room, until whoever is not ready has to go. */
  startsIn: number;
  /** Something else is in front of it. */
  covered: boolean;
  names: Ref<NamesHandle>;
}

/** What is on the screen before a match: the list for tonight, beside everybody who is on it. The match begins once everybody is ready, or in a public room when the time is up. */
export function Lobby({ session, roster, isPublic, startsIn, covered, names }: LobbyProps) {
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
  const page = useRef<HTMLDivElement>(null);
  const room = useRoom(page);
  const tags = useRef(new Map<string, HTMLElement>());
  useImperativeHandle(names, () => ({
    place(id, x, y) {
      const tag = tags.current.get(id);
      if (tag) tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    },
    get room() {
      return room.current;
    },
  }), [room]);

  return (
    <div ref={page} data-role={role} className="menu lobby">
      {/* The list has all of them as well. */}
      <ul className="lobby-names" aria-hidden="true">
        {roster.map(({ id, name, isSelf, connected }) => (
          <li
            key={id}
            ref={(tag) => {
              if (tag) tags.current.set(id, tag);
              return () => void tags.current.delete(id);
            }}
            data-self={isSelf || undefined}
            data-away={!connected || undefined}
          >
            <span>{name}</span>
          </li>
        ))}
      </ul>

      <header className="lobby-top">
        <p role="status">
          {startsIn > 0 && !(isPublic && self?.ready)
            ? isPublic ? "กดพร้อมก่อนหมดเวลา" : "กำลังจะเริ่ม"
            : here.length < least
              ? `รอผู้เล่นอีกอย่างน้อย ${least - here.length} คน`
              : `พร้อมแล้ว ${here.filter(({ ready }) => ready).length} จาก ${here.length} คน`}
        </p>
        {startsIn > 0 && (
          <p role="timer" className="lobby-count">
            00:{String(startsIn).padStart(2, "0")}
          </p>
        )}
      </header>

      <section className="form sheet paper duty-list">
        <h1 className="form-title">
          รายชื่อเวรคืนนี้
          <small>ผู้เล่น {roster.length}/{MATCH_PLAYER_COUNT}</small>
        </h1>
        <p className="duty-room">
          ห้อง <b>{session.code}</b>
          <button type="button" onClick={copyInvite}>{invite}</button>
        </p>
        <ul aria-label="ผู้เล่น">
          {roster.map(({ id, name, isSelf, ready, connected, role: plays, perk }) => (
            <li key={id} data-role={plays} data-self={isSelf || undefined} data-away={!connected || undefined}>
              <span className="tick-box">{ready && <PenTick says="พร้อมแล้ว" />}</span>
              <b>
                {name}
                {isSelf && " (คุณ)"}
              </b>
              <small>
                {!connected ? "หลุด" : plays === "ghost" ? ROLE_TEXT.ghost : perk && <><PerkIcon perk={perk} />{PERK_TEXT[perk]}</>}
              </small>
            </li>
          ))}
          {Array.from({ length: MATCH_PLAYER_COUNT - roster.length }, (_, i) => (
            <li key={i} data-empty>
              <span className="tick-box" />
              ว่าง
            </li>
          ))}
        </ul>
        {role === "survivor" && (
          <Perks
            chosen={self?.perk ?? ""}
            onChoose={(perk) => {
              savePerk(perk);
              session.setPerk(perk);
            }}
          />
        )}
        <div className="form-actions">
          <Link to="/" className="form-cancel">กลับหน้าแรก</Link>
          <button type="button" className="stamp" onClick={() => session.setReady(!self?.ready)}>
            <span className="stamp-ink">{self?.ready ? "ยกเลิก" : "พร้อม"}</span>
          </button>
        </div>
      </section>

      <div className="role-switch frame">
        <SlideSign
          caption="เล่นเป็น"
          words={[ROLE_TEXT.survivor, ROLE_TEXT.ghost]}
          shown={role === "survivor" ? 0 : 1}
          action={taken ? `มีคนเป็น${ROLE_TEXT.ghost}แล้ว` : "สลับบท"}
          className="role-sign"
          disabled={taken}
          onSlide={() => session.setRole(role === "ghost" ? "survivor" : "ghost")}
        />
      </div>

      <button type="button" className="lobby-more" aria-expanded={open} aria-controls="lobby-settings" onClick={() => setOpen(!open)}>
        ตั้งค่า
      </button>
      {open && (
        <div id="lobby-settings" className="lobby-settings paper">
          <div className="frame">
            {role === "survivor" && <TypingSign />}
            <Volumes />
          </div>
          <KeyList role={role} />
        </div>
      )}
      <Connection session={session} />
    </div>
  );
}

/** Keeps up with where the page has nothing in front of the people: beside the sheet, or above it in an upright window. */
function useRoom(page: RefObject<HTMLDivElement | null>) {
  const room = useRef<Room>(WHOLE_PAGE);
  useLayoutEffect(() => {
    const lobby = page.current!;
    const [top, sheet, sign] = [".lobby-top", ".duty-list", ".role-switch"].map((name) => lobby.querySelector(name)!) as [Element, Element, Element];
    const measure = () => {
      const all = lobby.getBoundingClientRect();
      const [over, list, under] = [top, sheet, sign].map((part) => part.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
      const isBeside = list.top < over.bottom;
      const across = (x: number) => ((x - all.left) / all.width) * 2 - 1;
      const up = (y: number) => 1 - ((y - all.top) / all.height) * 2;
      room.current = { left: isBeside ? across(list.right) + 0.04 : -0.95, right: 0.96, bottom: up(under.top) + 0.03, top: up(over.bottom) };
    };
    const watch = new ResizeObserver(measure);
    for (const part of [lobby, sheet, sign, top]) watch.observe(part);
    measure();
    return () => watch.disconnect();
  }, [page]);
  return room;
}
