import { treaty } from "@elysia/eden";
import type { App } from "@night-shift/api";
import { API_URL } from "./env";

const api = treaty<App>(API_URL, { fetch: { credentials: "include" } });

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

/** The signed-in player, or null for a new visitor. */
export async function fetchPlayer(): Promise<Player | null> {
  try {
    return await unwrap(api.me.get());
  } catch (error) {
    if (error instanceof ApiError && error.code === "not-signed-in") return null;
    throw error;
  }
}

export const createGuest = (name: string): Promise<Player> => unwrap(api.guests.post({ name }));

export const renamePlayer = (name: string): Promise<Player> => unwrap(api.me.patch({ name }));

export const createRoom = () => unwrap(api.rooms.post());

export const requestJoinToken = (code: string) =>
  unwrap(api.rooms({ code })["join-token"].post());
