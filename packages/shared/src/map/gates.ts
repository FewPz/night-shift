import type { Vec3 } from "../movement/layout";
import { doorsOf } from "./doors";
import type { MapData } from "./types";

/** A doorway with a post on each side, between which survivors put up something that is in the way of the ghost. It has the id of the door. */
export interface Gate extends Vec3 {
  id: string;
  /** Whether the doorway goes along x, and metres from its middle to each side, and up to its top. */
  alongX: boolean;
  half: number;
  high: number;
}

/**
 * The ghost always has a way around of 11 metres or more, so none of them can lock it in, and a fire is worth its place. None of them is
 * at a lift or at a way out.
 */
const CHOICE = [
  "common-southeast", "111-east", "auditorium-side",
  "m04-north", "m21-north", "m13",
  "inter-south", "207-north", "pb1-north", "203-south",
  "pb4-south", "333-332", "322-east", "304-south",
] as const;

export function gatesOf(data: Pick<MapData, "walls" | "exits">): Gate[] {
  const doors = new Map(doorsOf(data).map((door) => [door.id, door]));
  return CHOICE.map((id) => {
    const door = doors.get(id);
    if (!door) throw new Error(`There is no door ${id}`);
    const { alongX, box: { center, size } } = door;
    return { id, alongX, x: center.x, y: center.y - size.y / 2, z: center.z, half: Math.max(size.x, size.z) / 2, high: size.y };
  });
}

/** How near somebody has to be to the middle of a gate, in metres. */
const REACH = 1.7;

/** Whether somebody stands at a gate. */
export const isAtGate = (gate: Vec3, { x, y, z }: Vec3): boolean => Math.hypot(gate.x - x, gate.z - z) < REACH && Math.abs(gate.y - y) < 1;
export const gateAt = (gates: readonly Gate[], place: Vec3): Gate | undefined => gates.find((gate) => isAtGate(gate, place));
