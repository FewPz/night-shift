import { MATCH_PLAYER_COUNT, type Role } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { MatchSession, RosterEntry } from "../game/match/match-session";
import { ROLE_TEXT } from "../lib/role-text";
import { loadEasy, saveEasy } from "../lib/storage";
import { DoorSign, SignField, SlideSign } from "./signs";
import { Volumes } from "./Volumes";

const KEYS = [
  ["เมาส์", "หันมอง"],
  ["F", "ไฟฉาย"],
  ["V", "สลับกล้องซ้าย / ขวา"],
  ["- =", "เมาส์ช้า / ไว"],
  ["Esc", "เมนู"],
] as const;
/** What only one of the sides can do. Moving comes first, before the keys that both have. */
export const ROLE_KEYS: Record<Role, readonly (readonly [key: string, does: string])[]> = {
  survivor: [
    ["W A S D", "เดิน หรือเลิกทำที่ทำอยู่"],
    ["Shift", "วิ่ง"],
    ["C", "ย่อตัว มุดช่องที่กำแพง"],
    ["E", "เปิดกล่อง หยิบของ ซ่อม กู้คืนเพื่อนที่จอ ซ่อนในตู้ เรียกและขึ้นลิฟต์ ผลักประตูหนี"],
    ["คลิกซ้าย", "ใช้ไอเทมที่ถือ"],
    ["G", "วางของที่ถือลง"],
    ["X / เมาส์กลาง", "ปักหมุดบอกเพื่อน กดซ้ำเพื่อยกเลิก"],
    ["E / Q", "ตอนฝาติด กดให้ตรงช่อง"],
    ["A - Z", "ตอนซ่อม พิมพ์คำสั่งให้ทัน"],
  ],
  ghost: [
    ["W A S D", "วิ่งไล่ ยิ่งเห็นเหยื่อนาน ยิ่งเร็ว"],
    ["คลิกซ้าย", "ฟัน"],
    ["คลิกขวา", "สายรัด จับคน หรือปิดประตู"],
    ["Q", "ตัดไฟทั้งห้องและลิฟต์ทั้งสองตัว"],
    ["R", "มุดพื้นไปโผล่หน้าจอ แล้วกดเลขเลือกจอ"],
    ["E", "เปิดตู้หาคนซ่อน พังเซิร์ฟเวอร์ที่ซ่อมค้างไว้ เรียกและขึ้นลิฟต์"],
  ],
};

interface MatchMenuProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** The mouse is caught, or something is in front of it, so nobody could click on anything here. */
  hidden: boolean;
  onPlay: () => void;
}

/** What is on the screen in a match for as long as the mouse is free. It looks like the launch page. */
export function MatchMenu({ session, roster, hidden, onPlay }: MatchMenuProps) {
  const role = roster.find((player) => player.isSelf)?.role ?? "survivor";
  return (
    <div data-role={role} data-hidden={hidden || undefined} inert={hidden} className="menu over-match">
      <nav className="directory">
        <div className="frame">
          <DoorSign picture="door" className="sign-large" onClick={onPlay}>
            เข้าไปในตึก
          </DoorSign>
          {role === "survivor" && <TypingSign />}
          <Volumes />
          <InviteSign code={session.code} />
          <Link to="/" className="lit sign">
            <SignField picture="leave" />
            <span className="sign-name">กลับหน้าแรก</span>
          </Link>
        </div>
      </nav>

      <section className="slip">
        <div className="slip-sheet lit paper torn">
          <h2 className="slip-head">
            ผู้เล่น {roster.length}/{MATCH_PLAYER_COUNT}
          </h2>
          <ul>
            {roster.map((player) => (
              <li key={player.id} className="slip-name" data-away={!player.connected || undefined}>
                {/* During a match, nobody gets to know who is on the other side. */}
                {player.role !== role ? ROLE_TEXT[player.role] : player.name}
                {player.isSelf && " (คุณ)"}
                {player.role === "ghost" && player.isSelf && <span className="slip-ghost">{ROLE_TEXT.ghost}</span>}
                {!player.connected && " หลุด"}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <KeyList role={role} />
    </div>
  );
}

/** What every key does. */
export const KeyList = ({ role }: { role: Role }) => (
  <dl className="keys">
    {[...ROLE_KEYS[role].slice(0, 1), ...KEYS.slice(0, 3), ...ROLE_KEYS[role].slice(1), ...KEYS.slice(3)].map(([key, does]) => (
      <div key={key}>
        <dt>{key}</dt>
        <dd>{does}</dd>
      </div>
    ))}
  </dl>
);

/** Letters or arrows, for somebody who repairs a server. */
export function TypingSign() {
  const [easy, setEasy] = useState(loadEasy);
  return (
    <SlideSign
      caption="ตอนซ่อม พิมพ์"
      words={["ตัวอักษร", "ลูกศร"]}
      shown={easy ? 1 : 0}
      action={easy ? "ยากขึ้น" : "ง่ายลง"}
      onSlide={() => {
        saveEasy(!easy);
        setEasy(!easy);
      }}
    />
  );
}

/** Copies the address of a room, which friends need, and says what a click does or has done. */
export function useInvite(code: string): [text: string, copy: () => Promise<void>] {
  const [copied, setCopied] = useState<boolean>();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/play/${code}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return [copied ? "คัดลอกลิงก์แล้ว" : copied === false ? "ส่งรหัสนี้ให้เพื่อน" : "คัดลอกลิงก์ชวนเพื่อน", copyLink];
}

/** The number of the room. */
function InviteSign({ code }: { code: string }) {
  const [text, copy] = useInvite(code);
  return (
    <DoorSign picture="keypad" onClick={copy}>
      <span className="room-code">{code}</span> <span className="room-hint">{text}</span>
    </DoorSign>
  );
}
