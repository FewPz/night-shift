import { BOX_SIZES, type BoxKind } from "@night-shift/shared/map";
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
import { NightShift } from "../src/game/figure/night-shift";
import { Person } from "../src/game/figure/person";
import { Torch } from "../src/game/Torch";

// Shows one model at a time in the real building, held in any moment of its movement. Only for the picture tool.

type Point = [x: number, y: number, z: number];
/** Numbers that say what the model is doing, such as `speed`, and for how many seconds it has done so. */
type State = Record<string, number>;
interface Model {
  group: Group;
  /** Can be searched by somebody. */
  box?: SearchBox;
  update(state: State, seconds: number, delta: number): void;
}

/** `shut` is how many seconds ago it was closed again, and `taken` how many of the things in it are gone. */
const box = (kind: BoxKind) => (figure: Figure, uniforms: BuildingUniforms, light: LightAround): Model => {
  const one = new SearchBox(kind, figure, uniforms, light);
  return {
    group: one.group,
    box: one,
    update: ({ open = 0, seconds = 2, shut = 0, taken = 0, hits = 0 }, now, delta) => {
      one.hits = hits;
      one.open = open > 0 && (shut === 0 || now < seconds - shut);
      one.inside = CONTENTS[kind].slice(taken);
      one.update(now, delta);
    },
  };
};
const MODELS: Record<string, (figure: Figure, uniforms: BuildingUniforms, light: LightAround) => Model> = {
  student: (figure, uniforms, light) => {
    const one = new Person(figure, uniforms, light, 0);
    return { group: one.group, update: ({ speed = 0 }, seconds, delta) => one.update({ speed, forward: speed, side: 0, turn: 0 }, seconds, delta) };
  },
  // `side` is to its right, `turn` to its left, and `strike` is how many seconds ago the weapon began to swing.
  "night-shift": (figure, uniforms, light) => {
    const one = new NightShift(figure, uniforms, light, 0);
    let struck = false;
    return {
      group: one.group,
      update: ({ speed = 0, side = 0, turn = 0, seconds = 2, strike = 0 }, now, delta) => {
        if (!struck && strike > 0 && now >= seconds - strike) {
          struck = true;
          one.strike();
        }
        one.update({ speed: Math.hypot(speed, side), forward: speed, side, turn }, now, delta);
      },
    };
  },
  "general-box": box("general"),
  "equipment-box": box("equipment"),
};
const FRAME = 1 / 60;

function Studio() {
  const { gl, scene, camera } = useThree();
  const view = use(loadBuilding(gl));
  const torch = useRef<SpotLight>(null);
  const [stage] = useState(() => ({ shown: undefined as { model: Model; state: State } | undefined, person: undefined as Person | undefined, steady: true, seconds: 0, frames: 0, torch: 0 }));

  useEffect(() => {
    let light: Promise<LightAround> | undefined;
    const studio = {
      stage, view, renderer: gl, camera,
      names: Object.keys(MODELS),
      /** Puts a model somewhere, turned by so many degrees, and lets it do something for `state.seconds`. */
      show: async (name: string, at: Point, turn: number, state: State) => {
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
      },
      /** Camera and what it looks at, measured from the model: to the right for somebody in front of it, up, and forward. */
      look: (from: Point, to: Point) => {
        const { position, rotation } = stage.shown!.model.group;
        const turn = rotation.y + Math.PI;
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
