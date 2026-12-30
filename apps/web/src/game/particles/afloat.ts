import { Color, CustomBlending, type IUniform, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type ShaderMaterialParameters, Vector2, type WebGLRenderer } from "three";
import { AFLOAT_GLSL, type AirUniforms } from "../building/air";

// What all of the little things in the air of the building have in common. The graphics card moves them, going by the
// clock only, so they cost next to nothing, and they take their light from the same lamps, torches and moonbeams that
// show in the haze.

export interface AfloatUniforms extends AirUniforms {
  /** On the clock of the scene, by which the lamps flicker as well. */
  seconds: IUniform<number>;
  /** Height of the picture in pixels. */
  pixels: IUniform<number>;
  /** Light that comes from everywhere around the eye. */
  around: IUniform<Color>;
}

export const afloatUniforms = (air: AirUniforms): AfloatUniforms => ({ ...air, seconds: { value: 0 }, pixels: { value: 720 }, around: { value: new Color(0, 0, 0) } });

/** For the vertex shader. */
export const AFLOAT_PARS = /* glsl */ `
#include <common>
uniform float seconds;
uniform float pixels;
uniform vec3 around;
${AFLOAT_GLSL}
float chance(float n) { return fract(sin(n * 12.9898 + 4.137) * 43758.5453); }
/** Light on something that is no longer dust, such as paper, in the unit of the scene. */
vec3 lightOn(vec3 place) { return around + lightAfloat(place, 5.0) * 90.0; }
/** So many pixels wide is something of that width, that far in front of the eye. */
float pixelsOf(float metres, float far) { return metres * projectionMatrix[1][1] * 0.5 * pixels / max(far, 0.01); }
/** Nowhere on the picture. */
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
`;

/** For the fragment shader: what a light looks like in the finished picture. */
export const SHOWN_PARS = /* glsl */ `
#include <common>
vec3 shown(vec3 light) {
  #ifdef TONE_MAPPING
    light = toneMapping(light);
  #endif
  return linearToOutputTexel(vec4(light, 1.0)).rgb;
}
`;

/** Colours are given with their share already in them, so that the same material can cover what is behind it and add light to it. */
export const afloatMaterial = (uniforms: AfloatUniforms, vertexShader: string, fragmentShader: string, more: ShaderMaterialParameters = {}): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { ...uniforms }, vertexShader: AFLOAT_PARS + vertexShader, fragmentShader: SHOWN_PARS + fragmentShader,
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, ...more,
  });

const size = new Vector2();
/** Called before the first of them is drawn, because only the renderer knows how large the picture is. */
export function measure(uniforms: AfloatUniforms, renderer: WebGLRenderer): void {
  uniforms.pixels.value = renderer.getDrawingBufferSize(size).y;
}

/** Numbers from 0 to 1 that are the same whenever the page is opened. */
export function spread(count: number, seed: number): Float32Array {
  return Float32Array.from({ length: count }, (_, i) => {
    const value = Math.sin(i * 78.233 + seed * 37.719) * 43758.5453;
    return value - Math.floor(value);
  });
}
