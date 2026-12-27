import type { HealthReport } from "@night-shift/shared";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/health")({
  server: {
    handlers: {
      GET: () => Response.json({ service: "web", ok: true } satisfies HealthReport),
    },
  },
});
