import { type CompressedArrayTexture, type IUniform, MeshStandardMaterial, type Texture, Vector3, Vector4 } from "three";
import { LAYERS } from "./finishes";
import { LIGHT_RANGE, REFLECTION_RANGE, REFLECTION_SIZE, REFLECTION_STEPS } from "./light-map";
import { GLOW_RANGE, TINT_RANGE } from "./mesh";

/** three.js units for one lux. Lamps of the game are set in candela times this. */
export const LUX = 0.13;

/** Values that every surface of the building shares. */
export interface BuildingUniforms {
  colorStack: IUniform<CompressedArrayTexture | null>;
  slopeStack: IUniform<CompressedArrayTexture | null>;
  /** Light of three zones and the sky, and on the second one where it comes from. */
  lightMap: IUniform<Texture | null>;
  lightFrom: IUniform<Texture | null>;
  reflections: IUniform<CompressedArrayTexture | null>;
  /** What the lamps of every zone look like right now. */
  zoneLight: IUniform<Vector3[]>;
  skyLight: IUniform<Vector3>;
  layerSize: IUniform<Vector4[]>;
  layerRelief: IUniform<number[]>;
  /** The box that every room is mirrored in, and the point that its picture was made from. */
  roomMin: IUniform<Vector3[]>;
  roomMax: IUniform<Vector3[]>;
  roomEye: IUniform<Vector3[]>;
}

export function buildingUniforms(zones: number): BuildingUniforms {
  const list = <T>(make: () => T) => Array.from({ length: zones }, make);
  return {
    colorStack: { value: null },
    slopeStack: { value: null },
    lightMap: { value: null },
    lightFrom: { value: null },
    reflections: { value: null },
    zoneLight: { value: list(() => new Vector3(1, 1, 1)) },
    skyLight: { value: new Vector3() },
    layerSize: { value: LAYERS.map(({ metres, tiles }) => new Vector4(metres[0], metres[1], tiles?.[0] ?? 0, tiles?.[1] ?? 0)) },
    layerRelief: { value: LAYERS.map(({ relief }) => relief) },
    roomMin: { value: list(() => new Vector3(-100, -100, -100)) },
    roomMax: { value: list(() => new Vector3(100, 100, 100)) },
    roomEye: { value: list(() => new Vector3()) },
  };
}

/** Shared by everything that mirrors its room. */
export const REFLECTION_GLSL = /* glsl */ `
uniform mediump sampler2DArray reflections;
uniform vec3 roomMin[ZONES];
uniform vec3 roomMax[ZONES];
uniform vec3 roomEye[ZONES];

/** What a mirror at this point would show, from a picture taken in the middle of the room. */
vec3 mirrored(int room, vec3 at, vec3 way, float rough) {
  vec3 far = max((roomMax[room] - at) / way, (roomMin[room] - at) / way);
  vec3 seen = at + way * max(0.0, min(far.x, min(far.y, far.z))) - roomEye[room];
  seen /= abs(seen.x) + abs(seen.y) + abs(seen.z);
  vec2 spot = seen.y >= 0.0 ? seen.xz : (1.0 - abs(seen.zx)) * vec2(seen.x >= 0.0 ? 1.0 : -1.0, seen.z >= 0.0 ? 1.0 : -1.0);
  float step = rough * ${(REFLECTION_STEPS - 1).toFixed(1)};
  // Keeps the filter from reaching across the edge of the picture.
  float edge = exp2(ceil(step)) * 0.5 / ${REFLECTION_SIZE.toFixed(1)};
  vec3 stored = textureLod(reflections, vec3(clamp(spot * 0.5 + 0.5, edge, 1.0 - edge), float(room)), step).rgb;
  return stored * stored * stored * ${REFLECTION_RANGE.toFixed(1)};
}
`;

const VERTEX_PARS = /* glsl */ `
attribute vec2 aUv;
attribute vec4 aTint;
attribute vec4 aLook;
attribute vec4 aZones;
#ifdef CHARTED
  attribute vec2 aPlace;
  varying vec2 vPlace;
#else
  attribute vec4 aLight;
  varying vec4 vLight;
#endif
uniform vec3 zoneLight[ZONES];
varying vec2 vMetres;
varying vec3 vTint;
varying vec4 vLook;
varying vec3 vZoneA;
varying vec3 vZoneB;
varying vec3 vZoneC;
varying vec3 vRoomLight;
varying vec3 vAt;
varying vec3 vFacing;
flat varying ivec2 vIds;
`;

const VERTEX_MAIN = /* glsl */ `
vMetres = aUv;
vTint = aTint.rgb * aTint.rgb * ${TINT_RANGE.toFixed(1)};
vLook = aLook;
vZoneA = zoneLight[int(aZones.x)];
vZoneB = zoneLight[int(aZones.y)];
vZoneC = zoneLight[int(aZones.z)];
vRoomLight = zoneLight[int(aZones.w)];
vIds = ivec2(int(aTint.a * 255.0 + 0.5), int(aZones.w));
vAt = position;
vFacing = normal;
#ifdef CHARTED
  vPlace = aPlace;
#else
  vLight = aLight;
#endif
`;

const FRAGMENT_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray colorStack;
uniform sampler2DArray slopeStack;
uniform sampler2D lightMap;
uniform sampler2D lightFrom;
uniform vec3 skyLight;
uniform vec4 layerSize[LAYERS];
uniform float layerRelief[LAYERS];
varying vec2 vMetres;
varying vec3 vTint;
varying vec4 vLook;
varying vec3 vZoneA;
varying vec3 vZoneB;
varying vec3 vZoneC;
varying vec3 vRoomLight;
varying vec3 vAt;
varying vec3 vFacing;
flat varying ivec2 vIds;
#ifdef CHARTED
  varying vec2 vPlace;
#else
  varying vec4 vLight;
#endif
${REFLECTION_GLSL}

vec4 chance(vec2 p) {
  vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
`;

/** Reads the textures of the surface. Runs before anything is lit. */
const SAMPLE = /* glsl */ `
int layer = vIds.x;
vec4 size = layerSize[layer];
vec2 spot = vMetres / size.xy;
vec2 spotX = dFdx(spot);
vec2 spotY = dFdy(spot);
vec2 turned = vec2(1.0);
vec2 tilt = vec2(0.0);
if (size.z > 0.0) {
  // Tiles are dealt out anew for every place, so that no floor repeats itself.
  vec2 cell = floor(spot * size.zw);
  vec4 luck = chance(cell + float(layer) * 17.0);
  turned = step(0.5, luck.zw) * 2.0 - 1.0;
  vec2 inside = (fract(spot * size.zw) - 0.5) * turned + 0.5;
  spot = (floor(luck.xy * size.zw) + inside) / size.zw;
  // Nobody lays them perfectly even either.
  tilt = (fract(luck.xy * 7.31 + luck.zw) - 0.5) * 0.011;
}
vec4 texel = textureGrad(colorStack, vec3(spot, float(layer)), spotX * turned, spotY * turned);
vec4 relief = textureGrad(slopeStack, vec3(spot, float(layer)), spotX * turned, spotY * turned);
tilt += (relief.ra * 2.0 - 1.0) * layerRelief[layer] * turned;

vec3 flatNormal = normalize(vFacing);
// Wear is laid over the building itself, whatever its materials do.
vec2 onto = abs(flatNormal.y) > 0.6 ? vAt.xz : abs(flatNormal.x) > abs(flatNormal.z) ? vAt.zy : vAt.xy;
vec4 worn = texture(colorStack, vec3(onto / 2.3 + 0.37, 0.0));
vec4 wide = texture(colorStack, vec3(onto.yx / 9.7, 0.0));

vec3 surface = texel.rgb * vTint;
surface *= 1.0 + (wide.r - 0.5) * 0.16 * vLook.z;
float rough = texel.a * vLook.x * 2.0;
rough += (worn.a - 0.35) * 0.22 * vLook.z;
diffuseColor.rgb = surface;
`;

const LIGHT = /* glsl */ `
#ifdef CHARTED
  vec4 amounts = texture2D(lightMap, vPlace);
  vec4 from = texture2D(lightFrom, vPlace);
  vec3 along = abs(flatNormal.x) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 downwards = abs(flatNormal.y) > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, -1.0, 0.0);
  vec3 toLight = along * (from.x * 2.0 - 1.0) + downwards * (from.y * 2.0 - 1.0) + flatNormal * from.z;
#else
  vec4 amounts = vLight;
  vec3 toLight = vec3(0.0, 0.55, 0.0) + flatNormal * 0.25;
#endif
amounts *= amounts;
vec3 baked = (amounts.x * vZoneA + amounts.y * vZoneB + amounts.z * vZoneC + amounts.w * skyLight) * ${(LIGHT_RANGE * LUX).toFixed(3)};
// Bumps catch more light on the side that it comes from.
float focus = clamp(length(toLight), 0.0, 1.0);
vec3 way = toLight / max(focus, 0.001);
float leaning = dot(bumpedNormal, way) / max(dot(flatNormal, way), 0.2);
irradiance += baked * mix(1.0, clamp(leaning, 0.0, 2.0), focus * 0.9);

vec3 seen = reflect(normalize(vAt - cameraPosition), bumpedNormal);
vec3 mirror = mirrored(vIds.y, vAt, seen, clamp(material.roughness * 1.1 - 0.05, 0.0, 1.0)) * vRoomLight * ${LUX.toFixed(3)};
float brightness = dot(baked, vec3(0.3, 0.6, 0.1));
radiance += mirror * REFLECTS;
// Rough surfaces shine towards the lamps that light them.
vec3 viewWay = normalize((viewMatrix * vec4(way, 0.0)).xyz);
reflectedLight.directSpecular += baked * focus * smoothstep(0.2, 0.5, material.roughness) * BRDF_GGX(viewWay, geometryViewDir, geometryNormal, material);
`;

/** The one material that the whole building is drawn with. */
export function surfaceMaterial(uniforms: BuildingUniforms, zones: number, charted: boolean): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 1, dithering: true });
  material.defines = { ...material.defines, ZONES: zones, LAYERS: LAYERS.length, REFLECTS: "(uniformReflect)", ...(charted && { CHARTED: "" }) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uniformReflect: { value: 1 } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uniformReflect;\n${FRAGMENT_PARS}`)
      .replace("#include <map_fragment>", SAMPLE)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.05, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float glow = vLook.w * vLook.w;\nfloat metalnessFactor = glow > 0.0 ? 0.0 : vLook.y;")
      .replace("#include <normal_fragment_maps>", NORMAL)
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += diffuseColor.rgb * glow * ${GLOW_RANGE.toFixed(1)} * mix(vRoomLight, vec3(1.0), vLook.y);`)
      .replace("#include <lights_fragment_maps>", LIGHT);
  };
  material.customProgramCacheKey = () => `building ${charted}`;
  return material;
}

const NORMAL = /* glsl */ `
vec3 stepX = dFdx(vAt);
vec3 stepY = dFdy(vAt);
vec2 metresX = dFdx(vMetres);
vec2 metresY = dFdy(vMetres);
vec3 acrossY = cross(stepY, flatNormal);
vec3 acrossX = cross(flatNormal, stepX);
vec3 right = acrossY * metresX.x + acrossX * metresY.x;
vec3 below = acrossY * metresX.y + acrossX * metresY.y;
float longest = max(dot(right, right), dot(below, below));
float shorten = longest > 0.0 ? inversesqrt(longest) : 0.0;
vec3 bumpedNormal = normalize(flatNormal + (right * tilt.x + below * tilt.y) * shorten);
normal = normalize((viewMatrix * vec4(bumpedNormal, 0.0)).xyz);
`;
