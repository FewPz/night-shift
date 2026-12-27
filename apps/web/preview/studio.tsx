import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
import { EMPTY_ROOM, MovementWorld, RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CustomToneMapping, type Group, type SpotLight, Vector3 } from "three";
import { CONTENTS, SearchBox } from "../src/game/boxes/search-box";
import { loadBuilding } from "../src/game/building/building-view";
import { HAZE } from "../src/game/building/grade";
import type { BuildingUniforms } from "../src/game/building/uniforms";
import { LightAround } from "../src/game/figure/light-around";
import { type Figure, loadFigure } from "../src/game/figure/load";
import { measureMotion, type Motion, newMotion } from "../src/game/figure/motion";
import { NightShift } from "../src/game/figure/night-shift";
import { Person } from "../src/game/figure/person";
import { Facing } from "../src/game/match/facing";
import { Torch } from "../src/game/Torch";

// Shows one model at a time in the real building, held in any moment of its movement. Only for the picture tool.

type Point = [x: number, y: number, z: number];
/** Numbers that say what the model is doing, such as `speed`, and for how many seconds it has done so. */
type State = Record<string, number>;
interface Model {
  group: Group;
  /** Walks by itself, so that the camera must not turn with it. */
  walks?: boolean;
  /** Can be searched by somebody. */
  box?: SearchBox;
  update(state: State, seconds: number, delta: number): void;
}

/** `shut` is how many seconds ago it was closed again, `taken` how many of the things in it are gone, and `worked` how far somebody has got who opens it, from 0 to 1. */
const box = (kind: BoxKind) => (figure: Figure, uniforms: BuildingUniforms, light: LightAround): Model => {
  const one = new SearchBox(kind, figure, uniforms, light);
  return {
    group: one.group,
    box: one,
    update: ({ open = 0, seconds = 2, shut = 0, taken = 0, worked = 0 }, now, delta) => {
      one.worked = worked;
      one.held = worked > 0;
      one.open = open > 0 && (shut === 0 || now < seconds - shut);
      one.inside = CONTENTS[kind].slice(taken);
      one.update(now, delta);
    },
  };
};
/** What a player does from a moment on: which way they want to go, whether they run, and where they look, in radians to the left. */
type Act = readonly [from: number, forward: number, right: number, runs?: boolean, view?: number];
/** Ways to walk, by the number that `path` has. They go through the same code as in a match. */
const PATHS: Record<number, readonly Act[]> = {
  // Turns back, at a walk and at a run.
  1: [[0, 1, 0], [1.2, -1, 0]],
  2: [[0, 1, 0, true], [1.2, -1, 0, true]],
  // Around a corner to the right.
  3: [[0, 1, 0], [1.2, 0, 1]],
  4: [[0, 1, 0, true], [1.2, 0, 1, true]],
  // Stands, and looks to the right, and behind.
  5: [[0, 0, 0], [0.3, 0, 0, false, -1.6]],
  6: [[0, 0, 0], [0.3, 0, 0, false, 3.1]],
  // Starts and stops again.
  7: [[0, 0, 0], [0.4, 1, 0], [1.6, 0, 0]],
  8: [[0, 0, 0], [0.4, 1, 0, true], [1.6, 0, 0]],
  // Starts to the side, and backwards.
  9: [[0, 0, 0], [0.4, 0, 1], [1.4, 0, 0]],
  10: [[0, 0, 0], [0.4, -1, 0], [1.4, 0, 0]],
  // Zigzag, as somebody does who flees.
  11: [[0, 1, 1, true], [0.6, 1, -1, true], [1.2, 1, 1, true], [1.8, 1, -1, true]],
};
let floor: MovementWorld;

/** Moves a figure the way the match moves a player. */
class Walker {
  private readonly state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true };
  private readonly facing = new Facing();
  private readonly motion = newMotion();
  private readonly start: { at: Vector3; turn: number };
  /** Where they want to look, as their body sees it. */
  readonly looks = { yaw: 0, pitch: 0 };

  constructor(private readonly group: Group, private readonly acts: readonly Act[]) {
    this.start = { at: group.position.clone(), turn: group.rotation.y };
  }

  update(seconds: number, delta: number): Motion {
    const { state, facing, motion, group, start } = this;
    if (delta === 0) return motion;
    const [, forward, right, runs = false, view = 0] = this.acts.findLast(([from]) => from <= seconds)!;
    const long = Math.hypot(forward, right) || 1;
    const way = { x: right / long, z: -forward / long };
    const speed = runs ? RUN_SPEED : WALK_SPEED;
    facing.update({ x: state.vx, z: state.vz }, { x: way.x * speed, z: way.z * speed }, view, delta);
    this.looks.yaw = view - facing.yaw;
    floor.step(state, { moveX: way.x * 127, moveZ: way.z * 127, run: runs }, delta);
    const [s, c] = [Math.sin(start.turn), Math.cos(start.turn)];
    const to = { x: start.at.x + state.x * c + state.z * s, z: start.at.z + state.z * c - state.x * s, yaw: start.turn + facing.yaw };
    measureMotion(motion, to, group.position, group.rotation.y, delta);
    group.position.set(to.x, start.at.y, to.z);
    group.rotation.y = to.yaw;
    group.updateMatrixWorld();
    return motion;
  }
}

const MODELS: Record<string, (figure: Figure, uniforms: BuildingUniforms, light: LightAround) => Model> = {
  student: (figure, uniforms, light) => {
    const one = new Person(figure, uniforms, light, 0);
    const { group } = one;
    let walker: Walker | undefined;
    const model: Model = {
      group,
      // `looks` is for the player whose view it is: the head follows it.
      update: ({ speed = 0, seconds = 2, path, looks }, now, delta) => {
        if (path) {
          model.walks = true;
          walker ??= new Walker(group, PATHS[path]!);
          if (looks) one.looks = walker.looks;
        } else if (delta > 0) {
          // The feet hold on to the floor, so they have to come from somewhere. In the end they are where they should be.
          if (now === 0) group.translateZ(speed * seconds);
          group.translateZ(-speed * delta);
        }
        one.update(walker?.update(now, delta) ?? { speed, forward: speed, side: 0, turn: 0 }, now, delta);
      },
    };
    return model;
  },
  // `side` is to its right, `turn` to its left, and `strike` is how many seconds ago the weapon began to swing.
  "night-shift": (figure, uniforms, light) => {
    const one = new NightShift(figure, uniforms, light, 0);
    let struck = false;
    let walker: Walker | undefined;
    const model: Model = {
      group: one.group,
      update: ({ speed = 0, side = 0, turn = 0, seconds = 2, strike = 0, path }, now, delta) => {
        if (path) {
          model.walks = true;
          walker ??= new Walker(one.group, PATHS[path]!);
        }
        if (!struck && strike > 0 && now >= seconds - strike) {
          struck = true;
          one.strike();
        }
        one.update(walker?.update(now, delta) ?? { speed: Math.hypot(speed, side), forward: speed, side, turn }, now, delta);
      },
    };
    return model;
  },
  "general-box": box("general"),
  "equipment-box": box("equipment"),
};
const FRAME = 1 / 60;

function Studio() {
  const { gl, scene, camera } = useThree();
  const view = use(loadBuilding(gl));
  const torch = useRef<SpotLight>(null);
  const [stage] = useState(() => ({ shown: undefined as { model: Model; state: State } | undefined, person: undefined as Person | undefined, turn: 0, steady: true, seconds: 0, frames: 0, torch: 0 }));

  useEffect(() => {
    let light: Promise<LightAround> | undefined;
    const studio = {
      stage, view, renderer: gl, camera,
      names: Object.keys(MODELS),
      /** Puts a model somewhere, turned by so many degrees, and lets it do something for `state.seconds`. */
      show: async (name: string, at: Point, turn: number, state: State) => {
        floor ??= await MovementWorld.create(EMPTY_ROOM);
        const [figure, around] = await Promise.all([loadFigure(name, gl), (light ??= LightAround.load(view.uniforms))]);
        if (stage.shown) scene.remove(stage.shown.model.group);
        if (stage.person) scene.remove(stage.person.group);
        const model = MODELS[name]!(figure, view.uniforms, around);
        model.group.position.set(...at);
        model.group.rotation.y = (turn * Math.PI) / 180;
        scene.add(model.group);
        const { box } = model;
        stage.person = undefined;
        // `person` is for how many seconds somebody has been searching it.
        if (box && state["person"]) {
          const person = new Person(await loadFigure("student", gl), view.uniforms, around, 0);
          const far = BOX_SIZES[box.kind][2] / 2 + 0.5;
          person.group.position.set(at[0] - Math.sin(model.group.rotation.y) * far, at[1], at[2] - Math.cos(model.group.rotation.y) * far);
          person.group.rotation.y = model.group.rotation.y + Math.PI;
          person.searches = box;
          scene.add(person.group);
          stage.person = person;
          for (let time = 0; time < state["person"]; time += FRAME) person.update({ speed: 0, forward: 0, side: 0, turn: 0 }, time, FRAME);
        }
        stage.seconds = state["seconds"] ?? 2;
        for (let time = 0; time < stage.seconds - 1e-6; time += FRAME) model.update(state, time, FRAME);
        stage.shown = { model, state };
        stage.turn = (turn * Math.PI) / 180;
      },
      /** Camera and what it looks at, measured from the model: to the right for somebody in front of it, up, and forward. */
      look: (from: Point, to: Point) => {
        const { group: { position, rotation }, walks } = stage.shown!.model;
        const turn = (walks ? stage.turn : rotation.y) + Math.PI;
        const place = ([a, b, d]: Point): Point => [
          position.x + a * Math.cos(turn) + d * Math.sin(turn), position.y + b, position.z - a * Math.sin(turn) + d * Math.cos(turn),
        ];
        camera.position.set(...place(from));
        camera.lookAt(...place(to));
      },
    };
    Object.assign(window, { studio });
  }, [gl, scene, camera, view, stage]);

  useFrame(({ clock }) => {
    // Lamps burn steadily, unless flicker is what is looked at.
    if (stage.steady) for (const { light, full } of (view as unknown as { flames: { light: Vector3; full: Vector3 }[] }).flames) light.copy(full);
    else view.update(clock.elapsedTime);
    stage.shown?.model.update(stage.shown.state, stage.seconds, 0);
    const lamp = torch.current;
    if (lamp) {
      const ahead = camera.getWorldDirection(new Vector3());
      lamp.position.copy(camera.position).add(new Vector3(0.2, -0.24, -0.05).applyQuaternion(camera.quaternion));
      lamp.target.position.copy(camera.position).addScaledVector(ahead, 7);
      lamp.target.updateMatrixWorld();
    }
    stage.frames++;
  });
  return (
    <>
      <primitive object={view.group} />
      <Torch light={torch} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <Canvas shadows="percentage" dpr={1} camera={{ fov: 40, near: 0.03, far: 140 }} gl={{ preserveDrawingBuffer: true, toneMapping: CustomToneMapping }}>
    <color attach="background" args={["#05070b"]} />
    <fogExp2 attach="fog" args={[HAZE.color, HAZE.density]} />
    <Suspense fallback={null}>
      <Studio />
    </Suspense>
  </Canvas>,
);
