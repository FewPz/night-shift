// Damp air that has sunk to the floor, where it lies in patches and creeps along. For every pixel the mist between the eye
// and what is seen there is added up with a formula, like the haze, so that it has no edges where it meets a wall or a leg.
// It gets the same light as what is seen through it, and is brighter than any floor in it.

/** Metres above the floor in which it gets thinner to a third, and how much of the light is lost in a metre of it where it is thickest. */
const [HEIGHT, DENSE] = [0.26, 1.35];
/** Nothing of it is seen where neither end of the way is lower than this. */
const TOP = HEIGHT * 5.5;
/** However far one looks through it, so much stays visible. */
const MOST = 0.8;

export const MIST_GLSL = /* glsl */ `
uniform float seconds;

float mistSpeck(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
float mistCloud(vec2 at) {
  vec2 cell = floor(at);
  vec2 part = at - cell;
  part = part * part * part * (part * (part * 6.0 - 15.0) + 10.0);
  return mix(mix(mistSpeck(cell), mistSpeck(cell + vec2(1, 0)), part.x), mix(mistSpeck(cell + vec2(0, 1)), mistSpeck(cell + vec2(1, 1)), part.x), part.y);
}
/** How thick it lies over a place: drawn out into wisps that wander through the building. */
float mistOver(vec2 at) {
  vec2 pushed = at + 0.9 * vec2(mistCloud(at / 1.7 + seconds * 0.05), mistCloud(at.yx / 1.9 - seconds * 0.043));
  float wisps = 0.5 * mistCloud(pushed / vec2(2.9, 2.1) + seconds * vec2(0.038, 0.021))
    + 0.32 * mistCloud(pushed / 1.15 - seconds * vec2(0.031, 0.055)) + 0.18 * mistCloud(pushed / 0.52 + seconds * 0.07);
  return smoothstep(0.34, 0.78, wisps);
}

/** The share of a picture that is lost in the mist between it and the eye. It lies on a floor of that height. */
float mistBefore(vec3 at, float ground) {
  float low = at.y - ground;
  float eye = cameraPosition.y - ground;
  if (min(low, eye) > ${TOP.toFixed(3)} || max(low, eye) <= 0.01) return 0.0;
  vec3 way = at - cameraPosition;
  // Below the floor there is none of it: that part of the way is through the ceiling of the storey below.
  float through = length(way) * (min(low, eye) < 0.0 ? max(low, eye) / abs(eye - low) : 1.0);
  low = max(low, 0.0);
  eye = max(eye, 0.0);
  float steep = abs(eye - low) / ${HEIGHT.toFixed(3)};
  float mean = steep < 0.02 ? exp(-low / ${HEIGHT.toFixed(3)}) : abs(exp(-low / ${HEIGHT.toFixed(3)}) - exp(-eye / ${HEIGHT.toFixed(3)})) / steep;
  // It is looked up where the eye enters it, so that it seems to float over the floor.
  vec2 where = (at - way * clamp((0.16 - low) / max(eye - low, 0.001), 0.0, 1.0)).xz;
  return ${MOST.toFixed(2)} * (1.0 - exp(-${DENSE.toFixed(2)} * mistOver(where) * through * mean));
}
`;

/** To be put in before `<opaque_fragment>` of a material of three.js, where all of the light on it is known. */
export const throughMist = (ground: string, share = "1.0"): string => /* glsl */ `
float lost = mistBefore(vAt, ${ground}) * ${share};
#ifdef STAINED
  // The surface below has its own mist already.
  diffuseColor.a *= 1.0 - lost;
#else
  if (lost > 0.002) {
    vec3 pale = irradiance * RECIPROCAL_PI + reflectedLight.directDiffuse / max(material.diffuseContribution, vec3(0.05));
    outgoingLight = mix(outgoingLight, pale * vec3(0.5, 0.53, 0.56), lost);
  }
#endif
#include <opaque_fragment>
`;
