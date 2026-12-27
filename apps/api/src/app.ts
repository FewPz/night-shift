import { cors } from "@elysia/cors";
import type { HealthReport } from "@night-shift/shared";
import { Elysia } from "elysia";

export interface AppDependencies {
  webOrigin: string;
  /** Resolves when the database answers, rejects otherwise. */
  pingDatabase: () => Promise<unknown>;
}

export function createApp({ webOrigin, pingDatabase }: AppDependencies) {
  return new Elysia()
    .use(cors({ origin: webOrigin }))
    .get("/health", async ({ status }) => {
      try {
        await pingDatabase();
      } catch (error) {
        console.error("[api] database check failed", error);
        return status(503, { service: "api", ok: false } satisfies HealthReport);
      }
      return { service: "api", ok: true } satisfies HealthReport;
    });
}

/** Consumed by the web app through Eden. */
export type App = ReturnType<typeof createApp>;
