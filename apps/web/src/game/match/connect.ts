import { Client, type Room } from "@colyseus/sdk";
import type { Role } from "@night-shift/shared";
import { type JoinOptions, MatchState } from "@night-shift/shared/net";
import { requestJoinToken } from "../../lib/api";
import { loadReconnectionToken, saveReconnectionToken } from "../../lib/storage";

export type MatchConnection = Room<unknown, MatchState>;

/** Takes an earlier seat back when there is one, otherwise joins with a fresh token. */
export async function connectToMatch(code: string, preferredRole: Role): Promise<MatchConnection> {
  const client = new Client(import.meta.env.VITE_GAME_SERVER_URL);
  const room = (await reclaimSeat(client, code)) ?? (await joinFresh(client, code, preferredRole));

  // Covers the 30 seconds the server holds a seat, including drops right after joining.
  room.reconnection.minUptime = 0;
  room.reconnection.maxRetries = 12;
  saveReconnectionToken(code, room.reconnectionToken);
  room.onReconnect(() => saveReconnectionToken(code, room.reconnectionToken));

  if (!room.state?.players?.has(room.sessionId)) await firstState(room);
  return room;
}

async function reclaimSeat(client: Client, code: string): Promise<MatchConnection | null> {
  const token = loadReconnectionToken(code);
  if (!token) return null;
  try {
    return await client.reconnect<MatchState>(token, MatchState);
  } catch {
    saveReconnectionToken(code, null);
    return null;
  }
}

async function joinFresh(client: Client, code: string, preferredRole: Role) {
  const { gameRoomId, token } = await requestJoinToken(code);
  client.auth.token = token;
  const options: JoinOptions = { preferredRole };
  return client.joinById<MatchState>(gameRoomId, options, MatchState);
}

function firstState(room: MatchConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    room.onStateChange.once(() => resolve());
    room.onLeave.once((code) => reject(Object.assign(new Error("left while joining"), { code })));
  });
}
