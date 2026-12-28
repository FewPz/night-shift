import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, type IUniform, Mesh, NormalBlending, ShaderMaterial, Vector3 } from "three";

/** Pieces of which each of them is made. */
const PIECES = 20;

interface Look {
  /** GLSL for half the width in metres, where `t` is how far along the ribbon it is, from 0 to 1. */
  wide: string;
  /** GLSL that sets `gl_FragColor`. `vAt` is how far along the ribbon a pixel is and on which side, from -1 to 1, and `vNumber` which ribbon it is. */
  paint: string;
  uniforms: Record<string, IUniform>;
  /** Adds light to what is behind it. */
  shines: boolean;
}

/** Ribbons along soft curves, which always turn their flat side to the camera. They need no light, and take none away. */
export class Ribbons {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** Of each one where it begins, what it bends towards and where it ends, in the world. */
  readonly points: readonly Vector3[];

  constructor(count: number, { wide, paint, uniforms, shines }: Look) {
    this.points = Array.from({ length: count * 3 }, () => new Vector3());
    const [places, index]: [number[], number[]] = [[], []];
    for (let ribbon = 0; ribbon < count; ribbon++) {
      for (let piece = 0; piece <= PIECES; piece++) {
        const at = places.length / 3;
        places.push(ribbon, piece / PIECES, -1, ribbon, piece / PIECES, 1);
        if (piece < PIECES) index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
      }
    }
    const geometry = new BufferGeometry().setIndex(index).setAttribute("position", new Float32BufferAttribute(places, 3));
    const declared = Object.entries(uniforms).map(([name, { value }]) => `uniform ${Array.isArray(value) ? `float ${name}[${value.length}]` : `float ${name}`};`).join("\n");
    const material = new ShaderMaterial({
      uniforms: { ...uniforms, points: { value: this.points } },
      vertexShader: /* glsl */ `
        uniform vec3 points[${count * 3}];
        ${declared}
        varying vec2 vAt;
        varying float vNumber;
        void main() {
          int first = int(position.x + 0.5) * 3;
          float t = position.y;
          vec3 to = points[first + 1] - points[first];
          vec3 on = points[first + 2] - points[first + 1];
          vec3 at = points[first] + to * t * (2.0 - t) + on * t * t;
          vec3 across = cross(mix(to, on, t), cameraPosition - at);
          at += across / max(length(across), 1e-5) * position.z * (${wide});
          vAt = position.yz;
          vNumber = position.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${declared}
        varying vec2 vAt;
        varying float vNumber;
        ${paint}`,
      side: DoubleSide, transparent: shines, depthWrite: !shines, blending: shines ? AdditiveBlending : NormalBlending,
    });
    this.mesh = new Mesh(geometry, material);
    // Their places are in the shader only.
    this.mesh.frustumCulled = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
