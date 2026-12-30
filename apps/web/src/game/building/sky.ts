import { BackSide, type IUniform, Mesh, ShaderMaterial, SphereGeometry } from "three";
import { AIR_GLSL, type AirUniforms } from "./air";
import { MOON } from "./light-map";

/** The night above the city: dark blue, a dull glow over the horizon, thin clouds and the moon. `dawn` is how much of the morning has come. */
export function skyMesh(air: AirUniforms, dawn: IUniform<number>): Mesh {
  const material = new ShaderMaterial({
    uniforms: { ...air, dawn },
    side: BackSide,
    depthWrite: false,
    dithering: true,
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        // Always around the camera, and behind everything else.
        vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = at.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <dithering_pars_fragment>
      varying vec3 vWay;
      uniform float dawn;
      ${AIR_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 way = normalize(vWay);
        float up = max(way.y, 0.0);
        vec3 color = mix(vec3(0.007, 0.0125, 0.0205), vec3(0.036, 0.034, 0.029), exp(-up * 5.5));
        // Clouds are lit from below by the city, and by the moon where they are thin.
        vec2 p = way.xz / (up + 0.16) * 1.15;
        float cloud = noise(p) * 0.5 + noise(p * 2.3 + 7.0) * 0.27 + noise(p * 5.1 + 3.0) * 0.14 + noise(p * 11.0) * 0.09;
        cloud = smoothstep(0.42, 0.8, cloud) * smoothstep(0.02, 0.2, up);
        float moon = dot(way, vec3(${MOON.map((value) => value.toFixed(5)).join(", ")}));
        color += vec3(0.016, 0.0165, 0.021) * cloud;
        color += vec3(0.42, 0.5, 0.62) * (pow(max(moon, 0.0), 900.0) * 0.14 + pow(max(moon, 0.0), 60.0) * 0.045 * (0.4 + cloud));
        color += vec3(2.6, 2.7, 2.8) * smoothstep(0.99994, 0.99997, moon) * (1.0 - cloud * 0.7);
        color = mix(color, mix(vec3(1.25, 0.74, 0.4), vec3(0.2, 0.27, 0.38), smoothstep(0.0, 0.45, up)) + 0.1 * cloud, dawn);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = throughHaze(gl_FragColor.rgb, cameraPosition + way * 60.0);
        #include <dithering_fragment>
      }
    `,
  });
  const mesh = new Mesh(new SphereGeometry(1, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
