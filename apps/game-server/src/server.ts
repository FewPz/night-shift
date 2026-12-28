import { WebSocketTransport } from "@colyseus/ws-transport";
import { MATCH_ROOM } from "@night-shift/shared/net";
import { defineRoom, defineServer, matchMaker } from "colyseus";
import { connectApi } from "./api";
import { createJoinTokenVerifier } from "./auth/join-token";
import { requireServerSecret } from "./auth/server-secret";
import { healthHandler } from "./health";
import { createMatchRoom } from "./rooms/match-room";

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

  return defineServer({
    transport: new WebSocketTransport(),
    rooms: {
      [MATCH_ROOM]: defineRoom(
        createMatchRoom(createJoinTokenVerifier(options.joinTokenSecret), connectApi(options.apiUrl, options.serverSecret)),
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
    },
  });
}
