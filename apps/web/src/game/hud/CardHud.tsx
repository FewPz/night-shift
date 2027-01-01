import { recoveryOf } from "@night-shift/shared";
import { type CSSProperties, useEffect, useState } from "react";
import frame from "../../assets/hud/frame.webp";
import type { MatchSession, RosterEntry } from "../match/match-session";
import { ink } from "./Portrait";

/** Looks up a few times a second for how many seconds the card of somebody is still there. */
function useLeft(session: MatchSession, ownerId: string): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const look = () => setLeft(session.cards.get(ownerId)?.left ?? 0);
    look();
    const timer = setInterval(look, 200);
    return () => clearInterval(timer);
  }, [session, ownerId]);
  return left;
}

/** The card of a friend in the hand of the player. It takes the place of their item, which is on their back meanwhile. */
export function HeldCard({ session, owner }: { session: MatchSession; owner: RosterEntry | undefined }) {
  const left = useLeft(session, owner?.id ?? "");
  return (
    <div className="hud-item hud-card">
      <div>
        <span className="ink" style={ink(frame)}>
          <svg viewBox="0 0 48 32" role="img" aria-label="บัตรนักศึกษาของเพื่อน">
            <rect x="1.5" y="1.5" width="45" height="29" rx="4" />
            <path d="M6 9H18V26H6ZM12 11.5A3 3 0 1 0 12 17.5A3 3 0 1 0 12 11.5ZM7.4 25C7.4 17.8 16.6 17.8 16.6 25ZM22 10H42V13H22ZM22 16H38V18.4H22ZM22 21H42V26H22Z" fillRule="evenodd" />
          </svg>
        </span>
        <b role="timer" aria-label="บัตรจะดับในกี่วินาที">{left}</b>
      </div>
      <dl>
        <div>
          <dt><kbd>E</kbd></dt>
          <dd>กู้คืน {owner?.name} ที่จอ</dd>
        </div>
        <div>
          <dt><kbd>G</kbd></dt>
          <dd>วางลง</dd>
        </div>
      </dl>
    </div>
  );
}

/** What becomes of the player who has died, as long as somebody can still bring them back. */
export function Hopes({ session, self, roster }: { session: MatchSession; self: RosterEntry; roster: readonly RosterEntry[] }) {
  const left = useLeft(session, self.id);
  const carrier = roster.find(({ card }) => card === self.id);
  if (carrier?.doing === "recovers") {
    return (
      <div className="hud-message">
        <p role="status">{carrier.name} กำลังกู้คืนคุณ</p>
        <span className="hud-bar"><span className="hud-recovers" style={{ "--takes": `${recoveryOf(carrier.perk).ms}ms` } as CSSProperties} /></span>
      </div>
    );
  }
  return (
    <div className="hud-message">
      <p role="status">{carrier ? `${carrier.name} กำลังพาบัตรของคุณไปที่จอ` : "คุณตายแล้ว เพื่อนยังเก็บบัตรของคุณไปกู้คืนที่จอได้"} อีก {left} วินาที</p>
    </div>
  );
}
