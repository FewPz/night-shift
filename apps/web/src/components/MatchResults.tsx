import { hasWon, type KeptLife, KINDS, type MatchEnd, MOST_OF_A_KIND, type Role } from "@night-shift/shared";
import type { MatchResult } from "@night-shift/shared/net";
import { useId } from "react";
import type { MatchSession } from "../game/match/match-session";
import { ROLE_TEXT } from "../lib/role-text";
import { KIND_TEXT } from "../lib/score-text";

export const END_TEXT: Readonly<Record<MatchEnd, string>> = {
  "ghost-left": "เวรดึกหายไป เกมนี้ถูกยกเลิก",
  "ghost-beaten": "เวรดึกถูกกำจัด ผู้รอดชีวิตชนะ",
  escaped: "มีคนหนีออกไปได้",
  "all-dead": "ไม่มีใครรอด เวรดึกชนะ",
  "time-up": "หมดเวลา",
};
/** What became of somebody, also in matches of earlier rules. */
export const fateOf = ({ role, life }: { role: Role; life: KeptLife }, end: MatchEnd): string => {
  if (role === "ghost") return end === "ghost-beaten" ? "ถูกกำจัด" : end === "ghost-left" ? "หายไป" : "ยังเข้าเวรอยู่";
  return { up: "ยังอยู่ในตึก", down: "ล้มอยู่ในตึก", dead: "ตาย", escaped: "หนีออกไปได้" }[life];
};
/** Both sides, with whoever has the most at the top of theirs. Survivors come first if anybody of them has won. */
const sidesOf = ({ end, players }: MatchResult) => {
  const sides = (["survivor", "ghost"] as const).map((role) => ({ role, cast: players.filter((player) => player.role === role).sort((a, b) => b.score - a.score) }));
  return sides[0]!.cast.some((player) => hasWon(player, end)) ? sides : sides.reverse();
};

/** Closing it before it leaves the page gives the focus back. */
function showDialog(dialog: HTMLDialogElement) {
  dialog.showModal();
  return () => dialog.close();
}

/** How a match ended, and what everybody has earned in it. */
export function MatchResults({ session, result, onClose: close }: { session: MatchSession; result: MatchResult; onClose: () => void }) {
  const id = useId();
  return (
    <dialog ref={showDialog} aria-labelledby={`${id}-title`} onCancel={close} className="form results paper">
      <h2 id={`${id}-title`} className="form-title">{END_TEXT[result.end]}</h2>
      {sidesOf(result).map(({ role, cast }) => (
        <table key={role} className="filled-in marks">
          <thead>
            <tr>
              <th scope="col">{ROLE_TEXT[role]}</th>
              {KINDS[role].map((kind) => (
                <th key={kind} scope="col">{KIND_TEXT[kind]}</th>
              ))}
              <th scope="col">รวม</th>
            </tr>
          </thead>
          <tbody>
            {cast.map((player) => (
              <tr key={player.id} data-role={role} data-life={player.life}>
                <th scope="row">
                  {player.name}
                  {player.id === session.selfId && " (คุณ)"}
                  <small>{fateOf(player, result.end)}</small>
                </th>
                {player.parts.map((part, i) => (
                  <td key={i} data-full={part === MOST_OF_A_KIND || undefined}>{part || "–"}</td>
                ))}
                <td>{player.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      <p className="marks-note">ช่องละไม่เกิน {MOST_OF_A_KIND} คะแนน</p>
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
