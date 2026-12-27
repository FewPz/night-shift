import { EMPTY_ROOM } from "@night-shift/shared/movement";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Group, Vector3 } from "three";
import { Controls } from "../match/controls";
import type { MatchSession, Pose, RosterEntry } from "../match/match-session";
import { Character } from "./Character";
import { NameTag } from "./NameTag";

const CAMERA_DISTANCE = 3.4;
const CAMERA_HEIGHT = 1.55;
const CAMERA_SHOULDER = 0.45;
/** Keeps the near plane out of the walls. */
const CAMERA_MARGIN = 0.25;

const [FLOOR, ...WALLS] = EMPTY_ROOM.solids;

export function MatchScene({
  session,
  roster,
}: {
  session: MatchSession;
  roster: readonly RosterEntry[];
}) {
  return (
    <>
      <color attach="background" args={["#0a0f15"]} />
      <fog attach="fog" args={["#0a0f15", 10, 34]} />
      <hemisphereLight args={["#9db8d6", "#1a1712", 1.1]} />
      <directionalLight
        position={[6, 12, 4]}
        intensity={1.6}
        color="#cfe0f5"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      {FLOOR && (
        <mesh position={[FLOOR.center.x, FLOOR.center.y, FLOOR.center.z]} receiveShadow>
          <boxGeometry args={[FLOOR.size.x, FLOOR.size.y, FLOOR.size.z]} />
          <meshStandardMaterial color="#48525c" roughness={0.9} />
        </mesh>
      )}
      {WALLS.map(({ center, size }) => (
        <mesh key={`${center.x},${center.z}`} position={[center.x, center.y, center.z]} receiveShadow>
          <boxGeometry args={[size.x, size.y, size.z]} />
          <meshStandardMaterial color="#5d6a76" roughness={0.95} />
        </mesh>
      ))}
      <gridHelper args={[24, 24, "#6b7a88", "#38424c"]} position={[0, 0.005, 0]} />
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
  }, -1);

  return null;
}

function Avatar({ session, player }: { session: MatchSession; player: RosterEntry }) {
  const group = useRef<Group>(null);
  const [pose] = useState<Pose>(() => ({ x: 0, y: 0, z: 0, yaw: 0 }));

  useFrame(() => {
    if (!group.current || !session.readPose(player.id, pose)) return;
    group.current.position.set(pose.x, pose.y, pose.z);
    group.current.rotation.y = pose.yaw;
  });

  return (
    <group ref={group}>
      <Character role={player.role} />
      {!player.isSelf && <NameTag name={player.name} />}
    </group>
  );
}
