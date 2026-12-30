import { IT_BUILDING } from "@night-shift/shared/map";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { type Camera, CatmullRomCurve3, CustomToneMapping, type Object3D, type SpotLight, Vector3, type WebGLRenderer } from "three";
import type { Motion } from "../figure/motion";
import { LightAround } from "../figure/light-around";
import { loadFigure } from "../figure/load";
import { Person } from "../figure/person";
import { catchMouse, MouseLook } from "../mouse-look";
import { Particles } from "../particles/particles";
import { useSharpness } from "../sharpness";
import { loadThings } from "../things/load-things";
import { Torch } from "../Torch";
import { loadBuilding } from "./building-view";
import { HAZE } from "./grade";
import { BOX_PLACE, Boxes } from "./ViewerBoxes";
import { Ghost, GHOST_PLACE } from "./ViewerGhost";

// Only for looking at the building while it is being made. Removed before it is finished.

type Point = readonly [x: number, y: number, z: number];

export interface ViewerPlace {
  name: string;
  at: Point;
  look: Point;
}
/** Places to jump to with the number keys from 1 to 9 and 0: where to stand and what to look at. */
const PLACES: readonly ViewerPlace[] = [
  { name: "หน้าลิฟต์ ชั้น 2", at: [13.9, 6.6, 31.9], look: [14.6, 5.2, 24] },
  { name: "โถง จากประตูหน้า", at: [20.6, 1.6, 14.6], look: [14.9, 2.3, 20.5] },
  { name: "รอยลาก", at: [22.4, 1.6, 19.2], look: [16.6, 1.6, 21.6] },
  { name: "ประตูหน้า", at: [21.5, 1.5, 15.4], look: [21.3, 1.2, 12.3] },
  { name: "หน้าลิฟต์ ชั้น 1", at: [16.4, 1.6, 29.3], look: [14.4, 1.2, 25] },
  { name: "โถงกระจก", at: [21, 1.6, 28.5], look: [22, 2.2, 14] },
  { name: "นักศึกษา ยืน", at: [14.75, 6.35, 30.75], look: [15.05, 5.85, 28.6] },
  { name: "นักศึกษา เดินและวิ่ง", at: [24.6, 1.6, 17.2], look: [20.3, 0.9, 22] },
  GHOST_PLACE,
  BOX_PLACE,
];

export function Viewer() {
  // Hidden at first, so that nothing is in the way of a screenshot.
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const toggle = (event: KeyboardEvent) => event.code === "KeyH" && setHelp((shown) => !shown);
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, []);
  return (
    <main className="relative h-dvh w-dvw bg-black">
      <Canvas shadows="percentage" dpr={1} camera={{ fov: 60, near: 0.08, far: 140 }} gl={{ preserveDrawingBuffer: true, toneMapping: CustomToneMapping }}>
        <color attach="background" args={["#05070b"]} />
        <fogExp2 attach="fog" args={[HAZE.color, HAZE.density]} />
        <Suspense fallback={null}>
          <Scene />
          <Students />
          <Ghost />
          <Boxes />
          <HandTorch />
          {/* Scripts that take pictures want all of the pixels. */}
          {!navigator.webdriver && <Sharpness />}
        </Suspense>
      </Canvas>
      <div hidden={!help} className="pointer-events-none absolute bottom-4 left-4 rounded bg-black/60 px-4 py-3 text-sm leading-6 text-white/85">
        <p>คลิกที่ภาพแล้วใช้เมาส์หันมอง · WASD เดิน · Shift เร็วขึ้น · Space ขึ้น · C ลง · F ไฟฉาย · Esc ปล่อยเมาส์</p>
        <p>เมาส์ไวหรือช้าไป กด - ช้าลง หรือ = ไวขึ้น · H ซ่อนข้อความนี้</p>
        <p>{PLACES.map(({ name }, i) => `${(i + 1) % 10} ${name}`).join(" · ")}</p>
      </div>
    </main>
  );
}

function Sharpness() {
  useSharpness();
  return null;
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
      const spot = PLACES[(Number(event.code.replace("Digit", "")) + 9) % 10];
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
  const { gl } = useThree();
  const { air } = use(loadBuilding(gl));
  const light = useRef<SpotLight>(null);
  useEffect(() => {
    const lamp = light.current!;
    air.carried.add(lamp);
    return () => void air.carried.delete(lamp);
  }, [air]);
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

const afloat = new WeakMap<WebGLRenderer, Promise<Particles>>();

function loadParticles(renderer: WebGLRenderer): Promise<Particles> {
  let found = afloat.get(renderer);
  if (!found) {
    found = loadBuilding(renderer).then(async (view) => new Particles(view, await LightAround.load(view.uniforms)));
    afloat.set(renderer, found);
  }
  return found;
}

function Scene() {
  const { gl, camera } = useThree();
  const view = use(loadBuilding(gl));
  const particles = use(loadParticles(gl));
  useFlight();
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const read = (key: string, fallback: Point) => (query.get(key)?.split(",").map(Number) as Point | undefined) ?? fallback;
    place(camera, read("at", PLACES[0]!.at), read("look", PLACES[0]!.look));
    // For the scripts that take pictures.
    Object.assign(window, { look: (at: Point, look: Point) => place(camera, at, look), ready: true, renderer: gl, camera, view, particles });
  }, [camera, gl]);
  useFrame(({ clock }) => {
    IT_BUILDING.data.exits.forEach((_, i) => view.unlock(i, view.finale));
    view.update(clock.elapsedTime);
    particles.update(clock.elapsedTime, camera, view.finale);
    const counter = window as unknown as { frameCount?: number };
    counter.frameCount = (counter.frameCount ?? 0) + 1;
  });
  return (
    <>
      <primitive object={view.group as Object3D} />
      <primitive object={particles.group as Object3D} />
    </>
  );
}

const students = new WeakMap<WebGLRenderer, Promise<Person[]>>();

function loadStudents(renderer: WebGLRenderer): Promise<Person[]> {
  let found = students.get(renderer);
  if (!found) {
    found = (async () => {
      const [view, figure, make] = await Promise.all([loadBuilding(renderer), loadFigure("student", renderer), loadThings(renderer)]);
      const light = await LightAround.load(view.uniforms);
      return [0, 1].map((number) => new Person(figure, view.uniforms, light, number, make));
    })();
    students.set(renderer, found);
  }
  return found;
}

/** Where the second student goes around in the lobby. */
const ROUND = new CatmullRomCurve3(
  [[19.4, 19.6], [22, 18.6], [23.4, 20.8], [22.4, 23.6], [19.9, 24.2], [18.3, 22]].map(([x, z]) => new Vector3(x, 0, z)), true,
);
/** Stands for a moment, walks, and then runs: from which second on, and how fast. */
const PACE = [[0, 0], [2.5, 2.6], [10, 4.6], [15, 0]] as const;

/** One student stands in front of the lifts, and another one goes around in the lobby. */
function Students() {
  const { gl } = useThree();
  const [standing, walking] = use(loadStudents(gl)) as [Person, Person];
  const [walk] = useState(() => ({ gone: 0, speed: 0, heading: 0, turned: Number.NaN, tangent: new Vector3() }));
  useEffect(() => {
    standing.group.position.set(15.05, 4.8, 28.6);
    standing.group.rotation.y = Math.PI;
    Object.assign(window, { people: [standing, walking] });
  }, [standing, walking]);
  useFrame(({ clock }, delta) => {
    const [seconds, step] = [clock.elapsedTime, Math.min(delta, 0.1)];
    const still: Motion = { speed: 0, forward: 0, side: 0, turn: 0 };
    standing.update(still, seconds, step);

    const wanted = PACE.findLast(([from]) => seconds % 16 >= from)![1];
    walk.speed += Math.max(-9 * step, Math.min(9 * step, wanted - walk.speed));
    walk.gone = (walk.gone + (walk.speed * step) / ROUND.getLength()) % 1;
    ROUND.getPointAt(walk.gone, walking.group.position);
    ROUND.getTangentAt(walk.gone, walk.tangent);
    // At rest they look to the north.
    const heading = Math.atan2(-walk.tangent.x, -walk.tangent.z);
    const turned = Number.isNaN(walk.turned) ? 0 : Math.atan2(Math.sin(heading - walk.turned), Math.cos(heading - walk.turned));
    walk.turned = walking.group.rotation.y = heading;
    walking.update({ speed: walk.speed, forward: walk.speed, side: 0, turn: turned / Math.max(step, 1e-3) }, seconds, step);
  });
  return (
    <>
      <primitive object={standing.group as Object3D} />
      <primitive object={walking.group as Object3D} />
    </>
  );
}
