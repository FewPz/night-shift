import { type Item, isInSight, SIGHT } from "@night-shift/shared";
import { IT_BUILDING, toVec3 } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { type Camera, Vector3 } from "three";
import { wallBetween } from "../boxes/sight";
import type { NightShift } from "../figure/night-shift";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import type { OwnRepair } from "../match/own-repair";
import type { OwnSearch } from "../match/own-search";
import { PUSHES } from "../racks/at-keys";
import type { RackView } from "../racks/rack-view";
import { type Cue, listen } from "./cues";
import { floorAt } from "./floor";
import { Happenings } from "./happenings";
import { Told } from "./hearing";
import { fearOf, Fright, Heart, Startle } from "./heart";
import { speakers } from "./speakers";
import { Surroundings } from "./surroundings";
import { type Sound, SOUNDS } from "./table";

const CREAKS = new Map(IT_BUILDING.data.closets.map(({ id, at: [x, y, z] }) => [id, new Vector3(x, y + 1.2, z)]));
const BOXES = new Map(IT_BUILDING.data.boxes.map(({ id, at }) => [id, new Vector3().copy(toVec3(at))]));
/** Whoever hears a strength of this or more hears somebody run. */
const RUNS = 0.7;
/** Seconds that a lid needs to fall, and cables to get to somebody, from the last blow to the end, and until everything is where it was before a match. */
const [FALLS, FLIES, ENDS, SETTLES] = [0.14, 0.13, 1, 1.5];
/** The height of the chest and of the eyes of the ghost, and of the eyes of a survivor, in metres. */
const [CHEST, EYES, HEAD] = [1.2, 1.6, 1.5];

/** How loud the heart of the ghost is beside that of whoever it chases. */
const HUNTS = 0.45;

/** What is heard of a cue. */
function soundOf(cue: Cue, { x, y, z }: Vector3, strength: number): Sound | undefined {
  if (cue === "step") return `${strength < RUNS ? "walk" : "run"}-${floorAt(x, y, z)}`;
  if (cue === "stab") return "hit";
  // Every bite tells of itself, and the fire is there a moment later.
  return isQuiet(cue) ? undefined : cue;
}
const isQuiet = (cue: Cue): cue is Extract<Item, "noodles" | "coffee" | "firewall"> => cue === "noodles" || cue === "coffee" || cue === "firewall";

interface MatchSoundsProps {
  session: MatchSession;
  roster: readonly RosterEntry[];
  /** No match is on. */
  waits: boolean;
  /** What the player does at a box and at a rack. */
  own: OwnSearch;
  repair: OwnRepair;
  racks: ReadonlyMap<string, RackView>;
  ghost: NightShift;
  /** The head of the player. */
  eyes: Vector3;
}

/** Everything that can be heard in a match. It has to come after everybody who moves something. */
export function MatchSounds({ session, roster, waits, own, repair, racks, ghost, eyes }: MatchSoundsProps) {
  const { finale } = session;
  useEffect(() => {
    speakers.play(finale ? "finale" : waits ? "launch" : "match");
    return () => speakers.play("launch");
  }, [finale, waits]);
  const [now] = useState(() => ({
    happenings: new Happenings(session, (rack) => (racks.get(rack)?.plugShare ?? 0) >= PUSHES[1]),
    surroundings: new Surroundings(), heart: new Heart(), fright: new Fright(), startle: new Startle(), told: new Told(),
    /** How the last command ended. */
    end: "",
  }));

  useEffect(() => {
    speakers.prepare(Object.keys(SOUNDS) as Sound[]);
    const hear = (sound: Sound, at: Vector3, strength = 1, late = 0) => {
      if (now.told.isNew(sound, at, performance.now() / 1000)) speakers.mixer?.play(sound, { at: at.clone(), strength, late });
    };
    const detach = [
      listen((cue, at, strength) => {
        // When a match begins or ends, all lids fall shut at once, and nobody has done that.
        if (cue === "lid-shut" && performance.now() / 1000 - now.happenings.putBackAt < SETTLES) return;
        const sound = soundOf(cue, at, strength);
        if (sound) hear(sound, at, strength, sound === "slam" ? FALLS : 0);
      }),
      session.onBoxSlammed((id) => hear("slam", BOXES.get(id)!, 1, FALLS)),
      session.onClosetCreaked((id) => hear("closet-creaks", CREAKS.get(id)!)),
      session.onCables(({ x, y, z, caught }) => {
        hear("cables", ghost.readHand(new Vector3()));
        if (caught) hear("caught", new Vector3(x, y, z), 1, FLIES);
      }),
      session.onSearchCheck(() => BOXES.has(own.box) && speakers.mixer?.play("latch", { at: BOXES.get(own.box), faster: 0.75 })),
      session.onRepairCommand(() => speakers.mixer?.play("asks")),
      session.onTrickPause(({ failed }) => failed && speakers.mixer?.play("refused")),
      session.onMatchOver((result) => {
        const { mixer } = speakers;
        if (!mixer || result.end === "ghost-left") return;
        now.happenings.end(mixer, session.getSnapshot().roster, result);
        const score = result.players.find(({ id }) => id === session.selfId)?.score ?? 0;
        mixer.play(score > 0 ? "won" : "lost", { late: ENDS });
      }),
    ];
    return () => {
      for (const stop of detach) stop();
      speakers.silence();
    };
  }, [session, own, ghost, now]);

  useFrame(({ camera, clock }, delta) => {
    const { mixer } = speakers;
    if (!mixer) return;
    const time = performance.now() / 1000;
    const { phase } = session.getSnapshot();
    now.happenings.hear(mixer, roster, phase, time, clock.elapsedTime);
    now.surroundings.hear(mixer, eyes, { now: time, clock: clock.elapsedTime, darkRoom: session.haunting.darkRoom, finale });

    const end = repair.card(performance.now())?.end ?? "";
    if (end !== now.end && end) mixer.play(end === "missed" ? "wrong" : "right");
    now.end = end;

    const self = roster.find(({ isSelf }) => isSelf);
    const hunts = phase === "playing" && self?.role === "ghost" && session.sees;
    const beat = now.heart.beat(hunts ? 0.5 + 0.5 * session.seek : 0, time, delta);
    if (beat > 0) mixer.play("heart", { strength: beat * HUNTS });

    const other = phase === "playing" && self?.role === "survivor" && self.life === "up" ? roster.find(({ role }) => role === "ghost") : undefined;
    // Under the floor it is nowhere.
    const isThere = other !== undefined && ghost.under === 0;
    const far = isThere ? farToSeen(ghost, eyes, camera) : Number.POSITIVE_INFINITY;
    if (now.startle.meets(far, time)) mixer.play("meets");
    const chased = isThere && isChased(session, other.id, eyes) ? ghost.group.position.distanceTo(eyes) : Number.POSITIVE_INFINITY;
    const pounds = now.fright.beat(fearOf(far, chased), delta);
    if (pounds) mixer.play("heart", pounds);
    mixer.update(eyes, camera);
  });
  return null;
}

/** How many metres away the ghost is, as long as a survivor has it on their screen. */
function farToSeen({ group: { position } }: NightShift, eyes: Vector3, camera: Camera): number {
  spot.copy(position).y += CHEST;
  const far = spot.distanceTo(eyes);
  if (far > SIGHT.far || wallBetween(camera.position, spot)) return Number.POSITIVE_INFINITY;
  const { x, y, z } = spot.project(camera);
  return Math.max(Math.abs(x), Math.abs(y)) < 1 && z < 1 ? far : Number.POSITIVE_INFINITY;
}

/** Whether the ghost sees this survivor. The server only says that it sees somebody. */
function isChased(session: MatchSession, ghostId: string, eyes: Vector3): boolean {
  if (!session.bodyOf(ghostId)?.sees || !session.readPose(ghostId, pose)) return false;
  return isInSight(pose, { x: eyes.x, y: eyes.y - HEAD, z: eyes.z }) && !wallBetween(spot.set(pose.x, pose.y + EYES, pose.z), eyes);
}
const spot = new Vector3();
const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 };
