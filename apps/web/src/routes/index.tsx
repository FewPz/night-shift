import { type Look, parseRoomCode, type Role, ROOM_CODE_LENGTH } from "@night-shift/shared";
import { ClientOnly, createFileRoute, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { FormDialog, NameDialog } from "../components/FormDialog";
import { ApiError, createRoom } from "../lib/api";
import { errorText } from "../lib/error-text";
import { LOOK_TEXT, ROLE_TEXT } from "../lib/role-text";
import { loadLook, loadPreferredRole, saveLook, savePreferredRole } from "../lib/storage";
import { usePlayer } from "../lib/use-player";

const MenuScene = lazy(() => import("../game/scene/MenuScene"));

export const Route = createFileRoute("/")({ component: Menu });

type OpenDialog = { kind: "name"; then?: () => void } | { kind: "code" } | null;

function Menu() {
  const navigate = useNavigate();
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

  const enterRoom = (code: string) => navigate({ to: "/play/$roomId", params: { roomId: code } });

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
    <main className="relative h-dvh min-h-[30rem] overflow-hidden bg-[#05090d]">
      <ClientOnly>
        <Suspense>
          <MenuScene role={role} look={look} />
        </Suspense>
      </ClientOnly>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(3_6_9/0.8),transparent_45%)]" />

      <h1 className="absolute top-6 left-6 text-3xl font-bold tracking-wide sm:top-10 sm:left-12 sm:text-5xl">
        เวรดึก
      </h1>

      <button
        type="button"
        disabled={player === undefined}
        onClick={() => setDialog({ kind: "name" })}
        className="absolute top-6 right-6 flex items-center gap-3 border-r-4 border-sky-400 bg-black/50 py-2 pr-4 pl-5 text-right hover:bg-black/70 sm:top-10 sm:right-12"
      >
        <span>
          <span className="block text-lg leading-tight font-semibold">
            {player === undefined ? "…" : (player?.name ?? "ผู้มาเยือน")}
          </span>
          <span className="block text-sm text-neutral-400">
            {player ? "เปลี่ยนชื่อ" : "ตั้งชื่อผู้เล่น"}
          </span>
        </span>
      </button>

      <nav className="absolute bottom-28 left-6 flex flex-col items-start gap-1 sm:bottom-16 sm:left-12">
        <button
          type="button"
          disabled={player === undefined || creating}
          onClick={withPlayer(openNewRoom)}
          className="py-2 text-3xl font-semibold text-white hover:text-sky-300 disabled:opacity-50 sm:text-4xl"
        >
          {creating ? "กำลังสร้างห้อง…" : "สร้างห้อง"}
        </button>
        <button
          type="button"
          disabled={player === undefined}
          onClick={withPlayer(() => setDialog({ kind: "code" }))}
          className="py-2 text-xl text-neutral-300 hover:text-sky-300 disabled:opacity-50"
        >
          เข้าห้องด้วยรหัส
        </button>
        {role === "survivor" && (
          <button
            type="button"
            onClick={switchLook}
            className="py-2 text-xl text-neutral-300 hover:text-sky-300"
          >
            ชุดนักศึกษา: {LOOK_TEXT[look]}
          </button>
        )}
        <p role="alert" className="min-h-6 max-w-xs text-sm text-red-400">
          {message}
        </p>
      </nav>

      <button
        type="button"
        onClick={switchRole}
        className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-3 px-4 py-2 text-lg whitespace-nowrap text-neutral-300 hover:text-white sm:bottom-10 sm:text-2xl"
      >
        <span>
          เล่นเป็น <strong className="font-semibold text-white">{ROLE_TEXT[role]}</strong>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden className="size-6 fill-none stroke-sky-400 stroke-2">
          <path d="M4 9h14l-4-4M20 15H6l4 4" />
        </svg>
        <span className="sr-only">กดเพื่อสลับบท</span>
      </button>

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
          className="tracking-[0.3em] uppercase"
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
