import { Bone, Group, Skeleton, SkinnedMesh, Sphere, Vector3 } from "three";
import viewList from "../../assets/light/views.json";
import type { Cell } from "../building/light-map";
import type { BuildingUniforms } from "../building/uniforms";
import { figureMaterials, type PersonUniforms, personUniforms } from "./figure-material";
import { Gait, type Motion } from "./gait";
import type { LightAround } from "./light-around";
import type { Figure } from "./load";

const VIEWS = viewList as unknown as Cell[];

/** Somebody who stands or walks in the building. Move the `group` to move them. */
export class Person {
  readonly group = new Group();
  private readonly gait: Gait;
  private readonly uniforms: PersonUniforms = personUniforms();
  private readonly at = new Vector3();

  constructor(
    figure: Figure,
    private readonly building: BuildingUniforms,
    private readonly light: LightAround,
    /** Which of the people in the building this is, for the shadow on the floor. */
    private readonly number: number,
  ) {
    const bones = figure.bones.map(({ name }) => Object.assign(new Bone(), { name }));
    figure.bones.forEach(({ parent, at }, i) => {
      const from = figure.bones[parent]?.at ?? [0, 0, 0];
      bones[i]!.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (bones[parent] ?? this.group).add(bones[i]!);
    });
    this.group.updateMatrixWorld(true);
    const skeleton = new Skeleton(bones);
    const materials = figureMaterials(figure, building, this.uniforms);
    for (const [geometry, material] of [[figure.body, materials.body], [figure.hair, materials.hair]] as const) {
      const mesh = new SkinnedMesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      // Arms and legs reach further than the figure at rest.
      mesh.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.3);
      mesh.bind(skeleton);
      this.group.add(mesh);
    }
    this.gait = new Gait(Object.fromEntries(bones.map((bone) => [bone.name, bone])) as never, number);
  }

  update(motion: Motion, seconds: number, delta: number): void {
    this.gait.update(motion, seconds, delta);
    const { x, y, z } = this.group.position;
    this.at.set(x, y, z);
    const room = this.light.read(this.at, this.uniforms.around.value);
    this.uniforms.feet.value = y;
    const view = viewAt(room, this.at);
    this.uniforms.view.value = view;
    this.uniforms.viewLight.value.copy(this.building.zoneLight.value[VIEWS[view]!.room]!);
    this.building.people.value[this.number]!.set(x, y, z, 0.8);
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
