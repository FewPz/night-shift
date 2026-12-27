import type { Look, Role } from "@night-shift/shared";
import { useFrame, useThree } from "@react-three/fiber";
import { use, useEffect, useRef, useState } from "react";
import { type Material, type Mesh, NoToneMapping, type PerspectiveCamera, type Scene, Vector2, type WebGLRenderer, WebGLRenderTarget } from "three";
import { loadBuilding } from "../building/building-view";
import { loadCast } from "../figure/cast";
import { beamUniforms } from "./beams";
import { Dust } from "./dust";
import { Film } from "./film";
import { Night } from "./night";
import { Hand } from "./shot";

const nights = new WeakMap<WebGLRenderer, Promise<Night>>();

/** The building and everybody in it, once for every canvas. */
function loadNight(renderer: WebGLRenderer): Promise<Night> {
  let night = nights.get(renderer);
  if (!night) {
    night = Promise.all([loadBuilding(renderer), loadCast(renderer)]).then(
      ([building, cast]) => new Night(building, { trousers: cast.survivor("trousers", 0), skirt: cast.survivor("skirt", 0) }, cast.ghost(1)),
    );
    nights.set(renderer, night);
  }
  return night;
}

/** Builds all shaders without holding up the page. Three.js has to believe that it draws for the film, or it would build others. */
async function warmUp(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): Promise<void> {
  const { toneMapping } = renderer;
  const film = new WebGLRenderTarget(1, 1);
  renderer.toneMapping = NoToneMapping;
  renderer.setRenderTarget(film);
  const built = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  renderer.toneMapping = toneMapping;
  await built;
  film.dispose();
}

/** Where the mouse is, from -1 to 1 in both directions. Fingers do not move the camera. */
function usePointer() {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const follow = ({ pointerType, clientX, clientY }: PointerEvent) => {
      if (pointerType === "mouse") pointer.current = { x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 };
    };
    window.addEventListener("pointermove", follow);
    return () => window.removeEventListener("pointermove", follow);
  }, []);
  return pointer;
}

/** Pictures that are drawn before the first one is shown, because the graphics card still gets ready during these. */
const UNSEEN = 3;
/** Nothing here moves fast, so screens that could show many more pictures only get one in so many seconds. */
const SHORTEST = 1 / 80;
/** Computers that need longer than this for a picture cannot keep up. Many save energy with 30 pictures a second, and those can. */
const SLOW = 1 / 26;
/** So many pictures are timed together. */
const TIMED = 50;

interface StageProps {
  role: Role;
  look: Look;
  /** Nothing moves, for people whom that makes ill. */
  calm: boolean;
  /** Called once, when the first pictures have been drawn. */
  onLive: () => void;
  /** Called whenever the computer cannot keep up. */
  onSlow: () => void;
}

/** The launch page's scene, drawn by itself instead of by the canvas, so that nothing is drawn before everything is ready. */
export function Stage({ role, look, calm, onLive, onSlow }: StageProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const invalidate = useThree((state) => state.invalidate);
  const night = use(loadNight(gl));
  const pointer = usePointer();
  const [stage] = useState(() => {
    const air = beamUniforms();
    const pixels = new Vector2();
    return { pixels, dust: new Dust(air, pixels), film: new Film(camera, night.lights.beams, air), hand: new Hand(camera), drawn: -1, waited: 0, timed: 0, took: 0 };
  });

  useEffect(() => {
    // The film has grain of its own, and noise that is added before it would be far too strong in the dark.
    scene.traverse((object) => {
      const { material } = object as Partial<Mesh>;
      if (material) (material as Material).dithering = false;
    });
    gl.setEffects([stage.film]);
    let here = true;
    void warmUp(gl, scene, camera).then(() => {
      if (here) stage.drawn = 0;
    });
    return () => {
      here = false;
      stage.drawn = -1;
      gl.setEffects(null);
      stage.film.dispose();
    };
  }, [gl, scene, camera, stage]);

  // When nothing moves, only something new is drawn.
  useEffect(() => invalidate(), [role, look, invalidate]);

  useFrame((_, passed) => {
    if (stage.drawn < 0) return;
    // Time stands still until somebody can see it.
    const moves = stage.drawn >= UNSEEN && !calm;
    stage.waited += passed;
    if (moves && stage.waited < SHORTEST) return;
    const { dust, film, hand, pixels, waited } = stage;
    stage.waited = 0;
    // It does not jump after the page was hidden.
    const delta = moves ? Math.min(waited, 0.1) : 0;
    night.update(delta, { role, look }, !moves);
    hand.update(night.seconds, delta, moves ? pointer.current : { x: 0, y: 0 });
    film.seconds = night.seconds;
    dust.update(night.seconds);
    gl.getDrawingBufferSize(pixels);
    gl.render(scene, camera);
    if (stage.drawn < UNSEEN && ++stage.drawn === UNSEEN) onLive();
    if (!moves || waited > 0.5) return;
    stage.took += waited;
    if (++stage.timed < TIMED) return;
    if (stage.took / stage.timed > SLOW) onSlow();
    stage.timed = stage.took = 0;
  }, 1);

  return (
    <>
      <primitive object={night.group} />
      <primitive object={stage.dust.points} />
    </>
  );
}
