import { isWeapon, ITEMS, type Look, LOOKS, PARTS, type RackNeed } from "@night-shift/shared";
import { BOX_SIZES, type BoxKind, IT_BUILDING, placesAtRack } from "@night-shift/shared/map";
import { EMPTY_ROOM, MovementWorld, RESTED, RUN_SPEED, WALK_SPEED } from "@night-shift/shared/movement";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { type BufferGeometry, CustomToneMapping, type Group, Mesh, type Object3D, type SpotLight, Vector3 } from "three";
import { CONTENTS, SearchBox } from "../src/game/boxes/search-box";
import { loadBuilding } from "../src/game/building/building-view";
import { HAZE } from "../src/game/building/grade";
import type { BuildingUniforms } from "../src/game/building/uniforms";
import { Blood } from "../src/game/figure/blood";
import { Bursts } from "../src/game/figure/bursts";
import { LightAround } from "../src/game/figure/light-around";
import { type Figure, loadFigure } from "../src/game/figure/load";
import { measureMotion, type Motion, newMotion } from "../src/game/figure/motion";
import { NightShift } from "../src/game/figure/night-shift";
import { Person } from "../src/game/figure/person";
import { Facing } from "../src/game/match/facing";
import { loadServers, type Servers } from "../src/game/racks/load-racks";
import { loadThings, type MakeThing } from "../src/game/things/load-things";
import { type ThingKind, THINGS, ThingView } from "../src/game/things/thing-view";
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
  /** Can stand at a server rack. */
  person?: Person;
  /** Has parts that can be moved, if it is a cup of noodles. */
  thing?: ThingView;
  update(state: State, seconds: number, delta: number): void;
}

/** `shut` is how many seconds ago it was closed again, `taken` how many of the things in it are gone, and `worked` how far somebody has got who opens it, from 0 to 1. */
const box = (kind: BoxKind) => (figure: Figure, uniforms: BuildingUniforms, light: LightAround): Model => {
  const one = new SearchBox(kind, figure, uniforms, light);
  one.bursts = bursts;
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
const thing = (kind: ThingKind) => (figure: Figure, uniforms: BuildingUniforms, light: LightAround): Model => {
  const one = new ThingView(kind, figure, uniforms, light);
  return { group: one.group, thing: one, update: () => one.shine() };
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
let make: MakeThing;
let light: Promise<LightAround> | undefined;
const blood = new Blood();
let bursts: Bursts;

/** Moves a figure the way the match moves a player. */
class Walker {
  private readonly state = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...RESTED };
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
    const one = new Person(figure, uniforms, light, 0, make, blood, bursts);
    const { group } = one;
    let walker: Walker | undefined;
    let isUsed = false;
    const model: Model = {
      group,
      person: one,
      // `looks` is for the player whose view it is: the head follows it. `lost` is how much health is gone, `hit` how many seconds ago
      // a blow came, and `from` where it came from, in degrees: 0 from ahead, 90 from the left. `down` lets them fall that many seconds ago.
      // `item` counts from 1 on, in the order of `ITEMS`: they carry it, and use it `used` seconds ago. `eats` is for the noodles, after they had `waits` seconds.
      // `parts` is 1 for a drive, 2 for a cable and 3 for both. `line` is their place in the line-up before a match, from 1 on, and `ready` how many
      // seconds ago they were ready.
      update: ({ speed = 0, seconds = 2, path, looks, crouch = 0, lost = 0, hit = 0, from = 0, down = 0, item = 0, used = 0, eats = 0, waits = 0, parts = 0, line = 0, ready = 0 }, now, delta) => {
        const comes = hit > 0 && delta > 0 && now >= seconds - hit && now - delta < seconds - hit;
        if (hit === 0 || now >= seconds - hit) one.lost = lost;
        one.crouches = crouch > 0;
        one.line = line > 0 ? { place: line - 1, ready: ready > 0 && now >= seconds - ready } : undefined;
        const kind = ITEMS[item - 1];
        const uses = used > 0 && now >= seconds - used;
        if (kind && uses && !isUsed) one.hand.use(kind);
        isUsed ||= uses;
        Object.assign(one.hand, { carries: uses && !isWeapon(kind!) ? "" : (kind ?? ""), eats: eats > 0 && now >= waits });
        one.parts = PARTS.filter((_, i) => parts & (i + 1));
        one.life = down > 0 && now >= seconds - down ? "dead" : "up";
        if (comes) {
          const way = group.rotation.y + (from * Math.PI) / 180;
          one.hit(new Vector3(-Math.sin(way), 0, -Math.cos(way)).add(group.position));
        }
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
  // `side` is to its right, `turn` to its left, and `seek` how much its eyes burn. `strike`, `thrown`, `dive` and `rise` are how many seconds
  // ago the weapon began to swing, the cables flew, and it began to go into the floor and to come out of it.
  "night-shift": (figure, uniforms, light) => {
    const one = new NightShift(figure, uniforms, light, 0);
    let struck = false;
    let walker: Walker | undefined;
    const model: Model = {
      group: one.group,
      update: ({ speed = 0, side = 0, turn = 0, seconds = 2, strike = 0, thrown = 0, dive = 0, rise = 0, seek = 0, ready = 0, path }, now, delta) => {
        one.seek = seek;
        one.rears = ready > 0 && now >= seconds - ready;
        one.dives = rise > 0 ? now < seconds - rise : dive > 0 && now >= seconds - dive;
        if (thrown > 0 && delta > 0 && now >= seconds - thrown && now - delta < seconds - thrown) one.throwCables();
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
  ...Object.fromEntries((Object.keys(THINGS) as ThingKind[]).map((kind) => [kind, thing(kind)])),
};
const FRAME = 1 / 60;
const NEEDS: readonly RackNeed[] = ["usb", "lan", "repair", "nothing"];

function Studio() {
  const { gl, scene, camera } = useThree();
  const view = use(loadBuilding(gl));
  const around = use((light ??= LightAround.load(view.uniforms)));
  bursts ??= new Bursts(around);
  const torch = useRef<SpotLight>(null);
  const [stage] = useState(() => ({
    shown: undefined as { model: Model; state: State } | undefined, person: undefined as Person | undefined, servers: undefined as Servers | undefined, turn: 0, steady: true, seconds: 0, frames: 0, torch: 0,
    /** Where the torch is and what it is pointed at, if it is not beside the camera. */
    lamp: undefined as readonly [from: Vector3, to: Vector3] | undefined,
  }));

  useEffect(() => {
    /** What `add` and `shine` brought. */
    const more: Object3D[] = [];
    /** A place that is measured from the model: to the right for somebody in front of it, up, and forward. */
    const placeOf = ([a, b, d]: Point): Point => {
      const { group: { position, rotation }, walks } = stage.shown!.model;
      const turn = (walks ? stage.turn : rotation.y) + Math.PI;
      return [position.x + a * Math.cos(turn) + d * Math.sin(turn), position.y + b, position.z - a * Math.sin(turn) + d * Math.cos(turn)];
    };
    /** Loads a model, and puts it somewhere, turned by so many degrees. */
    const bring = async (name: string, at: Point, turn: number, look: Look) => {
      floor ??= await MovementWorld.create(EMPTY_ROOM);
      make ??= await loadThings(gl);
      const model = MODELS[name]!(await loadFigure(THINGS[name as ThingKind]?.figure ?? name, gl, look), view.uniforms, around);
      model.group.position.set(...at);
      model.group.rotation.y = (turn * Math.PI) / 180;
      return model;
    };
    /** Lets the server racks with these numbers stand, which count from 1. All of them need the same. */
    const stand = async (racks: readonly number[], needs = 0) => {
      const servers = (stage.servers ??= await loadServers(gl));
      servers.stand(racks.map((rack) => IT_BUILDING.data.racks[rack - 1]!.id));
      for (const { group, plugs } of servers.views) scene.add(group, plugs);
      // Long enough for their lights to come to rest.
      for (const rack of servers.racks.values()) for (let time = 0; time < 3; time += FRAME) Object.assign(rack, { needs: NEEDS[needs] }).update(time, FRAME);
      return servers;
    };
    const studio = {
      stage, view, renderer: gl, camera, scene, stand, bursts,
      names: Object.keys(MODELS),
      /**
       * Puts a model somewhere, turned by so many degrees, and lets it do something for `state.seconds`. With a `rack`, which is a
       * number from 1 on, a student works on that one: `needs` counts from 0 for the drive to 3 for a server that runs, `done` is in
       * percent, `held` is how many people are there, and `sparked` is how many seconds ago a command was missed. It is the only server
       * that stands from then on. Every student in the picture has the `look` with this number.
       */
      show: async (name: string, at: Point, turn: number, state: State) => {
        const look = LOOKS[state["look"] ?? 0]!;
        const spot = IT_BUILDING.data.racks[(state["rack"] ?? 0) - 1];
        const { x, y, z, turn: turned } = spot ? placesAtRack(spot)[0] : { x: at[0], y: at[1], z: at[2], turn };
        const model = await bring(name, [x, y, z], turned, look);
        studio.clear();
        scene.add(model.group);
        if (model.person) scene.add(model.person.hand.cable.mesh);
        const { box, person: stands } = model;
        const rack = spot && (await stand([state["rack"]!])).racks.get(spot.id);
        const helpers: Person[] = [];
        if (rack) {
          Object.assign(rack, { needs: NEEDS[state["needs"] ?? 2], done: state["done"] ?? 0 });
          for (const [i, place] of placesAtRack(spot).entries()) {
            rack.workers[i] = i < (state["held"] ?? 1);
            if (i === 0 || !rack.workers[i]) continue;
            const helper = new Person(await loadFigure("student", gl, look), view.uniforms, around, i, make, undefined, bursts);
            helper.group.position.set(place.x, place.y, place.z);
            helper.group.rotation.y = (place.turn * Math.PI) / 180;
            helper.kneelsAt = rack.hands[i];
            helpers.push(helper);
            more.push(helper.group);
          }
          scene.add(...helpers.map(({ group }) => group));
        }
        if (stands) stands.standsAt = rack?.workers[0] ? rack.hands[0] : undefined;
        // `person` is for how many seconds somebody has been searching it.
        if (box && state["person"]) {
          const person = new Person(await loadFigure("student", gl, look), view.uniforms, around, 0, make, undefined, bursts);
          const far = BOX_SIZES[box.kind][2] / 2 + 0.5;
          person.group.position.set(at[0] - Math.sin(model.group.rotation.y) * far, at[1], at[2] - Math.cos(model.group.rotation.y) * far);
          person.group.rotation.y = model.group.rotation.y + Math.PI;
          person.kneelsAt = box;
          scene.add(person.group);
          stage.person = person;
          for (let time = 0; time < state["person"]; time += FRAME) person.update({ speed: 0, forward: 0, side: 0, turn: 0 }, time, FRAME);
        }
        stage.seconds = state["seconds"] ?? 2;
        blood.clear();
        for (let time = 0; time < stage.seconds - 1e-6; time += FRAME) {
          blood.update(time);
          bursts.update(time);
          if (rack && state["sparked"] && Math.abs(stage.seconds - state["sparked"] - time) < FRAME / 2) rack.spark();
          rack?.update(time, FRAME);
          model.update(state, time, FRAME);
          for (const helper of helpers) helper.update({ speed: 0, forward: 0, side: 0, turn: 0 }, time, FRAME);
          model.group.updateMatrixWorld(true);
        }
        stage.shown = { model, state };
        stage.turn = model.group.rotation.y;
      },
      /** Puts one more model beside whatever is there, and turns some of its bones by hand after what it does. It does not move any more. */
      add: async (name: string, at: Point, turn: number, state: State, turns: Record<string, Point> = {}) => {
        const model = await bring(name, at, turn, LOOKS[state["look"] ?? 0]!);
        scene.add(model.group);
        for (let time = 0; time < (state["seconds"] ?? 2) - 1e-6; time += FRAME) model.update(state, time, FRAME);
        model.group.position.set(...at);
        for (const [bone, angles] of Object.entries(turns)) model.group.getObjectByName(bone)!.rotation.set(...angles);
        more.push(model.group);
        return model;
      },
      /** One more lamp like the torch, but wide and soft. It stays where it is. */
      shine: (from: Point, to: Point, color: string, bright: number) => {
        const lamp = torch.current!.clone();
        lamp.color.set(color);
        lamp.intensity *= bright;
        lamp.angle = lamp.penumbra = 1;
        lamp.position.set(...from);
        lamp.target = lamp.target.clone();
        lamp.target.position.set(...to);
        scene.add(lamp, lamp.target);
        more.push(lamp, lamp.target);
      },
      /** Takes away every model, and what `shine` brought. */
      clear: () => {
        for (const one of [stage.shown?.model, stage.person]) if (one) scene.remove(one.group);
        const cable = stage.shown?.model.person?.hand.cable.mesh;
        if (cable) scene.remove(cable);
        stage.shown = stage.person = undefined;
        scene.remove(...more.splice(0));
      },
      /** Camera and what it looks at. */
      look: (from: Point, to: Point) => {
        camera.position.set(...placeOf(from));
        camera.lookAt(...placeOf(to));
      },
      /** Takes the torch away from the camera, and points it at something. F switches it on. */
      light: (from: Point, to: Point) => void (stage.lamp = [new Vector3(...placeOf(from)), new Vector3(...placeOf(to))]),
      /** Shows nothing but the model, in front of nothing, and with or without its hair. */
      alone: (bald = false) => {
        view.group.visible = false;
        scene.background = scene.fog = null;
        stage.shown!.model.group.traverse((part) => {
          if (part instanceof Mesh && (part.material as { defines?: Record<string, unknown> }).defines?.["STRANDS"] !== undefined) (part.geometry as BufferGeometry).setDrawRange(0, bald ? 0 : Infinity);
        });
      },
    };
    Object.assign(window, { studio });
  }, [gl, scene, camera, view, around, stage]);

  useFrame(({ clock }) => {
    // Lamps burn steadily, unless flicker is what is looked at.
    if (stage.steady) for (const { light, full } of (view as unknown as { lamps: { light: Vector3; full: Vector3 }[] }).lamps) light.copy(full);
    else view.update(clock.elapsedTime);
    stage.shown?.model.update(stage.shown.state, stage.seconds, 0);
    for (const rack of stage.servers?.racks.values() ?? []) rack.update(stage.seconds, 0);
    const lamp = torch.current;
    if (lamp) {
      const ahead = camera.getWorldDirection(new Vector3());
      lamp.position.copy(stage.lamp?.[0] ?? camera.position.clone().add(new Vector3(0.2, -0.24, -0.05).applyQuaternion(camera.quaternion)));
      lamp.target.position.copy(stage.lamp?.[1] ?? camera.position.clone().addScaledVector(ahead, 7));
      lamp.target.updateMatrixWorld();
    }
    stage.frames++;
  });
  return (
    <>
      <primitive object={view.group} />
      <primitive object={blood.group} />
      <primitive object={bursts.mesh} />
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
