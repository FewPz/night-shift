import { RUN_SPEED } from "@night-shift/shared/movement";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Group, type SpotLight, Vector3 } from "three";
import { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import { Character, type Motion } from "./Character";
import { MapView } from "./MapView";
import { NameTag } from "./NameTag";

const CAMERA_DISTANCE = 3.4;
const CAMERA_HEIGHT = 1.55;
const CAMERA_SHOULDER = 0.45;
/** Keeps the near plane out of the walls. */
const CAMERA_MARGIN = 0.25;

const NIGHT = "#0d1720";
/** A few cold lamps so that the graybox can be read. Phase 7 lights every room. */
const LAMPS: [number, number, number][] = [
  [24, 6.5, 21],
  [18, 7.4, 37],
  [-7, 5, 25],
  [4.5, 7.6, 8],
  [4.5, 7.6, 50],
  [29.5, 4, 53],
];

export function MatchScene({
  session,
  roster,
}: {
  session: MatchSession;
  roster: readonly RosterEntry[];
}) {
  return (
    <>
      <color attach="background" args={[NIGHT]} />
      <fog attach="fog" args={[NIGHT, 12, 48]} />
      <hemisphereLight args={["#cdd6de", "#6b6257", 2]} />
      <directionalLight position={[8, 20, 5]} intensity={0.8} color="#d5dfea" />
      {LAMPS.map((position) => (
        <pointLight key={position.join()} position={position} color="#d8e8f5" intensity={26} distance={16} />
      ))}
      <MapView />
      <MatchLoop session={session} />
      {roster.map((player) => (
        <Avatar key={player.id} session={session} player={player} />
      ))}
    </>
  );
}

/** Runs the match before anything else reads poses, then places the camera. */
function MatchLoop({ session }: { session: MatchSession }) {
  const camera = useThree((state) => state.camera);
  const surface = useThree((state) => state.gl.domElement);
  const controls = useRef<Controls>(null);
  const flashlight = useRef<SpotLight>(null);
  const [scratch] = useState(() => ({
    pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose,
    pivot: new Vector3(),
    direction: new Vector3(),
  }));

  useEffect(() => {
    const active = new Controls(surface);
    controls.current = active;
    return () => {
      controls.current = null;
      active.dispose();
    };
  }, [surface]);

  useFrame(() => {
    const active = controls.current;
    if (!active) return;
    session.update(performance.now(), active);

    const { pose, pivot, direction } = scratch;
    if (!session.readPose(session.selfId, pose)) return;
    camera.rotation.set(active.pitch, active.yaw, 0, "YXZ");
    pivot.set(pose.x, pose.y + CAMERA_HEIGHT, pose.z);
    direction.set(CAMERA_SHOULDER, 0, CAMERA_DISTANCE).applyEuler(camera.rotation);
    const wanted = direction.length();
    direction.divideScalar(wanted);
    const free = session.world.raycast(pivot, direction, wanted + CAMERA_MARGIN) - CAMERA_MARGIN;
    camera.position.copy(pivot).addScaledVector(direction, Math.max(free, 0.2));

    const light = flashlight.current;
    if (!light) return;
    // Held in front of the body, so that it does not light the player's own back.
    camera.getWorldDirection(direction);
    light.position.set(pose.x + direction.x * 0.5, pose.y + 1.35, pose.z + direction.z * 0.5);
    light.target.position.copy(light.position).addScaledVector(direction, 5);
    light.target.updateMatrixWorld();
  }, -1);

  return (
    <spotLight
      ref={flashlight}
      color="#fff1d6"
      intensity={60}
      distance={26}
      angle={0.5}
      penumbra={0.6}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0005}
      shadow-normalBias={0.03}
    />
  );
}

/** Works out how a character moved since the last frame, smoothed against network jitter. */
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

function Avatar({ session, player }: { session: MatchSession; player: RosterEntry }) {
  const group = useRef<Group>(null);
  const [pose] = useState<Pose>(() => ({ x: 0, y: 0, z: 0, yaw: 0 }));
  const [motion] = useState<Motion>(() => ({ speed: 0, forward: 0, side: 0, turn: 0 }));
  const placed = useRef(false);

  useFrame((_, delta) => {
    if (!group.current || !session.readPose(player.id, pose)) return;
    const { position, rotation } = group.current;
    // The first frame jumps from the origin to the spawn, which is not a movement.
    if (placed.current && delta > 0) measureMotion(motion, pose, position, rotation.y, delta);
    placed.current = true;
    position.set(pose.x, pose.y, pose.z);
    rotation.y = pose.yaw;
  });

  return (
    <group ref={group}>
      <Character role={player.role} look={player.look} motion={motion} />
      {!player.isSelf && <NameTag name={player.name} />}
    </group>
  );
}
