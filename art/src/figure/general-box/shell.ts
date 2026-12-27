// The outside of the trunk: the sheets of its body and of its lid.
import type { Vec3 } from "../../../../apps/web/src/game/building/mesh";
import { only } from "../bones";
import type { Module } from "../module";
import { newPatch, type Patch } from "../patch";
import { Sheet } from "../sheet";
import { light } from "./light";
import { type Level, metresOf, type Near, onWall, panel, sideView, type View, walls } from "./panels";
import { REGIONS } from "./regions";
import { BODY, body, closed, DENT, LID, lid, raised, RIB, type SideName } from "./trunk";
import { LABEL_PRINT } from "./paper";
import { bodyPainter, lidPainter, topPainter } from "./wear";

const SIDES = ["front", "back", "right", "left"] as const satisfies readonly SideName[];
type LidSide = `lid${Capitalize<SideName>}`;
const lidName = (side: SideName) => `lid${side[0]!.toUpperCase()}${side.slice(1)}` as LidSide;

const BODY_WALLS = walls(BODY.x, BODY.z);
const LID_WALLS = walls(LID.x, LID.z);
const LONG = { front: true, back: true, right: false, left: false };
const VIEWS = {
  ...Object.fromEntries(SIDES.flatMap((side) => [
    [side, sideView(REGIONS[side], BODY_WALLS[side], LONG[side] ? 0.866 : 0.43, 0.314, 0)],
    [lidName(side), sideView(REGIONS[lidName(side)], LID_WALLS[side], LONG[side] ? 0.88 : 0.444, 0.41, 0.302)],
  ])),
  // Seen by somebody who stands in front of it and looks down.
  lidTop: { region: REGIONS.lidTop, size: [0.88, 0.444], corner: [0.44, 0, 0.222], right: [-1, 0, 0], down: [0, 0, -1] },
} as unknown as Record<SideName | LidSide | "lidTop", View>;

/** From the rim to the floor. A rib takes four rows, for its edges and its crest. */
const over = (height: number): Level[] => [RIB.half, RIB.crest, -RIB.crest, -RIB.half].map((away) => [height + away, 0]);
const BODY_ROWS: Level[] = [
  [0.306, 0], ...over(RIB.high), [0.184, 0], [DENT.y, 0], [0.117, 0], ...over(RIB.low), [0.03, 0], [BODY.corner, 0], [BODY.corner, -0.5], [BODY.corner, -1],
];
const LID_ROWS: Level[] = [
  [LID.top - LID.corner, 0.5], [LID.top - LID.corner, 0], [0.352, 0], [LID.rim + 0.0062, 0], [LID.rim + 0.0042, 0], [LID.rim, 0], [LID.rim - 0.0042, 0], [LID.bottom + 0.0003, 0],
];
const ends = (half: number, corner: number, ...inner: number[]) => [-half, -half + corner, ...inner, half - corner, half];
const ribbed = (end: number, ...inner: number[]) => [-end - RIB.half, -end, ...inner, end, end + RIB.half];
// To the right for somebody who looks at the side, so that the dent is among the positive numbers.
const BODY_COLUMNS: Record<SideName, number[]> = {
  front: ends(BODY.x, BODY.corner, ...ribbed(RIB.long, -RIB.hasp, RIB.half - RIB.hasp, RIB.hasp - RIB.half, RIB.hasp, 0.15, 0.205, -DENT.x, 0.3), 0.393),
  back: ends(BODY.x, BODY.corner, ...ribbed(RIB.long)), right: ends(BODY.z, BODY.corner, ...ribbed(RIB.short)), left: ends(BODY.z, BODY.corner, ...ribbed(RIB.short)),
};
const LID_ACROSS = ends(LID.x, LID.corner, -0.25, -0.08, 0.045, 0.093, 0.141, 0.28);
const LID_ALONG = ends(LID.z, LID.corner, -0.12, -0.02, 0.09);
const mirrored = (columns: readonly number[]) => columns.map((along) => -along).reverse();
const LID_COLUMNS: Record<SideName, number[]> = { front: LID_ACROSS, back: mirrored(LID_ACROSS), right: LID_ALONG, left: mirrored(LID_ALONG) };

/** The lines of the grid go up with the rim where it was bent. */
const bentUp = ({ at: [x, y, z], out }: Near): Near => ({ at: [x, raised(x, y, z), z], out });

function outside(): Patch[] {
  const sheets = SIDES.flatMap((side) => {
    const [wall, above] = [newPatch(side, "coat"), newPatch(lidName(side), "coat")];
    panel(wall, body, VIEWS[side], only("base"), BODY_COLUMNS[side], BODY_ROWS, (along, row) => onWall(BODY_WALLS[side], BODY.corner, along, row));
    panel(above, lid, VIEWS[lidName(side)], only("lid"), LID_COLUMNS[side], LID_ROWS, (along, row) => bentUp(onWall(LID_WALLS[side], LID.corner, along, row)));
    return [wall, above];
  });
  const top = newPatch("lidTop", "coat");
  panel(top, lid, VIEWS.lidTop, only("lid"), LID_ACROSS, LID_ALONG, (across, along) => {
    // The outermost lines run along the middle of the round edge.
    const [flatX, flatZ] = [LID.x - LID.corner, LID.z - LID.corner];
    const [a, b] = [Math.abs(across) > flatX + 1e-6 ? Math.sign(-across) : 0, Math.abs(along) > flatZ + 1e-6 ? Math.sign(-along) : 0];
    const slant = a !== 0 && b !== 0 ? 0.5 : Math.SQRT1_2;
    const out: Vec3 = a !== 0 || b !== 0 ? [a * slant, Math.SQRT1_2, b * slant] : [0, 1, 0];
    const [x, z] = [a !== 0 ? a * flatX : -across, b !== 0 ? b * flatZ : -along];
    return bentUp({ at: [x + out[0] * LID.corner, LID.top - LID.corner + out[1] * LID.corner, z + out[2] * LID.corner], out });
  });
  return [...sheets, top];
}

/** The number that every thing of the office gets, sprayed through a stencil: every figure is held together by a bridge. */
const NUMBER = "7110-013-0004/55";
const stencil = Array.from(NUMBER, (figure) => `<i style="font-style:normal;${/\d/.test(figure)
  ? "-webkit-mask-image:linear-gradient(90deg,#000 45%,transparent 45%,transparent 56%,#000 56%)" : ""}">${figure}</i>`).join("");

export default {
  files: [],
  prints: { label: LABEL_PRINT, number: { size: [0.17, 0.036], html: `<style>.item{background:none}</style><div style="height:100%;display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:1.9em;line-height:1;color:#fff;filter:url(#stamp)">${stencil}</div>` } },
  patches: outside,
  paint: Object.fromEntries(Object.entries(VIEWS).map(([name, view]) => [name, ({ prints }, patches) => {
    const isLid = name.startsWith("lid");
    const side = SIDES.find((one) => (isLid ? lidName(one) : one) === name);
    const painter = !side ? topPainter : isLid ? lidPainter(side, side === "front" ? prints["number"] : undefined) : bodyPainter(side, side === "front" ? prints["label"] : undefined);
    const sheet = new Sheet(view.region);
    sheet.patch(patches.find((patch) => patch.name === name)!, view.region, painter, light(isLid ? lid : body, closed), () => 0);
    sheet.emboss(view.region, metresOf(view));
    return sheet;
  }])),
} satisfies Module;
