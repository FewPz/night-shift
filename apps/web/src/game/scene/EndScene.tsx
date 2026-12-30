import { GRIP, type Look } from "@night-shift/shared";
import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import type { Object3D } from "three";
import type { Cast } from "../figure/cast";
import { measureMotion, newMotion } from "../figure/motion";
import type { NightShift } from "../figure/night-shift";
import { burntAt, heldAt, type SceneName, SET, toSet, turnAt } from "./ending";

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
      <Beast playing={playing} ghost={ghost} />
      {playing.name === "caught" && <Last playing={playing} cast={cast} ghost={ghost} />}
    </>
  );
}

const secondsOf = ({ since }: Playing) => (performance.now() - since) / 1000;

function Beast({ playing, ghost }: { playing: Playing; ghost: NightShift }) {
  const [motion] = useState(newMotion);
  const [pose] = useState(() => ({ x: SET.at[0], y: SET.at[1], z: SET.at[2], yaw: SET.yaw }));
  useEffect(() => {
    ghost.leave();
    ghost.number = GHOST;
    ghost.group.position.set(...SET.at);
    ghost.group.rotation.y = SET.yaw;
    return () => ghost.leave();
  }, [ghost, playing]);
  useFrame(({ clock }, delta) => {
    const seconds = secondsOf(playing);
    if (playing.name === "caught") {
      pose.yaw = SET.yaw + turnAt(seconds);
      ghost.held = heldAt(seconds);
      ghost.seek = 1;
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
    toSet([0, 0, -GRIP.far], person.group.position);
    person.group.rotation.y = SET.yaw + Math.PI;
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
