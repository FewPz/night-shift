import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { MathUtils, Vector3 } from "three";
import type { NightShift } from "../figure/night-shift";
import { Ribbons } from "../figure/ribbons";
import type { MatchSession, Pose } from "../match/match-session";

const { smoothstep } = MathUtils;

/** Seconds that the cables need to get there, that they hold on, and until they are back. */
const [FLIES, HOLDS, RETURNS] = [0.13, 0.62, 0.22];
/** How many of them fly, and how many half turns lie around whoever is caught. */
const [FLYING, AROUND] = [6, 6];
/** Metres over the floor at which somebody is held, and how far the turns are from their middle. */
const [HELD, RADIUS] = [1.1, 0.27];
/** No wall is between them and their end when they are so close to it. */
const MARGIN = 0.1;

/** The network cables that the ghost throws. They are in the scene from the start, so that their shader is there when it is needed. */
export function Cables({ session, ghost }: { session: MatchSession; ghost: NightShift }) {
  const [now] = useState(() => {
    const uniforms = { reached: { value: 0 }, flying: { value: FLYING } };
    const ribbons = new Ribbons(FLYING + AROUND, {
      uniforms,
      shines: false,
      wide: "position.x < flying ? 0.011 + 0.003 * mod(position.x, 3.0) : 0.014",
      // A dark skin, and the light of the screen on it.
      paint: /* glsl */ `
        void main() {
          if (vAt.x > reached) discard;
          float round = sqrt(max(0.0, 1.0 - vAt.y * vAt.y));
          vec3 skin = mod(vNumber + 0.5, 4.0) < 1.0 ? vec3(0.13, 0.21, 0.35) : vec3(0.075, 0.095, 0.14);
          vec3 color = skin * (0.25 + 0.75 * round) + vec3(0.3, 0.42, 0.62) * smoothstep(0.35, 0.05, abs(vAt.y + 0.4)) * 0.6;
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
    ribbons.mesh.visible = false;
    return { ribbons, uniforms, seconds: Number.POSITIVE_INFINITY, caught: "", end: new Vector3(), hand: new Vector3(), way: new Vector3(), side: new Vector3(), pose: { x: 0, y: 0, z: 0, yaw: 0 } satisfies Pose };
  });
  useEffect(() => () => now.ribbons.dispose(), [now]);

  useEffect(
    () =>
      session.onCables(({ x, y, z, caught }) => {
        now.end.set(x, y, z);
        now.caught = caught;
        now.seconds = 0;
        ghost.throwCables();
      }),
    [session, ghost, now],
  );

  useFrame((_, delta) => {
    const { ribbons: { mesh, points }, uniforms, end, hand, way, side, pose } = now;
    now.seconds += delta;
    const t = now.seconds;
    mesh.visible = t < FLIES + HOLDS + RETURNS;
    if (!mesh.visible) return;
    ghost.readHand(hand);
    if (now.caught && session.readPose(now.caught, pose)) end.set(pose.x, pose.y + HELD, pose.z);
    way.subVectors(end, hand);
    let far = Math.max(way.length(), 0.01);
    way.divideScalar(far);
    // They do not go through a wall if there was nobody to catch.
    if (!now.caught) far = Math.min(far, session.world.raycast(hand, way, far + MARGIN));
    side.set(-way.z, 0, way.x).normalize();

    const back = smoothstep(t, FLIES + HOLDS, FLIES + HOLDS + RETURNS);
    uniforms.reached.value = Math.min(1, t / FLIES) * (1 - back);
    // They come in waves, and are pulled straight as soon as they hold on to something.
    const loose = 1 - smoothstep(t, FLIES * 0.6, FLIES + 0.12) + back * 0.8;
    for (let i = 0; i < FLYING; i++) {
      const [from, over, to] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
      const turn = (i / FLYING) * Math.PI * 2;
      from.copy(hand);
      to.copy(hand).addScaledVector(way, far).addScaledVector(side, Math.cos(turn) * 0.13);
      to.y += Math.sin(turn) * 0.16;
      over.addVectors(from, to).multiplyScalar(0.5).addScaledVector(side, Math.cos(turn * 2 + 1) * (0.06 + 0.75 * loose));
      over.y += Math.sin(turn * 2 + 1) * (0.05 + 0.5 * loose) - 0.1 * loose;
    }
    const holds = now.caught !== "" && t > FLIES && back < 0.5;
    for (let i = 0; i < AROUND; i++) {
      const [from, over, to] = [0, 1, 2].map((point) => points[(FLYING + i) * 3 + point]!) as [Vector3, Vector3, Vector3];
      if (!holds) {
        for (const point of [from, over, to]) point.copy(hand);
        continue;
      }
      // Two halves make a turn, and every turn lies a little lower and askew.
      const front = i % 2 ? 1 : -1;
      const high = end.y + 0.16 - Math.floor(i / 2) * 0.17;
      from.copy(end).addScaledVector(side, -RADIUS).setY(high + 0.05);
      to.copy(end).addScaledVector(side, RADIUS).setY(high - 0.05);
      over.copy(end).addScaledVector(way, front * RADIUS * 2.1).setY(high + front * 0.05);
    }
  });
  return <primitive object={now.ribbons.mesh} />;
}
