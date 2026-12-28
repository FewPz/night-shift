import { IT_BUILDING } from "@night-shift/shared/map";
import { useFrame } from "@react-three/fiber";
import { Color, type Object3D } from "three";
import type { SearchBox } from "../boxes/search-box";
import type { MatchSession } from "../match/match-session";
import type { Flames } from "../things/flames";
import type { Loose, LooseThings } from "../things/loose-things";
import { THINGS } from "../things/thing-view";

/** Metres above the floor where the things in an open red box lie on everything else. */
const INSIDE = 0.2;
/** How bright the light over a trap is for those whom it does not catch. */
const WARNS = 0.4;
/** The light over the ways out in the finale: its colour, how high it is and half its width, in metres. */
const WAY_OUT = { color: new Color("#4dff8e"), high: 3.4, wide: 0.55 };

interface ItemsProps {
  session: MatchSession;
  /** Only those who can take something see the light over it. */
  survives: boolean;
  boxes: ReadonlyMap<string, SearchBox>;
  loose: LooseThings;
  flames: Flames;
}

/** Everything that lies around or was laid somewhere: parts and items, traps, and walls of fire. */
export function Items({ session, survives, boxes, loose, flames }: ItemsProps) {
  useFrame(({ clock }, delta) => {
    const { things, set: { traps, fires }, finale } = session;
    const shines = survives ? 1 : 0;
    const all: Loose[] = [];
    for (const [id, { kind, x, y, z }] of things) {
      const box = boxes.get(id);
      if (!box) all.push({ id, kind, x, y, z, turn: turnOf(id), shines, falls: true });
      else if (box.kind === "general") all.push({ id, kind, x, y: y + INSIDE, z, turn: box.group.rotation.y, shines });
      // Drives and cables are a part of the model of their box.
      else all.push({ id, kind, x, y: y + INSIDE, z, turn: 0, shines, drawn: true });
    }
    for (const [id, box] of boxes) {
      const kind = things.get(id)?.kind;
      box.inside = kind && box.kind === "equipment" ? [THINGS[kind].bone] : [];
    }
    for (const [id, { x, y, z }] of traps) all.push({ id, kind: "snare", x, y, z, turn: turnOf(id), shines: shines * WARNS });
    for (const [id, { x, y, z, alongX, alongZ }] of fires) all.push({ id, kind: "firewall", x, y, z, turn: Math.atan2(-alongZ, alongX), shines: 0 });
    loose.update(all, clock.elapsedTime);
    flames.update(fires, clock.elapsedTime, Math.min(delta, 0.1));
    if (finale) for (const { at: [x, y, z] } of IT_BUILDING.data.exits) loose.beams.add({ x, y, z }, WAY_OUT.color, 1, WAY_OUT.high, WAY_OUT.wide);
  });
  return (
    <>
      <primitive object={loose.group as Object3D} />
      <primitive object={flames.group as Object3D} />
    </>
  );
}

/** Which way something lies that somebody has dropped. It is the same for everybody. */
function turnOf(id: string): number {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 997;
  return (sum / 997) * 2 * Math.PI;
}
