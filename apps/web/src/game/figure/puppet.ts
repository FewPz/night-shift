import { AdditiveBlending, Bone, type BufferGeometry, type Color, DoubleSide, Group, InstancedBufferGeometry, type Material, MeshBasicMaterial, SkinnedMesh, type Sphere, Vector3 } from "three";
import viewList from "../../assets/light/views.json";
import type { Cell } from "../building/light-map";
import type { BuildingUniforms } from "../building/uniforms";
import { figureMaterials, figureUniforms, LOWEST } from "./figure-material";
import { Ground } from "./footing";
import { Joints } from "./joints";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";
import { Skirt } from "./skirt";
import { Strand } from "./strand";

const VIEWS = viewList as unknown as Cell[];
/** Long hair that is tied behind the head, and the back that it falls on. It does not fly over the head of whoever gets up at once. */
const HAIR = { tail: new Vector3(0.001, -0.073, -0.001), stiff: 70, calm: 5, air: 0.8, rises: 1.2 };
const BACK = { at: new Vector3(0, 1.38, 0.122), out: new Vector3(0, 0.3, 0.954), to: 4 };
export const tiedHair = ({ tail1, tail2, tail3, tail4, chest }: Readonly<Record<string, Bone>>): Strand =>
  new Strand([tail1!, tail2!, tail3!, tail4!], { ...HAIR, on: { bone: chest!, ...BACK } });

/**
 * The line around something is made of white copies of it, which are moved to all sides by a share of half the height of the
 * screen. They are so many metres behind it that only their edges are seen.
 */
const LINE = { copies: 12, wide: 0.006, behind: 0.2 };
const line = new MeshBasicMaterial({ color: "#f8f3e4", side: DoubleSide, transparent: true, depthWrite: false, fog: false, toneMapped: false });
line.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", /* glsl */ `#include <project_vertex>
    vec4 behind = projectionMatrix * (mvPosition - vec4(0.0, 0.0, ${LINE.behind}, 0.0));
    float side = float(gl_InstanceID) * ${((2 * Math.PI) / LINE.copies).toFixed(4)};
    gl_Position.xy += vec2(cos(side) * projectionMatrix[0][0] / projectionMatrix[1][1], sin(side)) * ${LINE.wide} * gl_Position.w;
    gl_Position.z = behind.z / behind.w * gl_Position.w;`);
};

/** The same shape, drawn so many times at once. */
function repeated(geometry: BufferGeometry, times: number): InstancedBufferGeometry {
  const all = Object.assign(new InstancedBufferGeometry(), { instanceCount: times }).setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) all.setAttribute(name, attribute);
  return all;
}

/** A figure on its bones, in the light of the place where it stands. Move the `group` to move it. */
export class Puppet {
  readonly group = new Group();
  readonly bones: Readonly<Record<string, Bone>>;
  private readonly uniforms = figureUniforms();
  private readonly meshes: SkinnedMesh[] = [];
  /** The skirt and the long hair of the second student. */
  private readonly ground = new Ground();
  private readonly loose: readonly (Skirt | Strand)[];

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    private readonly light: LightAround,
    /** Everything that it can reach when it moves, measured from where it stands. */
    reach: Sphere,
  ) {
    const bones = figure.bones.map(({ name }) => Object.assign(new Bone(), { name }));
    figure.bones.forEach(({ parent, at }, i) => {
      const from = figure.bones[parent]?.at ?? [0, 0, 0];
      bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (bones[parent] ?? this.group).add(bones[i]!);
    });
    this.bones = Object.fromEntries(bones.map((bone) => [bone.name, bone]));
    this.group.updateMatrixWorld(true);
    this.loose = this.bones["tail1"] ? [new Skirt(this.bones), tiedHair(this.bones)] : [];
    const skeleton = new Joints(bones, figure.bends);
    const materials = figureMaterials(figure, building, this.uniforms);
    for (const [geometry, material] of [[figure.body, materials.body], [figure.hair, materials.hair]] as const) {
      if (geometry.index!.count === 0) continue;
      const mesh = new SkinnedMesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.boundingSphere = reach.clone();
      mesh.bind(skeleton);
      if (geometry.morphAttributes.position) mesh.morphTargetInfluences = skeleton.folds;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  /** Lets hang down what is loose on it, when everything else is in its place. */
  hang(delta: number): void {
    if (this.loose.length === 0) return;
    this.ground.follow(this.group);
    for (const one of this.loose) one.update(this.ground, delta);
  }

  /** How bright its screens and little lamps are, where 1 is as bright as they are painted. */
  set glow(value: number) {
    this.uniforms.glow.value = value;
  }

  /** How much blood is on it, from 0 to 1. */
  set wounds(value: number) {
    this.uniforms.wounds.value = value;
  }

  /** How much of it has burnt to ashes, from 0 to 1. What is mostly gone has no shadow. */
  set burnt(value: number) {
    this.uniforms.burnt.value = value;
    for (const mesh of this.meshes) mesh.castShadow = value < 0.55;
  }

  /** How much of it has fallen apart into pixels, from 0 to 1. */
  set pixels(value: number) {
    this.uniforms.pixels.value = value;
    for (const mesh of this.meshes) mesh.castShadow = value < 0.5;
  }

  /** Nothing of it is drawn behind a plane that looks this way through a place in the world, or everything again. */
  cutBehind(facing?: Vector3, at?: Vector3): void {
    if (facing && at) this.uniforms.picture.value.set(facing.x, facing.y, facing.z, facing.dot(at));
    else this.uniforms.picture.value.set(0, 0, 0, -1);
  }

  /** Whether it can be seen. Lamps on its bones stay in the scene all the same. */
  set shown(value: boolean) {
    for (const mesh of this.meshes) mesh.visible = value;
  }

  /** One more copy of it that shines through walls. It moves along, and whoever has it says when it can be seen. */
  through(color: string): Group {
    return this.copy(new MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, blending: AdditiveBlending, fog: false }), 5);
  }

  /** The same for a white line around it. Whatever changes its shape, such as a bent elbow, is missing there. */
  outline(): Group {
    return this.copy(line, 3, LINE.copies);
  }

  private copy(material: Material, order: number, times = 1): Group {
    const copy = new Group();
    for (const { geometry, skeleton, boundingSphere, morphTargetInfluences } of this.meshes) {
      const mesh = Object.assign(new SkinnedMesh(times > 1 ? repeated(geometry, times) : geometry, material), { morphTargetInfluences });
      mesh.boundingSphere = boundingSphere;
      mesh.bind(skeleton);
      mesh.renderOrder = order;
      copy.add(mesh);
    }
    this.group.add(copy);
    return copy;
  }

  /** Draws nothing of it that is lower than this, or all of it. */
  cutAt(height = LOWEST): void {
    this.uniforms.lowest.value = height;
  }

  /** Takes the light of the lamps and the reflections from where it stands now, or from another place on the floor. `more` comes from all sides. */
  shine(position = this.group.position, more?: Color): void {
    const { around, feet, view, viewLight } = this.uniforms;
    const room = this.light.read(position, around.value);
    if (more) for (const side of around.value) side.add(more);
    feet.value = position.y;
    view.value = viewAt(room, position);
    viewLight.value.copy(this.building.zoneLight.value[VIEWS[view.value]!.room]!);
  }
}

/** The picture that shows best what somebody at this place reflects. */
function viewAt(room: number, { x, y, z }: Vector3): number {
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  VIEWS.forEach((view, i) => {
    const far = Math.hypot(view.eye[0] - x, (view.eye[1] - y - 1.2) * 3, view.eye[2] - z) + (view.room === room ? 0 : 30);
    if (far < least) [best, least] = [i, far];
  });
  return best;
}
