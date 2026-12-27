import { treaty } from "@elysia/eden";
import type { App } from "@night-shift/api";
import { isHealthReport } from "@night-shift/shared";

const api = treaty<App>(import.meta.env.VITE_API_URL);

export async function checkApi(): Promise<boolean> {
  const { data } = await api.health.get();
  return data?.ok ?? false;
}

export async function checkGameServer(): Promise<boolean> {
  try {
    const response = await fetch(`${import.meta.env.VITE_GAME_SERVER_URL}/health`);
    const report: unknown = await response.json();
    return isHealthReport(report) && report.ok;
  } catch {
    return false;
  }
}
