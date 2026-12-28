import { BOARDS } from "./boards";
import { CLOTHS } from "./cloths";
import type { Item } from "./kit";
import { NOTICES } from "./notices";
import { PICTURES } from "./pictures";
import { PLAN } from "./plan";
import { PLATES } from "./plates";
import { POSTERS } from "./posters";
import { SCREENS } from "./screens";

/** Everything that is drawn on the sign pages. */
export const ITEMS: readonly Item[] = [...NOTICES, ...PLATES, ...POSTERS, ...SCREENS, ...PICTURES, ...CLOTHS, ...BOARDS, PLAN];
