import { IT_BUILDING, roomAt } from "@night-shift/shared/map";
import { MATCH_PLAYER_COUNT, parseRoomCode, type Role } from "@night-shift/shared";
import { Canvas } from "@react-three/fiber";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { NameDialog } from "../components/FormDialog";
import { connectToMatch } from "../game/match/connect";
import { MatchSession, type RosterEntry } from "../game/match/match-session";
import { MatchScene } from "../game/scene/MatchScene";
import { errorText } from "../lib/error-text";
import { ROLE_TEXT } from "../lib/role-text";
import { loadLook, loadPreferredRole } from "../lib/storage";
import { usePlayer } from "../lib/use-player";

export const Route = createFileRoute("/play/$roomId")({
  // WebGL, WASM and the player's session only exist in the browser.
  ssr: false,
  component: PlayPage,
});

/** `roomId` in the address is the short room code that players share. */
function PlayPage() {
  const code = parseRoomCode(Route.useParams().roomId);
  const { player, loadError, saveName } = usePlayer();

  if (!code) return <Notice text="ไม่พบห้องนี้ ตรวจสอบรหัสอีกครั้ง" />;
  if (loadError) return <Notice text={loadError} retry />;
  if (player === undefined) return <Notice text="กำลังโหลด…" waiting />;
  if (player === null) return <NameDialog onSubmit={saveName} />;
  return <Match key={code} code={code} />;
}

function Match({ code }: { code: string }) {
  const [session, setSession] = useState<MatchSession>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    let joined: MatchSession | undefined;

    async function start() {
      try {
        const room = await connectToMatch(code, {
          preferredRole: loadPreferredRole(),
          look: loadLook(),
        });
        joined = await MatchSession.create(code, room);
        if (active) setSession(joined);
        else joined.dispose();
      } catch (cause) {
        if (active) setError(errorText(cause));
      }
    }

    // Deferred so that React's development double mount does not take two seats.
    const timer = setTimeout(start);
    return () => {
      active = false;
      clearTimeout(timer);
      joined?.dispose();
    };
  }, [code]);

  if (error) return <Notice text={error} retry />;
  if (!session) return <Notice text="กำลังเข้าห้อง…" waiting />;
  return <MatchView session={session} />;
}

declare global {
  interface Window {
    /** Lets the end-to-end tests read positions. Development builds only. */
    __matchSession?: MatchSession;
  }
}

function MatchView({ session }: { session: MatchSession }) {
  const { status, roster } = useSyncExternalStore(session.subscribe, session.getSnapshot);

  useEffect(() => {
    if (import.meta.env.DEV) window.__matchSession = session;
  }, [session]);

  if (status === "ended") return <Notice text="การเชื่อมต่อกับห้องสิ้นสุดแล้ว" retry />;
  if (status === "moved") {
    return <Notice text="คุณเปิดห้องนี้ในแท็บหรือหน้าต่างอื่นอยู่" retry="เล่นในแท็บนี้แทน" />;
  }
  return (
    <main className="fixed inset-0 bg-[#0a0f15]">
      <Canvas shadows="percentage" dpr={[1, 1.5]} camera={{ fov: 60, near: 0.1, far: 60 }}>
        <MatchScene session={session} roster={roster} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 sm:p-8">
        <div className="flex items-start justify-between gap-6">
          <Roster session={session} roster={roster} />
          <CurrentRoom session={session} />
          <Invite code={session.code} />
        </div>
        <p className="self-center bg-black/50 px-4 py-2 text-center text-neutral-300">
          คลิกที่ฉากเพื่อหมุนกล้อง · WASD เดิน · Shift วิ่ง · F ไฟฉาย · Esc ปล่อยเมาส์
        </p>
      </div>
      {status === "reconnecting" && (
        <p
          role="status"
          className="absolute inset-0 flex items-center justify-center bg-black/60 text-2xl"
        >
          การเชื่อมต่อหลุด กำลังกลับเข้าห้อง…
        </p>
      )}
    </main>
  );
}

function Roster({ session, roster }: { session: MatchSession; roster: readonly RosterEntry[] }) {
  const ghostTaken = roster.some((player) => player.role === "ghost");
  return (
    <section className="w-72 bg-black/50 text-lg p-4">
      <h2 className="text-neutral-400">
        ผู้เล่น {roster.length}/{MATCH_PLAYER_COUNT}
      </h2>
      <ul className="mt-2 flex flex-col gap-2">
        {roster.map((player) => (
          <li key={player.id} className={player.connected ? "" : "opacity-50"}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate font-medium">
                {player.name}
                {player.isSelf && <span className="text-neutral-400"> (คุณ)</span>}
              </span>
              <span
                className={`shrink-0 text-sm ${player.role === "ghost" ? "text-sky-300" : "text-neutral-400"}`}
              >
                {player.connected ? ROLE_TEXT[player.role] : "หลุด"}
              </span>
            </span>
            {player.isSelf && (
              <RoleButton
                role={player.role}
                ghostTaken={ghostTaken}
                onChange={(role) => session.setRole(role)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Names the room the player is in. Looked up a few times a second, not every frame. */
function CurrentRoom({ session }: { session: MatchSession }) {
  const [name, setName] = useState("");
  useEffect(() => {
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    const timer = setInterval(() => {
      if (session.readPose(session.selfId, pose)) setName(roomAt(IT_BUILDING.data, pose)?.name ?? "");
    }, 250);
    return () => clearInterval(timer);
  }, [session]);
  return <p className="bg-black/50 px-4 py-2 text-xl font-medium empty:hidden">{name}</p>;
}

function RoleButton({
  role,
  ghostTaken,
  onChange,
}: {
  role: Role;
  ghostTaken: boolean;
  onChange: (role: Role) => void;
}) {
  const next = role === "ghost" ? "survivor" : "ghost";
  const blocked = next === "ghost" && ghostTaken;
  return (
    <button
      type="button"
      disabled={blocked}
      onClick={() => onChange(next)}
      className="pointer-events-auto mt-1 text-sky-400 underline underline-offset-4 hover:text-sky-200 disabled:text-neutral-500 disabled:no-underline"
    >
      {blocked ? "มีคนเล่นเป็นผีแล้ว" : `เปลี่ยนเป็น${ROLE_TEXT[next]}`}
    </button>
  );
}

function Invite({ code }: { code: string }) {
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
    <section className="bg-black/50 p-4 text-right">
      <h2 className="text-neutral-400">รหัสห้อง</h2>
      <p className="text-3xl font-semibold tracking-[0.2em] select-text">{code}</p>
      <button
        type="button"
        onClick={copyLink}
        className="pointer-events-auto mt-1 text-sky-400 underline underline-offset-4 hover:text-sky-200"
      >
        {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์ชวนเพื่อน"}
      </button>
      {copied === false && <p className="text-sm text-red-400">คัดลอกไม่ได้ ส่งรหัสห้องแทนได้เลย</p>}
    </section>
  );
}

function Notice({
  text,
  retry,
  waiting,
}: {
  text: ReactNode;
  /** Offers to load the page again, under this name if it is a text. */
  retry?: boolean | string;
  waiting?: boolean;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      <p role={waiting ? "status" : "alert"} className="text-2xl">
        {text}
      </p>
      {!waiting && (
        <div className="flex gap-6">
          {retry && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="text-sky-400 underline underline-offset-4"
            >
              {typeof retry === "string" ? retry : "ลองใหม่"}
            </button>
          )}
          <Link to="/" className="text-neutral-300 underline underline-offset-4">
            กลับหน้าแรก
          </Link>
        </div>
      )}
    </main>
  );
}
