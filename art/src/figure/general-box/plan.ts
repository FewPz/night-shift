// The box for ordinary things: a long steel trunk in which the office kept what was left behind in the building.
import type { Plan } from "../module";
import { skeleton } from "../bones";
import { HASP, HINGE, PADLOCK } from "./size";
import { KEYBOARD, MOUSE } from "./things";

export default {
  bones: skeleton([
    ["base", "", [0, 0, 0]],
    // Turned around x, by a positive angle: the lid opens around its hinges, and the hasp swings up and out.
    ["lid", "base", [0, HINGE.y, HINGE.z]],
    ["hasp", "lid", [0, HASP.y, HASP.z]],
    // Swings around the loop on the body, until somebody takes it out of there.
    ["padlock", "base", [0, PADLOCK.y, PADLOCK.z]],
    // At their middles, so that they turn around themselves when somebody takes them out.
    ["keyboard", "base", KEYBOARD.at],
    ["mouse", "base", MOUSE.at],
  ]),
  modules: ["shell", "inside", "metal", "labels", "jacket", "finds", "oddments", "desk"],
} satisfies Plan;
