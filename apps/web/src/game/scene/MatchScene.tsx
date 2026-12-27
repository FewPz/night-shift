import { RUN_SPEED } from "@night-shift/shared/movement";
import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, Suspense, use, useEffect, useRef, useState } from "react";
import { type Group, MathUtils, type Object3D, type SpotLight, Vector3, type WebGLRenderer } from "three";
import { loadBoxes } from "../boxes/load-boxes";
import type { SearchBox } from "../boxes/search-box";
import { type BuildingView, loadBuilding } from "../building/building-view";
import { HAZE } from "../building/grade";
import { type Actor, type Cast, loadCast } from "../figure/cast";
import type { Motion } from "../figure/gait";
import type { NightShift } from "../figure/night-shift";
import { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import { OwnSearch } from "../match/own-search";
import { useSharpness } from "../sharpness";
import { Torch } from "../Torch";
import { NameTag } from "./NameTag";
import { Searching, type SearchPage } from "./Searching";

const { lerp } = MathUtils;

/** Where the camera is, seen from the feet of the player who stands, and who kneels: behind them, and over their right shoulder. */
const CAMERA = { back: [2.9, 2.3], up: [1.55, 1.2], aside: [0.5, 0.75] } as const;
/** How fast it goes from one to the other, in shares a second. */
const CAMERA_KNEELS = 4;
/** Keeps the near plane out of the walls. */
const CAMERA_MARGIN = 0.25;
/** How fast the camera goes back to its place after a wall was in the way, in shares a second. */
const CAMERA_RETURN = 5;
/** Nearer than this, the camera would be inside the player. */
const TOO_CLOSE = 0.75;

/** The torch in the hand of a survivor, and what comes out of the screen of the ghost. */
const HELD = { survivor: { color: "#fff3df", height: 1.35 }, ghost: { color: "#a8caff", height: 1.62 } } as const;
/** The torch of somebody who kneels. */
const HELD_LOW = 0.95;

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
}
const insides = new WeakMap<WebGLRenderer, Promise<Inside>>();

/** Loads everything at the same time, once for every canvas. */
function loadInside(renderer: WebGLRenderer): Promise<Inside> {
  let inside = insides.get(renderer);
  if (!inside) {
    inside = Promise.all([loadBuilding(renderer), loadCast(renderer), loadBoxes(renderer)]).then(([building, cast, boxes]) => {
      const ghost = cast.ghost(0);
      ghost.leave();
      building.air.carried.add(ghost.light);
      return { building, cast, ghost, boxes };
    });
    insides.set(renderer, inside);
  }
  return inside;
}

interface MatchSceneProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  page: SearchPage;
  /** The building can be seen now. */
  onReady: () => void;
}

/** What the camera tells the rest of the scene in every frame. */
interface Sight {
  /** Of the player, and not of the camera. */
  eyes: Vector3;
  /** The camera is so close behind the player that it would only see their back. */
  tooClose: boolean;
}

/** The building at night, and everybody who is in it. */
export function MatchScene(props: MatchSceneProps) {
  useSharpness();
  return (
    <>
      <color attach="background" args={["#05070b"]} />
      <fogExp2 attach="fog" args={[HAZE.color, HAZE.density]} />
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </>
  );
}

function Scene({ session, roster, page, onReady }: MatchSceneProps) {
  const { building, cast, ghost, boxes } = use(loadInside(useThree((state) => state.gl)));
  const [sight] = useState<Sight>(() => ({ eyes: new Vector3(), tooClose: false }));
  const [own] = useState(() => new OwnSearch(session, (id) => boxes.get(id)?.slam()));
  const controls = useRef<Controls>(null);
  const numbers = useNumbers(roster);
  const role = roster.find((player) => player.isSelf)?.role ?? "survivor";
  useFrame(({ clock }) => building.update(clock.elapsedTime));
  return (
    <>
      <MatchLoop session={session} controls={controls} role={role} own={own} sight={sight} building={building} />
      <primitive object={building.group as Object3D} />
      <Searching
        session={session}
        roster={roster}
        boxes={boxes}
        own={own}
        controls={controls}
        eyes={sight.eyes}
        canSearch={role === "survivor"}
        page={page}
      />
      <primitive object={ghost.group as Object3D} />
      {roster.map((player) => {
        const number = numbers.get(player.id)!;
        const body = { session, player, number, sight };
        return player.role === "ghost" ? (
          <Ghost key={player.id} ghost={ghost} {...body} />
        ) : (
          <Survivor
            key={player.id}
            cast={cast}
            searched={() => boxes.get(player.isSelf ? (own.kneels ? own.box : "") : session.searchOf(player.id).box)}
            {...body}
          />
        );
      })}
      <Pictures onReady={onReady} />
    </>
  );
}

/** Draws the scene as soon as all shaders are built. The browser builds them side by side as long as nothing needs them yet. */
function Pictures({ onReady }: { onReady: () => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const drawn = useRef(-1);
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
    gl.render(scene, camera);
    if (drawn.current < UNSEEN && ++drawn.current === UNSEEN) onReady();
  }, 1);
  return null;
}

interface MatchLoopProps {
  session: MatchSession;
  controls: RefObject<Controls | null>;
  role: RosterEntry["role"];
  own: OwnSearch;
  sight: Sight;
  building: BuildingView;
}

/** Runs the match before anything else reads poses, then places the camera. */
function MatchLoop({ session, controls, role, own, sight, building: { air } }: MatchLoopProps) {
  const camera = useThree((state) => state.camera);
  const surface = useThree((state) => state.gl).domElement;
  const torch = useRef<SpotLight>(null);
  const [scratch] = useState(() => ({
    pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    direction: new Vector3(),
    back: 0,
    kneels: 0,
  }));

  useEffect(() => {
    const active = new Controls(surface);
    controls.current = active;
    return () => {
      controls.current = null;
      active.dispose();
    };
  }, [surface, controls]);

  // The haze shows the beam as well.
  useEffect(() => {
    const lamp = torch.current!;
    air.carried.add(lamp);
    return () => void air.carried.delete(lamp);
  }, [air]);

  useFrame((_, delta) => {
    const active = controls.current;
    if (!active) return;
    session.update(performance.now(), active);

    const { pose, direction } = scratch;
    const { eyes } = sight;
    if (!session.readPose(session.selfId, pose)) return;
    camera.rotation.set(active.pitch, active.yaw, 0, "YXZ");
    scratch.kneels += (Number(own.kneels) - scratch.kneels) * (1 - Math.exp(-CAMERA_KNEELS * delta));
    const { kneels } = scratch;
    eyes.set(pose.x, pose.y + lerp(...CAMERA.up, kneels), pose.z);
    direction.set(lerp(...CAMERA.aside, kneels), 0, lerp(...CAMERA.back, kneels)).applyEuler(camera.rotation);
    const wanted = direction.length();
    direction.divideScalar(wanted);
    const free = session.world.raycast(eyes, direction, wanted + CAMERA_MARGIN) - CAMERA_MARGIN;
    // A wall pushes it at once. Back again it takes its time.
    const back = scratch.back + (wanted - scratch.back) * (1 - Math.exp(-CAMERA_RETURN * delta));
    scratch.back = Math.max(0.2, Math.min(free, back));
    camera.position.copy(eyes).addScaledVector(direction, scratch.back);
    sight.tooClose = scratch.back < TOO_CLOSE;

    const lamp = torch.current;
    if (!lamp) return;
    // Held in front of the body, so that it does not light the player's own back.
    camera.getWorldDirection(direction);
    lamp.position.set(pose.x + direction.x * 0.5, pose.y + lerp(HELD[role].height, HELD_LOW, kneels), pose.z + direction.z * 0.5);
    lamp.target.position.copy(lamp.position).addScaledVector(direction, 5);
    lamp.target.updateMatrixWorld();
  }, -1);

  return <Torch light={torch} startsOn color={HELD[role].color} />;
}

/** Gives everybody a number from 0 on, which they keep for as long as they stay. */
function useNumbers(roster: readonly RosterEntry[]): ReadonlyMap<string, number> {
  const [numbers] = useState(() => new Map<string, number>());
  for (const id of numbers.keys()) if (!roster.some((player) => player.id === id)) numbers.delete(id);
  for (const { id } of roster) {
    if (numbers.has(id)) continue;
    const taken = new Set(numbers.values());
    let free = 0;
    while (taken.has(free)) free++;
    numbers.set(id, free);
  }
  return numbers;
}

interface BodyProps {
  session: MatchSession;
  player: RosterEntry;
  number: number;
  sight: Sight;
}

interface SurvivorProps extends BodyProps {
  cast: Cast;
  /** The box that they kneel at right now. */
  searched: () => SearchBox | undefined;
}

function Survivor({ cast, searched, ...body }: SurvivorProps) {
  const [actor] = useState(() => cast.survivor(body.player.look, body.number));
  useEffect(() => () => actor.leave(), [actor]);
  useFrame(() => {
    actor.searches = searched();
  });
  useActor(actor, body);
  return (
    <>
      <primitive object={actor.group as Object3D} />
      <Name actor={actor} player={body.player} />
    </>
  );
}

function Ghost({ ghost, ...body }: BodyProps & { ghost: NightShift }) {
  useEffect(() => {
    ghost.number = body.number;
    return () => ghost.leave();
  }, [ghost, body.number]);
  useActor(ghost, body);
  return <Name actor={ghost} player={body.player} />;
}

/** Moves somebody to where their player is in every frame. */
function useActor(actor: Actor, { session, player, sight }: BodyProps) {
  const [now] = useState(() => ({
    pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    motion: { speed: 0, forward: 0, side: 0, turn: 0 } satisfies Motion,
    placed: false,
  }));
  useFrame(({ clock }, delta) => {
    const { pose, motion } = now;
    if (!session.readPose(player.id, pose)) return;
    const { position, rotation } = actor.group;
    // The first frame puts them where they are, which is not a movement.
    if (now.placed && delta > 0) measureMotion(motion, pose, position, rotation.y, delta);
    now.placed = true;
    position.set(pose.x, pose.y, pose.z);
    rotation.y = pose.yaw;
    actor.update(motion, clock.elapsedTime, Math.min(delta, 0.1));
    if (player.isSelf) actor.shown = !sight.tooClose;
  });
}

/** Works out how somebody moved since the last frame, smoothed against network jitter. */
function measureMotion(motion: Motion, pose: Pose, from: Vector3, fromYaw: number, delta: number) {
  const blend = 1 - Math.exp(-14 * delta);
  let x = (pose.x - from.x) / delta;
  let z = (pose.z - from.z) / delta;
  // A correction or a respawn can look like an absurd speed for one frame.
  const excess = Math.hypot(x, z) / (RUN_SPEED * 1.2);
  if (excess > 1) {
    x /= excess;
    z /= excess;
  }
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  const turned = pose.yaw - fromYaw;
  const turn = (turned - Math.PI * 2 * Math.round(turned / (Math.PI * 2))) / delta;
  motion.forward += (-x * sin - z * cos - motion.forward) * blend;
  motion.side += (x * cos - z * sin - motion.side) * blend;
  motion.turn += (Math.max(-12, Math.min(12, turn)) - motion.turn) * blend;
  motion.speed = Math.hypot(motion.forward, motion.side);
}

/** Floats over everybody but the player. */
function Name({ actor, player }: { actor: Actor; player: RosterEntry }) {
  const tag = useRef<Group>(null);
  useFrame(() => void tag.current?.position.copy(actor.group.position));
  if (player.isSelf) return null;
  return (
    <group ref={tag}>
      <NameTag name={player.name} />
    </group>
  );
}
