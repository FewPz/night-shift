import { type SchemaType, schema, t } from "@colyseus/schema";
import type { Look } from "../look";
import type { Role } from "../role";

export const PlayerState = schema(
  {
    name: t.string(),
    role: t.string<Role>().default("survivor"),
    look: t.string<Look>().default("trousers"),
    connected: t.boolean().default(true),
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    vx: t.float32().default(0),
    vy: t.float32().default(0),
    vz: t.float32().default(0),
    grounded: t.boolean().default(false),
    /** Facing direction in radians. Cosmetic: movement never reads it. */
    yaw: t.float32().default(0),
    /** The id of the box that they kneel at. Nobody walks as long as they do that. */
    searching: t.string().default(""),
    /** How many marks of the search they have hit. */
    searchHits: t.uint8().default(0),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const MatchState = schema(
  {
    players: t.map(PlayerState),
    /** The ids of all boxes that were opened. */
    openBoxes: t.set("string"),
  },
  "MatchState",
);
export type MatchState = SchemaType<typeof MatchState>;

/** Sent once per fixed step. Clients send intent only, never positions. */
export const MoveInput = schema(
  {
    moveX: t.int8().default(0),
    moveZ: t.int8().default(0),
    run: t.boolean().default(false),
    yaw: t.float32().default(0),
  },
  "MoveInput",
);
export type MoveInput = SchemaType<typeof MoveInput>;

/** The fields `MovementWorld.step` reads and writes, mirrored by client prediction. */
export const PREDICTED_FIELDS = ["x", "y", "z", "vx", "vy", "vz", "grounded"] as const;
