import type { Fate, MatchEnd, Role } from "@night-shift/shared";
import type { MatchResult } from "@night-shift/shared/net";
import { useEffect, useId, useState } from "react";
import type { MatchSession } from "../game/match/match-session";
import { ROLE_TEXT } from "../lib/role-text";

export const END_TEXT: Readonly<Record<MatchEnd, string>> = {
  "ghost-left": "เวรดึกหายไป เกมนี้ถูกยกเลิก",
  "ghost-beaten": "เวรดึกถูกกำจัด ผู้รอดชีวิตชนะ",
  escaped: "มีคนหนีออกไปได้",
  "all-dead": "ไม่มีใครรอด เวรดึกชนะ",
  "time-up": "หมดเวลา",
};
type Result = MatchResult["players"][number];
/** What became of somebody. */
export const fateOf = ({ role, life }: Fate, end: MatchEnd): string => {
  if (role === "ghost") return end === "ghost-beaten" ? "ถูกกำจัด" : end === "ghost-left" ? "หายไป" : "ยังเข้าเวรอยู่";
  return { up: "ยังอยู่ในตึก", down: "ล้มอยู่ในตึก", dead: "ตาย", escaped: "หนีออกไปได้" }[life];
};
/** The side that won comes first, and on it whoever has the most. */
const inOrder = (players: readonly Result[]): Result[] => {
  const best = (side: Role) => Math.max(0, ...players.filter(({ role }) => role === side).map(({ score }) => score));
  return [...players].sort((a, b) => (a.role === b.role ? b.score - a.score : best(b.role) - best(a.role)));
};

/** Closing it before it leaves the page gives the focus back. */
function showDialog(dialog: HTMLDialogElement) {
  dialog.showModal();
  return () => dialog.close();
}

/** How a match ended, and what everybody has earned in it. It stays until it is closed, or until the next match begins. */
export function MatchResults({ session, plays }: { session: MatchSession; plays: boolean }) {
  const [result, setResult] = useState<MatchResult>();
  const id = useId();
  useEffect(() => session.onMatchOver((over) => {
    // Nobody can click on anything without their mouse.
    document.exitPointerLock();
    setResult(over);
  }), [session]);
  useEffect(() => {
    if (plays) setResult(undefined);
  }, [plays]);
  if (!result) return null;
  const close = () => setResult(undefined);
  return (
    <dialog ref={showDialog} aria-labelledby={`${id}-title`} onCancel={close} className="form results paper">
      <h2 id={`${id}-title`} className="form-title">{END_TEXT[result.end]}</h2>
      <table className="filled-in">
        <thead>
          <tr>
            <th scope="col">ชื่อ</th>
            <th scope="col">ผล</th>
            <th scope="col">คะแนน</th>
          </tr>
        </thead>
        <tbody>
          {inOrder(result.players).map((player) => (
            <tr key={player.id} data-role={player.role} data-life={player.life}>
              <th scope="row">
                {player.name}
                {player.id === session.selfId && " (คุณ)"}
                <small>{ROLE_TEXT[player.role]}</small>
              </th>
              <td>{fateOf(player, result.end)}</td>
              <td>{player.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="form-actions">
        {/* A dialog gives the focus to whatever comes first. */}
        <button type="button" onClick={close} className="stamp order-1">
          <span className="stamp-ink">ตกลง</span>
        </button>
        {/* In another tab, because whoever leaves this one loses their place in the room. */}
        <a href="/profile" target="_blank" className="form-cancel">ประวัติของคุณ</a>
        <a href="/leaderboard" target="_blank" className="form-cancel">ตารางอันดับ</a>
      </div>
    </dialog>
  );
}
