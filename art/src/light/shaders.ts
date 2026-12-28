import { LUX, MOON, REFLECTION_SIZE, REFLECTION_STEPS, SKY_TINT } from "../../../apps/web/src/game/building/light-map";
import { MOON_LUX, MOON_SIZE, SKY_EDGE, SKY_FALL, SKY_TOP } from "./sky";
import { TEXEL_STEPS } from "./scene";

const vec3 = (values: readonly number[]) => `vec3f(${values.map((value) => value.toFixed(6)).join(", ")})`;

/** Everything that the passes share: what they read, how rays find their way, and chance. */
const COMMON = /* wgsl */ `
struct Params {
  start: u32, count: u32, rays: u32, seed: u32,
  item: u32, charts: u32, lamps: u32, zones: u32,
  firstRack: u32, racks: u32, spareA: u32, spareB: u32,
}
struct Half { low: vec3f, link: u32, high: vec3f, count: u32 }
struct Node { a: Half, b: Half }
struct Shape { at: vec3f, owner: u32, ab: vec3f, grey: f32, ac: vec3f, glow: f32 }
struct Info { spots: vec3u, color: u32 }
struct Place { at: vec3f, owner: u32, normal: vec3f, unused: f32 }
struct Chart { w: u32, h: u32, first: u32, room: u32, stepU: vec4f, stepV: vec4f }
struct Lamp { at: vec3f, candela: f32, facing: vec3f, focus: f32, u: vec3f, zone: f32, v: vec3f, weight: f32 }
struct Hit { t: f32, u: f32, v: f32, shape: u32, back: bool }

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> nodes: array<Node>;
@group(0) @binding(2) var<storage, read> shapes: array<Shape>;
@group(0) @binding(3) var<storage, read> infos: array<Info>;
@group(0) @binding(4) var<storage, read> places: array<Place>;
@group(0) @binding(5) var<storage, read> charts: array<Chart>;
@group(0) @binding(6) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(7) var<storage, read> owners: array<u32>;
@group(0) @binding(8) var<storage, read> light: array<vec4f>;
@group(0) @binding(9) var<storage, read> other: array<vec4f>;
@group(0) @binding(10) var<storage, read_write> outA: array<vec4f>;
@group(0) @binding(11) var<storage, read_write> outB: array<vec4f>;
@group(0) @binding(12) var<storage, read_write> marks: array<atomic<u32>>;

const FAR = 1e9;
const NONE = 0xffffffffu;
const TURN = 6.283185307;

var<private> state: u32;
fn begin(id: u32) { state = (id + 1u) * 747796405u + P.seed * 2891336453u; let warm = random(); }
fn random() -> f32 {
  state = state * 747796405u + 2891336453u;
  let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return f32((word >> 22u) ^ word) / 4294967296.0;
}

fn enter(low: vec3f, high: vec3f, source: vec3f, inv: vec3f, limit: f32) -> f32 {
  let p = (low - source) * inv;
  let q = (high - source) * inv;
  let a = min(p, q);
  let b = max(p, q);
  let near = max(max(a.x, a.y), max(a.z, 0.0));
  let far = min(min(b.x, b.y), min(b.z, limit));
  return select(FAR, near, near <= far);
}

/**
 * The owner that light is worked out for. A match only has some of the server racks. Each of them stops light on its
 * way to itself, and for everything else they are not there: the page draws the shadow of those that are.
 */
var<private> me: u32 = NONE;

fn trace(source: vec3f, way: vec3f, limit: f32, any: bool) -> Hit {
  let inv = 1.0 / select(way, vec3f(1e-9), abs(way) < vec3f(1e-9));
  var hit = Hit(limit, 0.0, 0.0, NONE, false);
  var stack: array<u32, 40>;
  var depth = 0u;
  var at = 0u;
  loop {
    let node = nodes[at];
    var ta = enter(node.a.low, node.a.high, source, inv, hit.t);
    var tb = enter(node.b.low, node.b.high, source, inv, hit.t);
    for (var half = 0u; half < 2u; half++) {
      let near = select(tb, ta, half == 0u);
      let count = select(node.b.count, node.a.count, half == 0u);
      if (near >= FAR || count == 0u) { continue; }
      let first = select(node.b.link, node.a.link, half == 0u);
      for (var i = first; i < first + count; i++) {
        let shape = shapes[i];
        if (shape.owner - P.firstRack < P.racks && shape.owner != me) { continue; }
        let p = cross(way, shape.ac);
        let det = dot(shape.ab, p);
        if (abs(det) < 1e-10) { continue; }
        let s = (source - shape.at) / det;
        let u = dot(s, p);
        let q = cross(s, shape.ab);
        let v = dot(way, q);
        let t = dot(shape.ac, q);
        if (u < 0.0 || v < 0.0 || u + v > 1.0 || t < 1e-4 || t >= hit.t) { continue; }
        hit = Hit(t, u, v, i, det < 0.0);
        if (any) { return hit; }
      }
      if (half == 0u) { ta = FAR; } else { tb = FAR; }
    }
    if (node.a.count > 0u) { ta = FAR; }
    if (node.b.count > 0u) { tb = FAR; }
    if (ta < FAR || tb < FAR) {
      if (ta <= tb) {
        if (tb < FAR) { stack[depth] = node.b.link; depth++; }
        at = node.a.link;
      } else {
        if (ta < FAR) { stack[depth] = node.a.link; depth++; }
        at = node.b.link;
      }
      continue;
    }
    if (depth == 0u) { break; }
    depth--;
    at = stack[depth];
  }
  return hit;
}

/** Two directions at right angles to a normal, and the normal itself. */
fn around(n: vec3f) -> mat3x3f {
  let side = select(-1.0, 1.0, n.z >= 0.0);
  let a = -1.0 / (side + n.z);
  let b = n.x * n.y * a;
  return mat3x3f(vec3f(1.0 + side * n.x * n.x * a, side * b, -side * n.x), vec3f(b, side + n.y * n.y * a, -n.y), n);
}

/** The light on what a ray has hit, for the three zones of its owner and the sky. */
fn lightAt(hit: Hit) -> vec4f {
  let info = infos[hit.shape];
  let owner = shapes[hit.shape].owner;
  let share = vec3f(1.0 - hit.u - hit.v, hit.u, hit.v);
  if (owner < P.charts) {
    let chart = charts[owner];
    let x = dot(share, vec3f(info.spots & vec3u(0xffffu))) / ${TEXEL_STEPS}.0;
    let y = dot(share, vec3f(info.spots >> vec3u(16u))) / ${TEXEL_STEPS}.0;
    return light[chart.first + min(chart.h - 1u, u32(y + 0.5)) * chart.w + min(chart.w - 1u, u32(x + 0.5))];
  }
  return light[info.spots.x] * share.x + light[info.spots.y] * share.y + light[info.spots.z] * share.z;
}

fn sky(up: f32) -> f32 { return ${SKY_TOP} + ${SKY_EDGE} * exp(-max(up, 0.0) * ${SKY_FALL}.0); }
const MOON = ${vec3(MOON)};
`;

/** Sends light out of a lamp and counts what every surface gets, also on detours. */
const PHOTONS = /* wgsl */ `
@compute @workgroup_size(64) fn photons(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  begin(P.start + id.x);
  let lamp = lamps[P.item];
  var source = lamp.at + lamp.u * (random() - 0.5) + lamp.v * (random() - 0.5);
  let c = pow(1.0 - random(), 1.0 / (lamp.focus + 1.0));
  let s = sqrt(1.0 - c * c);
  let turn = random() * TURN;
  var way = around(lamp.facing) * vec3f(cos(turn) * s, sin(turn) * s, c);
  for (var bounce = 0; bounce < 6; bounce++) {
    let hit = trace(source, way, 300.0, false);
    if (hit.shape == NONE || hit.back) { return; }
    let shape = shapes[hit.shape];
    atomicAdd(&marks[shape.owner * P.zones + u32(lamp.zone)], u32(lamp.weight));
    if (random() > shape.grey) { return; }
    let normal = normalize(cross(shape.ab, shape.ac));
    source = source + way * hit.t + normal * 0.002;
    let up = sqrt(random());
    let angle = random() * TURN;
    let flat = sqrt(1.0 - up * up);
    way = around(normal) * vec3f(cos(angle) * flat, sin(angle) * flat, up);
  }
}
`;

/** Marks texels inside walls and furniture with 0, because nobody ever sees them. */
const CHECK = /* wgsl */ `
@compute @workgroup_size(64) fn check(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  let place = places[at];
  let axes = around(place.normal);
  var behind = 0;
  let up = trace(place.at, place.normal, 2.4, false);
  if (up.shape != NONE && up.back) { behind += 2; }
  for (var k = 0; k < 8; k++) {
    let angle = (f32(k) + 0.5) * TURN / 8.0;
    let hit = trace(place.at, axes * vec3f(cos(angle) * 0.86, sin(angle) * 0.86, 0.5), 0.9, false);
    if (hit.shape != NONE && hit.back) { behind++; }
  }
  atomicStore(&marks[at], select(1u, 0u, behind >= 3));
}
`;

/** Light that comes straight from lamps and moon. The last number says if a shadow ends here. */
const DIRECT = /* wgsl */ `
fn seen(at: u32) -> bool { return atomicLoad(&marks[at]) != 0u; }

@compute @workgroup_size(64) fn direct(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  outA[at] = vec4f(0.0);
  outB[at] = vec4f(0.0);
  if (!seen(at)) { return; }
  begin(at);
  let place = places[at];
  me = place.owner;
  let zones = owners[place.owner];

  // Texels are averages over their area, unless part of it lies inside something.
  var stepU = vec3f(0.0);
  var stepV = vec3f(0.0);
  if (place.owner < P.charts) {
    let chart = charts[place.owner];
    let i = (at - chart.first) % chart.w;
    let j = (at - chart.first) / chart.w;
    if (i > 0u && j > 0u && i < chart.w - 1u && j < chart.h - 1u) {
      var free = true;
      for (var k = 0u; k < 3u; k++) { free = free && seen(at - chart.w - 1u + k) && seen(at - 1u + k) && seen(at + chart.w - 1u + k); }
      if (free) { stepU = chart.stepU.xyz; stepV = chart.stepV.xyz; }
    }
  }

  var amounts = vec4f(0.0);
  var way = vec3f(0.0);
  var mixed = 0.0;
  for (var l = 0u; l < P.lamps; l++) {
    let lamp = lamps[l];
    let zone = u32(lamp.zone);
    var slot = 3u;
    if ((zones & 255u) == zone) { slot = 0u; } else if (((zones >> 8u) & 255u) == zone) { slot = 1u; } else if (((zones >> 16u) & 255u) == zone) { slot = 2u; }
    if (slot == 3u) { continue; }
    let middle = lamp.at - place.at;
    let extent = (abs(dot(lamp.u, place.normal)) + abs(dot(lamp.v, place.normal))) * 0.5;
    if (dot(middle, place.normal) + extent <= 0.0 || dot(middle, lamp.facing) >= 0.0) { continue; }
    if (lamp.candela / dot(middle, middle) < 0.01) { continue; }
    let shift = vec4f(random(), random(), random(), random());
    var samples = 8u;
    var open = 0u;
    var lux = 0.0;
    var towards = vec3f(0.0);
    for (var k = 0u; k < samples; k++) {
      let p = fract(shift + f32(k) * vec4f(0.8566749, 0.7338919, 0.6287067, 0.5385972)) - 0.5;
      let source = place.at + stepU * p.z + stepV * p.w;
      let line = lamp.at + lamp.u * p.x + lamp.v * p.y - source;
      let distance = length(line);
      let ray = line / distance;
      let facing = dot(ray, place.normal);
      let down = -dot(ray, lamp.facing);
      if (facing > 0.0 && down > 0.0 && trace(source, ray, distance - 0.004, true).shape == NONE) {
        open++;
        let amount = lamp.candela * pow(down, lamp.focus) * facing / max(distance * distance, 0.01);
        lux += amount;
        towards += ray * amount;
      }
      if (k == 7u && samples == 8u && open > 0u && open < 8u) { samples = P.rays; mixed = 1.0; }
    }
    amounts[slot] += lux / f32(samples);
    way += towards / f32(samples);
  }

  let facing = dot(MOON, place.normal);
  if (facing > 0.0) {
    var samples = 6u;
    var open = 0u;
    for (var k = 0u; k < samples; k++) {
      let source = place.at + stepU * (random() - 0.5) + stepV * (random() - 0.5);
      let ray = normalize(MOON + (vec3f(random(), random(), random()) - 0.5) * ${(2 * MOON_SIZE).toFixed(4)});
      if (trace(source, ray, 300.0, true).shape == NONE) { open++; }
      if (k == 5u && samples == 6u && open > 0u && open < 6u) { samples = P.rays; mixed = 1.0; }
    }
    let lux = ${MOON_LUX.toFixed(3)} * facing * f32(open) / f32(samples);
    amounts.w += lux;
    way += MOON * lux;
  }
  outA[at] = amounts;
  outB[at] = vec4f(way, mixed);
}
`;

/** Light that other surfaces reflect to a place, where it comes from, and the space around it. */
const GATHER = /* wgsl */ `
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  outA[at] = vec4f(0.0);
  outB[at] = vec4f(0.0, 0.0, 0.0, -1.0);
  if (atomicLoad(&marks[at]) == 0u) { return; }
  begin(at);
  let place = places[at];
  me = place.owner;
  let zones = owners[place.owner];
  let mine = vec3u(zones & 255u, (zones >> 8u) & 255u, (zones >> 16u) & 255u);
  let axes = around(place.normal);
  let shift = vec2f(random(), random());
  var amounts = vec4f(0.0);
  var way = vec3f(0.0);
  var near = 0.0;
  var behind = 0u;
  for (var k = 0u; k < P.rays; k++) {
    let p = fract(shift + f32(k) * vec2f(0.7548777, 0.5698403));
    let r = sqrt(p.y);
    let ray = axes * vec3f(cos(p.x * TURN) * r, sin(p.x * TURN) * r, sqrt(1.0 - p.y));
    let hit = trace(place.at, ray, 300.0, false);
    if (hit.shape == NONE) {
      if (ray.y > 0.0) {
        let lux = sky(ray.y) * 3.14159265;
        amounts.w += lux;
        way += ray * lux;
      }
      continue;
    }
    if (hit.back) { behind++; continue; }
    near += 1.0 / (hit.t + 0.02);
    let shape = shapes[hit.shape];
    let seen = lightAt(hit) * shape.grey;
    let theirs = owners[shape.owner];
    var lux = seen.w;
    amounts.w += seen.w;
    for (var slot = 0u; slot < 3u; slot++) {
      let zone = (theirs >> (slot * 8u)) & 255u;
      for (var to = 0u; to < 3u; to++) {
        if (mine[to] == zone) { amounts[to] += seen[slot]; lux += seen[slot]; break; }
      }
    }
    way += ray * lux;
  }
  let n = f32(P.rays);
  outA[at] = amounts / n;
  // Corners of things that are inside something else find that out here.
  let inside = f32(behind) > n * 0.3 && place.owner >= P.charts;
  outB[at] = vec4f(way / n, select(n / max(near, n / 12.0), -1.0, inside));
}
`;

/** Direct and reflected light together. */
const COMBINE = /* wgsl */ `
@compute @workgroup_size(64) fn combine(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  outA[at] = light[at] + other[at];
}
`;

/** Takes out the noise, more so the further away the surfaces around a texel are. */
const SMOOTH = /* wgsl */ `
@compute @workgroup_size(64) fn smoothen(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  let place = places[at];
  outA[at] = light[at];
  outB[at] = other[at];
  if (place.owner >= P.charts || atomicLoad(&marks[at]) == 0u) { return; }
  let chart = charts[place.owner];
  let x = i32((at - chart.first) % chart.w);
  let y = i32((at - chart.first) / chart.w);
  let grid = vec2f(length(chart.stepU.xyz), length(chart.stepV.xyz));
  let spacing = max(grid.x, grid.y);
  // Direct light is only smoothed where a shadow ends, and never by more than a texel.
  let reflected = P.item == 1u;
  let space = other[at].w;
  if (!reflected && space == 0.0) { return; }
  let sigma = select(0.7 * spacing, clamp(0.2 * space, 0.4 * spacing, 1.6 * spacing), reflected);
  let reach = i32(ceil(sigma * 2.4 / spacing));
  var amounts = vec4f(0.0);
  var way = vec3f(0.0);
  var weights = 0.0;
  for (var j = max(0, y - reach); j <= min(i32(chart.h) - 1, y + reach); j++) {
    for (var i = max(0, x - reach); i <= min(i32(chart.w) - 1, x + reach); i++) {
      let source = chart.first + u32(j) * chart.w + u32(i);
      if (atomicLoad(&marks[source]) == 0u) { continue; }
      let step = vec2f(f32(i - x), f32(j - y)) * grid;
      var weight = exp(-0.5 * dot(step, step) / (sigma * sigma));
      if (reflected) { weight *= min(space, other[source].w) / max(space, other[source].w); }
      amounts += light[source] * weight;
      way += other[source].xyz * weight;
      weights += weight;
    }
  }
  outA[at] = amounts / weights;
  outB[at] = vec4f(way / weights, space);
}
`;

/** Texels inside something take over the light beside them, which the filter reads too. */
const FILL = /* wgsl */ `
@compute @workgroup_size(64) fn fill(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  let owner = places[at].owner;
  if (owner >= P.charts || atomicLoad(&marks[at]) != 0u) { return; }
  let chart = charts[owner];
  let x = i32((at - chart.first) % chart.w);
  let y = i32((at - chart.first) / chart.w);
  var amounts = vec4f(0.0);
  var way = vec4f(0.0);
  var count = 0.0;
  for (var j = max(0, y - 1); j <= min(i32(chart.h) - 1, y + 1); j++) {
    for (var i = max(0, x - 1); i <= min(i32(chart.w) - 1, x + 1); i++) {
      let source = chart.first + u32(j) * chart.w + u32(i);
      let mark = atomicLoad(&marks[source]);
      // Those of this same round are not finished yet.
      if (mark == 0u || mark > P.item) { continue; }
      amounts += outA[source];
      way += outB[source];
      count += 1.0;
    }
  }
  if (count == 0.0) { return; }
  outA[at] = amounts / count;
  outB[at] = way / count;
  atomicStore(&marks[at], P.item + 1u);
}
`;

/** Follows single rays: the distance and owner of what they hit, and whether it was from behind. */
const FOLLOW = /* wgsl */ `
@compute @workgroup_size(64) fn follow(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let ray = P.start + id.x;
  let source = light[ray * 2u];
  let way = light[ray * 2u + 1u];
  let hit = trace(source.xyz, way.xyz, source.w, false);
  if (hit.shape == NONE) { outA[ray] = vec4f(-1.0, -1.0, 0.0, 0.0); return; }
  let shape = shapes[hit.shape];
  outA[ray] = vec4f(hit.t, f32(shape.owner), select(0.0, 1.0, hit.back), normalize(cross(shape.ab, shape.ac)).y);
}
`;

/**
 * What can be seen from the middle of a room, in all directions on one square. `other` has the
 * eyes with their rooms first, and then the colour of every zone.
 */
const MIRROR = /* wgsl */ `
fn zoneColor(zone: u32) -> vec3f { return other[P.zones + zone].rgb; }

fn radiance(hit: Hit, way: vec3f) -> vec3f {
  let dome = ${vec3(SKY_TINT)};
  if (hit.shape == NONE) { return dome * sky(way.y) * select(0.15, 1.0, way.y > 0.0); }
  if (hit.back) { return vec3f(0.0); }
  let shape = shapes[hit.shape];
  let bits = infos[hit.shape].color;
  let root = unpack4x8unorm(bits).rgb;
  let color = root * root;
  let zones = owners[shape.owner];
  if (shape.glow > 0.0) {
    let lamp = select(zoneColor(zones >> 24u), vec3f(1.0), (bits >> 24u) > 0u);
    return color * lamp * shape.glow / ${LUX};
  }
  let seen = lightAt(hit);
  let lux = zoneColor(zones & 255u) * seen.x + zoneColor((zones >> 8u) & 255u) * seen.y + zoneColor((zones >> 16u) & 255u) * seen.z + dome * seen.w;
  return color * lux / 3.14159265;
}

@compute @workgroup_size(64) fn mirror(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; }
  let at = P.start + id.x;
  begin(at);
  let size = ${REFLECTION_SIZE}u >> P.item;
  let eye = other[at / (size * size)];
  let spot = vec2f(f32(at % size), f32((at / size) % size));
  let rough = f32(P.item) / ${REFLECTION_STEPS - 1}.0;
  let wide = rough * rough;
  var sum = vec3f(0.0);
  var weights = 0.0;
  for (var k = 0u; k < P.rays; k++) {
    let inside = select(vec2f(0.5), vec2f(random(), random()), P.item == 0u);
    let p = (spot + inside) / f32(size) * 2.0 - 1.0;
    var way = vec3f(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
    if (way.y < 0.0) {
      let folded = (1.0 - abs(way.zx)) * select(vec2f(-1.0), vec2f(1.0), way.xz >= vec2f(0.0));
      way = vec3f(folded.x, way.y, folded.y);
    }
    way = normalize(way);
    var weight = 1.0;
    if (P.item > 0u) {
      let u = random();
      let up = sqrt((1.0 - u) / (1.0 + (wide * wide - 1.0) * u));
      let turn = random() * TURN;
      let flat = sqrt(max(0.0, 1.0 - up * up));
      let half = around(way) * vec3f(cos(turn) * flat, sin(turn) * flat, up);
      let bent = reflect(-way, half);
      weight = dot(bent, way);
      if (weight <= 0.0) { continue; }
      way = bent;
    }
    // Very bright lamps would leave single white dots.
    sum += min(radiance(trace(eye.xyz, way, 300.0, false), way), vec3f(90.0)) * weight;
    weights += weight;
  }
  outA[at] = vec4f(sum / max(weights, 0.001) / zoneColor(u32(eye.w)), 1.0);
}
`;

export const PASSES = {
  photons: PHOTONS, check: CHECK, direct: DIRECT, gather: GATHER, combine: COMBINE, smoothen: SMOOTH, fill: FILL, follow: FOLLOW, mirror: MIRROR,
} as const;
export type PassName = keyof typeof PASSES;
export const codeOf = (pass: PassName): string => COMMON + PASSES[pass];
