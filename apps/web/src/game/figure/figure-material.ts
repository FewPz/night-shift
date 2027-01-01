import { Color, DoubleSide, type IUniform, MeshStandardMaterial, Vector3, Vector4 } from "three";
import { AIR_GLSL } from "../building/air";
import { MIST_GLSL, throughMist } from "../building/mist";
import { type LayerName, LAYERS, layerIndex } from "../building/finishes";
import { PROBES } from "../building/light-map";
import { type BuildingUniforms, MIRROR_GLSL } from "../building/uniforms";
import { MATERIALS, type MaterialName } from "./format";
import { SIDES } from "./light-around";
import type { Figure } from "./load";

/** The close-up structure of a material: a layer of the building's textures, laid on in its own size. */
interface Weave {
  layer: LayerName;
  /** Laid on so many times smaller than on furniture. */
  finer: number;
  /** How much of its colours and of its relief is seen. */
  color: number;
  relief: number;
  /** How much of the dirt that is not the same on both sides. */
  dirt: number;
}
/** The texture whose clouds are taken for dirt. */
const DIRT: LayerName = "concrete";
const WEAVES: Record<MaterialName, Weave> = {
  shirt: { layer: "poplin", finer: 1.6, color: 0.55, relief: 0.75, dirt: 0.75 },
  trousers: { layer: "twill", finer: 2, color: 0.8, relief: 0.8, dirt: 0.9 },
  tie: { layer: "twill", finer: 3, color: 0.3, relief: 0.25, dirt: 0.4 },
  leather: { layer: "leather", finer: 3, color: 0.35, relief: 0.55, dirt: 0.8 },
  // The grain of leather is what it is because it was skin once.
  skin: { layer: "leather", finer: 9, color: 0.12, relief: 0.22, dirt: 0.35 },
  eye: { layer: "plastic", finer: 1, color: 0, relief: 0, dirt: 0 },
  metal: { layer: "steel", finer: 3, color: 0.4, relief: 0.3, dirt: 0 },
  hair: { layer: "plastic", finer: 1, color: 0, relief: 0, dirt: 0 },
  gown: { layer: "linen", finer: 1.4, color: 0.6, relief: 0.8, dirt: 0.9 },
  cable: { layer: "plastic", finer: 4, color: 0.3, relief: 0.35, dirt: 0.6 },
  steel: { layer: "steel", finer: 2, color: 0.5, relief: 0.5, dirt: 0.5 },
  coat: { layer: "paintedMetal", finer: 1.5, color: 0.4, relief: 0.6, dirt: 0.15 },
  plastic: { layer: "plastic", finer: 2, color: 0.4, relief: 0.6, dirt: 0.7 },
  foam: { layer: "rubber", finer: 2, color: 0.4, relief: 0.9, dirt: 0.4 },
  paper: { layer: "poplin", finer: 3, color: 0.25, relief: 0.2, dirt: 0.6 },
  glow: { layer: "plastic", finer: 1, color: 0, relief: 0, dirt: 0 },
};

/** How high the fire climbs that burns somebody on their knees, in metres. */
const BURNS_TO = 1.4;

/** Half as large as the pixels are that somebody falls apart into, in metres. */
const PIXEL = 0.016;

/** Lower than anything in the building. */
export const LOWEST = -1000;

/** What is different for every figure: the light around it, and the room that it reflects. */
export interface FigureUniforms {
  around: IUniform<Color[]>;
  feet: IUniform<number>;
  view: IUniform<number>;
  viewLight: IUniform<Vector3>;
  /** How bright its screens and little lamps are. */
  glow: IUniform<number>;
  /** Nothing is drawn below this height. */
  lowest: IUniform<number>;
  /** How bloody it is, from 0 to 1. */
  wounds: IUniform<number>;
  /** How much of it has burnt to ashes, from the floor up, from 0 to 1. */
  burnt: IUniform<number>;
  /** How much of it has fallen apart into pixels, from 0 to 1. */
  pixels: IUniform<number>;
  /** Which way a plane looks behind which nothing is drawn, and how far it is from the middle of the world. */
  picture: IUniform<Vector4>;
}
export const figureUniforms = (): FigureUniforms => ({
  around: { value: Array.from({ length: SIDES }, () => new Color(0, 0, 0)) },
  feet: { value: 0 },
  view: { value: 0 },
  viewLight: { value: new Vector3() },
  glow: { value: 0 },
  lowest: { value: LOWEST },
  wounds: { value: 0 },
  burnt: { value: 0 },
  pixels: { value: 0 },
  picture: { value: new Vector4(0, 0, 0, -1) },
});

const VERTEX_PARS = /* glsl */ `
attribute vec2 aSpot;
attribute vec2 aPlace;
attribute float aMaterial;
varying vec2 vSpot;
varying vec2 vPlace;
varying vec3 vAt;
varying vec3 vRest;
varying vec3 vFacing;
flat varying int vMaterial;
`;
const VERTEX_MAIN = /* glsl */ `
vSpot = aSpot;
vPlace = aPlace;
vMaterial = int(aMaterial + 0.5);
vRest = position;
vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFacing = mat3(modelMatrix) * objectNormal;
#ifndef STRANDS
  // Shadows are looked up a little in front of the side that is seen, which can be the inside of a cloth.
  if (dot(transformedNormal, mvPosition.xyz) > 0.25 * length(mvPosition.xyz)) transformedNormal = -transformedNormal;
#endif
`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D figureColor;
uniform sampler2D figureSlope;
uniform float figureRelief;
uniform highp sampler2DArray colorStack;
uniform highp sampler2DArray slopeStack;
uniform vec4 weaves[KINDS];
uniform vec4 weaveLooks[KINDS];
uniform float dirts[KINDS];
uniform vec4 dirtLayer;
uniform vec3 around[SIDES];
uniform float feet;
uniform int view;
uniform vec3 viewLight;
uniform float glow;
uniform float lowest;
uniform float wounds;
uniform float burnt;
uniform float pixels;
uniform vec4 picture;
// The same for the edge of what falls apart.
float shines = 0.0;
// How near a place is to the edge of the fire, from 0 to 1.
float glows = 0.0;
varying vec2 vSpot;
varying vec2 vPlace;
varying vec3 vAt;
varying vec3 vRest;
varying vec3 vFacing;
flat varying int vMaterial;
// Where the strands of hair run, and how light goes through skin, for the light of torches.
vec3 strandWay = vec3(0.0);
float strandShift = 0.0;
vec3 softness = vec3(0.0);
${MIRROR_GLSL}
${AIR_GLSL}
${MIST_GLSL}
/** Light on a surface that faces some way, from the six sides. */
vec3 lightFrom(vec3 facing) {
  vec3 share = facing * facing;
  ivec3 side = ivec3(facing.x >= 0.0 ? 0 : 1, facing.y >= 0.0 ? 2 : 3, facing.z >= 0.0 ? 4 : 5);
  float high = clamp((vAt.y - feet - ${PROBES.heights[0].toFixed(2)}) / ${(PROBES.heights[1] - PROBES.heights[0]).toFixed(2)}, 0.0, 1.0);
  vec3 low = around[side.x] * share.x + around[side.y] * share.y + around[side.z] * share.z;
  vec3 top = around[side.x + 6] * share.x + around[side.y + 6] * share.y + around[side.z + 6] * share.z;
  return mix(low, top, high);
}

float speck(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(speck(cell), speck(cell + vec2(1, 0)), part.x), mix(speck(cell + vec2(0, 1)), speck(cell + vec2(1, 1)), part.x), part.y);
}

/** Blood around a cut from one place on the back to another, and what runs down from it. */
float cut(vec2 at, vec2 from, vec2 to, float ragged) {
  vec2 way = to - from;
  float t = clamp(dot(at - from, way) / dot(way, way), 0.0, 1.0);
  float soaked = 1.0 - length(at - from - way * t) / ((0.012 + 0.06 * ragged) * (0.4 + 2.4 * t * (1.0 - t)));
  float x = clamp((at.x - from.x) / way.x, 0.0, 1.0);
  float below = from.y + way.y * x - at.y;
  float ends = 0.32 * pow(cloud(vec2(at.x * 70.0, from.y * 9.0)), 2.5);
  float runs = step(0.0, below) * (1.0 - below / max(ends, 0.001)) * step(abs(at.x - from.x - way.x * x), 0.001);
  return max(soaked, min(runs * 2.0, 0.55));
}

/** How thick blood lies on a place of the body at rest. Every blow leaves a cut on the back, and more where the hands are pressed. */
float bloodAt(vec3 at) {
  float ragged = 0.6 * cloud(at.xy * 38.0 + at.z * 9.0) + 0.4 * cloud(at.xy * 95.0);
  float blood = 0.0;
  if (at.z > 0.0) {
    blood = cut(at.xy, vec2(-0.15, 1.38), vec2(0.07, 1.24), ragged) * smoothstep(0.05, 0.25, wounds);
    blood = max(blood, cut(at.xy, vec2(0.14, 1.26), vec2(-0.05, 1.12), ragged) * smoothstep(0.3, 0.5, wounds));
    blood = max(blood, cut(at.xy, vec2(-0.14, 1.2), vec2(0.0, 1.05), ragged) * smoothstep(0.55, 0.75, wounds));
  } else {
    // It soaks into shirt and trousers, further down than up.
    vec2 off = (at.xy - vec2(0.02, 1.05)) / vec2(1.0, at.y < 1.05 ? 1.9 : 0.9);
    blood = 1.0 - length(off) / ((0.05 + 0.12 * wounds) * (0.55 + 0.9 * ragged));
    // The last blow opens the forehead, from where it runs down over the face, and they spit some.
    float face = cut(at.xy * 2.0, vec2(-0.08, 3.33), vec2(0.03, 3.3), ragged);
    face = max(face, 1.0 - length((at.xy - vec2(0.004, 1.532)) / vec2(1.0, 1.4)) / (0.034 * (0.5 + ragged)));
    blood = max(blood, face * smoothstep(0.8, 1.0, wounds));
  }
  // Hands and cuffs, which have been there.
  float hand = smoothstep(0.94, 0.86, at.y) * smoothstep(0.25, 0.28, abs(at.x));
  return max(blood, hand * smoothstep(0.62 - 0.45 * wounds, 0.8 - 0.3 * wounds, ragged) * 0.8);
}

/** How far the fire still is from a place, where it is there at 0. It climbs, and eats holes ahead of itself. */
float unburnt(vec3 at, float high) {
  float holes = 0.6 * cloud(at.xy * 13.0 + at.z * 9.0) + 0.3 * cloud(at.yx * 37.0 + at.z * 21.0) + 0.1 * cloud(at.xy * 90.0);
  return high * 0.62 + holes * 0.5 - burnt * (0.85 + 0.35 * burnt);
}

/** How long a place still stays that falls apart into pixels, where it goes at 0. The head goes first. */
float unbroken(vec3 at, float low) {
  vec3 cell = floor(at / ${(PIXEL * 2).toFixed(3)});
  return low * 0.45 + 0.55 * speck(cell.xy + cell.z * 17.0) - pixels * 1.06;
}

/** Scratches and worn edges show the metal, which is grey and bright. Paint, rust and blood are not. */
float bare(vec3 color, float darkest) {
  float most = max(color.r, max(color.g, color.b));
  float least = min(color.r, min(color.g, color.b));
  return smoothstep(0.6, 0.85, least / max(most, 0.001)) * smoothstep(darkest, darkest * 1.6, most);
}

/** Hair is made of tiny pillars, which shine in a ring around the head. */
vec3 strandShine(vec3 light, vec3 viewer, vec3 color) {
  vec3 middle = normalize(light + viewer);
  float across = dot(strandWay, middle) + strandShift;
  float first = pow(max(0.0, 1.0 - (across - 0.06) * (across - 0.06)), 90.0);
  float second = pow(max(0.0, 1.0 - (across + 0.1) * (across + 0.1)), 22.0);
  return vec3(first * 0.022) + color * second * 0.7;
}
`;

const SAMPLE = /* glsl */ `
if (vAt.y < lowest || dot(vAt, picture.xyz) < picture.w) discard;
int kind = vMaterial;
vec4 painted = texture2D(figureColor, vSpot);
vec4 leaning = texture2D(figureSlope, vSpot);
vec2 tilt = (leaning.ra * 2.0 - 1.0) * figureRelief;
vec3 surface = painted.rgb;
float rough = painted.a;
#ifdef STRANDS
  diffuseColor.a = rough;
  rough = 0.42;
  // No two strands shine at the same place.
  strandShift = clamp(painted.g * 90.0 - 0.5, -0.5, 0.7) * 0.24;
#else
  vec4 weave = weaves[kind];
  vec4 weaveLook = weaveLooks[kind];
  if (weaveLook.x + weave.w > 0.0) {
    vec3 thread = vec3(vPlace * weave.xy, weave.z);
    surface *= mix(vec3(1.0), texture(colorStack, thread).rgb / weaveLook.yzw, weaveLook.x);
    tilt += (texture(slopeStack, thread).ra * 2.0 - 1.0) * weave.w;
  }
  if (dirts[kind] > 0.0) {
    float cloud = dot(texture(colorStack, vec3(vPlace * dirtLayer.xy, dirtLayer.z)).rgb, vec3(0.3333)) * dirtLayer.w;
    surface *= mix(1.0, clamp(cloud, 0.3, 1.12), dirts[kind]);
  }
  if (kind == SKIN) softness = vec3(0.42, 0.14, 0.05);
  if (wounds > 0.0) {
    float blood = bloodAt(vRest);
    surface = mix(surface, mix(vec3(0.15, 0.004, 0.005), vec3(0.03, 0.001, 0.001), smoothstep(0.35, 0.85, blood)), smoothstep(0.0, 0.22, blood) * 0.94);
    rough = mix(rough, 0.32, smoothstep(0.1, 0.5, blood));
  }
  // Dark glass is all that is left of a screen that is switched off.
  if (kind == GLOW) surface *= 0.04;
#endif
if (burnt > 0.0) {
  float left = unburnt(vRest, clamp((vAt.y - feet) / ${BURNS_TO.toFixed(1)}, 0.0, 1.0));
  if (left < 0.0) discard;
  // It is black before it glows, and glows before it is gone.
  surface *= smoothstep(0.02, 0.22, left);
  glows = 1.0 - smoothstep(0.0, 0.035, left);
}
if (pixels > 0.0) {
  float left = unbroken(vRest, 1.0 - clamp(vRest.y / 1.8, 0.0, 1.0));
  if (left < 0.0) discard;
  shines = 1.0 - smoothstep(0.0, 0.14, left);
}
diffuseColor.rgb = surface;
`;

const NORMAL = /* glsl */ `
vec3 flatNormal = normalize(vFacing) * faceDirection;
vec3 stepX = dFdx(vAt);
vec3 stepY = dFdy(vAt);
#ifndef STRANDS
  // Below a raised arm and behind a bent knee, cloth is pulled into another direction than bones turn it. There it faces the way that it lies.
  vec3 lies = normalize(cross(stepX, stepY));
  flatNormal = normalize(mix(lies, flatNormal, smoothstep(0.0, 0.6, dot(lies, flatNormal))));
#endif
vec2 spotX = dFdx(vSpot);
vec2 spotY = dFdy(vSpot);
vec3 acrossY = cross(stepY, flatNormal);
vec3 acrossX = cross(flatNormal, stepX);
// Not every picture is as wide as it is high.
vec2 pictureSize = vec2(textureSize(figureSlope, 0));
vec3 right = (acrossY * spotX.x + acrossX * spotY.x) * (pictureSize.x / pictureSize.y);
vec3 below = acrossY * spotX.y + acrossX * spotY.y;
float longest = max(dot(right, right), dot(below, below));
float shorten = longest > 0.0 ? inversesqrt(longest) * faceDirection : 0.0;
vec3 bumpedNormal = normalize(flatNormal + (right * tilt.x + below * tilt.y) * shorten);
normal = normalize((viewMatrix * vec4(bumpedNormal, 0.0)).xyz);
#ifdef STRANDS
  strandWay = normalize(normalize(below * faceDirection + 1e-6) + bumpedNormal * (tilt.x * 0.25));
  strandWay = normalize((viewMatrix * vec4(strandWay, 0.0)).xyz);
#endif
`;

const LIGHT = /* glsl */ `
vec3 baked = lightFrom(bumpedNormal);
#ifndef STRANDS
  if (kind == SKIN) {
    // Red light wanders further below the skin, and comes out again around the bumps.
    vec3 even = lightFrom(flatNormal);
    baked = mix(baked, even, vec3(0.75, 0.4, 0.25));
  }
#endif
irradiance += baked;
vec3 seen = reflect(normalize(vAt - cameraPosition), bumpedNormal);
float open = clamp(dot(baked, vec3(0.6)) / 0.35 + 0.15, 0.0, 1.0);
#ifdef STRANDS
  // Between hairs most of it gets lost.
  open *= 0.4;
#endif
radiance += mirrored(view, vAt, seen, clamp(material.roughness * 1.1 - 0.05, 0.0, 1.0)) * viewLight * open;
// Most of the light comes from one side, which shines on hair, eyes and leather.
vec3 sides = vec3(
  dot(around[6] - around[7], vec3(0.33)), dot(around[8] - around[9], vec3(0.33)), dot(around[10] - around[11], vec3(0.33))
);
vec3 towards = normalize((viewMatrix * vec4(sides + vec3(0.0, 1e-4, 0.0), 0.0)).xyz);
vec3 arriving = lightFrom(normalize(sides + vec3(0.0, 1e-4, 0.0)));
#ifdef STRANDS
  reflectedLight.directSpecular += arriving * strandShine(towards, geometryViewDir, material.diffuseColor) * (0.35 + 0.65 * saturate(dot(geometryNormal, towards)));
#else
  reflectedLight.directSpecular += arriving * saturate(dot(geometryNormal, towards)) * BRDF_GGX(towards, geometryViewDir, geometryNormal, material) * 0.6;
#endif
`;

/** Light of torches, on skin that lets some of it through and on hair. */
const DIRECT = /* glsl */ `
void RE_Direct_Figure(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float facing = dot(geometryNormal, directLight.direction);
  #ifdef STRANDS
    vec3 arriving = directLight.color * saturate((facing + 0.35) / 1.35);
    reflectedLight.directSpecular += arriving * strandShine(directLight.direction, geometryViewDir, material.diffuseColor);
    reflectedLight.directDiffuse += arriving * BRDF_Lambert(material.diffuseColor);
  #else
    reflectedLight.directSpecular += saturate(facing) * directLight.color * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
    reflectedLight.directDiffuse += saturate((facing + softness) / (1.0 + softness)) * directLight.color * BRDF_Lambert(material.diffuseColor);
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Figure
`;

/** Kinds that the shader treats in a way of their own. */
const KIND_NUMBERS = Object.fromEntries((["skin", "metal", "steel", "coat", "glow"] as const).map((name) => [name.toUpperCase(), MATERIALS.indexOf(name)]));

/** Two materials for one figure: for the body, and for the hair. */
export function figureMaterials(figure: Figure, building: BuildingUniforms, own: FigureUniforms): { body: MeshStandardMaterial; hair: MeshStandardMaterial } {
  const uniforms = {
    colorStack: building.colorStack, slopeStack: building.slopeStack, views: building.views, viewPlaces: building.viewPlaces, seconds: building.seconds, ...building.air, ...own,
    figureColor: { value: figure.color }, figureSlope: { value: figure.slope }, figureRelief: { value: figure.relief },
    weaves: { value: MATERIALS.map((name) => {
      const { layer, finer, relief } = WEAVES[name];
      const { metres, relief: steep } = layerOf(layer);
      return [finer / metres[0]!, finer / metres[1]!, layerIndex.get(layer) ?? 0, relief * steep];
    }).flat() },
    dirts: { value: MATERIALS.map((name) => WEAVES[name].dirt) },
    dirtLayer: { value: [1 / layerOf(DIRT).metres[0]!, 1 / layerOf(DIRT).metres[1]!, layerIndex.get(DIRT) ?? 0, 3 / layerOf(DIRT).mean.reduce((sum, value) => sum + value, 0)] },
    weaveLooks: { value: MATERIALS.map((name) => [WEAVES[name].color, ...layerOf(WEAVES[name].layer).mean]).flat() },
  };
  const make = (strands: boolean) => {
    const material = new MeshStandardMaterial({ roughness: 1, metalness: 1, dithering: true, side: DoubleSide, ...(strands && { alphaTest: 0.42, alphaToCoverage: true }) });
    material.defines = { ...material.defines, KINDS: MATERIALS.length, SIDES, ...KIND_NUMBERS, ...(strands && { STRANDS: "" }) };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${VERTEX_PARS}`).replace("#include <project_vertex>", `#include <project_vertex>\n${VERTEX_MAIN}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${FRAGMENT_PARS}`)
        .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${DIRECT}`)
        .replace("#include <map_fragment>", SAMPLE)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.05, 1.0);")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = kind == METAL ? 1.0 : kind == STEEL ? bare(painted.rgb, 0.05) : kind == COAT ? bare(painted.rgb, 0.3) : 0.0;")
        .replace("#include <emissivemap_fragment>", "if (kind == GLOW) totalEmissiveRadiance += painted.rgb * glow;\ntotalEmissiveRadiance += vec3(2.6, 0.62, 0.09) * glows * glows + vec3(0.18, 1.1, 1.5) * shines;")
        .replace("#include <normal_fragment_maps>", NORMAL)
        .replace("#include <lights_fragment_maps>", LIGHT)
        .replace("#include <opaque_fragment>", throughMist("feet", "0.35"))
        .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb = throughHaze(gl_FragColor.rgb, vAt);");
    };
    material.customProgramCacheKey = () => `figure ${strands}`;
    return material;
  };
  return { body: make(false), hair: make(true) };
}

function layerOf(name: LayerName) {
  const layer = LAYERS[layerIndex.get(name) ?? 0];
  if (!layer) throw new Error(`no layer ${name}`);
  return layer;
}
