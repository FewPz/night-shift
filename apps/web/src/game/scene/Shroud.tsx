import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Mesh, ShaderMaterial } from "three";
import type { MatchSession, RosterEntry } from "../match/match-session";

/** Metres from side to side, from its lowest to its highest wisp, and how far it goes below the floor, where nothing cuts it off. */
const SIZE = { wide: 2.8, high: 3.1, below: 0.5 };
/** Metres above the floor, and between the two. */
const EYES = { high: 1.6, apart: 0.085 };
/** How much the eyes burn before the ghost is ready, and how fast that changes, in shares a second. */
const [ASLEEP, WAKES] = [0.3, 3];

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = vec2(position.x * ${SIZE.wide.toFixed(2)}, (position.y + 0.5) * ${SIZE.high.toFixed(2)} - ${SIZE.below.toFixed(2)});
  // It always faces the camera, and comes nearer than it is, because the floor would cut it off.
  vec4 seen = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(vAt, 0.0, 0.0)) * vec4(vec3(0.8), 1.0);
  gl_Position = projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */ `
uniform float seconds;
uniform float awake;
varying vec2 vAt;
float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x), mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
}
void main() {
  vec2 at = vAt * 1.5 - vec2(0.0, seconds * 0.16);
  at += 0.7 * (vec2(cloud(at * 0.9 + 7.0), cloud(at * 0.9 + 31.0)) - 0.5);
  float smoke = 0.5 * cloud(at) + 0.27 * cloud(at * 2.3 + 5.0) + 0.15 * cloud(at * 4.9 + 11.0) + 0.08 * cloud(at * 10.3 + 17.0);
  // It stands there like somebody, and has no edge anywhere.
  float far = length(vec2(vAt.x, vAt.y - clamp(vAt.y, 0.1, 1.45)));
  float thick = (1.0 - smoothstep(0.2, 1.05, far + (smoke - 0.5) * 1.1)) * smoothstep(-0.2, 0.2, vAt.y + (smoke - 0.5) * 0.3);
  vec2 face = vAt - vec2(0.0, ${EYES.high.toFixed(2)});
  float red = exp(-dot(face, face) * 22.0) * (0.35 + 1.1 * smoke) * awake;
  float eye = length(vec2(abs(face.x) - ${(EYES.apart / 2).toFixed(4)}, face.y));
  vec3 color = mix(vec3(0.03, 0.055, 0.055), vec3(0.008, 0.014, 0.014), thick) + vec3(0.62, 0.05, 0.03) * red;
  color += vec3(1.0, 0.86, 0.8) * (1.0 - smoothstep(0.005, 0.014, eye)) * (0.25 + 0.75 * awake);
  gl_FragColor = vec4(color, thick * 0.97);
}`;

/** What survivors see of the ghost in the line-up: a dark cloud with two eyes, which burn as soon as it is ready. */
export function Shroud({ session, player }: { session: MatchSession; player: RosterEntry | undefined }) {
  const mesh = useRef<Mesh>(null);
  const [{ uniforms, material }] = useState(() => {
    const uniforms = { seconds: { value: 0 }, awake: { value: ASLEEP } };
    return { uniforms, material: new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }) };
  });
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }, delta) => {
    const line = player && session.lineOf(player.id);
    mesh.current!.visible = line !== undefined;
    if (!line) return;
    mesh.current!.position.set(...line.stand.at);
    uniforms.seconds.value = clock.elapsedTime;
    uniforms.awake.value += ((line.ready ? 1 : ASLEEP) - uniforms.awake.value) * (1 - Math.exp(-WAKES * delta));
  });
  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={4}>
      <planeGeometry />
    </mesh>
  );
}
