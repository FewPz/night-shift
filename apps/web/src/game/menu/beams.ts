import { Color, type DepthTexture, Matrix4, type SpotLight, Vector3 } from "three";

/** A lamp whose light can be seen in the air. */
export interface Beam {
  light: SpotLight;
  /** How far away its light in the air has faded, in metres. */
  reach: number;
  /** Where the light in the air begins, in metres behind the lamp. */
  back: number;
  /** How much the air sends back of it. */
  haze: number;
}

/** For shaders that show dust and smoke in the light of two lamps. */
export const beamUniforms = () => ({
  beams: { value: [0, 1].map(() => ({ at: new Vector3(), way: new Vector3(), color: new Color(0, 0, 0), near: 0, wide: 0, reach: 1, haze: 0 })) },
  onto: { value: [new Matrix4(), new Matrix4()] },
  shadows0: { value: null as DepthTexture | null },
  shadows1: { value: null as DepthTexture | null },
});
export type BeamUniforms = ReturnType<typeof beamUniforms>;

/** Takes over where the lamps are, how bright they are and what stands in their way. */
export function readBeams(beams: readonly [Beam, Beam], uniforms: BeamUniforms): void {
  beams.forEach(({ light, reach, back, haze }, i) => {
    const beam = uniforms.beams.value[i]!;
    beam.way.copy(light.target.position).sub(light.position).normalize();
    beam.at.copy(light.position).addScaledVector(beam.way, -back);
    beam.color.copy(light.color).multiplyScalar(light.intensity);
    beam.near = back + light.shadow.camera.near;
    beam.wide = Math.cos(light.angle);
    Object.assign(beam, { reach, haze });
    uniforms.onto.value[i]!.copy(light.shadow.matrix);
  });
  uniforms.shadows0.value = beams[0].light.shadow.map?.depthTexture ?? null;
  uniforms.shadows1.value = beams[1].light.shadow.map?.depthTexture ?? null;
}

export const BEAM_GLSL = /* glsl */ `
struct Beam { vec3 at; vec3 way; vec3 color; float near; float wide; float reach; float haze; };
uniform Beam beams[2];
uniform mat4 onto[2];
uniform highp sampler2DShadow shadows0;
uniform highp sampler2DShadow shadows1;

float inCone(Beam beam, vec3 way) {
  return smoothstep(beam.wide, mix(beam.wide, 1.0, 0.6), dot(way, beam.way));
}
`;
