import { type CompressedArrayTexture, type DataTexture, type IUniform, type Texture, Vector3, Vector4 } from "three";
import { type AirUniforms, airUniforms } from "./air";
import { LAYERS } from "./finishes";
import { LUX, REFLECTION_RANGE, REFLECTION_SIZE, REFLECTION_STEPS, SKY_RANGE } from "./light-map";
import type { Vec3 } from "./mesh";

/** How many people stand in the light at once. */
export const PEOPLE = 5;

/** Values that everything in the building shares. */
export interface BuildingUniforms {
  colorStack: IUniform<CompressedArrayTexture | null>;
  slopeStack: IUniform<CompressedArrayTexture | null>;
  /** Light of three zones and the sky, and on the second one where it comes from. */
  lightMap: IUniform<Texture | null>;
  lightFrom: IUniform<Texture | null>;
  /** Views of the rooms, and for each its eye with its room, and the walls around it. */
  views: IUniform<CompressedArrayTexture | null>;
  viewPlaces: IUniform<DataTexture | null>;
  /** What the lamps of every zone look like right now. */
  zoneLight: IUniform<Vector3[]>;
  skyLight: IUniform<Vector3>;
  layerSize: IUniform<Vector4[]>;
  layerRelief: IUniform<number[]>;
  /** Where people stand, who take light away from the floor and walls beside them. */
  people: IUniform<Vector4[]>;
  /** Light that shows in the haze. */
  air: AirUniforms;
  /** On the clock of the scene, for the mist on the floors. */
  seconds: IUniform<number>;
  /** How much of the morning is in the sky, from 0 to 1. */
  dawn: IUniform<number>;
}

export function buildingUniforms(zones: readonly Vec3[], sky: Vec3): BuildingUniforms {
  return {
    colorStack: { value: null },
    slopeStack: { value: null },
    lightMap: { value: null },
    lightFrom: { value: null },
    views: { value: null },
    viewPlaces: { value: null },
    zoneLight: { value: zones.map((color) => new Vector3(...color)) },
    skyLight: { value: new Vector3(...sky) },
    layerSize: { value: LAYERS.map(({ metres, tiles }) => new Vector4(metres[0], metres[1], tiles?.[0] ?? 0, tiles?.[1] ?? 0)) },
    layerRelief: { value: LAYERS.map(({ relief }) => relief) },
    people: { value: Array.from({ length: PEOPLE }, () => new Vector4(0, -100, 0, 0)) },
    air: airUniforms(),
    seconds: { value: 0 },
    dawn: { value: 0 },
  };
}

const float = (value: number) => value.toFixed(4);

/** The light of a view's own room, for the vertex shader. */
export const ROOM_LIGHT_GLSL = /* glsl */ `
uniform vec3 zoneLight[ZONES];
uniform highp sampler2D viewPlaces;
vec3 roomLight(int view) { return zoneLight[int(texelFetch(viewPlaces, ivec2(0, view), 0).w)]; }
`;

/** What a mirror shows, from a picture that was taken in the middle of the room. */
export const MIRROR_GLSL = /* glsl */ `
uniform highp sampler2DArray views;
uniform highp sampler2D viewPlaces;

vec3 mirrored(int view, vec3 at, vec3 way, float rough) {
  vec3 eye = texelFetch(viewPlaces, ivec2(0, view), 0).xyz;
  vec3 low = texelFetch(viewPlaces, ivec2(1, view), 0).xyz;
  vec3 high = texelFetch(viewPlaces, ivec2(2, view), 0).xyz;
  vec3 far = max((high - at) / way, (low - at) / way);
  // The point that is seen is on a wall of the box, and is looked up from the eye.
  vec3 seen = at + way * max(0.0, min(far.x, min(far.y, far.z))) - eye;
  seen /= abs(seen.x) + abs(seen.y) + abs(seen.z);
  vec2 spot = seen.y >= 0.0 ? seen.xz : (1.0 - abs(seen.zx)) * vec2(seen.x >= 0.0 ? 1.0 : -1.0, seen.z >= 0.0 ? 1.0 : -1.0);
  float level = rough * ${float(REFLECTION_STEPS - 1)};
  // Keeps the filter from reaching across the edge of the picture.
  float edge = exp2(ceil(level)) * 0.5 / ${float(REFLECTION_SIZE)};
  vec3 stored = textureLod(views, vec3(clamp(spot * 0.5 + 0.5, edge, 1.0 - edge), float(view)), level).rgb;
  return stored * stored * stored * ${float(REFLECTION_RANGE * LUX)};
}
`;

/** How much of the light around a point is left beside the people who stand there. */
export const PEOPLE_GLSL = /* glsl */ `
uniform vec4 people[${PEOPLE}];

float besidePeople(vec3 at, vec3 facing) {
  float open = 1.0;
  for (int i = 0; i < ${PEOPLE}; i++) {
    vec3 line = people[i].xyz - at;
    if (dot(line, line) > 9.0) continue;
    // A body is roughly three balls on top of each other.
    for (int k = 0; k < 3; k++) {
      vec3 to = line + vec3(0.0, 0.16 + 0.52 * float(k), 0.0);
      float radius = k == 0 ? 0.17 : 0.24;
      float away = max(dot(to, to), radius * radius);
      open *= 1.0 - people[i].w * clamp(dot(facing, to) / sqrt(away), 0.0, 1.0) * radius * radius / away;
    }
  }
  return open;
}
`;

export const SKY_LUX = float(SKY_RANGE * LUX);
