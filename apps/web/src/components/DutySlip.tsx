import type { CSSProperties } from "react";
import type { Player } from "../lib/api";

const letters = new Intl.Segmenter("th", { granularity: "grapheme" });

interface DutySlipProps {
  player: Player | null | undefined;
  loading: boolean;
  onClick: () => void;
}

/**
 * The end of the roster for the night shift, under the last entry of the man who vanished. The pen has
 * crossed out whoever does not play: him, or the player who takes the part of the ghost.
 */
export function DutySlip({ player, loading, onClick }: DutySlipProps) {
  const name = player?.name ?? "";
  const length = Math.max(1, [...letters.segment(name)].length);
  return (
    <button type="button" disabled={player === undefined} onClick={onClick} className="w-full text-left">
      <span className="slip-sheet lit paper torn">
        <span className="slip-head">เวรคืนนี้</span>
        <span aria-hidden className="slip-row">
          <span className="slip-arun">อรุณ</span>
        </span>
        <span className="slip-row" style={{ "--letters": length } as CSSProperties}>
          <span className="slip-player">{name}</span>
        </span>
        <span className="slip-action">
          {player === undefined ? loading && "…" : player ? "เปลี่ยนชื่อ" : "ตั้งชื่อผู้เล่น"}
        </span>
      </span>
    </button>
  );
}
