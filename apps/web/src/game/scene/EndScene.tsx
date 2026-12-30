import { GRIP, type Look } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { type Object3D, Vector3 } from "three";
import type { Cast } from "../figure/cast";
import { measureMotion, newMotion } from "../figure/motion";
import type { NightShift } from "../figure/night-shift";
import { burntAt, DARK, FLED, heldAt, runnerAt, type SceneName, SETS, standsAt, toSet, turnAt } from "./ending";
import { Corridor, MainDoor } from "./EndSets";

/** A scene after a match, and since when it is shown. */
export interface Playing {
  name: SceneName;
  /** What the last one wears. */
  look: Look;
  /** Milliseconds on the clock of the page. */
  since: number;
}

/** Which of the people in the building they are, for their shadows on the floor. During a scene there is nobody else. */
const [GHOST, LAST] = [0, 1];

/** Everybody who is in the scene after a match. The camera is up to the loop of the match. */
export function EndScene({ playing, cast, ghost }: { playing: Playing; cast: Cast; ghost: NightShift }) {
  return (
    <>
      {playing.name !== "fled" && <Beast playing={playing} ghost={ghost} />}
      {playing.name === "fled" && <Runner playing={playing} cast={cast} />}
      {playing.name === "fled" && <MainDoor since={playing.since} />}
      {playing.name === "dark" && <Corridor since={playing.since} />}
      {playing.name === "caught" && <Last playing={playing} cast={cast} ghost={ghost} />}
    </>
  );
}

const secondsOf = ({ since }: Playing) => (performance.now() - since) / 1000;

function Beast({ playing, ghost }: { playing: Playing; ghost: NightShift }) {
  const [motion] = useState(newMotion);
  const { at, yaw } = SETS[playing.name];
  const [pose] = useState(() => ({ x: at[0], y: at[1], z: at[2], yaw }));
  useEffect(() => {
    ghost.leave();
    ghost.number = GHOST;
    ghost.group.position.set(...at);
    ghost.group.rotation.y = yaw;
    return () => ghost.leave();
  }, [ghost, at, yaw]);
  useFrame(({ clock }, delta) => {
    const seconds = secondsOf(playing);
    if (playing.name === "caught") {
      pose.yaw = yaw + turnAt(seconds);
      ghost.held = heldAt(seconds);
      ghost.seek = 1;
    } else if (playing.name === "dark") {
      // It does not walk. It is somewhere else when the next lamp shows it.
      toSet("dark", [0, 0, standsAt(seconds)], ghost.group.position);
      Object.assign(pose, { x: ghost.group.position.x, z: ghost.group.position.z });
      ghost.isDark = seconds >= DARK.outs.at(-1)!;
      ghost.seek = seconds < DARK.eyes ? 0 : 1;
    } else {
      ghost.falls = true;
      ghost.burnt = burntAt(seconds);
      ghost.seek = 0.6;
    }
    const { position, rotation } = ghost.group;
    if (delta > 0) measureMotion(motion, pose, position, rotation.y, delta);
    position.set(pose.x, pose.y, pose.z);
    rotation.y = pose.yaw;
    ghost.update(motion, clock.elapsedTime, Math.min(delta, 0.1));
  });
  return null;
}

function Last({ playing, cast, ghost }: { playing: Playing; cast: Cast; ghost: NightShift }) {
  const [person] = useState(() => cast.survivor(playing.look, LAST));
  const [motion] = useState(newMotion);
  useEffect(() => {
    toSet("caught", [0, 0, -GRIP.far], person.group.position);
    person.group.rotation.y = SETS.caught.yaw + Math.PI;
    person.life = "down";
    return () => {
      ghost.neck = undefined;
      person.leave();
    };
  }, [person, ghost]);
  useFrame(({ clock }, delta) => {
    const held = heldAt(secondsOf(playing));
    person.lost = 1;
    person.held = held;
    ghost.neck = person.neck;
    if (!held) person.life = "dead";
    person.update(motion, clock.elapsedTime, Math.min(delta, 0.1));
  });
  return (
    <>
      <primitive object={person.group as Object3D} />
      <primitive object={person.hand.cable.mesh as Object3D} />
    </>
  );
}

/** The last one who has got out. */
function Runner({ playing, cast }: { playing: Playing; cast: Cast }) {
  const [person] = useState(() => cast.survivor(playing.look, LAST));
  const [motion] = useState(newMotion);
  const [pose] = useState(() => ({ x: 0, z: 0, yaw: SETS.fled.yaw }));
  useEffect(() => {
    toSet("fled", [0, 0, FLED.from[0]], person.group.position);
    person.group.rotation.y = pose.yaw;
    person.life = "up";
    person.held = undefined;
    person.lost = 0;
    // They run already.
    motion.forward = motion.speed = FLED.speed;
    return () => person.leave();
  }, [person, motion, pose]);
  useFrame(({ clock }, delta) => {
    const seconds = secondsOf(playing);
    if (seconds > FLED.out) {
      person.shown = false;
      person.leave();
      return;
    }
    const { position } = person.group;
    const { x, z } = toSet("fled", [0, 0, runnerAt(seconds)], next);
    Object.assign(pose, { x, z });
    // The second take begins somewhere else, but nobody has stopped.
    if (delta > 0 && z < position.z) measureMotion(motion, pose, position, pose.yaw, delta);
    position.set(x, SETS.fled.at[1], z);
    person.update(motion, clock.elapsedTime, Math.min(delta, 0.1));
  });
  return (
    <>
      <primitive object={person.group as Object3D} />
      <primitive object={person.hand.cable.mesh as Object3D} />
    </>
  );
}
const next = new Vector3();
