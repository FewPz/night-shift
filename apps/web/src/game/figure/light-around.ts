import { Color, Vector3 } from "three";
import probesUrl from "../../assets/light/probes.bin?url";
import { fetchPacked } from "../../lib/fetch-packed";
import { LIGHT_RANGE, LUX, PROBE_BYTES, PROBE_FLOOR, PROBE_SIDES, PROBES, SKY_RANGE, UPPER_STOREY } from "../building/light-map";
import type { BuildingUniforms } from "../building/uniforms";

/** Light from six sides, near the floor and at the height of the chest. */
export const SIDES = PROBE_SIDES.length * PROBES.heights.length;

let records: Promise<DataView> | undefined;

/** What the lamps of the building do for whoever walks around in it. */
export class LightAround {
  private constructor(
    private readonly records: DataView,
    private readonly uniforms: BuildingUniforms,
  ) {}

  static async load(uniforms: BuildingUniforms): Promise<LightAround> {
    records ??= fetchPacked(probesUrl).then((file) => new DataView(file));
    return new LightAround(await records, uniforms);
  }

  /**
   * Mixes the light at the four places around a point, as it is at this moment. Returns the room
   * that the point is in, or 0 when nothing is known about the place.
   */
  read(at: Vector3, out: readonly Color[]): number {
    const { x: x0, z: z0, step, columns, rows } = PROBES;
    const [x, z] = [(at.x - x0) / step, (at.z - z0) / step];
    const [column, row] = [Math.floor(x), Math.floor(z)];
    const [fx, fz] = [x - column, z - row];
    const storey = at.y > UPPER_STOREY - 0.05 ? 1 : 0;
    for (const color of out) color.setRGB(0, 0, 0);
    let total = 0;
    let room = 0;
    let best = 0;
    for (let k = 0; k < 4; k++) {
      const [i, j] = [column + (k & 1), row + (k >> 1)];
      if (i < 0 || j < 0 || i >= columns || j >= rows) continue;
      const first = ((storey * rows + j) * columns + i) * PROBE_BYTES;
      const own = this.records.getUint8(first + 2);
      if (own === 0 && this.records.getUint16(first, true) === 0) continue;
      // A place on another level, such as beside a stage, says little about this one.
      const floor = this.records.getUint16(first, true) / 100 + PROBE_FLOOR;
      const share = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fz : 1 - fz) / (1 + 12 * (floor - at.y) ** 2) + 1e-4;
      total += share;
      if (share > best) {
        best = share;
        room = own;
      }
      this.add(first, share, out);
    }
    if (total > 0) for (const color of out) color.multiplyScalar(1 / total);
    return room;
  }

  private add(first: number, share: number, out: readonly Color[]): void {
    const { zoneLight, skyLight } = this.uniforms;
    for (let side = 0; side < SIDES; side++) {
      const color = out[side]!;
      for (let k = 0; k < 4; k++) {
        const stored = this.records.getUint8(first + 6 + side * 4 + k) / 255;
        if (stored === 0) continue;
        const amount = stored * stored * (k === 3 ? SKY_RANGE : LIGHT_RANGE) * LUX * share;
        const light = k === 3 ? skyLight.value : zoneLight.value[this.records.getUint8(first + 3 + k)]!;
        color.r += light.x * amount;
        color.g += light.y * amount;
        color.b += light.z * amount;
      }
    }
  }
}
