import { parseRoomCode, ROOM_CODE_LENGTH } from "@night-shift/shared";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ApiError, createRoom, quickMatch } from "../lib/api";
import { errorText } from "../lib/error-text";
import { ROLE_TEXT } from "../lib/role-text";
import { usePlayer } from "../lib/use-player";
import { useAccount } from "./Accounts";
import { SHEETS } from "./Binder";
import { DutySlip } from "./DutySlip";
import { FormDialog, NameDialog } from "./FormDialog";
import { LoginDialog } from "./Login";
import { useTonight } from "./Night";
import { Phrases } from "./Phrases";
import { DoorSign, SlideSign } from "./signs";
import { Volumes } from "./Volumes";

type OpenDialog = { kind: "name"; then?: () => void } | { kind: "code" } | { kind: "login" } | null;

interface MenuProps {
  /** Opens the room with this code. `isQuick` says that any other public room would do as well. */
  enterRoom: (code: string, isQuick?: boolean) => Promise<void>;
  /** Why somebody is here again who was in a room. */
  note?: string;
}

/** The launch page. */
export function Menu({ enterRoom, note }: MenuProps) {
  const { player, loadError, saveName } = usePlayer();
  const { role, choose, cameFrom } = useTonight();
  const { account, news, logOut, busy: isLeaving } = useAccount();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [error, setError] = useState<string>();
  /** What the page waits for before it goes to a room. */
  const [busy, setBusy] = useState<"creates" | "searches">();
  const files = useRef<HTMLElement>(null);

  // Whoever closes the binder is where they have opened it.
  useEffect(() => {
    const sheet = cameFrom.current;
    cameFrom.current = undefined;
    if (sheet) files.current?.querySelector<HTMLElement>(`[href="${sheet}"]`)?.focus({ preventScroll: true });
  }, [cameFrom]);

  // The server does not know it when it renders the page.
  useEffect(() => setError(note), [note]);

  async function goToRoom(how: "creates" | "searches") {
    setBusy(how);
    setError(undefined);
    try {
      const isQuick = how === "searches";
      await enterRoom((await (isQuick ? quickMatch() : createRoom())).code, isQuick);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(undefined);
    }
  }

  const mustLogIn = account?.isRequired && !account.loggedInWith;
  /** Asks for a name first when this browser has no player yet, and for a login before that where nobody plays without one. */
  const withPlayer = (action: () => void) => () => {
    if (mustLogIn) setDialog({ kind: "login" });
    else if (player) action();
    else setDialog({ kind: "name", then: action });
  };

  const message = error ?? loadError ?? news;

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
            disabled={player === undefined || busy !== undefined}
            onClick={withPlayer(() => goToRoom("searches"))}
          >
            {busy === "searches" ? "กำลังหาห้อง…" : "เล่นเลย"}
          </DoorSign>
          <DoorSign
            picture="door"
            disabled={player === undefined || busy !== undefined}
            onClick={withPlayer(() => goToRoom("creates"))}
          >
            {busy === "creates" ? "กำลังสร้างห้อง…" : "สร้างห้อง"}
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
          onClick={() => setDialog({ kind: mustLogIn && !player ? "login" : "name" })}
        />
        <nav ref={files} aria-label="แฟ้ม" className="slip-files">
          {SHEETS.map(({ to, name }) => (
            <Link key={to} to={to} state={{ away: 1 }} className="lit paper">
              {name}
            </Link>
          ))}
          {account?.loggedInWith ? (
            <button type="button" disabled={isLeaving} onClick={logOut} className="lit paper">
              ออกจากระบบ
            </button>
          ) : (
            account &&
            account.providers.length > 0 && (
              <button type="button" onClick={() => setDialog({ kind: "login" })} className="lit paper">
                ล็อกอิน
              </button>
            )
          )}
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
      {dialog?.kind === "login" && account && <LoginDialog account={account} onClose={() => setDialog(null)} />}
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
