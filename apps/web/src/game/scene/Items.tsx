import { isBarrier, type Item } from "@night-shift/shared";
import { GATES, IT_BUILDING, storeyOf } from "@night-shift/shared/map";
import { useFrame, useThree } from "@react-three/fiber";
import type { RefObject } from "react";
import { Color, MathUtils, type Object3D, Vector3 } from "three";
import { tellOf, THING_TEXT } from "../../lib/thing-text";
import type { SearchBox } from "../boxes/search-box";
import type { LabelHandle } from "../hud/ThingLabel";
import type { MatchSession } from "../match/match-session";
import type { GateWork } from "../match/gate-work";
import type { Flames } from "../things/flames";
import type { GateViews } from "../things/gate-views";
import { colorOf, FLOATS, type Loose, type LooseThings } from "../things/loose-things";
import type { NextAction } from "./Actions";

/** Metres above the floor of an open box where the light over what was in it begins. */
const INSIDE = 0.2;
/** Metres from the middle of a thing up to its label. */
const LABELLED = 0.29;
/** How bright the light over a cable is for those whom it does not catch, and over a free gate for whoever carries something for it, up to so many metres away. */
const [WARNS, INVITES, AFAR] = [0.4, 0.75, 16];
/**
 * The light over the open ways out: its colour, how high it is and half its width, in metres. It leads people
 * there, and is not in front of their eyes any more when they stand at the door.
 */
const WAY_OUT = { color: new Color("#4dff8e"), high: 3.4, wide: 0.55, from: 8, near: 3, left: 0.12 };

interface ItemsProps {
  session: MatchSession;
  /** Only those who can take something see the light over it. */
  survives: boolean;
  boxes: ReadonlyMap<string, SearchBox>;
  loose: LooseThings;
  flames: Flames;
  gates: GateViews;
  gateWork: GateWork;
  /** What the player carries. */
  item: Item | "";
  /** What E would take gets a line around it, and a label. */
  next: NextAction;
  label: RefObject<LabelHandle | null>;
}

/** Everything that lies around or was put up somewhere: parts and items, cables, and walls of fire. */
export function Items({ session, survives, boxes, loose, flames, gates, gateWork, item, next, label }: ItemsProps) {
  const size = useThree((state) => state.size);
  useFrame(({ camera, clock }, delta) => {
    const { things, set: { traps, fires }, waysOut } = session;
    const shines = survives ? 1 : 0;
    const all: Loose[] = [];
    for (const [id, { kind, x, y, z }] of things) {
      const box = boxes.get(id);
      // It comes out in the hand of whoever has opened it, or when they do not want it.
      if (box?.held) continue;
      all.push({ id, kind, x, y: y + (box ? INSIDE : 0), z, turn: turnOf(id), shines, over: box ? box.edge - INSIDE : 0 });
    }
    for (const [id, { x, y, z, alongX, alongZ }] of fires) all.push({ id, kind: "firewall", x, y, z, turn: Math.atan2(-alongZ, alongX), shines: 0 });
    loose.update(all, clock.elapsedTime, next.offers);
    const offered = all.find(({ id }) => id === next.offers);
    const thing = offered && things.get(offered.id);
    if (thing) {
      camera.updateMatrixWorld();
      const { x, y } = spot.set(offered.x, offered.y + (offered.over ?? 0) + FLOATS + LABELLED, offered.z).project(camera);
      label.current?.show(THING_TEXT[thing.kind], tellOf(thing.kind, session.getSnapshot().running.length, thing.left), ((1 + x) / 2) * size.width, ((1 - y) / 2) * size.height);
    } else label.current?.hide();
    const carries = survives && item && isBarrier(item) ? item : undefined;
    gateWork.update(session.getSnapshot().roster.map(({ id }) => id), performance.now());
    gates.update({ tied: traps.keys(), begun: gateWork.begun(), carries, offered: next.gate }, clock.elapsedTime, delta);
    for (const gate of GATES) {
      const isNear = carries && storeyOf(gate.y) === storeyOf(camera.position.y - 1) && camera.position.distanceTo(spot.copy(gate)) < AFAR;
      const bright = survives && traps.has(gate.id) ? WARNS : isNear && gate.id !== next.gate && session.isGateFree(gate) ? INVITES : 0;
      if (bright > 0) loose.beams.add(gate, colorOf("trap"), bright);
    }
    flames.update(fires, clock.elapsedTime, Math.min(delta, 0.1));
    // The ghost is not shown which ones are open for the last survivor.
    if (survives || session.finale) for (const { id, at: [x, y, z] } of IT_BUILDING.data.exits) {
      if (!waysOut.has(id)) continue;
      const bright = MathUtils.lerp(WAY_OUT.left, 1, MathUtils.smoothstep(camera.position.distanceTo(spot.set(x, y + 1.2, z)), WAY_OUT.near, WAY_OUT.from));
      loose.beams.add({ x, y, z }, WAY_OUT.color, bright, WAY_OUT.high, WAY_OUT.wide);
    }
  });
  return (
    <>
      <primitive object={loose.group as Object3D} />
      <primitive object={flames.group as Object3D} />
      <primitive object={gates.group as Object3D} />
    </>
  );
}

const spot = new Vector3();

/** Which way something is turned at first. It is the same for everybody. */
function turnOf(id: string): number {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 997;
  return (sum / 997) * 2 * Math.PI;
}
