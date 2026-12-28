export const GHOST_COUNT = 1;
export const SURVIVOR_COUNT = 4;
export const MATCH_PLAYER_COUNT = GHOST_COUNT + SURVIVOR_COUNT;

/** With fewer connected players a match cannot begin. */
export const LEAST_PLAYERS = 2;

/** How long everybody is shown what they have to do before a match, while they already stand where it begins. */
export const INTRO_MS = 7500;

export const JOIN_TOKEN_TTL_SECONDS = 60;
export const RECONNECT_WINDOW_SECONDS = 30;
export const MATCH_TIME_LIMIT_SECONDS = 15 * 60;

export const SERVER_TICK_RATE = 30;
export const STATE_PATCH_RATE = 20;
