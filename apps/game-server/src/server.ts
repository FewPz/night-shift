import { WebSocketTransport } from "@colyseus/ws-transport";
import { MATCH_ROOM } from "@night-shift/shared/net";
import { defineRoom, defineServer, matchMaker } from "colyseus";
import express from "express";
import { connectApi } from "./api";
import { createJoinTokenVerifier } from "./auth/join-token";
import { requireServerSecret } from "./auth/server-secret";
import { healthHandler } from "./health";
import { createMatchRoom, type RoomOptions } from "./rooms/match-room";
import { Matchmaking } from "./rooms/matchmaking";

export interface GameServerOptions {
  webOrigin: string;
  apiUrl: string;
  joinTokenSecret: string;
  serverSecret: string;
}

export function createGameServer(options: GameServerOptions) {
  // Browsers may only enter rooms the api opened, never create or search for them.
  matchMaker.controller.exposedMethods = ["joinById", "reconnect"];
  matchMaker.controller.getCorsHeaders = () => ({
    "Access-Control-Allow-Origin": options.webOrigin,
    Vary: "Origin",
  });

  const matchmaking = new Matchmaking(() => matchMaker.createRoom(MATCH_ROOM, { isPublic: true } satisfies RoomOptions));

  return defineServer({
    transport: new WebSocketTransport(),
    rooms: {
      [MATCH_ROOM]: defineRoom(
        createMatchRoom(createJoinTokenVerifier(options.joinTokenSecret), connectApi(options.apiUrl, options.serverSecret), matchmaking),
      ),
    },
    express: (app) => {
      app.get("/health", healthHandler(options.webOrigin));
      app.post(
        "/internal/rooms",
        requireServerSecret(options.serverSecret),
        async (_request, response) => {
          const { roomId } = await matchMaker.createRoom(MATCH_ROOM, {});
          response.status(201).json({ roomId });
        },
      );
      // Finds a room for a player who wants to play with anybody, and keeps a place for them.
      app.post(
        "/internal/quick-match",
        requireServerSecret(options.serverSecret),
        express.json(),
        async (request, response) => {
          const playerId: unknown = request.body?.playerId;
          if (typeof playerId !== "string" || !playerId) return void response.status(400).json({ error: "invalid-player" });
          response.json({ roomId: await matchmaking.find(playerId) });
        },
      );
    },
  });
}
