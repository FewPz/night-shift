import type { HealthReport } from "@night-shift/shared";
import type { RequestHandler } from "express";

export const healthHandler =
  (webOrigin: string): RequestHandler =>
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Origin", webOrigin);
    response.setHeader("Vary", "Origin");
    response.json({ service: "game-server", ok: true } satisfies HealthReport);
  };
