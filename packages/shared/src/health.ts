export type ServiceName = "web" | "api" | "game-server";

export interface HealthReport {
  service: ServiceName;
  ok: boolean;
}

export function isHealthReport(value: unknown): value is HealthReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "service" in value &&
    typeof value.service === "string" &&
    "ok" in value &&
    typeof value.ok === "boolean"
  );
}
