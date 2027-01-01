import { parseRoomCode, ROOM_CODE_LENGTH } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ApiError, createRoom } from "../lib/api";
import { errorText } from "../lib/error-text";
import { ROLE_TEXT } from "../lib/role-text";
import { usePlayer } from "../lib/use-player";
import { SHEETS } from "./Binder";
import { DutySlip } from "./DutySlip";
import { FormDialog, NameDialog } from "./FormDialog";
import { useTonight } from "./Night";
import { Phrases } from "./Phrases";
import { DoorSign, SlideSign } from "./signs";
import { Volumes } from "./Volumes";

/** Where "เล่นเลย" finds a room. As long as nobody is matched with others, it opens a new one. */
const findMatch = createRoom;

type OpenDialog = { kind: "name"; then?: () => void } | { kind: "code" } | null;

/** The launch page. `enterRoom` opens the room with this code. */
export function Menu({ enterRoom }: { enterRoom: (code: string) => Promise<void> }) {
  const { player, loadError, saveName } = usePlayer();
  const { role, choose, cameFrom } = useTonight();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [error, setError] = useState<string>();
  /** The sign that has been pressed, while its room is looked for. */
  const [opening, setOpening] = useState<"match" | "room">();
  const files = useRef<HTMLElement>(null);

  // Whoever closes the binder is where they have opened it.
  useEffect(() => {
    const sheet = cameFrom.current;
    cameFrom.current = undefined;
    if (sheet) files.current?.querySelector<HTMLElement>(`[href="${sheet}"]`)?.focus({ preventScroll: true });
  }, [cameFrom]);

  async function open(what: "match" | "room") {
    setOpening(what);
    setError(undefined);
    try {
      await enterRoom((await (what === "match" ? findMatch : createRoom)()).code);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setOpening(undefined);
    }
  }

  /** Asks for a name first when this browser has no player yet. */
  const withPlayer = (action: () => void) => () =>
    player ? action() : setDialog({ kind: "name", then: action });

  const message = error ?? loadError;

  return (
    <main data-role={role} className="menu">
      <h1 className="title">
        <span className="sr-only">เวรดึก</span>
      </h1>

      <nav className="directory">
        <div role="alert" className="note">
          {message && (
            <p className="paper torn">
              <Phrases text={message} />
            </p>
          )}
        </div>
        <div className="frame">
          <DoorSign
            picture="people"
            className="sign-large"
            disabled={player === undefined || opening !== undefined}
            onClick={withPlayer(() => open("match"))}
          >
            {opening === "match" ? "กำลังสร้างห้อง…" : "เล่นเลย"}
          </DoorSign>
          <DoorSign
            picture="door"
            disabled={player === undefined || opening !== undefined}
            onClick={withPlayer(() => open("room"))}
          >
            {opening === "room" ? "กำลังสร้างห้อง…" : "สร้างห้อง"}
          </DoorSign>
          <DoorSign
            picture="keypad"
            disabled={player === undefined}
            onClick={withPlayer(() => setDialog({ kind: "code" }))}
          >
            เข้าห้องด้วยรหัส
          </DoorSign>
          <Volumes />
        </div>
      </nav>

      <div className="role-switch frame">
        <SlideSign
          caption="เล่นเป็น"
          words={[ROLE_TEXT.survivor, ROLE_TEXT.ghost]}
          shown={role === "survivor" ? 0 : 1}
          action="สลับบท"
          className="role-sign"
          onSlide={() => choose({ role: role === "ghost" ? "survivor" : "ghost" })}
        />
      </div>

      <div className="slip">
        <DutySlip
          player={player}
          loading={player === undefined && !loadError}
          onClick={() => setDialog({ kind: "name" })}
        />
        <nav ref={files} aria-label="แฟ้ม" className="slip-files">
          {SHEETS.map(({ to, name }) => (
            <Link key={to} to={to} state={{ away: 1 }} className="lit paper">
              {name}
            </Link>
          ))}
        </nav>
      </div>

      {dialog?.kind === "name" && (
        <NameDialog
          initialValue={player?.name}
          onCancel={() => setDialog(null)}
          onSubmit={async (name) => {
            await saveName(name);
            setDialog(null);
            dialog.then?.();
          }}
        />
      )}
      {dialog?.kind === "code" && (
        <FormDialog
          title="เข้าห้องด้วยรหัส"
          label={`รหัสห้อง ${ROOM_CODE_LENGTH} ตัว`}
          submitText="เข้าห้อง"
          boxes={ROOM_CODE_LENGTH}
          onCancel={() => setDialog(null)}
          onSubmit={async (value) => {
            const code = parseRoomCode(value);
            if (!code) throw new ApiError("room-not-found");
            await enterRoom(code);
          }}
        />
      )}
    </main>
  );
}
