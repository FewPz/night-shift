import type { MapData } from "@night-shift/shared/map";
import { SKY_TINT } from "./light-map";
import type { Vec3 } from "./mesh";
import { zoneColors, zonesOf } from "./spaces";

// How the building is lit tonight. The stored light says what every lamp and the moon give at every place,
// so all of them can be turned up and down here without calculating it again.

/** The moon is what is seen by, and lamps are only islands of light. */
const MOON = 2.4;
const LAMPS = 0.4;
/** Rooms that the moon does not reach keep more of their lamps, and small rooms with white walls less. */
const ROOMS: Readonly<Record<string, number>> = {
  "toilet-1": 0.28, common: 0.65, passage: 0.5, auditorium: 0.85, "111": 0.45, m15: 0.09, m13: 0.13, m19: 0.09, m17: 0.11,
  "toilet-m": 0.5, atrium: 0.75, "m-corridors": 0.65, "fire-stairs-m": 1, "fire-stairs-2": 0.7, inter: 0.32, "209": 0.27,
  "203": 1.3, creative: 0.6, balcony: 0.55, "corridors-2": 0.5,
};

/** Colour and strength of the light of every zone. */
export function moodZones(data: MapData): Vec3[] {
  const { street } = zonesOf(data);
  return zoneColors(data).map((color, zone) => {
    const room = data.rooms[zone - 1];
    const left = room ? (ROOMS[room.id] ?? LAMPS) : zone === street ? 0.8 : 1;
    return color.map((value) => value * left) as unknown as Vec3;
  });
}
export const moodSky = SKY_TINT.map((value) => value * MOON) as unknown as Vec3;
