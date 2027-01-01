import { normalizePlayerName } from "@night-shift/shared";
import { createRoot } from "react-dom/client";
import { Menu } from "../src/components/Menu";
import { ApiError } from "../src/lib/api";
import { API_URL } from "../src/lib/env";
import "../src/styles/app.css";

// The launch page without any server behind it. This page answers for the api itself, with a made-up player.
const player = { id: "preview", name: "มะลิ" };
const realFetch = window.fetch;

async function answer(...[input, init]: Parameters<typeof fetch>): Promise<Response> {
  const request = new Request(input, init);
  if (!request.url.startsWith(API_URL)) return realFetch(input, init);
  if (request.method === "PATCH") {
    const name = normalizePlayerName((await request.json()).name);
    if (!name) return Response.json({ error: "invalid-name" }, { status: 422 });
    player.name = name;
  }
  return Response.json(/\/(rooms|quick-match)$/.test(request.url) ? { code: "NQHT24" } : player);
}
window.fetch = Object.assign(answer, realFetch);

createRoot(document.getElementById("root")!).render(
  <Menu
    enterRoom={async () => {
      throw new ApiError("game-server-unavailable");
    }}
  />,
);
