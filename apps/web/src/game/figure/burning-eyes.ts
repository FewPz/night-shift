import { AdditiveBlending, CanvasTexture, Group, type Object3D, Sprite, SpriteMaterial, Vector3 } from "three";
import { Ribbons } from "./ribbons";

/** The eyes of the face on the screen, to its left and right, just in front of the glass. Seen from the bone of the head, as `signal.ts` and `body.ts` of the model put them. */
const EYES = [new Vector3(-0.0238, 0.0768, -0.1525), new Vector3(0.0328, 0.0868, -0.154)] as const;
/** The way out to the side of the head, and the one to its back. */
const [ASIDE, BACK, UP] = [new Vector3(1, 0, 0), new Vector3(0, 0.1, 1).normalize(), new Vector3(0, 1, 0)];
/** How fast both ends of a flame follow the head, in shares a second. What follows slowly trails behind whoever runs. */
const FOLLOWS = [30, 11] as const;
/** Whoever is suddenly so many metres away did not run there. */
const JUMP = 1.5;
/** How fast they begin to burn, and go out, in shares a second. */
const CATCHES = 4;

/**
 * What blood seek does to the eyes of the ghost: they glow red, and flames stream out of them to both sides of its head,
 * where they are seen from behind as well. They light nothing.
 */
export class BurningEyes {
  readonly group = new Group();
  private readonly uniforms = { heat: { value: 0 }, seconds: { value: 0 } };
  private readonly flames = new Ribbons(2, {
    uniforms: this.uniforms,
    shines: true,
    wide: "(0.012 + 0.09 * smoothstep(0.0, 0.6, t) * (1.0 - 0.4 * t)) * (0.55 + 0.45 * heat)",
    paint: /* glsl */ `
      float random(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5453); }
      float cloud(vec2 at) {
        vec2 cell = floor(at);
        vec2 part = smoothstep(0.0, 1.0, at - cell);
        return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x), mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
      }
      void main() {
        float t = vAt.x;
        // It waves, more so further out.
        float middle = 1.0 - abs(vAt.y + (cloud(vec2(t * 2.6 - seconds * 1.5, vNumber * 7.0)) - 0.5) * 1.3 * t);
        vec2 smoke = vec2(t * 2.4 - seconds * 1.5, vAt.y * 1.3 + vNumber * 19.0);
        smoke.y += (cloud(smoke * 1.6 + 3.0) - 0.5) * 1.4;
        float thick = 0.5 * cloud(smoke * vec2(1.0, 1.5)) + 0.32 * cloud(smoke * vec2(2.2, 3.4)) + 0.18 * cloud(smoke * vec2(4.6, 7.0));
        // Close to the eye it is whole, and further out only wisps are left.
        float flame = smoothstep(0.1 + 0.42 * t, 0.62 + 0.3 * t, thick * smoothstep(0.0, 0.75, middle) + 0.35 * (1.0 - t) * middle);
        flame *= pow(1.0 - t, 0.7) * smoothstep(0.0, 0.05, t);
        vec3 color = mix(vec3(0.85, 0.02, 0.05), vec3(1.0, 0.5, 0.46), clamp(flame * flame * 1.1 - 0.7 * t, 0.0, 1.0));
        gl_FragColor = vec4(color, flame * heat);
      }`,
  });
  private readonly glow = drawGlow();
  private readonly eyes = EYES.map(() => new Sprite(new SpriteMaterial({ map: this.glow, color: "#ff2222", blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false })));
  private readonly scratch = { eye: new Vector3(), aside: new Vector3(), back: new Vector3(), goal: new Vector3() };
  private burned = false;

  constructor() {
    this.group.add(this.flames.mesh, ...this.eyes);
    this.group.visible = false;
  }

  /** `heat` is how much they should burn, from 0 to 1. `head` has to be where it is drawn. */
  update(head: Object3D, heat: number, seconds: number, delta: number): void {
    const { uniforms, scratch: { eye, aside, back, goal }, flames: { points }, eyes, group } = this;
    uniforms.heat.value += (heat - uniforms.heat.value) * (1 - Math.exp(-CATCHES * delta));
    uniforms.seconds.value = seconds;
    const now = uniforms.heat.value;
    group.visible = now > 0.01;
    if (!group.visible) return void (this.burned = false);
    group.updateWorldMatrix(true, false);
    back.copy(BACK).transformDirection(head.matrixWorld);
    EYES.forEach((at, i) => {
      const side = i === 0 ? -1 : 1;
      head.localToWorld(eye.copy(at));
      aside.copy(ASIDE).multiplyScalar(side).transformDirection(head.matrixWorld);
      const [from, over, end] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
      const jumped = !this.burned || from.distanceTo(eye) > JUMP;
      from.copy(eye);
      const long = 0.45 + 0.55 * now;
      const wave = Math.sin(seconds * 3.1 + i * 2) * 0.025;
      goal.copy(eye).addScaledVector(aside, 0.2 * long).addScaledVector(back, 0.03).addScaledVector(UP, 0.015 + wave * 0.5);
      over.lerp(goal, jumped ? 1 : 1 - Math.exp(-FOLLOWS[0] * delta));
      goal.copy(eye).addScaledVector(aside, 0.4 * long).addScaledVector(back, 0.16 * long).addScaledVector(UP, 0.11 * long + wave);
      end.lerp(goal, jumped ? 1 : 1 - Math.exp(-FOLLOWS[1] * delta));

      const sprite = eyes[i]!;
      sprite.position.copy(eye);
      group.worldToLocal(sprite.position);
      sprite.scale.setScalar(0.05 + 0.06 * now);
      sprite.material.opacity = Math.min(1, now * 1.6);
    });
    this.burned = true;
  }

  /** They go out at once. */
  putOut(): void {
    this.uniforms.heat.value = 0;
    this.group.visible = this.burned = false;
  }
}

/** Light that fades to all sides. */
function drawGlow(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const brush = canvas.getContext("2d")!;
  const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, level] of [[0, 255], [0.16, 235], [0.32, 120], [0.6, 32], [1, 0]] as const) glow.addColorStop(at, `rgb(${level} ${level} ${level})`);
  brush.fillStyle = glow;
  brush.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
