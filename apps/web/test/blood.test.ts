import { expect, test } from "bun:test";
import { Bone, Group, Vector3 } from "three";
import { Bleeding, Blood } from "../src/game/figure/blood";

test("the third blow draws blood, which leaves stains where the floor is level, and a pool where the last stab lets somebody fall", () => {
  const [blood, group, chest] = [new Blood(), new Group(), new Bone()];
  chest.position.y = 1.2;
  group.add(chest);
  const bleeding = new Bleeding(blood, group, { chest });
  /** The height of every stain, and how large it gets. */
  const stains = () => {
    const { aWay, aSize } = blood["attributes"];
    return Array.from({ length: aSize.count }, (_, i) => ({ floor: aWay.getW(i), size: aSize.getY(i) })).filter(({ size }) => size > 0);
  };
  /** Two seconds on the way, with so many metres up for every one ahead. */
  const walk = (climbs: number, lost: number) => {
    blood.clear();
    for (let i = 0; i < 120; i++) {
      group.position.z -= 0.04;
      group.position.y += 0.04 * climbs;
      group.updateMatrixWorld(true);
      bleeding.update(lost, "up", 1 / 60);
    }
    return stains();
  };
  // A match begins upstairs, where they are put at once.
  group.position.set(3, 4.8, 8);
  bleeding.update(0, "up", 1 / 60);
  const from = new Vector3(3, 4.8, 9);
  bleeding.hit(from, 0.25);
  bleeding.hit(from, 0.5);
  expect(stains()).toHaveLength(0);
  bleeding.hit(from, 0.75);
  expect(stains().length).toBeGreaterThan(40);
  expect(stains().every(({ floor }) => Math.abs(floor - 4.8) < 1e-5)).toBe(true);

  for (const lost of [0, 0.25, 0.5]) expect(walk(0, lost)).toHaveLength(0);
  expect(walk(0, 0.75).length).toBeGreaterThan(5);
  expect(walk(0.5, 0.75)).toHaveLength(0);

  walk(0, 0);
  const pools = () => stains().filter(({ size }) => size > 0.3).length;
  bleeding.update(1, "dead", 1 / 60, true);
  bleeding.stab(false);
  expect(pools()).toBe(0);
  bleeding.stab(true);
  expect(pools()).toBe(1);
  // Nothing more comes out of them once the ghost has let go.
  const all = stains().length;
  for (let i = 0; i < 120; i++) bleeding.update(1, "dead", 1 / 60);
  expect(stains()).toHaveLength(all);
});
