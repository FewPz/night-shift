import { IT_BUILDING, SCREENS } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { CanvasTexture, DoubleSide, MathUtils, type Mesh, type MeshBasicMaterial, RepeatWrapping, ShaderMaterial, SRGBColorSpace } from "three";
import type { BuildingView } from "../building/building-view";
import type { NightShift } from "../figure/night-shift";
import type { MatchSession } from "../match/match-session";

const DOORS = new Map((IT_BUILDING.layout.doors ?? []).map((door) => [door.id, door.box]));
/** Swings a second of a screen that is about to let the ghost out. More than three flashes a second can cause seizures. */
const SWINGS = 1.5;
/** How fast the cables grow over a door, and leave it, in shares a second. */
const GROWS = 3;
/** The hole in the floor: its size in metres, how far ahead of the ghost it opens, and how many times it could open or close in a second. */
const HOLE = { size: 1.9, ahead: 0.42, opens: 3.5 };
/** Over the papers on the floor. */
const RAISED = 0.012;

/** Black as if there were no floor, with an uneven edge where the light of the screens falls in. */
const HOLE_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const HOLE_FRAGMENT = /* glsl */ `
uniform float wide;
uniform float seconds;
varying vec2 vAt;
float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x), mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
}
void main() {
  float far = length(vAt);
  vec2 way = vAt / max(far, 1e-4);
  float edge = wide * (0.5 + 0.28 * cloud(way * 1.6 + seconds * 0.6) + 0.17 * cloud(way * 4.5 - seconds * 0.5) + 0.05 * cloud(way * 15.0));
  float hole = 1.0 - smoothstep(edge - 0.04, edge, far);
  float dim = 0.7 * (1.0 - smoothstep(edge * 0.8, max(edge * 1.5, 0.01), far)) * (1.0 - smoothstep(0.75, 1.0, far));
  vec2 inside = way * 3.2 + vec2(far * 2.6 + seconds * 1.3, 0.0);
  float falls = smoothstep(edge * 0.55, edge, far) * hole * smoothstep(0.5, 0.95, 0.6 * cloud(inside * 2.0) + 0.4 * cloud(inside * 5.0));
  gl_FragColor = vec4(vec3(0.22, 0.31, 0.46) * falls, max(hole, dim) * smoothstep(0.0, 0.15, wide));
}`;

/** What the tricks of the ghost look like: the lights, the door that it holds shut, the screen that it comes to, and the holes in the floor on its way. */
export function Haunted({ session, building, ghost }: { session: MatchSession; building: BuildingView; ghost: NightShift }) {
  const door = useRef<Mesh>(null);
  const screen = useRef<Mesh>(null);
  const hole = useRef<Mesh>(null);
  const [pictures] = useState(() => ({ cables: drawCables(), noise: drawNoise() }));
  const [pit] = useState(() => {
    const uniforms = { wide: { value: 0 }, seconds: { value: 0 } };
    const material = new ShaderMaterial({
      uniforms, vertexShader: HOLE_VERTEX, fragmentShader: HOLE_FRAGMENT,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    return { uniforms, material, at: "" as "" | "ghost" | "screen" };
  });
  useEffect(
    () => () => {
      building.haunt("", "");
      pictures.cables.dispose();
      pictures.noise.dispose();
      pit.material.dispose();
    },
    [building, pictures, pit],
  );

  useFrame(({ clock }, delta) => {
    const { darkRoom, lockedDoor, screen: flickers, emerges } = session.haunting;
    building.haunt(darkRoom, flickers);

    const [cables, glow] = [door.current!, screen.current!];
    const box = DOORS.get(lockedDoor);
    if (box) {
      cables.position.set(box.center.x, box.center.y, box.center.z);
      const alongX = box.size.x > box.size.z;
      cables.rotation.y = alongX ? 0 : Math.PI / 2;
      cables.scale.set(alongX ? box.size.x : box.size.z, box.size.y, 1);
    }
    fade(cables, box ? 1 : 0, 1 - Math.exp(-GROWS * delta));

    const from = SCREENS.find(({ id }) => id === flickers);
    if (from) {
      const turn = (from.turn * Math.PI) / 180;
      const { x, y, z } = from.middle;
      glow.position.set(x + Math.sin(turn) * 0.03, y, z + Math.cos(turn) * 0.03);
      glow.rotation.y = turn;
      glow.scale.set(from.size[0], from.size[1], 1);
    }
    const wave = 0.55 + 0.45 * Math.sin(clock.elapsedTime * SWINGS * 2 * Math.PI);
    fade(glow, from ? wave : 0, 1 - Math.exp(-14 * delta));
    if (glow.visible) pictures.noise.offset.y = (clock.elapsedTime * 0.35) % 1;

    // It opens under the ghost, closes again, and then opens in front of the screen, where it can be seen before anybody comes out.
    const [pool, { wide, seconds }] = [hole.current!, pit.uniforms];
    const at = !from ? "" : emerges || ghost.under === 1 ? "screen" : "ghost";
    if (wide.value === 0) pit.at = at;
    if (from && pit.at === "screen") pool.position.set(from.place.x, from.place.y + RAISED, from.place.z);
    else if (pit.at === "ghost" && ghost.under < 0.5) {
      const { position: { x, y, z }, rotation } = ghost.group;
      pool.position.set(x - Math.sin(rotation.y) * HOLE.ahead, y + RAISED, z - Math.cos(rotation.y) * HOLE.ahead);
    }
    const most = HOLE.opens * delta;
    wide.value += MathUtils.clamp((at !== "" && at === pit.at ? 1 : 0) - wide.value, -most, most);
    seconds.value = clock.elapsedTime;
    pool.visible = wide.value > 0;
  });

  // They stay in the scene from the beginning, so that their shaders are built before anybody needs them.
  return (
    <>
      <mesh ref={door} renderOrder={3}>
        <planeGeometry />
        <meshBasicMaterial map={pictures.cables} transparent opacity={0} side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={screen} renderOrder={3}>
        <planeGeometry />
        <meshBasicMaterial map={pictures.noise} color="#bcd4ff" transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={hole} material={pit.material} rotation-x={-Math.PI / 2} scale={HOLE.size} visible={false} renderOrder={3}>
        <planeGeometry />
      </mesh>
    </>
  );
}

function fade(mesh: Mesh, to: number, share: number): void {
  const material = mesh.material as MeshBasicMaterial;
  material.opacity += (to - material.opacity) * share;
  mesh.visible = material.opacity > 0.01;
}

/** Network cables that have grown across a doorway. */
function drawCables(): CanvasTexture {
  const [canvas, brush] = newCanvas(512, 768);
  const chance = chances(7);
  brush.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    const down = chance() < 0.4;
    const [a, b] = [chance(), chance()];
    const [x0, y0, x1, y1] = down ? [a * 512, -10, b * 512, 778] : [-10, a * 768, 522, b * 768];
    const bend = () => (chance() - 0.5) * 380;
    const [bx, by, cx, cy] = [(x0 * 2 + x1) / 3 + bend(), (y0 * 2 + y1) / 3 + bend(), (x0 + x1 * 2) / 3 + bend(), (y0 + y1 * 2) / 3 + bend()];
    const thick = 7 + chance() * 9;
    // A dark skin, and the light of the screen on it.
    for (const [color, wide, up] of [["#05070b", thick + 5, 0], [chance() < 0.25 ? "#2d4a78" : "#1a2230", thick, 0], ["#5f7fb4", thick * 0.18, -thick * 0.25]] as const) {
      brush.strokeStyle = color;
      brush.lineWidth = wide;
      brush.beginPath();
      brush.moveTo(x0, y0 + up);
      brush.bezierCurveTo(bx, by + up, cx, cy + up, x1, y1 + up);
      brush.stroke();
    }
  }
  return textureOf(canvas);
}

/** A picture without a signal. */
function drawNoise(): CanvasTexture {
  const [canvas, brush] = newCanvas(128, 128);
  const chance = chances(11);
  for (let y = 0; y < 128; y++) {
    const line = 0.35 + 0.65 * chance();
    for (let x = 0; x < 128; x += 2) {
      const level = Math.round(255 * line * (0.3 + 0.7 * chance()));
      brush.fillStyle = `rgb(${level} ${level} ${level})`;
      brush.fillRect(x, y, 2, 1);
    }
  }
  const texture = textureOf(canvas);
  texture.wrapT = RepeatWrapping;
  return texture;
}

function newCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  return [canvas, canvas.getContext("2d")!];
}

function textureOf(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Numbers that look random but are always the same. */
function chances(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}
