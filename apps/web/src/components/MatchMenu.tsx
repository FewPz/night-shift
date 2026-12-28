import { LEAST_PLAYERS, MATCH_PLAYER_COUNT, type Role } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { MatchSession, RosterEntry } from "../game/match/match-session";
import { ROLE_TEXT } from "../lib/role-text";
import { loadEasy, saveEasy } from "../lib/storage";
import { DoorSign, SignField, SlideSign } from "./signs";
import { Volumes } from "./Volumes";

const KEYS = [
  ["W A S D", "เดิน"],
  ["เมาส์", "หันมอง"],
  ["F", "ไฟฉาย"],
  ["- =", "เมาส์ช้า / ไว"],
  ["Esc", "เมนูนี้"],
] as const;
/** What only one of the sides can do. */
const ROLE_KEYS: Record<Role, readonly (readonly [key: string, does: string])[]> = {
  survivor: [
    ["Shift", "วิ่ง"],
    ["C", "ย่อตัว"],
    ["E", "เปิดกล่อง หยิบของ ซ่อม ช่วยเพื่อน เรียกลิฟต์ ผลักประตูหนี"],
    ["คลิกซ้าย", "ใช้ไอเทมที่ถือ"],
    ["G", "วางของที่ถือลง"],
    ["E / Q", "ตอนฝาติด กดให้ตรงช่อง"],
    ["A - Z", "ตอนซ่อม พิมพ์คำสั่งให้ทัน"],
    ["Tab", "เลิกเปิด เลิกซ่อม เลิกช่วย เลิกกิน"],
  ],
  ghost: [
    ["Shift", "ไล่ล่า ยิ่งวิ่งหรือยิ่งเห็นเหยื่อ ยิ่งเร็ว"],
    ["คลิกซ้าย", "ฟัน"],
    ["คลิกขวา", "สายรัด จับคน หรือปิดประตู"],
    ["Q", "ตัดไฟทั้งห้องและลิฟต์"],
    ["R", "มุดพื้นไปโผล่หน้าจอ แล้วกดเลขเลือกจอ"],
    ["E", "เรียกลิฟต์"],
  ],
};

interface MatchMenuProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** A match is on. */
  plays: boolean;
  /** The mouse is caught, or something is in front of it, so nobody could click on anything here. */
  hidden: boolean;
  onPlay: () => void;
}

/** What is on the screen in a match for as long as the mouse is free. It looks like the launch page. */
export function MatchMenu({ session, roster, plays, hidden, onPlay }: MatchMenuProps) {
  const self = roster.find((player) => player.isSelf);
  const role = self?.role ?? "survivor";
  const taken = roster.some((player) => player.role === "ghost" && !player.isSelf);
  const isAlone = roster.filter(({ connected }) => connected).length < LEAST_PLAYERS;
  const [easy, setEasy] = useState(loadEasy);
  return (
    <div data-role={role} data-hidden={hidden || undefined} inert={hidden} className="menu over-match">
      <nav className="directory">
        <div className="frame">
          <DoorSign picture="door" className="sign-large" onClick={onPlay}>
            เข้าไปในตึก
          </DoorSign>
          {!plays && (
            <DoorSign
              picture="uniform"
              disabled={isAlone}
              onClick={() => {
                session.start();
                onPlay();
              }}
            >
              เริ่มเกม{isAlone && <span className="room-hint"> ต้องมี {LEAST_PLAYERS} คนขึ้นไป</span>}
            </DoorSign>
          )}
          {role === "survivor" && (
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
          )}
          <Volumes />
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
          action={taken ? "มีคนเป็นแล้ว" : plays ? "เริ่มแล้ว" : "สลับบท"}
          disabled={taken || plays}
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
                {/* During a match, nobody gets to know who is on the other side. */}
                {plays && player.role !== role ? ROLE_TEXT[player.role] : player.name}
                {player.isSelf && " (คุณ)"}
                {player.role === "ghost" && (!plays || player.isSelf) && <span className="slip-ghost">{ROLE_TEXT.ghost}</span>}
                {!player.connected && " หลุด"}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <dl className="keys">
        {[...KEYS.slice(0, 3), ...ROLE_KEYS[role], ...KEYS.slice(3)].map(([key, does]) => (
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
