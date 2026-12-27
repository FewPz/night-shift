import { ShaderChunk } from "three";

// The colours of the picture as a whole. Greens and blues have gone dull and the shadows are
// slightly green, while blood and fire keep their colour and are what the eye is drawn to.

const EMPTY = "vec3 CustomToneMapping( vec3 color ) { return color; }";
const GRADE = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = ACESFilmicToneMapping( color );
  float grey = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  float most = max( color.r, max( color.g, color.b ) ) + 0.0001;
  float warm = smoothstep( 0.35, 0.8, ( color.r - max( color.g * 0.8, color.b ) ) / most );
  // So do lamps and screens.
  float shining = smoothstep( 0.25, 0.7, most ) * smoothstep( 0.45, 0.85, 1.0 - min( color.r, min( color.g, color.b ) ) / most );
  color = mix( vec3( grey ), color, mix( 0.64, 0.95, max( warm, shining ) ) );
  color *= mix( vec3( 0.8, 1.03, 1.07 ), vec3( 1.045, 1.0, 0.9 ), smoothstep( 0.01, 0.45, grey ) );
  return color + vec3( 0.0008, 0.0016, 0.0013 );
}`;

if (ShaderChunk.tonemapping_pars_fragment.includes(EMPTY)) {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(EMPTY, GRADE);
} else if (!ShaderChunk.tonemapping_pars_fragment.includes(GRADE)) {
  throw new Error("three.js no longer has the empty tone mapping that the grade replaces");
}

/** Dust in the air, in the colours of the finished picture. */
export const HAZE = { color: "#091114", density: 0.028 } as const;
