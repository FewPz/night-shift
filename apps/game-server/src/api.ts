import { setTimeout as wait } from "node:timers/promises";
import type { MatchRecord } from "@night-shift/shared";

/** Milliseconds before every try. Together they are about five minutes, so the api has time to come back. */
const PAUSES_MS = [0, 1000, 2000, 5000, 10_000, 20_000, 40_000, 80_000, 160_000];

/** Tells the api how a match was. Never fails, and nobody has to wait for it. */
export type SendMatch = (record: MatchRecord) => Promise<void>;

export function connectApi(baseUrl: string, serverSecret: string, pauses = PAUSES_MS): SendMatch {
  const url = new URL("/internal/matches", baseUrl);
  return async (record) => {
    const body = JSON.stringify(record);
    let problem: unknown;
    // shortcut: a match only waits in memory, and is lost if the game-server stops before the api has taken it. Write it to
    // a file first if that happens too often.
    for (const pause of pauses) {
      await wait(pause);
      try {
        // It may have arrived although no answer came back. The api counts it only once.
        const response = await fetch(url, {
          method: "POST",
          headers: { authorization: `Bearer ${serverSecret}`, "content-type": "application/json" },
          body,
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) return;
        problem = `${response.status} ${await response.text()}`;
        // The api would refuse it every time.
        if (response.status < 500) break;
      } catch (error) {
        problem = error;
      }
    }
    console.error("[game-server] the api did not take this match:", body, problem);
  };
}
