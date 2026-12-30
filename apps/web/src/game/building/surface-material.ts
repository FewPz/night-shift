import { MeshStandardMaterial } from "three";
import { AIR_GLSL } from "./air";
import { type LayerName, LAYERS, layerIndex } from "./finishes";
import { LIGHT_RANGE, LUX } from "./light-map";
import { GLOW_RANGE, TINT_RANGE } from "./mesh";
import { MIST_GLSL, throughMist } from "./mist";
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
  attribute float aCorner;
  centroid varying vec4 vLight;
  centroid varying float vCorner;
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
flat varying vec2 vGround;
`;

const VERTEX_MAIN = /* glsl */ `
vMetres = aUv;
vTint = aTint.rgb * aTint.rgb * ${TINT_RANGE.toFixed(1)};
vLook = aLook;
vZoneA = zoneLight[int(aZones.x)];
vZoneB = zoneLight[int(aZones.y)];
vZoneC = zoneLight[int(aZones.z)];
// Lamps that glow with a zone of their own have its number in place of the metal.
int glowZone = aLook.w > 0.0 ? int(aLook.y * 255.0 + 0.5) : 0;
vRoomLight = glowZone > 0 && glowZone < 255 ? zoneLight[glowZone] : roomLight(int(aZones.w));
vIds = ivec2(int(aTint.a * 255.0 + 0.5), int(aZones.w));
// The lowest corner of the room, and how much mist there is in it. Outside it would look like snow in the light of the moon.
vGround = vec2(texelFetch(viewPlaces, ivec2(1, int(aZones.w)), 0).y, texelFetch(viewPlaces, ivec2(0, int(aZones.w)), 0).w < 0.5 ? 0.35 : 1.0);
vAt = position;
vFacing = normal;
#ifdef CHARTED
  vPlace = aPlace;
#else
  vLight = aLight;
  vCorner = aCorner;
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
flat varying vec2 vGround;
#ifdef CHARTED
  centroid varying vec2 vPlace;
#else
  centroid varying vec4 vLight;
  centroid varying float vCorner;
#endif
${MIRROR_GLSL}
${PEOPLE_GLSL}
${AIR_GLSL}
${MIST_GLSL}
vec4 chance(vec2 p) {
  vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
`;

/**
 * What the years did to it. Water comes in from above and through the corners, takes the paint
 * off and leaves mould. On floors lie dust and what fell down, more of it along the walls.
 */
const DECAY = /* glsl */ `
float age = layer < FIRST_SIGN ? vLook.z : vLook.z * 0.6;
// Changes slowly over the building, so that some places are much worse than others.
float drift = (wide.r - 0.5) * 1.5 + (worn.r - 0.5) * 0.7;
vec2 mapX = dFdx(vMetres);
vec2 mapY = dFdy(vMetres);
if (flatNormal.y > 0.6) {
  vec4 moss = textureGrad(colorStack, vec3(vMetres / 1.8 + 0.31, float(MOSS)), mapX / 1.8, mapY / 1.8);
  #ifdef CHARTED
    surface *= mix(vec3(1.0), moss.rgb, clamp((0.45 + corner * 0.9 + drift * 0.7) * age, 0.0, 1.0));
    float filth = smoothstep(0.2, 0.85, wide.r * 0.55 + worn.r * 0.45 + corner * 0.5) * age;
    surface *= mix(vec3(1.0), FILTH, filth * 0.8);
    float dusty = clamp(0.32 + corner * 0.8 + drift * 0.6, 0.0, 1.0) * age * (0.65 + 0.35 * worn.b);
    surface = mix(surface, DUST, dusty * 0.42);
    rough = mix(rough, 0.82, dusty * 0.85);
    vec4 chip = textureGrad(colorStack, vec3(vMetres / 2.0, float(CHIPS)), mapX / 2.0, mapY / 2.0);
    vec4 chipEdge = textureGrad(slopeStack, vec3(vMetres / 2.0, float(CHIPS)), mapX / 2.0, mapY / 2.0);
    float share = clamp((0.02 + corner * 0.42 + drift * 0.14) * age, 0.0, 0.85);
    float on = smoothstep(1.0 - share, 1.035 - share, chip.a);
    surface = mix(surface, chip.rgb * 0.9, on);
    rough = mix(rough, 0.95, on);
    tilt = mix(tilt, (chipEdge.ra * 2.0 - 1.0) * layerRelief[CHIPS], on);
    metal *= 1.0 - on;
  #else
    float dusty = clamp(0.5 + corner * 0.4 + drift * 0.5, 0.0, 1.0) * age * (0.6 + 0.4 * worn.b);
    surface = mix(surface * mix(vec3(1.0), moss.rgb, 0.35 * age), DUST, dusty * 0.5);
    rough = mix(rough, 0.88, dusty);
    metal *= 1.0 - dusty * 0.7;
  #endif
} else {
  #ifdef CHARTED
    // Every side of the building starts somewhere else, or two walls would mirror each other in their corner.
    vec2 sheet = vMetres + vec2(dot(sign(flatNormal.xz) * step(0.71, abs(flatNormal.xz)), vec2(5.3, 7.9)), 0.0);
    vec4 mould = textureGrad(colorStack, vec3(sheet / 3.0, float(MOULD)), mapX / 3.0, mapY / 3.0);
    float damp = clamp((0.34 + corner * 1.05 + drift * 0.85) * age, 0.0, 1.0);
    if (layer == PAINT) {
      vec4 flake = textureGrad(colorStack, vec3(sheet / 1.8, float(PEEL)), mapX / 1.8, mapY / 1.8);
      vec4 flakeEdge = textureGrad(slopeStack, vec3(sheet / 1.8, float(PEEL)), mapX / 1.8, mapY / 1.8);
      float cracked = clamp(damp * 1.3 - 0.1, 0.0, 1.0);
      float share = clamp((0.03 + corner * 0.34 + max(drift, 0.0) * 0.45) * age, 0.0, 0.75);
      // The scan repeats itself, so other flakes come first in every place.
      float held = flake.a * 0.72 + 0.28 * texture(colorStack, vec3(onto.yx / 3.7 + 0.13, 0.0)).r;
      float bare = smoothstep(0.93 - share, 0.942 - share, held);
      surface *= mix(vec3(1.0), min(flake.rgb * 2.0, vec3(1.1)), cracked);
      surface = mix(surface, flake.rgb * PLASTER, bare);
      // Paint that is about to come off throws a thin shadow.
      surface *= 1.0 - 0.55 * smoothstep(0.915 - share, 0.93 - share, held) * (1.0 - bare);
      rough = mix(rough, 0.93, bare);
      tilt += (flakeEdge.ra * 2.0 - 1.0) * layerRelief[PEEL] * max(bare, cracked * 0.8);
    }
    surface *= mix(vec3(1.0), mould.rgb, damp);
    rough = mix(rough, 0.85, damp * 0.6);
  #else
    vec4 moss = textureGrad(colorStack, vec3(vMetres / 1.3, float(MOSS)), mapX / 1.3, mapY / 1.3);
    float dirty = clamp((0.3 + corner * 0.75 + drift * 0.7) * age, 0.0, 1.0);
    surface *= mix(vec3(1.0), moss.rgb, dirty);
    rough = mix(rough, 0.8, dirty * 0.5);
    if (layer == STEEL || layer == PAINTED_METAL) {
      float rust = smoothstep(0.62, 0.95, moss.a * 0.75 + corner * 0.35 + drift * 0.45) * age;
      surface = mix(surface, RUST * (0.5 + worn.r), rust);
      rough = mix(rough, 0.92, rust);
      metal *= 1.0 - rust;
    }
  #endif
  // On what is dark, dust shows instead. Screens are wiped by nobody either, but shine through it.
  float dark = (1.0 - smoothstep(0.012, 0.15, dot(surface, vec3(0.2126, 0.7152, 0.0722)))) * step(vLook.w, 0.0) * age;
  float dusty = dark * clamp(0.3 + corner * 0.6 + drift * 0.8, 0.0, 1.0) * (0.25 + 0.75 * worn.b);
  surface = mix(surface, DUST, dusty * 0.3);
  rough = mix(rough, 0.85, dusty * 0.7);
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
float metal = vLook.y;
#ifdef CHARTED
  vec4 from = texture2D(lightFrom, vPlace);
  float corner = from.a;
#else
  float corner = vCorner;
#endif
${DECAY}
diffuseColor.rgb = surface;
`;

/** Stains are drawn on sheets, whose alpha says how much of them is there. */
const STAIN = /* glsl */ `
int layer = vIds.x;
vec4 texel = texture(colorStack, vec3(vMetres, float(layer)));
vec4 relief = texture(slopeStack, vec3(vMetres, float(layer)));
vec2 tilt = (relief.ra * 2.0 - 1.0) * layerRelief[layer] * (0.35 + 0.65 * vLook.x);
vec3 flatNormal = normalize(vFacing);
// Worn off in patches where little of it was left.
vec2 onto = abs(flatNormal.y) > 0.6 ? vAt.xz : abs(flatNormal.x) > abs(flatNormal.z) ? vAt.zy : vAt.xy;
float patchy = texture(colorStack, vec3(onto / 0.61, 0.0)).b;
float cover = clamp(texel.a * (1.0 - (1.0 - vLook.z) * (0.5 + patchy)), 0.0, 1.0) * (1.0 - vLook.y);
diffuseColor = vec4(texel.rgb * vTint, cover);
if (cover < 0.004) discard;
// Only where it lies thick is it still wet.
float rough = mix(0.72, 0.07, vLook.x * smoothstep(0.75, 0.99, texel.a));
float metal = 0.0;
`;

const LIGHT = /* glsl */ `
#ifdef CHARTED
  vec4 amounts = texture2D(lightMap, vPlace);
  #ifdef STAINED
    vec4 from = texture2D(lightFrom, vPlace);
  #endif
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
// The pictures of the rooms do not know what stands close by, but a place that gets little light shows it.
float open = clamp(dot(baked, vec3(0.6)) / 0.35 + 0.25, 0.0, 1.0);
radiance += mirrored(vIds.y, vAt, seen, clamp(material.roughness * 1.1 - 0.05, 0.0, 1.0)) * vRoomLight * open;
// Rough surfaces shine towards the lamps that light them.
vec3 viewWay = normalize((viewMatrix * vec4(way, 0.0)).xyz);
float towards = saturate(dot(geometryNormal, viewWay)) / max(dot(flatNormal, way), 0.2);
reflectedLight.directSpecular += baked * focus * min(towards, 2.0) * smoothstep(0.2, 0.5, material.roughness) * BRDF_GGX(viewWay, geometryViewDir, geometryNormal, material);
`;

/** The one material that the whole building is drawn with. */
export function surfaceMaterial(uniforms: BuildingUniforms, zones: number, charted: boolean, stain = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 1, dithering: true, ...(stain && { transparent: true, depthWrite: false }) });
  const at = (name: LayerName) => layerIndex.get(name) ?? 0;
  material.defines = {
    ...material.defines, ZONES: zones, LAYERS: LAYERS.length, FIRST_SIGN: at("signs1"),
    PAINT: at("paint"), STEEL: at("steel"), PAINTED_METAL: at("paintedMetal"),
    PEEL: at("peel"), MOULD: at("mould"), MOSS: at("moss"), CHIPS: at("chips"),
    DUST: "vec3(0.19, 0.178, 0.15)", FILTH: "vec3(0.42, 0.37, 0.29)", PLASTER: "vec3(0.6, 0.55, 0.47)", RUST: "vec3(0.13, 0.05, 0.022)",
    ...(charted && { CHARTED: "" }), ...(stain && { STAINED: "" }),
  };
  material.onBeforeCompile = (shader) => {
    const { air, ...own } = uniforms;
    Object.assign(shader.uniforms, own, air);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_PARS}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_PARS}`)
      .replace("#include <map_fragment>", stain ? STAIN : SAMPLE)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.05, 1.0);")
      .replace("#include <metalnessmap_fragment>", "float glow = vLook.w * vLook.w;\nfloat metalnessFactor = glow > 0.0 ? 0.0 : metal;")
      .replace("#include <normal_fragment_maps>", NORMAL)
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += diffuseColor.rgb * glow * ${GLOW_RANGE.toFixed(1)} * mix(vRoomLight, vec3(1.0), step(0.999, vLook.y));`)
      .replace("#include <lights_fragment_maps>", LIGHT)
      .replace("#include <opaque_fragment>", throughMist("vGround.x", "vGround.y"))
      .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb = throughHaze(gl_FragColor.rgb, vAt);");
  };
  material.customProgramCacheKey = () => `building ${charted} ${stain}`;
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
