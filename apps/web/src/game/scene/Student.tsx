import type { Look } from "@night-shift/shared";
import { RUN_SPEED } from "@night-shift/shared/movement";
import { useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import { DoubleSide, type Group, type Mesh, MeshStandardMaterial } from "three";
import type { Motion } from "./Character";
import { getStudentGeometry, JOINTS } from "./student-geometry";
import { Sway } from "./sway";

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const skirtMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.85,
  side: DoubleSide,
});

/** Radians of the stride cycle per metre walked, so that the feet roughly match the floor. */
const STRIDE_RATE = 4.1;
const SIDES = [-1, 1] as const;

export function Student({ look, motion }: { look: Look; motion?: Motion }) {
  const geometry = getStudentGeometry(look);
  const body = useRef<Group>(null);
  const skirt = useRef<Mesh>(null);
  // Index 0 is the left side and 1 the right, as in SIDES.
  const shoulders = useRef<(Group | null)[]>([]);
  const elbows = useRef<(Group | null)[]>([]);
  const hips = useRef<(Group | null)[]>([]);
  const knees = useRef<(Group | null)[]>([]);
  const hair = useRef<Group>(null);
  const stride = useRef(0);
  const [sway] = useState(() => ({
    lean: new Sway(70, 9, -0.22, 0.16),
    bank: new Sway(60, 10, -0.14, 0.14),
    skirt: new Sway(80, 6, -0.12, 0.1),
    skirtTurn: new Sway(60, 5, -0.35, 0.35),
    // Hair stops at the neck when it swings forward.
    hair: new Sway(55, 4, -0.7, 0.05),
    hairSide: new Sway(55, 4, -0.3, 0.3),
  }));

  useFrame(({ clock }, delta) => {
    const speed = motion?.speed ?? 0;
    const effort = Math.min(speed / RUN_SPEED, 1);
    stride.current += speed * STRIDE_RATE * delta;
    // A long skirt shortens the step.
    const legSwing = effort * (look === "skirt" ? 0.38 : 0.72);
    const breath = Math.sin(clock.elapsedTime * 1.6) * 0.012;

    SIDES.forEach((side, i) => {
      const phase = Math.sin(stride.current) * side;
      const lift = Math.max(0, Math.cos(stride.current) * side);
      const shoulder = shoulders.current[i];
      const elbow = elbows.current[i];
      const hip = hips.current[i];
      const knee = knees.current[i];
      if (shoulder) shoulder.rotation.set(-phase * effort * 0.75, 0, side * (0.09 + breath));
      if (elbow) elbow.rotation.x = 0.12 + effort * 0.95;
      if (hip) hip.rotation.x = phase * legSwing;
      if (knee) knee.rotation.x = -(effort * 0.12 + lift * legSwing * 1.5);
    });
    const forward = motion?.forward ?? 0;
    const turn = motion?.turn ?? 0;
    const bounce = Math.sin(stride.current * 2) * effort;
    if (skirt.current) {
      skirt.current.rotation.x = sway.skirt.update(-forward * 0.018 + bounce * 0.04, delta);
      skirt.current.rotation.y = sway.skirtTurn.update(-turn * 0.03, delta);
    }
    if (hair.current) {
      hair.current.rotation.x = sway.hair.update(-forward * 0.07 + bounce * 0.1, delta);
      hair.current.rotation.z = sway.hairSide.update(turn * 0.03, delta);
    }
    if (body.current) {
      body.current.position.y = Math.abs(Math.cos(stride.current)) * effort * 0.035;
      // Leans into the run, rocks back when stopping, and banks into turns.
      body.current.rotation.x = sway.lean.update(-forward * 0.026, delta);
      body.current.rotation.z = sway.bank.update(turn * effort * 0.018, delta);
    }
  });

  return (
    <group ref={body}>
      <mesh geometry={geometry.torso} material={material} castShadow />
      <mesh geometry={geometry.head} material={material} position={[0, JOINTS.neckY, 0]} castShadow />
      {geometry.hair && (
        <group ref={hair} position={[0, JOINTS.neckY + JOINTS.hairY, 0]}>
          <mesh geometry={geometry.hair} material={material} position={[0, -JOINTS.hairY, 0]} castShadow />
        </group>
      )}
      {geometry.skirt && (
        <mesh
          ref={skirt}
          geometry={geometry.skirt}
          material={skirtMaterial}
          position={[0, JOINTS.waistY - 0.015, 0]}
          castShadow
        />
      )}
      {SIDES.map((side, i) => (
        <group key={side}>
          <group
            ref={(group) => {
              shoulders.current[i] = group;
            }}
            position={[side * geometry.shoulderX, JOINTS.shoulderY, 0]}
          >
            <mesh geometry={geometry.upperArm} material={material} castShadow />
            <group
              ref={(group) => {
                elbows.current[i] = group;
              }}
              position={[0, -JOINTS.elbowDrop, 0]}
              // Mirrored so that both palms face the body.
              scale={[side, 1, 1]}
            >
              <mesh geometry={geometry.forearm} material={material} castShadow />
            </group>
          </group>
          <group
            ref={(group) => {
              hips.current[i] = group;
            }}
            position={[side * JOINTS.hipX, JOINTS.hipY, 0]}
          >
            <mesh geometry={geometry.thigh} material={material} castShadow />
            <group
              ref={(group) => {
                knees.current[i] = group;
              }}
              position={[0, -JOINTS.kneeDrop, 0]}
            >
              <mesh geometry={geometry.shin} material={material} castShadow />
            </group>
          </group>
        </group>
      ))}
    </group>
  );
}
