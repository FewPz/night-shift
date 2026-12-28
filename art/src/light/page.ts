import { RACKS_PER_MATCH } from "@night-shift/shared";
import { IT_BUILDING } from "@night-shift/shared/map";
import { markOf } from "../../../apps/web/src/game/building/prepare";
import { zoneColors, zonesOf } from "../../../apps/web/src/game/building/spaces";
import { PROBE_SIDES, PROBES, REFLECTION_SIZE, REFLECTION_STEPS } from "../../../apps/web/src/game/building/light-map";
import { type Bound, Gpu, type Task } from "./gpu";
import { pack, type Packed } from "./pack";
import { makeWorld, type Triangles } from "./scene";
import type { PassName } from "./shaders";
import { findCells, type Follow, placeProbes } from "./spots";

// Runs in a browser without a window, because that is where the graphics card can be used.

const started = performance.now();
const say = (text: string) => console.log(`${((performance.now() - started) / 1000).toFixed(1)} s ${text}`);
const quick = new URLSearchParams(location.search).has("quick");

async function main(): Promise<void> {
  const world = makeWorld();
  const { building, charts, places, firstPoint, pointOf } = world;
  const { data } = IT_BUILDING;
  const { lamps, things } = building;
  const chartCount = building.charts.length;
  const zones = zonesOf(data).count;
  const thingEnd = chartCount + things;
  const pointEnd = places.count;
  say(`${chartCount} surfaces with ${firstPoint} texels, ${pointEnd - firstPoint} points on ${things} things, ${lamps.length} lamps, ${world.solid.infos.length / 4} triangles`);

  const racks = building.meshes.filter(({ rack }) => rack !== undefined).map(({ owner }) => chartCount + owner[0]!);
  const gpu = await Gpu.open({ charts: chartCount, lamps: lamps.length, zones, firstRack: Math.min(...racks), racks: racks.length });
  const photons = quick ? 1 << 15 : 1 << 17;
  const lampData = new Float32Array(lamps.length * 16);
  lamps.forEach(({ at, facing, u, v, candela, focus, zone }, i) => {
    // Every photon carries this much, in thousandths of a lumen.
    const weight = ((candela * 2 * Math.PI) / (focus + 1) / photons) * 1000;
    lampData.set([...at, candela, ...facing, focus, ...u, zone, ...v, Math.max(1, weight)], i * 16);
  });
  const put = ({ bvh, shapes, infos }: Triangles) => ({ nodes: gpu.buffer(bvh.nodes), shapes: gpu.buffer(shapes), infos: gpu.buffer(infos) });
  const [none, spareA, spareB] = [gpu.buffer(64), gpu.buffer(64), gpu.buffer(64)];
  let scene: Bound = {
    ...put(world.solid), places: none, charts: gpu.buffer(charts), lamps: gpu.buffer(lampData), owners: none,
    light: none, other: none, outA: spareA, outB: spareB, marks: gpu.buffer(64),
  };
  const run = async (pass: PassName, bound: Partial<Bound>, task: Task) => {
    const from = performance.now();
    await gpu.run(pass, { ...scene, ...bound }, task);
    return ((performance.now() - from) / 1000).toFixed(1);
  };
  const follow: Follow = async (rays) => {
    const [light, outA] = [gpu.buffer(rays), gpu.buffer(rays.length * 2)];
    await run("follow", { light, outA }, { count: rays.length / 8, portion: 1 << 17 });
    const found = new Float32Array(await gpu.read(outA));
    light.destroy();
    outA.destroy();
    return found;
  };

  // The people in the building and everything that shines need places of their own.
  const cells = await findCells(data, follow);
  const probes = await placeProbes(data, follow, places, thingEnd);
  const count = places.count;
  const ownerCount = thingEnd + probes.length;
  const amounts = () => gpu.buffer(count * 16);
  const [owners, marks] = [gpu.buffer(ownerCount * 4), gpu.buffer(count * 4)];
  scene = { ...scene, places: gpu.buffer(places.values), owners, marks };
  say(`ready, with ${cells.length} views and ${probes.length} probes`);

  // First of all: which lamps matter where? Things that are flat count here too.
  const all = put(world.all);
  const counters = gpu.buffer(ownerCount * zones * 4);
  for (let lamp = 0; lamp < lamps.length; lamp++) await run("photons", { ...all, marks: counters }, { count: photons, portion: 1 << 17, item: lamp, seed: lamp, racks: 0 });
  const flux = new Uint32Array(await gpu.read(counters));
  // A rack stands at each of its places in some matches only, so other lamps come before its light.
  const often = Array.from({ length: zones }, (_, zone) => (zone >= zonesOf(data).racks && zone < zonesOf(data).racks + racks.length ? RACKS_PER_MATCH / racks.length : 1));
  const chosen = new Uint32Array(ownerCount);
  let [kept, lost] = [0, 0];
  const rooms = new Uint8Array(ownerCount);
  building.charts.forEach(({ room }, i) => (rooms[i] = room));
  for (const { charted, room, owner } of building.meshes) if (!charted) for (const id of owner) rooms[chartCount + id] = room;
  probes.forEach(({ room }, i) => (rooms[thingEnd + i] = room));
  // Nothing hits a probe, so it goes by the floors of its room, and the nearer ones count more.
  probes.forEach(({ first }, i) => {
    const at = places.values.subarray(first * 8, first * 8 + 3);
    building.charts.forEach(({ origin, u, v, normal, size, room }, chart) => {
      if (normal[1] < 0.9 || room !== rooms[thingEnd + i] || Math.abs(origin[1] - at[1]!) > 2.5) return;
      const middle = [0, 2].map((k) => origin[k]! + (u[k]! * size[0] + v[k]! * size[1]) / 2);
      const near = 1 / (1 + Math.hypot(at[0]! - middle[0]!, at[2]! - middle[1]!) ** 2) / (size[0] * size[1]);
      for (let zone = 0; zone < zones; zone++) flux[(thingEnd + i) * zones + zone]! += flux[chart * zones + zone]! * near;
    });
  });
  for (let owner = 0; owner < ownerCount; owner++) {
    const ranked = Array.from(flux.subarray(owner * zones, (owner + 1) * zones), (value, zone) => [value * often[zone]!, zone] as const).sort((a, b) => b[0] - a[0]);
    if (owner < thingEnd) kept += ranked.slice(0, 3).reduce((sum, [value]) => sum + value, 0);
    if (owner < thingEnd) lost += ranked.slice(3).reduce((sum, [value]) => sum + value, 0);
    const best = ranked.slice(0, 3).map(([value, zone]) => (value > 0 ? zone : rooms[owner]!));
    chosen[owner] = (best[0]! | (best[1]! << 8) | (best[2]! << 16) | (rooms[owner]! << 24)) >>> 0;
  }
  // Both heights of a place for people share one record, and so they share its zones.
  const sorted = new Map<number, number>();
  probes.forEach(({ record }, i) => {
    const before = sorted.get(record);
    if (before === undefined) sorted.set(record, chosen[thingEnd + i]!);
    else chosen[thingEnd + i] = before;
  });
  gpu.device.queue.writeBuffer(owners, 0, chosen);
  say(`lamps sorted out, ${((100 * lost) / (kept + lost)).toFixed(1)} % of the light comes from further zones`);

  gpu.device.queue.writeBuffer(marks, 0, new Uint32Array(count).fill(1));
  say(`check ${await run("check", {}, { count: firstPoint, portion: 1 << 17 })} s`);
  const [direct, directWay] = [amounts(), amounts()];
  say(`direct ${await run("direct", { outA: direct, outB: directWay }, { count, portion: 1 << 14, rays: quick ? 24 : 96 })} s`);

  // Light goes from surface to surface a few times, with few rays, and is then gathered with many.
  const [bounced, way, spare, spareWay] = [amounts(), amounts(), amounts(), amounts()];
  let total = amounts();
  await run("combine", { light: direct, other: bounced, outA: total }, { count, portion: count });
  for (let bounce = 1; bounce <= 3; bounce++) {
    const seconds = await run("gather", { light: total, outA: bounced, outB: way }, { count, portion: 1 << 15, rays: quick ? 16 : 40, seed: 10 + bounce });
    const next = amounts();
    await run("combine", { light: direct, other: bounced, outA: next }, { count, portion: count });
    total.destroy();
    total = next;
    say(`bounce ${bounce} ${seconds} s`);
  }
  say(`gather ${await run("gather", { light: total, outA: bounced, outB: way }, { count, portion: 1 << 14, rays: quick ? 64 : 512, seed: 30 })} s`);
  await run("smoothen", { light: bounced, other: way, outA: spare, outB: spareWay }, { count, portion: 1 << 17, item: 1 });
  await run("smoothen", { light: direct, other: directWay, outA: bounced, outB: way }, { count, portion: 1 << 17, item: 0 });
  await run("combine", { light: spare, other: bounced, outA: total }, { count, portion: count });
  const totalWay = amounts();
  await run("combine", { light: spareWay, other: way, outA: totalWay }, { count, portion: count });
  for (let ring = 1; ring <= 6; ring++) await run("fill", { outA: total, outB: totalWay }, { count: firstPoint, portion: 1 << 18, item: ring });
  say("smoothed and filled");

  const light = new Float32Array(await gpu.read(total));
  const directions = new Float32Array(await gpu.read(totalWay));
  const space = new Float32Array(await gpu.read(spareWay));
  // Corners of things that lie inside something else take over the light of those beside them.
  const inside = new Uint8Array(count);
  for (let i = firstPoint; i < pointEnd; i++) if (space[i * 4 + 3]! < 0) inside[i] = 1;
  fillPoints(light, inside);

  const mark = Float32Array.from(markOf(building));
  const lists: Record<string, Packed> = {
    mark, light: light.subarray(0, pointEnd * 4), way: directions.subarray(0, firstPoint * 4), zones: chosen.subarray(0, thingEnd),
    space: Float32Array.from({ length: pointEnd }, (_, i) => space[i * 4 + 3]!),
    pointOf: Uint32Array.from(pointOf), probes: probeRecords(), cells: new TextEncoder().encode(JSON.stringify(cells)),
  };

  // Pictures of the finished rooms, for everything that shines.
  const colors = new Float32Array((zones + cells.length) * 4);
  const lampColors = zoneColors(data);
  cells.forEach(({ room, eye }, i) => colors.set([...eye, room], i * 4));
  lampColors.forEach((color, zone) => colors.set(color, (cells.length + zone) * 4));
  gpu.device.queue.writeBuffer(total, 0, light);
  for (let step = 0; step < REFLECTION_STEPS; step++) {
    const texels = cells.length * (REFLECTION_SIZE >> step) ** 2;
    const picture = gpu.buffer(texels * 16);
    await run("mirror", { ...all, light: total, other: gpu.buffer(colors), outA: picture }, {
      count: texels, portion: 1 << 14, rays: quick ? 24 : step === 0 ? 48 : 256, item: step, zones: cells.length, seed: 50 + step,
    });
    lists[`mirror${step}`] = new Float32Array(await gpu.read(picture, texels * 16));
  }
  say("reflections");
  const body = pack(lists);
  await fetch("/result", { method: "POST", body });
  say("done");

  /** A record for every place on the grid, of which those without a floor stay empty. */
  function probeRecords(): Float32Array<ArrayBuffer> {
    const { columns, rows, storeys } = PROBES;
    // Floor, room, three zones, and then the four amounts for all sides at both heights.
    const width = 5 + PROBES.heights.length * PROBE_SIDES.length * 4;
    const records = new Float32Array(columns * rows * storeys * width).fill(-1);
    probes.forEach(({ record, level, room, floor, first }, i) => {
      const at = record * width;
      const zone = chosen[thingEnd + i]!;
      const before = records[at + 1]! >= 0;
      records.set([floor, room, zone & 255, (zone >> 8) & 255, (zone >> 16) & 255], at);
      const sides = light.subarray(first * 4, (first + 6) * 4);
      records.set(sides, at + 5 + level * 24);
      // Under a table there is only light for the upper height, and the other way round.
      if (!before) records.set(sides, at + 5 + (1 - level) * 24);
    });
    return records;
  }

  function fillPoints(values: Float32Array, unknown: Uint8Array): void {
    for (let ring = 0; ring < 4; ring++) {
      const sums = new Map<number, number[]>();
      let vertex = 0;
      for (const { charted, owner, index } of building.meshes) {
        for (let i = 0; !charted && i < index.length; i += 3) {
          const ids = [0, 1, 2].map((k) => pointOf[vertex + index[i + k]!]!);
          if (!ids.some((id) => unknown[id])) continue;
          for (const id of ids) {
            if (!unknown[id]) continue;
            const sum = sums.get(id) ?? [0, 0, 0, 0, 0];
            for (const from of ids) {
              if (unknown[from]) continue;
              for (let k = 0; k < 4; k++) sum[k]! += values[from * 4 + k]!;
              sum[4]!++;
            }
            sums.set(id, sum);
          }
        }
        vertex += owner.length;
      }
      for (const [id, sum] of sums) {
        if (sum[4] === 0) continue;
        for (let k = 0; k < 4; k++) values[id * 4 + k] = sum[k]! / sum[4]!;
        unknown[id] = 0;
      }
    }
  }
}

main().catch((error: unknown) => fetch("/failed", { method: "POST", body: String(error instanceof Error ? error.stack : error) }));
