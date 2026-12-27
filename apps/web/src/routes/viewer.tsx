import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createFileRoute } from "@tanstack/react-router";
import { Suspense, use, useEffect, useRef } from "react";
import { type Camera, type Object3D, Vector3 } from "three";
import { loadBuilding } from "../game/building/building-view";

// Only for looking at the building while it is being made. Removed before it is finished.
export const Route = createFileRoute("/viewer")({ ssr: false, component: Viewer });

type Point = readonly [x: number, y: number, z: number];

/** Places to jump to with the number keys: where to stand and what to look at. */
const PLACES: readonly { name: string; at: Point; look: Point }[] = [
  { name: "โถงกระจก", at: [21, 1.6, 28.5], look: [22, 2.2, 14] },
  { name: "มองเข้าในตึก", at: [26, 1.6, 13.5], look: [16, 1.4, 27] },
  { name: "หน้าลิฟต์ ชั้น 1", at: [16.6, 1.6, 29.3], look: [14.3, 1.3, 25] },
  { name: "หน้าลิฟต์ ชั้น 2", at: [13.8, 6.4, 31], look: [14.5, 6, 20] },
  { name: "หน้าตึก", at: [34, 1.7, 4], look: [22, 3, 18] },
];

function Viewer() {
  return (
    <main className="relative h-dvh w-dvw bg-black">
      <Canvas dpr={1} camera={{ fov: 60, near: 0.08, far: 140 }} gl={{ preserveDrawingBuffer: true }}>
        <color attach="background" args={["#05070b"]} />
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
      <div id="help" className="pointer-events-none absolute bottom-4 left-4 rounded bg-black/60 px-4 py-3 text-sm leading-6 text-white/85">
        <p>คลิกที่ภาพแล้วใช้เมาส์หันมอง · WASD เดิน · Shift เร็วขึ้น · Space ขึ้น · C ลง · Esc ปล่อยเมาส์</p>
        <p>{PLACES.map(({ name }, i) => `${i + 1} ${name}`).join(" · ")}</p>
      </div>
    </main>
  );
}

function place(camera: Camera, at: Point, look: Point): void {
  camera.position.set(...at);
  camera.lookAt(...look);
}

/** Flies through the building, also through walls. */
function useFlight(): void {
  const { gl, camera } = useThree();
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const canvas = gl.domElement;
    const held = keys.current;
    // Turning comes before nodding, so that the horizon stays level.
    camera.rotation.order = "YXZ";
    const lock = () => void canvas.requestPointerLock();
    const turn = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      camera.rotation.y -= event.movementX * 0.0022;
      camera.rotation.x = Math.max(-1.5, Math.min(1.5, camera.rotation.x - event.movementY * 0.0022));
    };
    const press = (event: KeyboardEvent) => {
      const spot = PLACES[Number(event.code.replace("Digit", "")) - 1];
      if (spot) place(camera, spot.at, spot.look);
      if (event.code === "Space") event.preventDefault();
      held.add(event.code);
    };
    const release = (event: KeyboardEvent) => held.delete(event.code);
    const drop = () => held.clear();

    canvas.addEventListener("click", lock);
    window.addEventListener("mousemove", turn);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", drop);
    return () => {
      canvas.removeEventListener("click", lock);
      window.removeEventListener("mousemove", turn);
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", drop);
    };
  }, [gl, camera]);

  useFrame((_, delta) => {
    const held = keys.current;
    const axis = (plus: string, minus: string) => Number(held.has(plus)) - Number(held.has(minus));
    const [side, up, back] = [axis("KeyD", "KeyA"), axis("Space", "KeyC"), axis("KeyS", "KeyW")];
    if (side === 0 && up === 0 && back === 0) return;
    const step = Math.min(delta, 0.1) * (held.has("ShiftLeft") ? 9 : 3);
    const move = new Vector3(side, 0, back).normalize().applyAxisAngle(camera.up, camera.rotation.y);
    camera.position.addScaledVector(move, step);
    camera.position.y += up * step;
  });
}

function Scene() {
  const { gl, camera } = useThree();
  const view = use(loadBuilding(gl));
  useFlight();
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const read = (key: string, fallback: Point) => (query.get(key)?.split(",").map(Number) as Point | undefined) ?? fallback;
    place(camera, read("at", PLACES[0]!.at), read("look", PLACES[0]!.look));
    // For the scripts that take pictures.
    Object.assign(window, { look: (at: Point, look: Point) => place(camera, at, look), ready: true, renderer: gl });
  }, [camera, gl]);
  useFrame(() => {
    const counter = window as unknown as { frameCount?: number };
    counter.frameCount = (counter.frameCount ?? 0) + 1;
  });
  return <primitive object={view.group as Object3D} />;
}
