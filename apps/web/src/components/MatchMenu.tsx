import { MATCH_PLAYER_COUNT } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { MatchSession, RosterEntry } from "../game/match/match-session";
import { ROLE_TEXT } from "../lib/role-text";
import { DoorSign, SignField, SlideSign } from "./signs";

const KEYS = [
  ["W A S D", "เดิน"],
  ["Shift", "วิ่ง"],
  ["เมาส์", "หันมอง"],
  ["F", "ไฟฉาย"],
  ["E", "เปิดกล่อง"],
  ["E / Q", "ตอนฝาติด กดให้ตรงช่อง"],
  ["Tab", "เลิกเปิด"],
  ["- =", "เมาส์ช้า / ไว"],
  ["Esc", "เมนูนี้"],
] as const;

interface MatchMenuProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** The mouse is caught, so nobody could click on anything here. */
  hidden: boolean;
  onPlay: () => void;
}

/** What is on the screen in a match for as long as the mouse is free. It looks like the launch page. */
export function MatchMenu({ session, roster, hidden, onPlay }: MatchMenuProps) {
  const self = roster.find((player) => player.isSelf);
  const role = self?.role ?? "survivor";
  const taken = roster.some((player) => player.role === "ghost" && !player.isSelf);
  return (
    <div data-role={role} data-hidden={hidden || undefined} inert={hidden} className="menu over-match">
      <nav className="directory">
        <div className="frame">
          <DoorSign picture="door" className="sign-large" onClick={onPlay}>
            เข้าไปในตึก
          </DoorSign>
          <InviteSign code={session.code} />
          <Link to="/" className="lit sign">
            <SignField picture="leave" />
            <span className="sign-name">กลับหน้าแรก</span>
          </Link>
        </div>
      </nav>

      <div className="role-switch frame">
        <SlideSign
          caption="เล่นเป็น"
          words={[ROLE_TEXT.survivor, ROLE_TEXT.ghost]}
          shown={role === "survivor" ? 0 : 1}
          action={taken ? "มีคนเป็นแล้ว" : "สลับบท"}
          disabled={taken}
          className="role-sign"
          onSlide={() => session.setRole(role === "ghost" ? "survivor" : "ghost")}
        />
      </div>

      <section className="slip">
        <div className="slip-sheet lit paper torn">
          <h2 className="slip-head">
            ผู้เล่น {roster.length}/{MATCH_PLAYER_COUNT}
          </h2>
          <ul>
            {roster.map((player) => (
              <li key={player.id} className="slip-name" data-away={!player.connected || undefined}>
                {player.name}
                {player.isSelf && " (คุณ)"}
                {player.role === "ghost" && <span className="slip-ghost">{ROLE_TEXT.ghost}</span>}
                {!player.connected && " หลุด"}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <dl className="keys">
        {KEYS.map(([key, does]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The number of the room. A click copies the address that friends need. */
function InviteSign({ code }: { code: string }) {
  const [copied, setCopied] = useState<boolean>();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/play/${code}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <DoorSign picture="keypad" onClick={copyLink}>
      <span className="room-code">{code}</span>{" "}
      <span className="room-hint">
        {copied ? "คัดลอกลิงก์แล้ว" : copied === false ? "ส่งรหัสนี้ให้เพื่อน" : "คัดลอกลิงก์ชวนเพื่อน"}
      </span>
    </DoorSign>
  );
}
