import { treaty } from "@elysia/eden";
import type { App } from "@night-shift/api";
import { API_URL } from "./env";

// Eden would turn every text that looks like a date into a Date, and a player may be called "1/1/2000".
const api = treaty<App>(API_URL, { fetch: { credentials: "include" }, parseDate: false });

export interface Player {
  id: string;
  name: string;
}

export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Unwraps an Eden response, turning every failure into an ApiError with the api's error code. */
async function unwrap<T>(
  request: Promise<{ data: T | null; error: { value: unknown } | null }>,
): Promise<T> {
  let response: Awaited<typeof request>;
  try {
    response = await request;
  } catch {
    throw new ApiError("unreachable");
  }
  const { data, error } = response;
  if (data !== null && !error) return data;
  const value = error?.value;
  const known = typeof value === "object" && value !== null && "error" in value;
  throw new ApiError(known && typeof value.error === "string" ? value.error : "unreachable");
}

/** Null for a new visitor, who has nothing yet. */
async function unlessNew<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.code === "not-signed-in") return null;
    throw error;
  }
}

/** The signed-in player, or null for a new visitor. */
export const fetchPlayer = (): Promise<Player | null> => unlessNew(unwrap(api.me.get()));

export const createGuest = (name: string): Promise<Player> => unwrap(api.guests.post({ name }));

export const renamePlayer = (name: string): Promise<Player> => unwrap(api.me.patch({ name }));

/** What this browser may know about the login: with which companies it works, and whether somebody has logged in. */
export const fetchAccount = () => unwrap(api.account.get());
export type Account = Awaited<ReturnType<typeof fetchAccount>>;
export type Provider = Account["providers"][number];

/** Where a login begins and ends: on a page, or in front of the room with this code. */
export type LoginPlace = { page: "home" | "profile"; room?: string };

/** The address of the company where somebody logs in. It sends them back to the place that they come from. */
export const beginLogin = async (provider: Provider, place: LoginPlace) =>
  (await unwrap(api.account.login.post({ provider, ...place }))).url;

export const logOut = () => unwrap(api.account.logout.post());

/** Gives everything that the guest of this browser has done to the account. */
export const joinGuest = () => unwrap(api.account.join.post());

export const deleteAccount = () => unwrap(api.account.delete());

/** The matches of the signed-in player, newest first: the first ones, or those before the match with this id. */
export const fetchHistory = (before?: string) => unwrap(api.me.matches.get({ query: { before } }));

/** All about the signed-in player, or null for a new visitor. */
export const fetchProfile = () =>
  unlessNew(Promise.all([unwrap(api.me.get()), unwrap(api.me.statistics.get()), fetchHistory()]));

export const fetchLeaderboard = () => unwrap(api.leaderboard.get());

export const createRoom = () => unwrap(api.rooms.post());

/** A room with others who want to play with anybody. A place is kept there for a moment. */
export const quickMatch = () => unwrap(api["quick-match"].post());

export const requestJoinToken = (code: string) =>
  unwrap(api.rooms({ code })["join-token"].post());
