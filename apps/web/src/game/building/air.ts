import { type Camera, type IUniform, type SpotLight, Vector3, Vector4 } from "three";
import type { AirData, AirLamp } from "./air-map";
import { LUX, MOON } from "./light-map";

// Light that shows in the haze. For every pixel the haze between the eye and what is seen there is added up
// without steps or noise: a lamp, a room and a beam of the moon are simple enough to have a formula.

/** How many lamps and beams are looked at, those that show most. */
const LAMPS = 9;
const BEAMS = 7;
/** How much of the light that comes by the haze sends to the eye, for every metre. */
const DENSITY = 0.0032;
/** Light of the moon in the haze. The eye sees it better than any lamp that is as weak. */
const MOONLIGHT = 27 * LUX * 0.0075;
/** A torch is so much brighter than the lamps of the building that less of it is shown. */
const TORCH = 0.18;
/** Square of the radius of what shines, in metres. By it a torch is told from a lamp as well. */
const SOFT = { lamp: 0.02, torch: 0.05 } as const;

export interface AirUniforms {
  /** Place seen from the eye and focus, direction and size, the box that the glow stays in, seen from the eye, and the colour. */
  airAt: IUniform<Vector4[]>;
  airFacing: IUniform<Vector4[]>;
  airLow: IUniform<Vector3[]>;
  airHigh: IUniform<Vector3[]>;
  airColor: IUniform<Vector3[]>;
  /** From directions to shares of a beam, and in the last numbers where the eye is in it. */
  beamRows: IUniform<Vector4[]>;
  beamColor: IUniform<Vector4[]>;
}

const list = <T>(length: number, make: () => T): IUniform<T[]> => ({ value: Array.from({ length }, make) });
export const airUniforms = (): AirUniforms => ({
  airAt: list(LAMPS, () => new Vector4()),
  airFacing: list(LAMPS, () => new Vector4(0, -1, 0, 1)),
  airLow: list(LAMPS, () => new Vector3()),
  airHigh: list(LAMPS, () => new Vector3()),
  airColor: list(LAMPS, () => new Vector3()),
  beamRows: list(BEAMS * 3, () => new Vector4()),
  beamColor: list(BEAMS, () => new Vector4()),
});

const PARS = /* glsl */ `
uniform vec4 airAt[${LAMPS}];
uniform vec4 airFacing[${LAMPS}];
uniform vec3 airLow[${LAMPS}];
uniform vec3 airHigh[${LAMPS}];
uniform vec3 airColor[${LAMPS}];
uniform vec4 beamRows[${BEAMS * 3}];
uniform vec4 beamColor[${BEAMS}];
`;

/**
 * How much of the light that shows in the haze goes through a place, for what floats there. Whatever is not as fine as dust
 * gets more of a torch, of which the haze shows only a part: `torches` is how many times as much.
 */
export const AFLOAT_GLSL = /* glsl */ `
${PARS}
vec3 lightAfloat(vec3 place, float torches) {
  vec3 at = place - cameraPosition;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 color = airColor[i];
    if (color.r + color.g + color.b <= 0.0 || any(lessThan(at, airLow[i])) || any(greaterThan(at, airHigh[i]))) continue;
    vec3 way = at - airAt[i].xyz;
    bool carried = airFacing[i].w > ${((SOFT.lamp + SOFT.torch) / 2).toFixed(3)};
    float ahead = dot(normalize(way), airFacing[i].xyz);
    // Close to a lamp there is no end to it, and eyes adapt to a torch.
    if (ahead > 0.0) sum += color * pow(ahead, airAt[i].w) / (dot(way, way) + (carried ? 2.5 : 0.35)) * (carried ? torches : 1.0);
  }
  for (int i = 0; i < ${BEAMS}; i++) {
    vec4 color = beamColor[i];
    if (color.g <= 0.0) continue;
    vec4 rowA = beamRows[i * 3];
    vec4 rowB = beamRows[i * 3 + 1];
    vec4 rowC = beamRows[i * 3 + 2];
    vec3 share = vec3(dot(rowA.xyz, at) + rowA.w, dot(rowB.xyz, at) + rowB.w, dot(rowC.xyz, at) + rowC.w);
    if (any(lessThan(share, vec3(0.0))) || any(greaterThan(share, vec3(1.0)))) continue;
    sum += color.rgb * (0.62 - 0.38 * cos(share.x * color.a * 6.2832)) * (1.0 - 0.75 * share.z);
  }
  return sum;
}
`;

/** How much light the haze adds on the way from the eye to a place. */
export const AIR_GLSL = /* glsl */ `
${PARS}
/** Haze shines most where the light comes towards the eye. */
float airGlare(float turned) { return 0.55 + 0.45 / pow(1.5 - 1.2 * turned, 1.5); }

vec3 airlight(vec3 place) {
  vec3 way = place - cameraPosition;
  float far = length(way);
  way /= far;
  way += step(abs(way), vec3(1e-5)) * 2e-5;
  vec3 inverse = 1.0 / way;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 color = airColor[i];
    if (color.r + color.g + color.b <= 0.0) continue;
    vec3 a = airLow[i] * inverse;
    vec3 b = airHigh[i] * inverse;
    vec3 first = min(a, b);
    vec3 last = max(a, b);
    float begin = max(max(first.x, first.y), max(first.z, 0.0));
    float end = min(min(last.x, last.y), min(last.z, far));
    if (end <= begin) continue;
    // Seen from the lamp, the line of sight sweeps over an angle. Light and distance both depend on it only.
    vec3 to = airAt[i].xyz;
    float nearest = dot(to, way);
    vec3 aside = way * nearest - to;
    float apart = sqrt(dot(aside, aside) + airFacing[i].w);
    float from = atan((begin - nearest) / apart);
    float until = atan((end - nearest) / apart);
    float ahead = dot(aside, airFacing[i].xyz) / apart;
    float along = dot(way, airFacing[i].xyz);
    float brightest = atan(along, ahead);
    float focus = airAt[i].w;
    float narrow = sqrt(focus) * 0.85;
    from = clamp(from - brightest, -1.5708, 1.5708);
    until = clamp(until - brightest, -1.5708, 1.5708);
    float swept = tanh(until * narrow) - tanh(from * narrow);
    float seen = brightest + clamp(0.0, from, until);
    float light = pow(min(1.0, sqrt(ahead * ahead + along * along)), focus) * sqrt(1.5708 / focus) * swept / apart;
    sum += color * light * airGlare(-sin(seen));
  }
  float moonGlare = airGlare(dot(way, vec3(${MOON.map((value) => value.toFixed(4)).join(", ")})));
  for (int i = 0; i < ${BEAMS}; i++) {
    vec4 color = beamColor[i];
    if (color.g <= 0.0) continue;
    vec4 rowA = beamRows[i * 3];
    vec4 rowB = beamRows[i * 3 + 1];
    vec4 rowC = beamRows[i * 3 + 2];
    vec3 at = vec3(rowA.w, rowB.w, rowC.w);
    vec3 stride = vec3(dot(rowA.xyz, way), dot(rowB.xyz, way), dot(rowC.xyz, way));
    stride += vec3(lessThan(abs(stride), vec3(1e-6))) * 2e-6;
    vec3 a = -at / stride;
    vec3 b = (1.0 - at) / stride;
    vec3 first = min(a, b);
    vec3 last = max(a, b);
    float begin = max(max(first.x, first.y), max(first.z, 0.0));
    float end = min(min(last.x, last.y), min(last.z, far));
    if (end <= begin) continue;
    // The frames between the panes throw shadows, which cut it into stripes.
    float middle = (at.x + stride.x * (begin + end) * 0.5) * color.a * 6.2832;
    float reach = stride.x * (end - begin) * 0.5 * color.a * 6.2832;
    float stripes = 0.62 - 0.38 * cos(middle) * (abs(reach) < 0.001 ? 1.0 : sin(reach) / reach);
    float deep = at.z + stride.z * (begin + end) * 0.5;
    sum += color.rgb * (end - begin) * stripes * (1.0 - 0.75 * deep) * moonGlare;
  }
  return sum;
}

/** The finished picture of a place, with the light that shows in the haze in front of it. */
vec3 throughHaze(vec3 picture, vec3 place) {
  #ifdef TONE_MAPPING
    vec3 seen = sRGBTransferEOTF(vec4(picture, 1.0)).rgb;
    vec3 shine = toneMapping(airlight(place));
    return sRGBTransferOETF(vec4(seen + (1.0 - seen) * shine, 1.0)).rgb;
  #else
    return picture + airlight(place);
  #endif
}
`;

/** How much a lamp shows for somebody at that place. */
function showing({ at, strength, low, high }: AirLamp, { x, y, z }: Vector3): number {
  const away = (value: number, k: 0 | 1 | 2) => Math.max(low[k] - value, 0, value - high[k]);
  // Its box counts and not only the lamp, because light in the same room is always seen.
  const box = away(x, 0) ** 2 + 6 * away(y, 1) ** 2 + away(z, 2) ** 2;
  return strength ** 0.6 / (6 + box * 1.6 + 0.4 * ((at[0] - x) ** 2 + (at[2] - z) ** 2));
}

/** Chooses for every picture which lights show in the haze. */
export class Air {
  /** Lamps that people carry around, or that come with them. */
  readonly carried = new Set<SpotLight>();
  /** How thick the haze is. */
  density = 1;
  private readonly eye = new Vector3();
  private readonly place = new Vector3();
  private readonly target = new Vector3();

  constructor(
    private readonly data: AirData,
    private readonly uniforms: AirUniforms,
    /** What lamps and moon look like at the moment. */
    private readonly zones: readonly Vector3[],
    private readonly sky: Vector3,
  ) {}

  /** Called before anything is drawn. */
  gather(camera: Camera): void {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    let free = 0;
    for (const lamp of this.carried) if (lamp.intensity > 0 && free < 3) this.carry(lamp, free++);

    // Those of server racks that do not stand in this match would only take the place of others.
    const ranked = this.data.lamps.filter(({ zone }) => this.zones[zone]!.lengthSq() > 0)
      .map((lamp) => ({ lamp, shows: showing(lamp, this.eye) })).sort((a, b) => b.shows - a.shows);
    // The last one fades out before another one takes its place, so that nothing ever jumps.
    const least = ranked[LAMPS - free]?.shows ?? 0;
    for (let i = free; i < LAMPS; i++) {
      const next = ranked[i - free];
      const color = this.uniforms.airColor.value[i]!;
      if (!next) {
        color.set(0, 0, 0);
        continue;
      }
      const { lamp: { at, facing, focus, strength, zone, low, high }, shows } = next;
      this.uniforms.airAt.value[i]!.set(at[0] - this.eye.x, at[1] - this.eye.y, at[2] - this.eye.z, focus);
      this.uniforms.airFacing.value[i]!.set(...facing, SOFT.lamp);
      this.uniforms.airLow.value[i]!.set(...low).sub(this.eye);
      this.uniforms.airHigh.value[i]!.set(...high).sub(this.eye);
      color.copy(this.zones[zone]!).multiplyScalar(strength * DENSITY * this.density * Math.min(1, Math.max(0, shows / least - 1) * 2.5));
    }
    this.shineIn();
  }

  private carry(lamp: SpotLight, i: number): void {
    this.place.setFromMatrixPosition(lamp.matrixWorld);
    this.target.setFromMatrixPosition(lamp.target.matrixWorld).sub(this.place).normalize();
    const { x, y, z } = this.place.sub(this.eye);
    // Half of its light is left at a little more than half of its angle.
    this.uniforms.airAt.value[i]!.set(x, y, z, Math.log(0.5) / Math.log(Math.cos(lamp.angle * 0.55)));
    this.uniforms.airFacing.value[i]!.set(this.target.x, this.target.y, this.target.z, SOFT.torch);
    this.uniforms.airLow.value[i]!.set(x - 30, y - 30, z - 30);
    this.uniforms.airHigh.value[i]!.set(x + 30, y + 30, z + 30);
    this.uniforms.airColor.value[i]!.set(lamp.color.r, lamp.color.g, lamp.color.b).multiplyScalar(lamp.intensity * TORCH * DENSITY * this.density);
  }

  private shineIn(): void {
    const { beamRows, beamColor } = this.uniforms;
    const far = ({ middle: [x, y, z] }: AirData["beams"][number]) => Math.hypot(x - this.eye.x, (y - this.eye.y) * 2, z - this.eye.z);
    const ranked = this.data.beams.map((beam) => ({ beam, away: far(beam) })).sort((a, b) => a.away - b.away);
    const most = ranked[BEAMS]?.away ?? Number.POSITIVE_INFINITY;
    for (let i = 0; i < BEAMS; i++) {
      const next = ranked[i];
      const strength = next ? MOONLIGHT * this.density * Math.min(1, Math.max(0, most / next.away - 1) * 6) : 0;
      beamColor.value[i]!.set(this.sky.x * strength, this.sky.y * strength, this.sky.z * strength, next?.beam.panes ?? 0);
      next?.beam.rows.forEach(([x, y, z, shift], k) => beamRows.value[i * 3 + k]!.set(x, y, z, x * this.eye.x + y * this.eye.y + z * this.eye.z + shift));
    }
  }
}
