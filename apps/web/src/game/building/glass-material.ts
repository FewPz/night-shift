import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from "three";
import { AIR_GLSL } from "./air";
import { type BuildingUniforms, MIRROR_GLSL, ROOM_LIGHT_GLSL } from "./uniforms";

/** Glass shows the room on this side of it, and what lies behind it a little darker. */
export function glassMaterial({ air, ...uniforms }: BuildingUniforms, zones: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...uniforms, ...air },
    defines: { ZONES: zones },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    dithering: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec2 aUv;
      attribute vec4 aTint;
      attribute vec4 aLook;
      ${ROOM_LIGHT_GLSL}
      varying vec3 vAt;
      varying vec3 vFacing;
      varying vec2 vMetres;
      varying vec4 vTint;
      varying float vSmears;
      varying vec3 vFront;
      varying vec3 vBack;
      flat varying ivec2 vViews;
      void main() {
        vAt = position;
        vFacing = normal;
        vMetres = aUv;
        vTint = vec4(aTint.rgb * aTint.rgb, aTint.a);
        vSmears = aLook.z;
        vViews = ivec2(aLook.xy * 255.0 + 0.5);
        vFront = roomLight(vViews.x);
        vBack = roomLight(vViews.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <dithering_pars_fragment>
      uniform highp sampler2DArray colorStack;
      ${MIRROR_GLSL}
      ${AIR_GLSL}
      varying vec3 vAt;
      varying vec3 vFacing;
      varying vec2 vMetres;
      varying vec4 vTint;
      varying float vSmears;
      varying vec3 vFront;
      varying vec3 vBack;
      flat varying ivec2 vViews;
      void main() {
        vec3 normal = normalize(vFacing);
        vec3 sight = normalize(vAt - cameraPosition);
        bool front = dot(sight, normal) < 0.0;
        if (!front) normal = -normal;
        int view = front ? vViews.x : vViews.y;
        vec3 light = front ? vFront : vBack;
        // Finger marks and streaks left over from wiping.
        vec4 worn = texture(colorStack, vec3(vMetres / 1.3, 0.0));
        float smears = vSmears * (worn.a * 0.7 + worn.b * 0.3);
        // Large panes are never quite flat.
        vec2 wave = sin(vMetres.yx * 2.1 + vec2(vAt.x + vAt.z, vAt.y) * 1.7) * 0.004;
        vec3 way = reflect(sight, normalize(normal + vec3(wave.x, wave.y, wave.x)));
        float glancing = pow(1.0 - max(0.0, -dot(sight, normal)), 5.0);
        // Both sides of the pane reflect.
        float strength = 0.04 + 0.96 * glancing;
        strength = 2.0 * strength / (1.0 + strength);
        vec3 seen = mirrored(view, vAt, way, 0.02 + smears * 0.25) * light;
        vec3 haze = mirrored(view, vAt, normal, 1.0) * light * smears * 0.12;
        float cover = clamp(vTint.a + strength + smears * 0.1, 0.0, 1.0);
        gl_FragColor = vec4(seen * strength + haze + vTint.rgb * vTint.a * haze, cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (1.0 - gl_FragColor.rgb) * throughHaze(vec3(0.0), vAt) * cover;
        #include <dithering_fragment>
      }
    `,
  });
}
