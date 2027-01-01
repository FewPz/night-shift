import { type SchemaType, schema, t } from "@colyseus/schema";
import type { Life } from "../fight";
import type { Doing, Item } from "../items";
import type { Look } from "../look";
import type { Chosen } from "../perks";
import type { Part, RackNeed } from "../repair";
import type { Role } from "../role";

/** Before a match everybody stands in the line-up of the map, chooses a role and says when they are ready. During the `intro` nobody moves either, see `INTRO_MS`. */
export type Phase = "waiting" | "intro" | "playing";
/** A lift `leaves` with whoever stands in front of it, `comes` to where it was called, or is `dead` because the ghost cut the power. */
export type LiftDoes = "waits" | "leaves" | "comes" | "dead";

export const PlayerState = schema(
  {
    name: t.string(),
    role: t.string<Role>().default("survivor"),
    look: t.string<Look>().default("trousers"),
    /** What they are good at as a survivor. It stays the same during a match. */
    perk: t.string<Chosen>().default(""),
    connected: t.boolean().default(true),
    /** For the next match. */
    ready: t.boolean().default(false),
    /** See `signalOf`. Only for the others to know. */
    signal: t.uint8().default(3),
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
    health: t.uint16().default(100),
    life: t.string<Life>().default("up"),
    /** What movement needs to know, see `MoveState`. */
    crouched: t.boolean().default(false),
    stamina: t.float32().default(1),
    slow: t.float32().default(0),
    stun: t.float32().default(0),
    haste: t.float32().default(0),
    seek: t.float32().default(0),
    sees: t.boolean().default(false),
    lingers: t.float32().default(0),
    chased: t.boolean().default(false),
    /** Counts the attacks, and starts again after 255. A new number is a new blow. */
    blows: t.uint8().default(0),
    /** As the ghost, they wipe their blade, see `ATTACK`. */
    wipes: t.boolean().default(false),
    /** What items have done to the ghost: its screen is blurred, it cannot use its tricks, and everybody sees where it is. */
    blurred: t.boolean().default(false),
    blocked: t.boolean().default(false),
    exposed: t.boolean().default(false),
    /** As the ghost, the session id of whom they kill, see `KILL`. */
    victim: t.string().default(""),
    /** The parts that they carry. */
    usb: t.boolean().default(false),
    lan: t.boolean().default(false),
    /** What they carry apart from that, or nothing. */
    item: t.string<Item | "">().default(""),
    /** How often they can still use it. */
    left: t.uint8().default(0),
    /** Seconds until they can strike with a weapon again. It stays with them, whatever they carry. */
    rest: t.uint8().default(0),
    /** The session id of whom they carry the card, see `CardState`. It is in their hand, and what they carry otherwise on their back. */
    card: t.string().default(""),
    /** Nobody walks as long as they do that. */
    doing: t.string<Doing>().default(""),
    /** The id of the closet that they are in, get into or out of, or open as the ghost. Once they are `hidden`, nobody sees them any more. */
    closet: t.string().default(""),
    hidden: t.boolean().default(false),
    /** The id of the rack that they work on, and which of the places at it they have, or in the lift that they get into. Nobody walks as long as they do that. */
    repairing: t.string().default(""),
    place: t.uint8().default(0),
  },
  "PlayerState",
);
export type PlayerState = SchemaType<typeof PlayerState>;

export const RackState = schema(
  {
    needs: t.string<RackNeed>().default("usb"),
    /** How far it is repaired, in percent. */
    done: t.uint8().default(0),
    /** The ghost has undone some of that, and nobody has gone on since. */
    spoiled: t.boolean().default(false),
  },
  "RackState",
);
export type RackState = SchemaType<typeof RackState>;

/** Something that nobody carries. It lies in an open box, or where somebody left it. */
export const ThingState = schema(
  {
    kind: t.string<Part | Item>().default("usb"),
    /** How often an item can still be used. */
    left: t.uint8().default(1),
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
  },
  "ThingState",
);
export type ThingState = SchemaType<typeof ThingState>;

/** What is left of somebody who has died, and can still be brought back. It lies where nobody carries it, see `PlayerState.card`. */
export const CardState = schema(
  {
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    /** Seconds until it goes out. */
    left: t.uint8().default(0),
  },
  "CardState",
);
export type CardState = SchemaType<typeof CardState>;

/** See `Fire`. */
export const FireState = schema(
  {
    x: t.float32().default(0),
    y: t.float32().default(0),
    z: t.float32().default(0),
    alongX: t.float32().default(1),
    alongZ: t.float32().default(0),
    half: t.float32().default(0),
  },
  "FireState",
);
export type FireState = SchemaType<typeof FireState>;

export const LiftState = schema(
  {
    /** At which of its two stops it is. It can only go to the other one. */
    at: t.uint8().default(0),
    does: t.string<LiftDoes>().default("waits"),
  },
  "LiftState",
);
export type LiftState = SchemaType<typeof LiftState>;

export const MatchState = schema(
  {
    players: t.map(PlayerState),
    /** How far every box is open that somebody has worked on, in percent. At 100 its lid is up. */
    boxes: t.map("uint8"),
    /** Those that stand there in this match, by the id of their place on the map. */
    racks: t.map(RackState),
    /** Those in a box have its id. What is in a box that is still shut, nobody gets to know. */
    things: t.map(ThingState),
    /** By the session ids of whom they belong to. */
    cards: t.map(CardState),
    /** The cables and the fires at the gates, by the ids of those. */
    traps: t.map(FireState),
    fires: t.map(FireState),
    phase: t.string<Phase>().default("waiting"),
    /** "เล่นเลย" sends strangers here, see `PUBLIC_ROOM`. */
    isPublic: t.boolean().default(false),
    /** Seconds until a match begins, or 0 as long as somebody is not ready. In a public room, until whoever is not ready has to go. */
    startsIn: t.uint8().default(0),
    /** Until the match is over, whatever has happened by then. */
    secondsLeft: t.uint16().default(0),
    /** The id of the room without light, of the locked door and of the screen that flickers, or nothing. */
    darkRoom: t.string().default(""),
    lockedDoor: t.string().default(""),
    screen: t.string().default(""),
    /** The ghost is there already, and coming out of the floor in front of that screen. */
    emerges: t.boolean().default(false),
    /** By their ids on the map. */
    lifts: t.map(LiftState),
    /** The ids of those ways out that can be opened. They are drawn when they open, so that no page knows them before. */
    waysOut: t.map("boolean"),
    /** Some of them are open for the last survivor. Which ones only survivors are told, see `ServerMessage.WaysOut`. */
    lastStand: t.boolean().default(false),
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
    crouch: t.boolean().default(false),
    yaw: t.float32().default(0),
    /** Where the player looks. Their body is not always turned there. */
    view: t.float32().default(0),
  },
  "MoveInput",
);
export type MoveInput = SchemaType<typeof MoveInput>;

/** The fields `MovementWorld.step` reads and writes, mirrored by client prediction. */
export const PREDICTED_FIELDS = ["x", "y", "z", "vx", "vy", "vz", "grounded", "stamina", "slow", "stun", "haste", "seek", "sees", "lingers", "chased", "crouched"] as const;
