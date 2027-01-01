import { parseRoomCode, QUICK_MATCH } from "@night-shift/shared";
import { IT_BUILDING, roomAt } from "@night-shift/shared/map";
import { Canvas } from "@react-three/fiber";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CustomToneMapping } from "three";
import { failedLogin } from "../components/Accounts";
import { NameDialog } from "../components/FormDialog";
import { LiftRide } from "../components/LiftRide";
import { LoginDialog } from "../components/Login";
import { Lobby } from "../components/Lobby";
import { MatchEnding, useEnding } from "../components/MatchEnding";
import { MatchMenu } from "../components/MatchMenu";
import { MatchResults } from "../components/MatchResults";
import { Phrases } from "../components/Phrases";
import { further, type RideStep } from "../components/ride";
import { type AlarmsHandle, BoxAlarms } from "../game/boxes/BoxAlarms";
import { type BarHandle, OpeningBar } from "../game/boxes/OpeningBar";
import { type PromptHandle, SearchPrompt } from "../game/boxes/SearchPrompt";
import { type RingHandle, SkillRing } from "../game/boxes/SkillRing";
import { type ActionHandle, ActionHint } from "../game/hud/ActionHint";
import { Intro } from "../game/hud/Intro";
import { MatchHud } from "../game/hud/MatchHud";
import { PinMarks, type PinsHandle } from "../game/hud/PinMarks";
import { type LabelHandle, ThingLabel } from "../game/hud/ThingLabel";
import { connectToMatch } from "../game/match/connect";
import { MatchSession } from "../game/match/match-session";
import { useNumbers } from "../game/match/numbers";
import { Backdrop } from "../game/menu/Backdrop";
import { catchMouse } from "../game/mouse-look";
import { type CardHandle, CommandCard } from "../game/racks/CommandCard";
import { FOV } from "../game/scene/camera";
import { MatchScene, type NamesHandle } from "../game/scene/MatchScene";
import { type Account, fetchAccount, quickMatch } from "../lib/api";
import { errorText, isRoomGone } from "../lib/error-text";
import { loadLook, loadPerk, loadPreferredRole } from "../lib/storage";
import { usePlayer } from "../lib/use-player";

export const Route = createFileRoute("/play/$roomId")({
  // WebGL, WASM and the player's session only exist in the browser.
  ssr: false,
  component: PlayPage,
});

/** `roomId` in the address is the short room code that players share. */
function PlayPage() {
  const code = parseRoomCode(Route.useParams().roomId);
  if (!code) return <Notice text="ไม่พบห้องนี้ ตรวจสอบรหัสอีกครั้ง" />;
  return <Entrance key={code} code={code} />;
}

/** Says how far the page has got, or that there is nothing more to wait for because something went wrong. */
type OnStep = (step: RideStep | "wrong") => void;

/** Nobody sees how a room is loaded: until it can be seen they ride in a lift, which stays the same all the time. */
function Entrance({ code }: { code: string }) {
  const { player, loadError, saveName } = usePlayer();
  const [step, setStep] = useState<RideStep | "wrong">("player");
  const [news] = useState(failedLogin);
  /** Null if the api does not tell. It refuses whoever has to log in then. */
  const [account, setAccount] = useState<Account | null>();
  const navigate = useNavigate();
  useEffect(() => {
    fetchAccount().then(setAccount, () => setAccount(null));
  }, []);
  const go = useCallback<OnStep>((next) => setStep((now) => (now === "wrong" || next === "wrong" ? "wrong" : further(now, next))), []);

  if (loadError) return <Notice text={loadError} retry />;
  if (account?.isRequired && !account.loggedInWith) {
    return (
      <main className="menu">
        <Backdrop role={loadPreferredRole()} />
        <LoginDialog account={account} place={{ page: "home", room: code }} news={news} onClose={() => void navigate({ to: "/" })} />
      </main>
    );
  }
  return (
    <>
      {player && account !== undefined && <Match code={code} onStep={go} />}
      {step !== "wrong" && <LiftRide step={step} />}
      {player === null && account !== undefined && <NameDialog onSubmit={saveName} />}
    </>
  );
}

function Match({ code, onStep }: { code: string; onStep: OnStep }) {
  const [session, setSession] = useState<MatchSession>();
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  /** Only from when they came: the address changes before this page is gone, and nobody should join again for that. */
  const [before] = useState(useLocation({ select: ({ state }) => state.tries }));

  useEffect(() => {
    let active = true;
    let joined: MatchSession | undefined;
    /** How many rooms had no place any more, for somebody who wants to play with anybody. */
    let tries = before;

    async function start() {
      try {
        const room = await connectToMatch(code, {
          preferredRole: loadPreferredRole(),
          look: loadLook(),
          perk: loadPerk(),
        });
        joined = await MatchSession.create(code, room);
        if (active) setSession(joined);
        else joined.dispose();
      } catch (cause) {
        if (active) await lookFurther(cause).catch((cause: unknown) => active && setError(errorText(cause)));
      }
    }
    /** Goes to another room if this one was filled meanwhile. Nothing else that goes wrong is better there. */
    async function lookFurther(cause: unknown) {
      if (tries === undefined || !isRoomGone(cause)) throw cause;
      if (tries >= QUICK_MATCH.tries) {
        // If they want to try again, it counts from the beginning.
        await navigate({ to: "/play/$roomId", params: { roomId: code }, state: { tries: 0 }, replace: true });
        throw cause;
      }
      tries++;
      const { code: roomId } = await quickMatch();
      if (!active) return;
      if (roomId === code) await start();
      else await navigate({ to: "/play/$roomId", params: { roomId }, state: { tries }, replace: true });
    }

    // Deferred so that React's development double mount does not take two seats.
    const timer = setTimeout(start);
    return () => {
      active = false;
      clearTimeout(timer);
      joined?.dispose();
    };
  }, [code, before, navigate]);

  useEffect(() => onStep(error ? "wrong" : session ? "files" : "room"), [error, session, onStep]);

  if (error) return <Notice text={error} retry />;
  return session && <MatchView session={session} onStep={onStep} />;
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

function MatchView({ session, onStep }: { session: MatchSession; onStep: OnStep }) {
  const { status, roster, phase, isPublic, startsIn } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const waits = phase === "waiting";
  const ending = useEnding(session, phase);
  /** The scene after a match, and the words after that, cover all else. */
  const covered = ending !== undefined && ending.stage !== "results";
  const faces = useNumbers(roster);
  const caught = useSyncExternalStore(onCatch, () => document.pointerLockElement !== null);
  const [drawn, setDrawn] = useState(false);
  const load = useCallback(() => onStep("graphics"), [onStep]);
  const show = useCallback(() => {
    setDrawn(true);
    onStep("there");
  }, [onStep]);
  const [prompt, ring] = [useRef<PromptHandle>(null), useRef<RingHandle>(null)];
  const [bar, alarms, marks] = [useRef<BarHandle>(null), useRef<AlarmsHandle>(null), useRef<AlarmsHandle>(null)];
  const [hint, card, names] = [useRef<ActionHandle>(null), useRef<CardHandle>(null), useRef<NamesHandle>(null)];
  const [label, pins] = [useRef<LabelHandle>(null), useRef<PinsHandle>(null)];
  const [page] = useState({ prompt, ring, bar, alarms, marks, pins, hint, label, card, names });
  const surface = useRef<HTMLCanvasElement>(null);
  const play = useCallback(() => surface.current && void catchMouse(surface.current).catch(() => {}), []);

  useEffect(() => {
    if (import.meta.env.DEV) window.__matchSession = session;
  }, [session]);
  // The browser may refuse that as long as nobody clicks, but not after a match in which it was caught.
  useEffect(() => {
    if (phase === "intro") play();
  }, [phase, play]);

  const navigate = useNavigate();
  useEffect(() => {
    if (status === "late") void navigate({ to: "/", state: { isLate: true }, replace: true });
  }, [status, navigate]);

  const left = status === "ended" || status === "moved";
  useEffect(() => {
    if (left) onStep("wrong");
  }, [left, onStep]);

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
        <MatchScene session={session} roster={roster} waits={waits} arrives={phase === "intro"} ending={ending?.stage === "scene" ? ending.scene : undefined} finale={session.finale} page={page} onLoaded={load} onReady={show} />
      </Canvas>
      <SearchPrompt ref={prompt} />
      <SkillRing ref={ring} />
      <OpeningBar ref={bar} />
      <CommandCard ref={card} />
      <BoxAlarms ref={alarms} />
      <div className="card-marks"><BoxAlarms ref={marks} /></div>
      <PinMarks ref={pins} />
      <ThingLabel ref={label} />
      <ActionHint ref={hint} />
      {phase === "playing" && !covered && <CurrentRoom session={session} />}
      {drawn && !covered && <MatchHud session={session} faces={faces} />}
      {!drawn || covered ? null : waits ? (
        <Lobby session={session} roster={roster} isPublic={isPublic} startsIn={startsIn} covered={ending !== undefined} names={names} />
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
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 text-xl"
        >
          <span className="paper -rotate-1 px-7 py-4 shadow-2xl">การเชื่อมต่อหลุด กำลังกลับเข้าห้อง…</span>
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

/** Something that went wrong, in front of the picture of the launch page. */
function Notice({
  text,
  retry,
}: {
  text: string;
  /** Offers to load the page again, under this name if it is a text. */
  retry?: boolean | string;
}): ReactNode {
  const role = loadPreferredRole();
  return (
    <main data-role={role} className="menu">
      <Backdrop role={role} />
      <div className="notice">
        <div className="paper torn">
          <p role="alert">
            <Phrases text={text} />
          </p>
          <div className="notice-actions">
            {retry && (
              <button type="button" onClick={() => window.location.reload()}>
                {typeof retry === "string" ? retry : "ลองใหม่"}
              </button>
            )}
            <Link to="/">กลับหน้าแรก</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
