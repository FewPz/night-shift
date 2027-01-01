import { ATTACK, DOING_MS, FULL_HEALTH, isBarrier, type Item, KILL, PARTS } from "@night-shift/shared";
import { IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { type Camera, Color, Euler, type FogExp2, type Group, MathUtils, type Object3D, type PerspectiveCamera, type SpotLight, Vector3, type WebGLRenderer } from "three";
import { loadEasy } from "../../lib/storage";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import { loadBoxes } from "../boxes/load-boxes";
import type { SearchBox } from "../boxes/search-box";
import { type BuildingView, loadBuilding } from "../building/building-view";
import { HAZE } from "../building/grade";
import type { Workable } from "../figure/at-work";
import { type Actor, type Cast, loadCast } from "../figure/cast";
import { LightAround } from "../figure/light-around";
import { measureMotion, newMotion } from "../figure/motion";
import { type Held, killOf, strikeOf } from "../figure/kill";
import type { NightShift } from "../figure/night-shift";
import { Dissolve } from "../figure/dissolve";
import type { Person } from "../figure/person";
import type { ActionHandle } from "../hud/ActionHint";
import type { PinsHandle } from "../hud/PinMarks";
import type { LabelHandle } from "../hud/ThingLabel";
import { useNumbers } from "../match/numbers";
import { Controls } from "../match/controls";
import { wrapAngle } from "../match/facing";
import { GateWork } from "../match/gate-work";
import { BURSTS_MS, CLOSETS, Hiding } from "../match/hiding";
import { isOut, type MatchSession, type Pose, type RosterEntry } from "../match/match-session";
import { OwnRepair } from "../match/own-repair";
import { OwnSearch } from "../match/own-search";
import { outOf, comesAt, Recoveries } from "../match/recoveries";
import { LOOKS_OUT, Riding } from "../match/riding";
import { Strikers } from "../match/strikers";
import { ontoDoor } from "../match/way-out";
import { usePointer } from "../menu/pointer";
import { Particles } from "../particles/particles";
import { loadServers, type Servers } from "../racks/load-racks";
import { useSharpness } from "../sharpness";
import { cue } from "../sound/cues";
import { MatchSounds } from "../sound/MatchSounds";
import { SOUL } from "../things/card-view";
import { Flames } from "../things/flames";
import { GateViews } from "../things/gate-views";
import { LooseThings } from "../things/loose-things";
import { Torch } from "../Torch";
import { Actions, type NextAction } from "./Actions";
import { Alarms } from "./Alarms";
import { Arrival, ARRIVAL } from "./arrival";
import { Cables } from "./Cables";
import { CardMarks } from "./CardMarks";
import { Cards } from "./Cards";
import { CAMERA, CAMERA_LOW, type CameraPlace, FOV, KNEELS, PEEKS, STANDS } from "./camera";
import { EndScene, type Playing } from "./EndScene";
import { ENDING_HAZE, ENDING_LAMP, film as filmEnding, shareAt, tonightAt } from "./ending";
import { Film, FILM_LAMP } from "./film";
import { Haunted } from "./Haunted";
import { Items } from "./Items";
import { LINE_UP_HAZE, LINE_UP_LAMP, LineUpView, type Room, WHOLE_PAGE } from "./line-up";
import { NameTag } from "./NameTag";
import { Pins } from "./Pins";
import { RecoveryScreens } from "./RecoveryScreens";
import { Repairing, type RepairPage } from "./Repairing";
import { Searching, type SearchPage } from "./Searching";
import { Shaft } from "./shaft";
import { Shroud } from "./Shroud";
import { WaysOut } from "./WaysOut";

const { lerp, smoothstep } = MathUtils;

/** How fast the camera goes to somebody's hands when they work, and from one shoulder to the other, in shares a second. */
const [CAMERA_MOVES, CAMERA_CROSSES] = [4, 9];
/** Milliseconds for which the ghost turns to what it strikes or throws its cables at. */
const AIMS = 700;
/** Keeps the near plane out of the walls. */
const CAMERA_MARGIN = 0.25;
/** How fast the camera goes back to its place after a wall was in the way, in shares a second. */
const CAMERA_RETURN = 5;
/** Whoever is suddenly so many metres further away was taken there, and the camera does not travel after them. */
const CAMERA_JUMPS = 2;
/** Where a name is over somebody in the line-up, in metres above the floor. */
const ABOVE = 1.85;
/** Metres from a closet, whose leaves are still open, after which the camera goes behind whoever was in it. Before that, one of them would be in its way. */
const OUT_OF_CLOSET = 1.15;
/** Metres above the floor from which whoever crouches looks for something over them, and so far ahead of them and behind them as well. */
const [STOOPED, FEELS] = [0.6, 0.5];
const UP = { x: 0, y: 1, z: 0 };
/** Nearer than this, the camera would be inside the player. */
const TOO_CLOSE = 0.75;
/** How far down the ghost looks at whom it has let go of, and they at its feet, in radians. */
const LOOKS_DOWN = -0.3;
/** Where the camera is while somebody comes out of a screen: so many metres in front of the place where they get up, and above the floor. */
const COMES_BACK = { ahead: 1.75, up: 1.45 };
/** How bright the screen is on whoever brings a friend back, and on whoever comes out of it. */
const [SHOWN, COMES] = [0.34, 1.1];
/** How fast somebody is turned who is not on their feet, in shares a second. */
const TURNS = 12;

/** The torch in the hand of a survivor, and what comes out of the screen of the ghost. */
const HELD = { survivor: { color: "#fff3df", height: 1.35 }, ghost: { color: "#a8caff", height: 1.62 } } as const;
/** Metres from the middle of the body to the torch, and between the torch and a wall. */
const [TORCH_AHEAD, TORCH_MARGIN] = [0.5, 0.1];

/** Pictures that are drawn before the first one is shown, because the graphics card still gets ready during these. */
const UNSEEN = 3;

/** What does not change for as long as the page is open. */
interface Inside {
  building: BuildingView;
  cast: Cast;
  /**
   * The one ghost of a match. It is in the scene from the start, unseen until somebody plays it, because
   * three.js would build every shader again when its light comes or goes.
   */
  ghost: NightShift;
  boxes: ReadonlyMap<string, SearchBox>;
  servers: Servers;
  loose: LooseThings;
  flames: Flames;
  gates: GateViews;
  particles: Particles;
}
const insides = new WeakMap<WebGLRenderer, Promise<Inside>>();

/** Loads everything at the same time, once for every canvas. */
function loadInside(renderer: WebGLRenderer): Promise<Inside> {
  let inside = insides.get(renderer);
  if (!inside) {
    inside = Promise.all([loadBuilding(renderer), loadCast(renderer), loadBoxes(renderer), loadServers(renderer)]).then(async ([building, cast, boxes, servers]) => {
      const ghost = cast.ghost(0);
      ghost.leave();
      building.air.carried.add(ghost.light);
      for (const box of boxes.values()) box.bursts = cast.bursts;
      return { building, cast, ghost, boxes, servers, loose: new LooseThings(cast.make), flames: new Flames(cast.bursts), gates: new GateViews(), particles: new Particles(building, await LightAround.load(building.uniforms)) };
    });
    insides.set(renderer, inside);
  }
  return inside;
}

/** The page writes the names of everybody in the line-up over their heads. */
export interface NamesHandle {
  /** In pixels, from the upper left. */
  place(id: string, x: number, y: number): void;
  /** Where the page has nothing in front of them. */
  readonly room: Room;
}

/** What the scene shows on the page around the canvas. */
export interface MatchPage extends SearchPage, RepairPage {
  alarms: RefObject<AlarmsHandle | null>;
  /** Of the cards of those who have died. */
  marks: RefObject<AlarmsHandle | null>;
  /** What survivors have pinned. */
  pins: RefObject<PinsHandle | null>;
  hint: RefObject<ActionHandle | null>;
  label: RefObject<LabelHandle | null>;
  names: RefObject<NamesHandle | null>;
}

interface MatchSceneProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** No match is on, and everybody stands in the line-up. */
  waits: boolean;
  /** They are where a match is about to begin, and look at the place. */
  arrives: boolean;
  /** The scene that tells how the match has ended. As long as it is shown nobody else is there. */
  ending: Playing | undefined;
  /** Enough servers run. */
  finale: boolean;
  page: MatchPage;
  /** All files are there, and the graphics card gets ready. */
  onLoaded: () => void;
  /** The building can be seen now. */
  onReady: () => void;
}

type Work = Record<"kneelsAt" | "standsAt", Workable | undefined>;

/** What the camera tells the rest of the scene in every frame. */
interface Sight {
  /** Of the player, and not of the camera. */
  eyes: Vector3;
  /** The camera is so close behind the player that it would only see their back. */
  tooClose: boolean;
  /** Since when the ghost has somebody in its hands. */
  held: Held | undefined;
}

/** The building at night, and everybody who is in it. */
export function MatchScene(props: MatchSceneProps) {
  useSharpness();
  const haze = props.ending ? ENDING_HAZE[props.ending.name] : props.waits ? LINE_UP_HAZE : HAZE;
  return (
    <>
      <color attach="background" args={[props.waits || props.ending ? haze.color : "#05070b"]} />
      <fogExp2 attach="fog" args={[HAZE.color]} color={haze.color} density={haze.density} />
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </>
  );
}

function Scene({ session, roster, waits, arrives, ending, finale, page, onLoaded, onReady }: MatchSceneProps) {
  const { building, cast, ghost, boxes, servers, loose, flames, gates, particles } = use(loadInside(useThree((state) => state.gl)));
  const [sight] = useState<Sight>(() => ({ eyes: new Vector3(), tooClose: false, held: undefined }));
  const { racks } = servers;
  const [own] = useState(() => new OwnSearch(session, (id) => {
    const box = boxes.get(id)!;
    box.slam();
    cue("slam", box.group.position);
  }));
  const [hiding] = useState(() => new Hiding(session));
  const [riding] = useState(() => new Riding(session));
  const [gateWork] = useState(() => new GateWork(session));
  const [recoveries] = useState(() => new Recoveries(session));
  const [repair] = useState(() => new OwnRepair(session, loadEasy, (id) => racks.get(id)?.spark()));
  const controls = useRef<Controls>(null);
  const numbers = useNumbers(roster);
  const self = roster.find((player) => player.isSelf);
  const role = self?.role ?? "survivor";
  /** Nobody who survives gets to see the ghost before a match. */
  const hidden = waits && role !== "ghost" ? roster.find((player) => player.role === "ghost") : undefined;
  const isFilm = session.victim !== "" && (role === "ghost" || session.watched === session.victim);
  const [next] = useState<NextAction>(() => ({ busy: false, offers: "", gate: "" }));
  /** Everybody who is not the ghost, by their ids. */
  const [people] = useState(() => new Map<string, Person>());
  const isBusy = useCallback(() => next.busy, [next]);
  const isSearching = useCallback(() => own.box !== "", [own]);
  /** What somebody has their hands on. Whoever has the keys of a rack stands there, and everybody else kneels. */
  const workOf = ({ id, isSelf }: RosterEntry): Work => {
    const [rack, place] = isSelf ? [repair.works ? repair.rack : "", repair.place] : [session.rackOf(id), session.placeOf(id)];
    const hands = racks.get(rack)?.hands[place];
    if (place === 0 && hands) return { kneelsAt: undefined, standsAt: hands };
    return { kneelsAt: hands ?? boxes.get(isSelf ? (own.kneels ? own.box : "") : session.boxOf(id)), standsAt: undefined };
  };
  useFrame(({ clock, camera }) => {
    Object.assign(building, { waits: waits || ending !== undefined, finale });
    building.update(clock.elapsedTime);
    particles.update(clock.elapsedTime, camera, finale);
    cast.blood.update(clock.elapsedTime);
    cast.bursts.update(clock.elapsedTime);
  });
  return (
    <>
      <MatchLoop session={session} names={page.names} controls={controls} role={role} waits={waits} arrives={arrives} ending={ending} isFilm={isFilm} own={own} repair={repair} hiding={hiding} riding={riding} recoveries={recoveries} sight={sight} building={building} ghost={ghost} />
      <Haunted session={session} building={building} ghost={ghost} />
      <RecoveryScreens recoveries={recoveries} />
      <Cables session={session} ghost={ghost} />
      <primitive object={building.group as Object3D} />
      <primitive object={particles.group as Object3D} />
      <primitive object={cast.blood.group as Object3D} />
      <primitive object={cast.bursts.mesh as Object3D} />
      <Searching
        session={session}
        roster={roster}
        boxes={boxes}
        own={own}
        controls={controls}
        eyes={sight.eyes}
        canSearch={role === "survivor" && self?.life === "up" && !waits}
        isBusy={isBusy}
        page={page}
      />
      <Items session={session} survives={role === "survivor"} boxes={boxes} loose={loose} flames={flames} gates={gates} gateWork={gateWork} item={self?.life === "up" && !self.card ? self.item : ""} next={next} label={page.label} />
      <Repairing session={session} roster={roster} servers={servers} own={repair} controls={controls} page={page} />
      {ending ? <EndScene key={ending.since} playing={ending} cast={cast} ghost={ghost} /> : waits
        ? <Heads session={session} roster={roster} names={page.names} />
        : <Actions session={session} hiding={hiding} roster={roster} controls={controls} next={next} searches={isSearching} boxes={boxes} racks={racks} repair={repair} eyes={sight.eyes} hint={page.hint} bar={page.bar} />}
      {role === "ghost" && !ending && <Alarms session={session} boxes={boxes} racks={racks} eyes={sight.eyes} alarms={page.alarms} />}
      {role === "survivor" && !isOut(self?.life) && session.waysOut.size > 0 && !ending && <WaysOut session={session} eyes={sight.eyes} marks={page.alarms} />}
      {!waits && !arrives && !ending && !(role === "survivor" && isOut(self?.life)) && <CardMarks session={session} roster={roster} eyes={sight.eyes} marks={page.marks} />}
      {!waits && !arrives && !ending && role === "survivor" && <Pins session={session} roster={roster} eyes={sight.eyes} marks={page.pins} />}
      <primitive object={ghost.group as Object3D} />
      <Shroud session={session} player={ending ? undefined : hidden} />
      {!ending && roster.map((player) => {
        if (player === hidden) return null;
        const number = numbers.get(player.id)!;
        const body = { session, hiding, riding, recoveries, player, number, sight };
        return player.role === "ghost" ? (
          <Ghost key={player.id} ghost={ghost} people={people} {...body} />
        ) : (
          <Survivor
            key={player.id}
            cast={cast}
            ghost={ghost}
            controls={controls}
            named={role !== "ghost" && !waits && !arrives}
            workOf={workOf}
            gateWork={gateWork}
            people={people}
            {...body}
          />
        );
      })}
      <Cards session={session} people={people} beams={loose.beams} bursts={cast.bursts} />
      <MatchSounds session={session} roster={roster} waits={waits} ending={ending} own={own} repair={repair} racks={racks} ghost={ghost} eyes={sight.eyes} />
      <Pictures onLoaded={onLoaded} onReady={onReady} />
    </>
  );
}

/** Draws the scene as soon as all shaders are built. The browser builds them side by side as long as nothing needs them yet. */
function Pictures({ onLoaded, onReady }: Pick<MatchSceneProps, "onLoaded" | "onReady">) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const drawn = useRef(-1);
  /** Tells when the graphics card is done with the first pictures. It gets them long before that. */
  const last = useRef<WebGLSync | null>(null);
  useEffect(onLoaded, [onLoaded]);
  useEffect(() => {
    let here = true;
    void gl.compileAsync(scene, camera).then(() => {
      if (here) drawn.current = 0;
    });
    return () => {
      here = false;
      drawn.current = -1;
    };
  }, [gl, scene, camera]);
  // Whoever has a number above 0 here has to draw the scene, because the canvas then does not.
  useFrame(() => {
    if (drawn.current < 0) return;
    const card = gl.getContext() as WebGL2RenderingContext;
    if (last.current) {
      if (card.getSyncParameter(last.current, card.SYNC_STATUS) === card.UNSIGNALED) return;
      card.deleteSync(last.current);
      last.current = null;
      onReady();
    }
    if (drawn.current === 0) drawAll(gl, scene, camera);
    gl.render(scene, camera);
    if (drawn.current < UNSEEN && ++drawn.current === UNSEEN) {
      last.current = card.fenceSync(card.SYNC_GPU_COMMANDS_COMPLETE, 0);
      card.flush();
      if (!last.current) onReady();
    }
  }, 1);
  return null;
}

/**
 * Draws everything once, also what is hidden or behind the camera. What the graphics card meets for the first time during a
 * match holds that picture up, and the first cables of the ghost would have flown before anybody saw them.
 */
function drawAll(gl: WebGLRenderer, scene: Object3D, camera: Camera): void {
  const usual: [object: Object3D, visible: boolean, frustumCulled: boolean][] = [];
  scene.traverse((object) => {
    usual.push([object, object.visible, object.frustumCulled]);
    object.visible = true;
    object.frustumCulled = false;
  });
  gl.render(scene, camera);
  for (const [object, visible, frustumCulled] of usual) Object.assign(object, { visible, frustumCulled });
}

interface MatchLoopProps {
  session: MatchSession;
  names: RefObject<NamesHandle | null>;
  controls: RefObject<Controls | null>;
  role: RosterEntry["role"];
  waits: boolean;
  arrives: boolean;
  ending: Playing | undefined;
  /** The ghost has somebody in its hands, and that is all that this page shows. */
  isFilm: boolean;
  own: OwnSearch;
  repair: OwnRepair;
  hiding: Hiding;
  riding: Riding;
  recoveries: Recoveries;
  sight: Sight;
  building: BuildingView;
  ghost: NightShift;
}

/** Runs the match before anything else reads poses, then places the camera. */
function MatchLoop({ session, names, controls, role, waits, arrives, ending, isFilm, own, repair, hiding, riding, recoveries, sight, building, ghost }: MatchLoopProps) {
  const { air } = building;
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const scene = useThree((state) => state.scene);
  const surface = useThree((state) => state.gl).domElement;
  const torch = useRef<SpotLight>(null);
  /** Whoever hides keeps their torch in their pocket. */
  const covered = useRef(false);
  /** How much of its light the lamp of a scene gives. */
  const share = useRef(1);
  /** Some people get sick when the camera moves by itself. */
  const [calm] = useState(() => matchMedia("(prefers-reduced-motion: reduce)"));
  const pointer = usePointer();
  const [lineUp] = useState(() => new LineUpView(camera));
  const [arrival] = useState(() => new Arrival());
  const [shaft] = useState(() => new Shaft());
  const [film] = useState(() => new Film(session.world));
  const [scratch] = useState(() => ({
    pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    /** Where they are seen, if they get into a lift. The camera stays in front of it. */
    seenAt: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    /** Whether they come out of one. */
    alights: false,
    /** Whether they come out of a screen. */
    returns: false,
    /** Where somebody is whom the ghost holds, and whom the camera followed last. */
    victim: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    watched: "",
    direction: new Vector3(),
    flat: new Vector3(),
    /** What the camera turns around. It comes a little later than the player. */
    pivot: new Vector3(),
    /** How far the camera is behind that and beside it, and on which side of the player, from -1 to 1. */
    back: 0,
    aside: 0,
    shoulder: 1,
    /** What they do with their hands, or did last, and how far the camera has gone there, from 0 to 1. */
    work: KNEELS,
    there: 0,
    /** How much lower the camera is, in metres. */
    low: 0,
    /** The closet that the camera is in, or has just come out of, and whether it is in there. */
    closet: "",
    hides: false,
    /** The ghost is coming out of the floor in front of a screen. */
    emerges: false,
    worked: false,
    /** The side of the body on which the camera looks on, and the torch is held. */
    side: 1,
    /** Where the player looks. */
    view: new Euler(0, 0, 0, "YXZ"),
    hazes: [new Color(HAZE.color), new Color(ARRIVAL.haze.color)] as const,
  }));

  useEffect(() => {
    const active = new Controls(surface);
    controls.current = active;
    return () => {
      controls.current = null;
      active.dispose();
    };
  }, [surface, controls]);

  useEffect(() => {
    if (waits) return;
    lineUp.leave();
    camera.fov = FOV;
    camera.updateProjectionMatrix();
  }, [camera, waits, lineUp]);

  // The body turns to what the cables are thrown at.
  useEffect(
    () =>
      session.onCables(() => {
        if (role === "ghost" && controls.current) controls.current.aimsUntil = performance.now() + AIMS;
      }),
    [session, role, controls],
  );

  // The haze shows both beams as well.
  useEffect(() => {
    const lamps = [torch.current!, shaft];
    for (const lamp of lamps) air.carried.add(lamp);
    return () => {
      for (const lamp of lamps) air.carried.delete(lamp);
    };
  }, [air, shaft]);

  useFrame((_, delta) => {
    const active = controls.current;
    if (!active) return;
    const now = performance.now();
    session.update(now, Math.min(delta, 0.1), active);
    const everybody = session.getSnapshot().roster.map(({ id }) => id);
    hiding.update(everybody, now, Math.min(delta, 0.1));
    riding.update(everybody, now, Math.min(delta, 0.1));
    recoveries.update(everybody, now);
    IT_BUILDING.data.lifts.forEach(({ id }, i) => {
      for (const stop of [0, 1] as const) building.openLift(i, stop, riding.openOf(id, stop));
    });
    for (const [id, { index }] of CLOSETS) building.openCloset(index, hiding.openOf(id), hiding.openOf(id, 1));
    IT_BUILDING.data.exits.forEach(({ id }, i) => building.unlock(i, session.waysOut.has(id)));
    const { grip } = session;
    sight.held = grip && { since: (now - grip.since) / 1000, kills: (now - grip.since - KILL.takes) / 1000, way: killOf(grip.blows) };
    arrival.update(arrives, calm.matches, now, delta);
    if (ending) {
      const seconds = (now - ending.since) / 1000;
      lineUp.leave();
      filmEnding(ending.name, seconds, calm.matches, camera, torch.current);
      share.current = shareAt(ending.name, seconds);
      building.tonight = tonightAt(ending.name, seconds);
      shaft.fallOn(0, 0, 0, 0);
      sight.eyes.copy(camera.position);
      sight.tooClose = false;
      return;
    }
    share.current = 1;
    building.tonight = undefined;
    if (waits) {
      const places = everybody.flatMap((id) => {
        const line = session.lineOf(id);
        return line ? [line.stand.at] : [];
      });
      lineUp.update(places, names.current?.room ?? WHOLE_PAGE, calm.matches ? undefined : pointer.current, Math.min(delta, 0.1));
      lineUp.light(torch.current, shaft, role);
      sight.eyes.copy(camera.position);
      sight.tooClose = false;
      return;
    }

    // Whoever survives uses their item with the same button. Whoever is busy with a victim cannot strike.
    if (role === "ghost" && active.takeStrike() && !active.guide && session.attack(performance.now())) {
      // The server is about to count this blow.
      ghost.strike(strikeOf((session.bodyOf(session.selfId)?.blows ?? 0) + 1));
      active.aimsUntil = performance.now() + AIMS;
    }
    const { screen, emerges } = session.haunting;
    if (emerges && !scratch.emerges && role === "ghost") {
      // With its back to the screen it looks into the room. There the camera has more space than where it was.
      active.turnTo((SCREENS.find(({ id }) => id === screen)!.turn * Math.PI) / 180 + Math.PI);
      scratch.back = CAMERA.ghost.back;
    }
    scratch.emerges = emerges;

    const fog = scene.fog as FogExp2;
    fog.color.lerpColors(...scratch.hazes, arrival.lit);
    fog.density = lerp(HAZE.density, ARRIVAL.haze.density, arrival.lit);

    const { pose, direction, view, pivot, flat: low } = scratch;
    const { around, near } = arrival;
    const { eyes } = sight;
    const { watched } = session;
    if (!session.readPose(watched, pose)) return;
    const body = session.bodyOf(watched);
    // Whoever comes out of a closet sees where they step.
    if (body?.doing === "leaves") hiding.place(watched, pose);
    const alights = body?.doing === "alights";
    if (alights) {
      if (!scratch.alights) active.turnTo(LOOKS_OUT);
      riding.place(watched, pose);
    }
    scratch.alights = alights;
    const seenAt = Object.assign(scratch.seenAt, pose);
    if (body?.doing === "boards") riding.place(watched, seenAt);
    const closet = body?.hidden ? CLOSETS.get(body.closet) : undefined;
    covered.current = closet !== undefined;
    if (closet) {
      if (!scratch.hides) active.turnTo(closet.out);
      scratch.closet = body!.closet;
    }
    scratch.hides = closet !== undefined;
    active.fence = closet && { yaw: closet.out, ...PEEKS.view };
    const left = closet ? undefined : CLOSETS.get(scratch.closet);
    if (left && (hiding.openOf(scratch.closet) === 0 || Math.hypot(pose.x - left.place.x, pose.z - left.place.z) > OUT_OF_CLOSET)) scratch.closet = "";
    const back = recoveries.returning(watched);
    if (back) {
      // From the front, so that they come towards it. It is behind them as soon as they stand.
      if (!scratch.returns) active.turnTo(outOf(back.screen));
      [scratch.returns, scratch.watched, scratch.back, scratch.aside, scratch.low] = [true, watched, 0, 0, 0];
      comeOut(back, pose);
      return;
    }
    scratch.returns = false;
    /** How far the camera goes away from their eyes. */
    const away = alights || (left && scratch.closet) ? 0 : 1;
    const isLow = watched === session.selfId ? session.crouches : body?.crouched;
    // Where somebody crawls through a wall, the camera has to go through the same hole.
    const freeOver = (ahead: number) => session.world.raycast({ x: pose.x - Math.sin(pose.yaw) * ahead, y: pose.y + STOOPED, z: pose.z - Math.cos(pose.yaw) * ahead }, UP, 1);
    const crouched = () => Math.max(CAMERA_LOW.crouched, CAMERA[role].up - STOOPED - Math.min(freeOver(-FEELS), freeOver(0), freeOver(FEELS)) + CAMERA_MARGIN);
    const sinks = body?.life === "dead" || body?.health === 0 ? CAMERA_LOW.down : isLow ? crouched() : 0;
    scratch.low += (sinks - scratch.low) * (1 - Math.exp(-CAMERA_MOVES * delta));
    const works = own.kneels || repair.works;
    if (works && !scratch.worked) {
      const work = (scratch.work = own.kneels || repair.place > 0 ? KNEELS : STANDS);
      // To the side on which there is more room, so that their hands can be seen. Beside a rack that is where its front is.
      eyes.set(pose.x, pose.y + work.up, pose.z);
      const room = (yaw: number) => session.world.raycast(eyes, direction.set(Math.sin(yaw), 0, Math.cos(yaw)), work.back);
      const ahead = active.guide?.facing ?? active.facing.yaw;
      const onRight = repair.place > 0 ? repair.place === 1 : room(ahead + work.around) >= room(ahead - work.around);
      scratch.side = onRight ? 1 : -1;
      active.lookTo(ahead + scratch.side * work.around, work.down);
    }
    scratch.worked = works;
    scratch.there += (Number(works) - scratch.there) * (1 - Math.exp(-CAMERA_MOVES * delta));
    const { work, there } = scratch;
    view.set(active.pitch, active.yaw, 0);
    camera.rotation.set(lerp(view.x, ARRIVAL.camera.pitch, near), view.y + around, 0, "YXZ");
    const under = role === "ghost" && !calm.matches ? smoothstep(ghost.under, 0.3, 1) : 0;
    const usual = CAMERA[role];
    scratch.shoulder += (active.shoulder - scratch.shoulder) * (1 - Math.exp(-CAMERA_CROSSES * delta));
    if (closet) {
      const [sin, cos, aside] = [Math.sin(closet.out), Math.cos(closet.out), PEEKS.aside * scratch.shoulder];
      camera.position.set(closet.at.x - sin * PEEKS.ahead + cos * aside, closet.at.y + PEEKS.up, closet.at.z - cos * PEEKS.ahead - sin * aside);
      for (const place of [eyes, pivot, torch.current!.position]) place.copy(camera.position);
      scratch.back = scratch.aside = 0;
      scratch.watched = watched;
      return;
    }
    const from = (part: keyof CameraPlace, share = 1) => lerp(lerp(usual[part] * share, work[part], there), ARRIVAL.camera[part], near);
    eyes.set(pose.x, pose.y + from("up") - scratch.low - CAMERA_LOW.under * under, pose.z);
    const jumps = calm.matches || pivot.distanceTo(eyes) > CAMERA_JUMPS;
    pivot.lerp(eyes, jumps ? 1 : 1 - Math.exp(-usual.follows * delta));
    // It goes to the side first, and back from there. Otherwise it would come very near whenever they walk along a wall.
    // Something in its way pushes it at once. Back again it takes its time.
    const goTo = (at: Vector3, wanted: number, was: number) => {
      const free = session.world.raycast(at, direction, wanted + CAMERA_MARGIN) - CAMERA_MARGIN;
      const far = Math.max(0, Math.min(free, wanted, was + (wanted - was) * (1 - Math.exp(-CAMERA_RETURN * delta))));
      at.addScaledVector(direction, far);
      return far;
    };
    const aside = from("aside", scratch.shoulder) * away;
    camera.position.copy(pivot);
    direction.set(Math.sign(aside) || 1, 0, 0).applyEuler(camera.rotation);
    scratch.aside = goTo(camera.position, Math.abs(aside), scratch.aside);
    direction.set(0, 0, 1).applyEuler(camera.rotation);
    scratch.back = goTo(camera.position, from("back") * away, scratch.back);
    sight.tooClose = Math.hypot(camera.position.x - seenAt.x, camera.position.z - seenAt.z) < TOO_CLOSE;
    camera.rotation.x -= usual.down * (1 - near);

    const { victim } = scratch;
    const isHeld = watched === grip?.victim;
    if (watched !== scratch.watched) film.cut();
    scratch.watched = watched;
    const isFilmed = grip && (role === "ghost" || isHeld) && session.readPose(grip.victim, victim);
    film.update(camera, FOV, isFilmed ? sight.held : undefined, ghost.group.position, victim, isHeld, calm.matches, delta);
    if (film.isOn) sight.tooClose = film.isInside(pose, role, camera);
    // Afterwards they look at each other, so that the camera does not have to go through one of them.
    if (film.isAll) {
      const [from, to] = isHeld ? [victim, ghost.group.position] : [ghost.group.position, victim];
      [active.yaw, active.pitch] = [Math.atan2(from.x - to.x, from.z - to.z), LOOKS_DOWN];
    }

    shaft.fallOn(pose.x, pose.y, pose.z, arrival.lit);
    const lamp = torch.current;
    if (!lamp) return;
    if (arrives) {
      const { far, ahead } = ARRIVAL.lamp;
      direction.set(-Math.sin(pose.yaw) * ahead, 1, -Math.cos(pose.yaw) * ahead).normalize();
      lamp.position.copy(eyes).addScaledVector(direction, session.world.raycast(eyes, direction, far) - CAMERA_MARGIN);
      lamp.target.position.set(pose.x, pose.y, pose.z);
      lamp.target.updateMatrixWorld();
      return;
    }
    // Held in front of the body, so that it does not light the player's own back, but not inside of a wall.
    direction.set(0, 0, -1).applyEuler(view);
    low.set(direction.x, 0, direction.z).normalize();
    lamp.position.set(seenAt.x, seenAt.y + HELD[role].height - scratch.low, seenAt.z);
    const space = session.world.raycast(lamp.position, low, TORCH_AHEAD + TORCH_MARGIN) - TORCH_MARGIN;
    lamp.position.addScaledVector(low, Math.min(TORCH_AHEAD, space));
    if (there > 0.001) {
      const { aside, height, ahead, over, to, lower } = work.torch;
      const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
      const side = scratch.side * aside;
      lamp.position.lerp(low.set(pose.x + cos * side - sin * ahead, pose.y + height, pose.z - sin * side - cos * ahead), there);
      lamp.position.y += over * Math.sin(Math.PI * there);
      low.set(pose.x - sin * to - lamp.position.x, -lower, pose.z - cos * to - lamp.position.z);
      direction.lerp(low.normalize(), there).normalize();
    }
    lamp.target.position.copy(lamp.position).addScaledVector(direction, 5);
    if (film.isOn) film.light(lamp, camera);
    lamp.target.updateMatrixWorld();
  }, -1);

  /** Shows somebody who comes out of a screen, from the room in front of it. They are seen at a `pose`. */
  function comeOut({ screen, seconds }: NonNullable<ReturnType<Recoveries["returning"]>>, pose: Pose): void {
    const { direction, pivot, flat } = scratch;
    const { place, middle } = screen;
    Object.assign(pose, comesAt(screen, seconds).at);
    const way = outOf(screen);
    sight.eyes.set(place.x, place.y + COMES_BACK.up, place.z);
    direction.set(-Math.sin(way), 0, -Math.cos(way));
    const far = Math.min(COMES_BACK.ahead, session.world.raycast(sight.eyes, direction, COMES_BACK.ahead + CAMERA_MARGIN) - CAMERA_MARGIN);
    camera.position.copy(sight.eyes).addScaledVector(direction, far);
    pivot.copy(sight.eyes);
    // From the picture down to the floor with them, and up again when they get up.
    const [falls, rises] = [smoothstep(seconds, 0.9, 1.7), smoothstep(seconds, 2.1, 3.1)];
    flat.set(middle.x, middle.y - 0.1, middle.z);
    flat.lerp(direction.set(pose.x, place.y + lerp(0.55, 1.2, rises), pose.z), falls * 0.85);
    camera.lookAt(flat);
    sight.tooClose = false;
    shaft.fallOn(0, 0, 0, 0);
    const lamp = torch.current;
    if (!lamp) return;
    lamp.position.copy(camera.position);
    lamp.target.position.copy(flat);
    lamp.target.updateMatrixWorld();
  }

  // It goes out for a moment when somebody takes it into their hand.
  useEffect(() => void (!waits && !arrives && !ending && (torch.current!.intensity = 0)), [waits, arrives, ending]);
  return <Torch light={torch} startsOn color={HELD[role].color} hangs={ending ? ENDING_LAMP[ending.name] : waits ? LINE_UP_LAMP : arrives ? ARRIVAL.lamp : isFilm ? FILM_LAMP : undefined} covered={covered} share={share} />;
}

/** Tells the page where the heads of everybody in the line-up are on the screen. */
function Heads({ session, roster, names }: { session: MatchSession; roster: readonly RosterEntry[]; names: RefObject<NamesHandle | null> }) {
  const [now] = useState(() => ({ pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose, at: new Vector3() }));
  useFrame(({ camera, size }) => {
    for (const { id } of roster) {
      if (!session.readPose(id, now.pose)) continue;
      const { x, y } = now.at.copy(now.pose).setY(now.pose.y + ABOVE).project(camera);
      names.current?.place(id, ((x + 1) / 2) * size.width, ((1 - y) / 2) * size.height);
    }
  });
  return null;
}

interface BodyProps {
  session: MatchSession;
  hiding: Hiding;
  riding: Riding;
  recoveries: Recoveries;
  player: RosterEntry;
  number: number;
  sight: Sight;
}

interface SurvivorProps extends BodyProps {
  cast: Cast;
  /** Whoever hits and pulls them. */
  ghost: NightShift;
  controls: RefObject<Controls | null>;
  named: boolean;
  workOf: (player: RosterEntry) => Work;
  gateWork: GateWork;
  people: Map<string, Person>;
}

function Survivor({ cast, ghost, controls, named, workOf, gateWork, people, ...body }: SurvivorProps) {
  const [actor] = useState(() => cast.survivor(body.player.look, body.number));
  const [looks] = useState(() => ({ yaw: 0, pitch: 0 }));
  // Nothing is more or less than this, so that nothing happens in the first frame.
  const [last] = useState(() => ({ health: Number.NaN, stun: 0 }));
  const [dissolve] = useState(() => new Dissolve());
  const [now] = useState(() => ({ facing: new Vector3(), at: new Vector3(), lit: new Color() }));
  const { session, player } = body;
  useEffect(() => {
    people.set(player.id, actor);
    return () => {
      people.delete(player.id);
      actor.leave();
    };
  }, [people, player.id, actor]);
  const [uses] = useState(() => (item: Item) => {
    // Both hands tie a cable, see `GateWork`.
    if (item !== "trap") actor.hand.use(item);
    cue(item, actor.group.position);
  });
  // Their own player has seen it already, unless they had to walk up to a gate for it.
  useEffect(() => session.onItemUsed(({ by, item }) => by === player.id && (!player.isSelf || isBarrier(item)) && uses(item)), [session, uses, player.id, player.isSelf]);
  useFrame((_, delta) => {
    Object.assign(actor, workOf(player));
    actor.standsAt ??= body.hiding.handsOf(player.id) ?? gateWork.handsOf(player.id);
    const state = session.bodyOf(player.id);
    if (state) {
      actor.lost = 1 - state.health / FULL_HEALTH.survivor;
      actor.held = session.victim === player.id ? body.sight.held : undefined;
      if (state.health < last.health) actor.hit(ghost.group.position);
      else if (state.stun > last.stun) actor.pull(ghost.group.position);
      // Everybody is healthy again for the next match, but that is not worth a look.
      if (state.health > last.health && state.doing !== "returns" && session.getSnapshot().phase === "playing") actor.heal();
      [last.health, last.stun] = [state.health, state.stun];
      const back = body.recoveries.returning(player.id);
      actor.life = back && comesAt(back.screen, back.seconds).lies ? "dead" : state.life;
      actor.comes = undefined;
      if (back && actor.life === "dead") {
        const { middle } = back.screen;
        const way = outOf(back.screen);
        actor.comes = { facing: now.facing.set(-Math.sin(way), 0, -Math.cos(way)), at: now.at.set(middle.x, middle.y, middle.z) };
      }
      if (dissolve.update(state.life, session.victim === player.id, Math.min(delta, 0.1))) cue("shatters", actor.group.position);
      actor.gone = dissolve.gone;
      actor.card = !state.card ? "" : state.doing === "recovers" ? "shows" : "carries";
      const shines = back ? COMES * (1 - smoothstep(back.seconds, 1.8, 3.2)) : state.doing === "recovers" ? SHOWN : 0;
      actor.lit = shines > 0 ? now.lit.copy(SOUL).multiplyScalar(shines) : undefined;
      actor.pushes = state.doing === "escapes" ? ontoDoor : undefined;
      actor.rides = state.doing === "boards" || state.doing === "alights";
      Object.assign(actor.hand, { carries: state.doing === "ties" ? "" : state.item, eats: state.doing === "eats" });
      const plugs = session.rack(session.rackOf(player.id))?.needs;
      actor.parts = PARTS.filter((part) => player[part] && part !== plugs);
      actor.crouches = player.isSelf ? session.crouches : state.crouched;
    }
    actor.line = session.lineOf(player.id);
    // In the line-up everybody looks around by themselves.
    const view = body.player.isSelf && !actor.line ? controls.current : null;
    // The others only know where somebody walks, and not where they look.
    actor.looks = view ? looks : undefined;
    if (!view) return;
    looks.yaw = wrapAngle(view.yaw - view.facing.yaw);
    looks.pitch = view.pitch;
    // Whatever goes up at a gate makes them walk there first, see `Actions`.
    const item = !(player.item && isBarrier(player.item)) && view.takeStrike() && session.useItem();
    if (!item) return;
    uses(item);
    view.aimsUntil = performance.now() + AIMS;
  });
  useActor(actor, body);
  return (
    <>
      <primitive object={actor.group as Object3D} />
      <primitive object={actor.hand.cable.mesh as Object3D} />
      {named && player.life !== "escaped" && <Name actor={actor} player={body.player} />}
    </>
  );
}

function Ghost({ ghost, people, ...body }: BodyProps & Pick<SurvivorProps, "ghost" | "people">) {
  useEffect(() => {
    ghost.number = body.number;
    return () => ghost.leave();
  }, [ghost, body.number]);
  const [last] = useState(() => ({ blows: body.session.bodyOf(body.player.id)?.blows ?? 0, health: 0, works: 0 }));
  const [strikers] = useState(() => new Strikers());
  useEffect(() => body.session.onItemUsed(({ by, item }) => strikers.uses(by, item, performance.now())), [body.session, strikers]);
  useFrame(() => {
    const state = body.session.bodyOf(body.player.id);
    // It bursts closets open with its weapon, and strikes at servers.
    const hitsAt = state?.doing === "opens" ? BURSTS_MS : state?.doing === "spoils" ? DOING_MS.spoils : 0;
    if (!hitsAt) last.works = 0;
    else if (last.works >= 0) {
      last.works ||= performance.now();
      if (performance.now() - last.works > hitsAt - ATTACK.hits) {
        ghost.strike();
        last.works = -1;
      }
    }
    const blows = state?.blows ?? last.blows;
    if (state) {
      ghost.falls = state.health === 0;
      if (state.health < last.health) ghost.hit(people.get(strikers.whoHits(performance.now()) ?? "")?.group.position);
      last.health = state.health;
      ghost.stunned = state.stun > 0;
      ghost.wipes = state.wipes;
      // It knows where it is itself.
      ghost.exposed = state.exposed && !body.player.isSelf;
    }
    // Its own player has seen the blow already. One that has begun is not begun again.
    if (blows !== last.blows) ghost.strike(strikeOf(blows));
    last.blows = blows;
    const line = body.session.lineOf(body.player.id);
    ghost.rears = line?.ready ?? false;
    ghost.held = body.sight.held;
    ghost.neck = people.get(body.session.victim)?.neck;
    ghost.seek = line ? Number(line.ready) : ghost.held ? 1 : body.session.seek;
    const { screen, emerges } = body.session.haunting;
    ghost.dives = screen !== "" && !emerges;
  });
  useActor(ghost, body);
  return null;
}

/** Moves somebody to where their player is in every frame. */
function useActor(actor: Actor, { session, hiding, riding, recoveries, player, sight }: BodyProps) {
  const [now] = useState(() => ({
    pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    motion: newMotion(),
    placed: false,
  }));
  useFrame(({ clock }, delta) => {
    const { pose, motion } = now;
    if (!session.readPose(player.id, pose)) return;
    hiding.place(player.id, pose);
    riding.place(player.id, pose);
    const back = recoveries.returning(player.id);
    const comes = back && comesAt(back.screen, back.seconds);
    if (comes) Object.assign(pose, comes.at);
    const { position, rotation } = actor.group;
    // The first frame puts them where they are, which is not a movement.
    if (now.placed && delta > 0) measureMotion(motion, pose, position, rotation.y, delta);
    now.placed = true;
    position.set(pose.x, pose.y, pose.z);
    // They lean over the edge of the screen, whichever way they look.
    rotation.order = "YXZ";
    rotation.x = comes?.tilt ?? 0;
    // The server turns whoever is not on their feet all at once.
    const turned = player.life === "up" ? 1 : 1 - Math.exp(-TURNS * delta);
    rotation.y += wrapAngle(pose.yaw - rotation.y) * turned;
    if (player.life === "escaped" || session.bodyOf(player.id)?.hidden) {
      // They are outside or in a closet, and nobody sees them.
      actor.shown = false;
      actor.leave();
      return;
    }
    actor.update(motion, clock.elapsedTime, Math.min(delta, 0.1));
    if (player.id === session.watched) actor.shown = !sight.tooClose;
  });
}

/** Floats over every other survivor who lives. The card of whoever has died has a mark of its own. The ghost has no name, and does not see them either. */
function Name({ actor, player }: { actor: Actor; player: RosterEntry }) {
  const tag = useRef<Group>(null);
  useFrame(() => void tag.current?.position.copy(actor.group.position));
  if (player.isSelf || player.life === "dead") return null;
  return (
    <group ref={tag}>
      <NameTag name={player.name} />
    </group>
  );
}
