import { MeshStandardMaterial } from "three";
import { LAYERS } from "./finishes";
import { LIGHT_RANGE, LUX } from "./light-map";
import { GLOW_RANGE, TINT_RANGE } from "./mesh";
import { type BuildingUniforms, MIRROR_GLSL, PEOPLE_GLSL, ROOM_LIGHT_GLSL, SKY_LUX } from "./uniforms";

// Everything that is handed on is "centroid": at the edge of a narrow bevel the middle of a pixel
// lies outside of the triangle, where the light would grow without limit and show as white dots.
const VERTEX_PARS = /* glsl */ `
attribute vec2 aUv;
attribute vec4 aTint;
attribute vec4 aLook;
attribute vec4 aZones;
#ifdef CHARTED
  attribute vec2 aPlace;
  centroid varying vec2 vPlace;
#else
  attribute vec4 aLight;
  centroid varying vec4 vLight;
#endif
${ROOM_LIGHT_GLSL}
centroid varying vec2 vMetres;
centroid varying vec3 vTint;
centroid varying vec4 vLook;
centroid varying vec3 vZoneA;
centroid varying vec3 vZoneB;
centroid varying vec3 vZoneC;
centroid varying vec3 vRoomLight;
centroid varying vec3 vAt;
centroid varying vec3 vFacing;
flat varying ivec2 vIds;
`;

const VERTEX_MAIN = /* glsl */ `
vMetres = aUv;
vTint = aTint.rgb * aTint.rgb * ${TINT_RANGE.toFixed(1)};
vLook = aLook;
vZoneA = zoneLight[int(aZones.x)];
vZoneB = zoneLight[int(aZones.y)];
vZoneC = zoneLight[int(aZones.z)];
vRoomLight = roomLight(int(aZones.w));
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
uniform highp sampler2DArray colorStack;
uniform highp sampler2DArray slopeStack;
uniform sampler2D lightMap;
uniform sampler2D lightFrom;
uniform vec3 skyLight;
uniform vec4 layerSize[LAYERS];
uniform float layerRelief[LAYERS];
centroid varying vec2 vMetres;
centroid varying vec3 vTint;
centroid varying vec4 vLook;
centroid varying vec3 vZoneA;
centroid varying vec3 vZoneB;
centroid varying vec3 vZoneC;
centroid varying vec3 vRoomLight;
centroid varying vec3 vAt;
centroid varying vec3 vFacing;
flat varying ivec2 vIds;
#ifdef CHARTED
  centroid varying vec2 vPlace;
#else
  centroid varying vec4 vLight;
#endif
${MIRROR_GLSL}
${PEOPLE_GLSL}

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
surface *= 1.0 + (wide.r - 0.5) * 0.08 * vLook.z;
float rough = texel.a * vLook.x * 2.0;
rough += (worn.a - 0.35) * 0.12 * vLook.z;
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
vec3 baked = (amounts.x * vZoneA + amounts.y * vZoneB + amounts.z * vZoneC) * ${(LIGHT_RANGE * LUX).toFixed(3)} + amounts.w * skyLight * ${SKY_LUX};
baked *= besidePeople(vAt, flatNormal);
// Bumps catch more light on the side that it comes from.
float focus = clamp(length(toLight), 0.0, 1.0);
vec3 way = toLight / max(focus, 0.001);
float leaning = dot(bumpedNormal, way) / max(dot(flatNormal, way), 0.2);
irradiance += baked * mix(1.0, clamp(leaning, 0.0, 2.0), focus * 0.9);

vec3 seen = reflect(normalize(vAt - cameraPosition), bumpedNormal);
radiance += mirrored(vIds.y, vAt, seen, clamp(material.roughness * 1.1 - 0.05, 0.0, 1.0)) * vRoomLight;
// Rough surfaces shine towards the lamps that light them.
vec3 viewWay = normalize((viewMatrix * vec4(way, 0.0)).xyz);
reflectedLight.directSpecular += baked * focus * smoothstep(0.2, 0.5, material.roughness) * BRDF_GGX(viewWay, geometryViewDir, geometryNormal, material);
`;

/** The one material that the whole building is drawn with. */
export function surfaceMaterial(uniforms: BuildingUniforms, zones: number, charted: boolean): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 1, dithering: true });
  material.defines = { ...material.defines, ZONES: zones, LAYERS: LAYERS.length, ...(charted && { CHARTED: "" }) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_PARS}`)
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
