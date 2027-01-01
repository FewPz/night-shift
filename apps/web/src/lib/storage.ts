import { isLook, isPerk, isRole, type Look, type Perk, type Role } from "@night-shift/shared";

const ROLE_KEY = "night-shift:preferred-role";
const LOOK_KEY = "night-shift:look";
const PERK_KEY = "night-shift:perk";
const SHARPNESS_KEY = "night-shift:sharpness";
const EASY_KEY = "night-shift:easy";
const APART_KEY = "night-shift:stays-apart";
const reconnectKey = (code: string) => `night-shift:reconnect:${code}`;

// Storage throws when the browser blocks it. Nothing kept here is worth failing for.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Ignored, see above.
  }
}

export function loadPreferredRole(): Role {
  const role = read(ROLE_KEY);
  return isRole(role) ? role : "survivor";
}

export const savePreferredRole = (role: Role) => write(ROLE_KEY, role);

export function loadLook(): Look {
  const look = read(LOOK_KEY);
  return isLook(look) ? look : "trousers";
}

export const saveLook = (look: Look) => write(LOOK_KEY, look);

/** What somebody has chosen the last time. Nobody goes without one. */
export function loadPerk(): Perk {
  const perk = read(PERK_KEY);
  return isPerk(perk) ? perk : "hands";
}

export const savePerk = (perk: Perk) => write(PERK_KEY, perk);

/** The share of the full resolution that this computer could keep up with the last time. */
export function loadSharpness(): number {
  const share = Number(read(SHARPNESS_KEY) ?? 1);
  return Number.isFinite(share) ? share : 1;
}

export const saveSharpness = (share: number) => write(SHARPNESS_KEY, String(share));

/** What has a volume of its own. */
export type Group = "effects" | "music";
const volumeKey = (group: Group) => `night-shift:volume:${group}`;
export const USUAL_VOLUME = 0.8;

/** From 0 to 1. */
export function loadVolume(group: Group): number {
  const share = Number(read(volumeKey(group)) ?? USUAL_VOLUME);
  return share >= 0 && share <= 1 ? share : USUAL_VOLUME;
}

export const saveVolume = (group: Group, share: number) => write(volumeKey(group), String(share));

/** Whether commands are typed with arrows instead of letters. */
export const loadEasy = (): boolean => read(EASY_KEY) === "yes";

export const saveEasy = (easy: boolean) => write(EASY_KEY, easy ? "yes" : null);

/** Lets a player who refreshed or closed the tab take their seat back. */
export const loadReconnectionToken = (code: string) => read(reconnectKey(code));
export const saveReconnectionToken = (code: string, token: string | null) =>
  write(reconnectKey(code), token);

/** The guest of this browser who shall not be joined with an account. Nobody is asked twice. */
export const loadApart = () => read(APART_KEY);
export const saveApart = (guestId: string) => write(APART_KEY, guestId);
