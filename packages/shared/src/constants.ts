export const GHOST_COUNT = 1;
export const SURVIVOR_COUNT = 4;
export const MATCH_PLAYER_COUNT = GHOST_COUNT + SURVIVOR_COUNT;

/** With fewer connected players a match cannot begin. */
export const LEAST_PLAYERS = 2;

/** How long it takes from when the last one is ready until a match begins. */
export const COUNTDOWN_MS = 5000;

/** How long a comic tells everybody what they have to do, while they are taken to where a match begins. */
export const COMIC_MS = 7500;
/** Nobody can do anything for so long before a match: after the comic, they see the place where they are, and its name. */
export const INTRO_MS = COMIC_MS + 11_000;

export const JOIN_TOKEN_TTL_SECONDS = 60;
export const RECONNECT_WINDOW_SECONDS = 30;
export const MATCH_TIME_LIMIT_SECONDS = 12 * 60;
/** How much longer a match lasts for every server that runs again, as far as they are needed. Whoever gets something done has the time to go on. */
export const SECONDS_PER_SERVER = 2 * 60;

/** So many of the ways out can be opened in a match. Chance picks them once enough servers run, and nobody knows them before. */
export const EXITS_PER_MATCH = 3;
/** So many of them open before that once only one survivor is left, and nobody can be brought back any more. */
export const EXITS_FOR_THE_LAST = 2;

export const SERVER_TICK_RATE = 30;
export const STATE_PATCH_RATE = 20;
