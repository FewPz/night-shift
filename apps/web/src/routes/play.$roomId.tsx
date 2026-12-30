import { parseRoomCode } from "@night-shift/shared";
import { IT_BUILDING, roomAt } from "@night-shift/shared/map";
import { Canvas } from "@react-three/fiber";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CustomToneMapping } from "three";
import { NameDialog } from "../components/FormDialog";
import { Lobby } from "../components/Lobby";
import { MatchEnding, useEnding } from "../components/MatchEnding";
import { MatchMenu } from "../components/MatchMenu";
import { MatchResults } from "../components/MatchResults";
import { Phrases } from "../components/Phrases";
import { type AlarmsHandle, BoxAlarms } from "../game/boxes/BoxAlarms";
import { type BarHandle, OpeningBar } from "../game/boxes/OpeningBar";
import { type PromptHandle, SearchPrompt } from "../game/boxes/SearchPrompt";
import { type RingHandle, SkillRing } from "../game/boxes/SkillRing";
import { type ActionHandle, ActionHint } from "../game/hud/ActionHint";
import { Choice, type ChoiceHandle } from "../game/hud/Choice";
import { Intro } from "../game/hud/Intro";
import { MatchHud } from "../game/hud/MatchHud";
import { type LabelHandle, ThingLabel } from "../game/hud/ThingLabel";
import { connectToMatch } from "../game/match/connect";
import { MatchSession } from "../game/match/match-session";
import { useNumbers } from "../game/match/numbers";
import { Backdrop } from "../game/menu/Backdrop";
import { catchMouse } from "../game/mouse-look";
import { type CardHandle, CommandCard } from "../game/racks/CommandCard";
import { FOV } from "../game/scene/camera";
import { MatchScene, type NamesHandle } from "../game/scene/MatchScene";
import { errorText } from "../lib/error-text";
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

const onCatch = (changed: () => void) => {
  document.addEventListener("pointerlockchange", changed);
  return () => document.removeEventListener("pointerlockchange", changed);
};

function MatchView({ session }: { session: MatchSession }) {
  const { status, roster, phase, startsIn } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const waits = phase === "waiting";
  const ending = useEnding(session, phase);
  /** The scene after a match, and the words after that, cover all else. */
  const covered = ending !== undefined && ending.stage !== "results";
  const faces = useNumbers(roster);
  const caught = useSyncExternalStore(onCatch, () => document.pointerLockElement !== null);
  const [drawn, setDrawn] = useState(false);
  const show = useCallback(() => setDrawn(true), []);
  const [prompt, ring] = [useRef<PromptHandle>(null), useRef<RingHandle>(null)];
  const [bar, alarms] = [useRef<BarHandle>(null), useRef<AlarmsHandle>(null)];
  const [hint, card, names] = [useRef<ActionHandle>(null), useRef<CardHandle>(null), useRef<NamesHandle>(null)];
  const [choice, label] = [useRef<ChoiceHandle>(null), useRef<LabelHandle>(null)];
  const [page] = useState({ prompt, ring, bar, alarms, hint, choice, label, card, names });
  const surface = useRef<HTMLCanvasElement>(null);
  const play = useCallback(() => surface.current && void catchMouse(surface.current).catch(() => {}), []);

  useEffect(() => {
    if (import.meta.env.DEV) window.__matchSession = session;
  }, [session]);
  // The browser may refuse that as long as nobody clicks, but not after a match in which it was caught.
  useEffect(() => {
    if (phase === "intro") play();
  }, [phase, play]);

  if (status === "ended") return <Notice text="การเชื่อมต่อกับห้องสิ้นสุดแล้ว" retry />;
  if (status === "moved") {
    return <Notice text="คุณเปิดห้องนี้ในแท็บหรือหน้าต่างอื่นอยู่" retry="เล่นในแท็บนี้แทน" />;
  }
  return (
    <main className="fixed inset-0 bg-night">
      <Canvas
        ref={surface}
        shadows="percentage"
        dpr={1}
        camera={{ fov: FOV, near: 0.08, far: 140 }}
        gl={{ toneMapping: CustomToneMapping }}
        className="scene"
        data-blurred={roster.some(({ isSelf, blurred }) => isSelf && blurred) || undefined}
      >
        <MatchScene session={session} roster={roster} waits={waits} arrives={phase === "intro"} ending={ending?.stage === "scene" ? ending.scene : undefined} finale={session.finale} page={page} onReady={show} />
      </Canvas>
      <SearchPrompt ref={prompt} />
      <SkillRing ref={ring} />
      <OpeningBar ref={bar} />
      <CommandCard ref={card} />
      <BoxAlarms ref={alarms} />
      <ThingLabel ref={label} />
      <ActionHint ref={hint} />
      <Choice ref={choice} />
      {phase === "playing" && !covered && <CurrentRoom session={session} />}
      {drawn && !covered && <MatchHud session={session} faces={faces} />}
      {!drawn ? (
        <div className="absolute inset-0">
          <Notice text="กำลังเข้าไปในตึก…" waiting />
        </div>
      ) : covered ? null : waits ? (
        <Lobby session={session} roster={roster} faces={faces} startsIn={startsIn} names={names} />
      ) : (
        <MatchMenu session={session} roster={roster} hidden={caught || phase === "intro"} onPlay={play} />
      )}
      {drawn && ending && (covered
        ? <MatchEnding ending={ending} />
        : <MatchResults session={session} result={ending.result} onClose={ending.close} />)}
      <Intro role={roster.find(({ isSelf }) => isSelf)?.role ?? "survivor"} phase={phase} caught={caught} onPlay={play} />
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

/** Names the room that the player has just come into. Looked up a few times a second, not every frame. */
function CurrentRoom({ session }: { session: MatchSession }) {
  const [name, setName] = useState("");
  useEffect(() => {
    const pose = { x: 0, y: 0, z: 0, yaw: 0 };
    const timer = setInterval(() => {
      if (session.readPose(session.selfId, pose)) setName(roomAt(IT_BUILDING.data, pose)?.name ?? "");
    }, 250);
    return () => clearInterval(timer);
  }, [session]);
  // A new element for every room, so that it fades from the beginning.
  return name && <p key={name} className="room-name">{name}</p>;
}

/** Something to wait for, or that went wrong, in front of the picture of the launch page. */
function Notice({
  text,
  retry,
  waiting,
}: {
  text: string;
  /** Offers to load the page again, under this name if it is a text. */
  retry?: boolean | string;
  waiting?: boolean;
}): ReactNode {
  const role = loadPreferredRole();
  return (
    <main data-role={role} className="menu">
      <Backdrop role={role} />
      <div className="notice">
        <div className="paper torn">
          <p role={waiting ? "status" : "alert"}>
            <Phrases text={text} />
          </p>
          {!waiting && (
            <div className="notice-actions">
              {retry && (
                <button type="button" onClick={() => window.location.reload()}>
                  {typeof retry === "string" ? retry : "ลองใหม่"}
                </button>
              )}
              <Link to="/">กลับหน้าแรก</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
