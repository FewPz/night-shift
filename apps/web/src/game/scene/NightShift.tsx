import { RUN_SPEED } from "@night-shift/shared/movement";
import { useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import { DoubleSide, type Group, type Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";
import type { Motion } from "./Character";
import { GHOST_JOINTS, getNightShiftParts } from "./night-shift-geometry";
import { Sway } from "./sway";

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide });
const SIDES = [-1, 1] as const;

/** Mostly still, then a sudden jerk about every three seconds. */
function twitch(time: number, seed: number): number {
  const cycle = (time + seed) % 3.1;
  if (cycle > 0.4) return 0;
  return Math.sin(cycle * 42) * (1 - cycle / 0.4);
}

export function NightShift({ motion }: { motion?: Motion }) {
  const parts = getNightShiftParts();
  const [faceMaterial] = useState(
    () => new MeshBasicMaterial({ map: parts.faceTexture, toneMapped: false }),
  );
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const face = useRef<Mesh>(null);
  const shoulders = useRef<(Group | null)[]>([]);
  const elbows = useRef<(Group | null)[]>([]);
  const hair = useRef<Group>(null);
  const trail = useRef<Group>(null);
  const chase = useRef(0);
  const [sway] = useState(() => ({
    lean: new Sway(40, 6, -0.34, 0.14),
    bank: new Sway(40, 6, -0.16, 0.16),
    hair: new Sway(38, 3, -0.75, 0.12),
    hairSide: new Sway(38, 3, -0.5, 0.5),
    // Never forward, which would push the cables through the floor.
    trail: new Sway(30, 5, -0.4, 0),
    trailTurn: new Sway(22, 3, -0.9, 0.9),
  }));

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime;
    const effort = Math.min((motion?.speed ?? 0) / RUN_SPEED, 1);
    chase.current += (effort - chase.current) * (1 - Math.exp(-5 * delta));
    const reach = chase.current;
    const jerk = twitch(time, 0);
    const forward = motion?.forward ?? 0;
    const turn = motion?.turn ?? 0;

    if (body.current) {
      body.current.position.y = 0.05 + Math.sin(time * 1.1) * 0.025;
      body.current.rotation.set(
        sway.lean.update(-forward * 0.048, delta),
        0,
        Math.sin(time * 0.7) * 0.03 + jerk * 0.015 + sway.bank.update(turn * reach * 0.02, delta),
      );
    }
    if (head.current) {
      head.current.rotation.set(0.1 + reach * 0.2, jerk * 0.16, 0.26 + Math.sin(time * 0.5) * 0.06 + jerk * 0.2);
    }
    if (hair.current) {
      // Kicked by the twitches as well, so that it is never quite still.
      hair.current.rotation.x = sway.hair.update(-forward * 0.09 + jerk * 0.1, delta);
      hair.current.rotation.z = sway.hairSide.update(turn * 0.05 - jerk * 0.5, delta);
    }
    if (trail.current) {
      trail.current.rotation.x = sway.trail.update(-forward * 0.05, delta);
      trail.current.rotation.y = sway.trailTurn.update(-turn * 0.1, delta);
    }
    if (face.current) {
      // The picture slips sideways during a jerk, like a bad signal.
      face.current.position.x = jerk * 0.012;
      face.current.scale.x = 1 + jerk * 0.08;
    }
    faceMaterial.color.setScalar(1.05 + Math.sin(time * 2.3) * 0.12);

    SIDES.forEach((side, i) => {
      const drift = Math.sin(time * 0.9 + side) * 0.05;
      const shoulder = shoulders.current[i];
      const elbow = elbows.current[i];
      // Hanging while it waits, both hands out in front while it hunts.
      if (shoulder) shoulder.rotation.set(0.16 + drift + reach * 1.15, 0, side * (0.13 - reach * 0.05));
      if (elbow) elbow.rotation.set(0.28 - drift + reach * 0.3 + twitch(time, 1.4 + i) * 0.12, 0, 0);
    });
  });

  return (
    <group ref={body}>
      <mesh geometry={parts.body} material={material} castShadow />
      <group ref={trail} position={[0, GHOST_JOINTS.trailY, 0]}>
        <mesh geometry={parts.trail} material={material} position={[0, -GHOST_JOINTS.trailY, 0]} castShadow />
      </group>
      <group ref={head} position={[0, GHOST_JOINTS.headY, GHOST_JOINTS.headZ]}>
        <mesh geometry={parts.head} material={material} castShadow />
        <group ref={hair} position={[0, GHOST_JOINTS.hairY, 0]}>
          <mesh geometry={parts.hair} material={material} position={[0, -GHOST_JOINTS.hairY, 0]} castShadow />
        </group>
        <mesh
          ref={face}
          geometry={parts.face}
          material={faceMaterial}
          position={[0, 0, -0.106]}
          rotation={[0, Math.PI, 0]}
        />
      </group>
      {SIDES.map((side, i) => (
        <group
          key={side}
          ref={(group) => {
            shoulders.current[i] = group;
          }}
          position={[side * GHOST_JOINTS.shoulderX, GHOST_JOINTS.shoulderY, GHOST_JOINTS.shoulderZ]}
        >
          <mesh geometry={parts.upperArm} material={material} castShadow />
          <group
            ref={(group) => {
              elbows.current[i] = group;
            }}
            position={[0, -GHOST_JOINTS.elbowDrop, 0]}
          >
            <mesh geometry={parts.forearm} material={material} castShadow />
          </group>
        </group>
      ))}
      <pointLight color="#8fd2ff" intensity={1.6} distance={3.5} position={[0, 1.5, -0.6]} />
    </group>
  );
}
