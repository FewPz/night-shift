// The ghost "Night Shift": an operator of the server room who never came home from a night on duty.
import type { Plan } from "../module";
import { BONES } from "./bones";

export default { bones: BONES, modules: ["skin", "gown", "cables", "hair", "weapon", "screen"] } satisfies Plan;
