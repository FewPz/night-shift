import { WebSocketTransport } from "@colyseus/ws-transport";
import { defineServer } from "colyseus";
import { healthHandler } from "./health";

export function createGameServer({ webOrigin }: { webOrigin: string }) {
  return defineServer({
    transport: new WebSocketTransport(),
    // The match room is added in phase 1.
    rooms: {},
    express: (app) => {
      app.get("/health", healthHandler(webOrigin));
    },
  });
}
