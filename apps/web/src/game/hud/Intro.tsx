import { COMIC_MS, ROLES, type Role } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import type { Phase } from "@night-shift/shared/net";
import { type CSSProperties, useState } from "react";
import { SignField } from "../../components/signs";

const files = import.meta.glob<string>("../../assets/intro/*.webp", { query: "?url", import: "default", eager: true });

interface Panel {
  name: string;
  text: string;
  /** In pieces, because every one of them is tilted in another way. */
  shout?: readonly string[];
}
/** What each side has to do, in the order in which it is shown. */
const COMIC: Record<Role, readonly Panel[]> = {
  survivor: [
    { name: "find", text: "หา USB กับสาย LAN" },
    { name: "repair", text: "กู้เซิร์ฟเวอร์ 3 เครื่อง" },
    { name: "escape", text: "หนีออกจากตึก" },
    { name: "fight", text: "หรือปราบเวรดึก", shout: ["ผั", "ว", "ะ", "!"] },
  ],
  ghost: [
    { name: "guard", text: "เฝ้าเซิร์ฟเวอร์" },
    { name: "kill", text: "กำจัดผู้รอดชีวิต", shout: ["แ", "ฮ", "ร่", "!", "!"] },
  ],
};

/**
 * Covers everything while the players are taken to where the match begins, and tells them what to do there. Then they see that
 * place, and what it is called. It is on the page from the start, so that the pictures are there when they are needed.
 */
export function Intro({ role, phase, caught, onPlay }: { role: Role; phase: Phase; caught: boolean; onPlay: () => void }) {
  const [over, setOver] = useState(true);
  if (phase === "intro" && over) setOver(false);
  return (
    <section
      className="intro"
      aria-label="สิ่งที่ต้องทำ"
      data-phase={phase}
      hidden={over}
      style={{ "--comic": `${COMIC_MS}ms` } as CSSProperties}
      onClick={onPlay}
      onAnimationEnd={({ target, currentTarget }) => target === currentTarget && setOver(true)}
    >
      <div className="intro-comic">
        {ROLES.map((side) => (
          <ol key={side} className="intro-page" data-role={side} hidden={side !== role}>
            {COMIC[side].map(({ name, text, shout }, i) => (
              <li key={name} data-panel={name} style={{ "--turn": i } as CSSProperties}>
                <img className="intro-ground" src={files[`../../assets/intro/${name}.webp`]} alt="" />
                <img className="intro-people" src={files[`../../assets/intro/${name}-front.webp`]} alt="" />
                {shout && (
                  <span className="intro-shout" aria-hidden>
                    {shout.map((letter, k) => <span key={k} data-letter={letter} />)}
                  </span>
                )}
                <p>{text}</p>
              </li>
            ))}
          </ol>
        ))}
      </div>
      <div className="intro-stage lit sign sign-large">
        <SignField picture="building" />
        <p className="sign-name">
          {IT_BUILDING.data.name}
          <small>เข้าเวร 02:14 น.</small>
        </p>
      </div>
      {/* Browsers only give the mouse to a page that somebody has clicked on. */}
      {!caught && <button type="button" className="intro-enter">คลิกเพื่อเข้าไปในตึก</button>}
    </section>
  );
}
