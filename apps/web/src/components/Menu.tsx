import { type Look, parseRoomCode, type Role, ROOM_CODE_LENGTH } from "@night-shift/shared";
import { CatchBoundary, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { Backdrop } from "../game/menu/Backdrop";
import { ApiError, createRoom } from "../lib/api";
import { errorText } from "../lib/error-text";
import { LOOK_TEXT, ROLE_TEXT } from "../lib/role-text";
import { loadLook, loadPreferredRole, saveLook, savePreferredRole } from "../lib/storage";
import { usePlayer } from "../lib/use-player";
import { DutySlip } from "./DutySlip";
import { FormDialog, NameDialog } from "./FormDialog";
import { Phrases } from "./Phrases";
import { DoorSign, SlideSign } from "./signs";
import { Volumes } from "./Volumes";

const MenuScene = lazy(() => import("../game/scene/MenuScene"));

type OpenDialog = { kind: "name"; then?: () => void } | { kind: "code" } | null;

/** The launch page. `enterRoom` opens the room with this code. */
export function Menu({ enterRoom }: { enterRoom: (code: string) => Promise<void> }) {
  const { player, loadError, saveName } = usePlayer();
  const [role, setRole] = useState<Role>("survivor");
  const [look, setLook] = useState<Look>("trousers");
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [error, setError] = useState<string>();
  const [creating, setCreating] = useState(false);

  // Storage is not available while the server renders the page.
  useEffect(() => {
    setRole(loadPreferredRole());
    setLook(loadLook());
  }, []);

  async function openNewRoom() {
    setCreating(true);
    setError(undefined);
    try {
      await enterRoom((await createRoom()).code);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setCreating(false);
    }
  }

  function switchRole() {
    const next = role === "ghost" ? "survivor" : "ghost";
    setRole(next);
    savePreferredRole(next);
  }

  function switchLook() {
    const next = look === "skirt" ? "trousers" : "skirt";
    setLook(next);
    saveLook(next);
  }

  /** Asks for a name first when this browser has no player yet. */
  const withPlayer = (action: () => void) => () =>
    player ? action() : setDialog({ kind: "name", then: action });

  const message = error ?? loadError;

  return (
    <main data-role={role} className="menu">
      <Backdrop role={role} />
      <ClientOnly>
        {/* The still picture stays when the scene cannot be loaded. */}
        <CatchBoundary getResetKey={() => "scene"} errorComponent={() => null}>
          <Suspense>
            <MenuScene role={role} look={look} />
          </Suspense>
        </CatchBoundary>
      </ClientOnly>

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
            picture="door"
            className="sign-large"
            disabled={player === undefined || creating}
            onClick={withPlayer(openNewRoom)}
          >
            {creating ? "กำลังสร้างห้อง…" : "สร้างห้อง"}
          </DoorSign>
          <DoorSign
            picture="keypad"
            disabled={player === undefined}
            onClick={withPlayer(() => setDialog({ kind: "code" }))}
          >
            เข้าห้องด้วยรหัส
          </DoorSign>
          {role === "survivor" ? (
            <SlideSign
              picture="uniform"
              caption="ชุดนักศึกษา"
              words={[LOOK_TEXT.trousers, LOOK_TEXT.skirt]}
              shown={look === "trousers" ? 0 : 1}
              action="เปลี่ยน"
              onSlide={switchLook}
            />
          ) : (
            <div className="empty-slot" />
          )}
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
          onSlide={switchRole}
        />
      </div>

      <div className="slip">
        <DutySlip
          player={player}
          loading={player === undefined && !loadError}
          onClick={() => setDialog({ kind: "name" })}
        />
        <nav aria-label="แฟ้ม" className="slip-files">
          <a href="/profile" className="lit paper">ประวัติของคุณ</a>
          <a href="/leaderboard" className="lit paper">ตารางอันดับ</a>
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
