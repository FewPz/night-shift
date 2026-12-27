import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { type Camera, CustomToneMapping, type Object3D, type SpotLight, Vector3 } from "three";
import { catchMouse, MouseLook } from "../mouse-look";
import { Torch } from "../Torch";
import { loadBuilding } from "./building-view";
import { HAZE } from "./grade";

// Only for looking at the building while it is being made. Removed before it is finished.

type Point = readonly [x: number, y: number, z: number];

/** Places to jump to with the number keys: where to stand and what to look at. */
const PLACES: readonly { name: string; at: Point; look: Point }[] = [
  { name: "หน้าลิฟต์ ชั้น 2", at: [13.9, 6.6, 31.9], look: [14.6, 5.2, 24] },
  { name: "โถง จากประตูหน้า", at: [20.6, 1.6, 14.6], look: [14.9, 2.3, 20.5] },
  { name: "รอยลาก", at: [22.4, 1.6, 19.2], look: [16.6, 1.6, 21.6] },
  { name: "ประตูหน้า", at: [21.5, 1.5, 15.4], look: [21.3, 1.2, 12.3] },
  { name: "หน้าลิฟต์ ชั้น 1", at: [16.4, 1.6, 29.3], look: [14.4, 1.2, 25] },
  { name: "โถงกระจก", at: [21, 1.6, 28.5], look: [22, 2.2, 14] },
];

export function Viewer() {
  return (
    <main className="relative h-dvh w-dvw bg-black">
      <Canvas shadows="percentage" dpr={1} camera={{ fov: 60, near: 0.08, far: 140 }} gl={{ preserveDrawingBuffer: true, toneMapping: CustomToneMapping }}>
        <color attach="background" args={["#05070b"]} />
        <fogExp2 attach="fog" args={[HAZE.color, HAZE.density]} />
        <Suspense fallback={null}>
          <Scene />
          <HandTorch />
        </Suspense>
      </Canvas>
      <div id="help" className="pointer-events-none absolute bottom-4 left-4 rounded bg-black/60 px-4 py-3 text-sm leading-6 text-white/85">
        <p>คลิกที่ภาพแล้วใช้เมาส์หันมอง · WASD เดิน · Shift เร็วขึ้น · Space ขึ้น · C ลง · F ไฟฉาย · Esc ปล่อยเมาส์</p>
        <p>เมาส์ไวหรือช้าไป กด - ช้าลง หรือ = ไวขึ้น</p>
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
    const mouse = new MouseLook();
    const lock = () => void catchMouse(canvas).catch(() => {});
    const turn = (event: PointerEvent) => {
      // Dragging works as well, for whenever the browser does not hand over the mouse.
      const dragging = event.target === canvas && event.buttons !== 0;
      if (document.pointerLockElement !== canvas && !dragging) return;
      const [right, down] = mouse.read(event);
      camera.rotation.set(Math.max(-1.5, Math.min(1.5, camera.rotation.x - down)), camera.rotation.y - right, 0);
    };
    const press = (event: KeyboardEvent) => {
      const spot = PLACES[Number(event.code.replace("Digit", "")) - 1];
      if (spot) place(camera, spot.at, spot.look);
      if (event.code === "Space") event.preventDefault();
      mouse.adjust(event.code);
      held.add(event.code);
    };
    const release = (event: KeyboardEvent) => held.delete(event.code);
    const drop = () => held.clear();

    canvas.addEventListener("click", lock);
    window.addEventListener("pointermove", turn);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", drop);
    return () => {
      canvas.removeEventListener("click", lock);
      window.removeEventListener("pointermove", turn);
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

/** Held beside the camera, so that its shadows can be seen, and a little slower than the eyes. */
function HandTorch() {
  const light = useRef<SpotLight>(null);
  const [aim] = useState(() => ({ now: new Vector3(), wanted: new Vector3(), hand: new Vector3() }));
  useFrame(({ camera }, delta) => {
    const lamp = light.current;
    if (!lamp) return;
    camera.getWorldDirection(aim.wanted);
    // After a jump to another place it points ahead at once.
    if (aim.now.dot(aim.wanted) < 0.3) aim.now.copy(aim.wanted);
    aim.now.lerp(aim.wanted, 1 - Math.exp(-13 * delta)).normalize();
    lamp.position.copy(camera.position).add(aim.hand.set(0.2, -0.24, -0.05).applyQuaternion(camera.quaternion));
    lamp.target.position.copy(camera.position).addScaledVector(aim.now, 7);
    lamp.target.updateMatrixWorld();
  });
  return <Torch light={light} />;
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
    Object.assign(window, { look: (at: Point, look: Point) => place(camera, at, look), ready: true, renderer: gl, camera, view });
  }, [camera, gl]);
  useFrame(({ clock }) => {
    view.update(clock.elapsedTime);
    const counter = window as unknown as { frameCount?: number };
    counter.frameCount = (counter.frameCount ?? 0) + 1;
  });
  return <primitive object={view.group as Object3D} />;
}
