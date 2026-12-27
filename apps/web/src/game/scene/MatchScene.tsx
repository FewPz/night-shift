import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, Suspense, use, useEffect, useRef, useState } from "react";
import { type Group, MathUtils, type Object3D, type SpotLight, Vector3, type WebGLRenderer } from "three";
import type { AlarmsHandle } from "../boxes/BoxAlarms";
import { loadBoxes } from "../boxes/load-boxes";
import type { SearchBox } from "../boxes/search-box";
import { type BuildingView, loadBuilding } from "../building/building-view";
import { HAZE } from "../building/grade";
import { type Actor, type Cast, loadCast } from "../figure/cast";
import { measureMotion, newMotion } from "../figure/motion";
import type { NightShift } from "../figure/night-shift";
import { Controls } from "../match/controls";
import { wrapAngle } from "../match/facing";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import { OwnSearch } from "../match/own-search";
import { useSharpness } from "../sharpness";
import { Torch } from "../Torch";
import { NameTag } from "./NameTag";
import { Alarms } from "./Alarms";
import { Searching, type SearchPage } from "./Searching";

const { lerp } = MathUtils;

/** Where the camera is, seen from the feet of the player who stands, and who kneels: behind them, and over their right shoulder. */
const CAMERA = { back: [2.9, 2.3], up: [1.55, 1.2], aside: [0.5, 0.75] } as const;
/** How fast it goes from one to the other, in shares a second. */
const CAMERA_KNEELS = 4;
/** From where it looks at somebody who kneels: so far around their side, and so far down. */
const CAMERA_LOOKS_ON = { aside: 0.72, down: -0.34 };
/** Keeps the near plane out of the walls. */
const CAMERA_MARGIN = 0.25;
/** How fast the camera goes back to its place after a wall was in the way, in shares a second. */
const CAMERA_RETURN = 5;
/** Nearer than this, the camera would be inside the player. */
const TOO_CLOSE = 0.75;

/** The torch in the hand of a survivor, and what comes out of the screen of the ghost. */
const HELD = { survivor: { color: "#fff3df", height: 1.35 }, ghost: { color: "#a8caff", height: 1.62 } } as const;
/** Metres from the middle of the body to the torch, and between the torch and a wall. */
const [TORCH_AHEAD, TORCH_MARGIN] = [0.5, 0.1];
/** The torch of somebody who kneels: beside their head, where the camera is, and pointed at the box. It gets there over their head. */
const HELD_LOW = { aside: 0.42, height: 1.15, ahead: 0.1, box: 0.72, down: 0.8, over: 0.4 };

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

/** What the scene shows on the page around the canvas. */
export interface MatchPage extends SearchPage {
  alarms: RefObject<AlarmsHandle | null>;
}

interface MatchSceneProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  page: MatchPage;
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
      {role === "ghost" && <Alarms session={session} boxes={boxes} eyes={sight.eyes} alarms={page.alarms} />}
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
            controls={controls}
            searched={() => boxes.get(player.isSelf ? (own.kneels ? own.box : "") : session.boxOf(player.id))}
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
    low: new Vector3(),
    back: 0,
    kneels: 0,
    knelt: false,
    /** The side of the body on which the camera looks on, and the torch is held. */
    side: 1,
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
    session.update(performance.now(), Math.min(delta, 0.1), active);

    const { pose, direction, low } = scratch;
    const { eyes } = sight;
    if (!session.readPose(session.selfId, pose)) return;
    if (own.kneels && !scratch.knelt) {
      // To the side on which there is more room, so that hands and box can be seen.
      const room = (yaw: number) => session.world.raycast(eyes, direction.set(Math.sin(yaw), 0, Math.cos(yaw)), CAMERA.back[1]);
      const { aside, down } = CAMERA_LOOKS_ON;
      const box = active.guide?.facing ?? active.facing.yaw;
      scratch.side = room(box + aside) >= room(box - aside) ? 1 : -1;
      active.lookTo(box + scratch.side * aside, down);
    }
    scratch.knelt = own.kneels;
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
    // Held in front of the body, so that it does not light the player's own back, but not inside of a wall.
    camera.getWorldDirection(direction);
    low.set(direction.x, 0, direction.z).normalize();
    lamp.position.set(pose.x, pose.y + HELD[role].height, pose.z);
    const space = session.world.raycast(lamp.position, low, TORCH_AHEAD + TORCH_MARGIN) - TORCH_MARGIN;
    lamp.position.addScaledVector(low, Math.min(TORCH_AHEAD, space));
    if (kneels > 0.001) {
      const { height, ahead, box, down, over } = HELD_LOW;
      const [sin, cos] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
      const side = scratch.side * HELD_LOW.aside;
      lamp.position.lerp(low.set(pose.x + cos * side - sin * ahead, pose.y + height, pose.z - sin * side - cos * ahead), kneels);
      lamp.position.y += over * Math.sin(Math.PI * kneels);
      low.set(pose.x - sin * box - lamp.position.x, -down, pose.z - cos * box - lamp.position.z);
      direction.lerp(low.normalize(), kneels).normalize();
    }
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
  controls: RefObject<Controls | null>;
  /** The box that they kneel at right now. */
  searched: () => SearchBox | undefined;
}

function Survivor({ cast, controls, searched, ...body }: SurvivorProps) {
  const [actor] = useState(() => cast.survivor(body.player.look, body.number));
  const [looks] = useState(() => ({ yaw: 0, pitch: 0 }));
  useEffect(() => () => actor.leave(), [actor]);
  useFrame(() => {
    actor.searches = searched();
    const view = body.player.isSelf ? controls.current : null;
    // The others only know where somebody walks, and not where they look.
    actor.looks = view ? looks : undefined;
    if (!view) return;
    looks.yaw = wrapAngle(view.yaw - view.facing.yaw);
    looks.pitch = view.pitch;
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
    motion: newMotion(),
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
