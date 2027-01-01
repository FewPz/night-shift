import { normalizePlayerName } from "@night-shift/shared";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider, useLocation } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { Binder } from "../src/components/Binder";
import { Customise } from "../src/components/Customise";
import { Menu } from "../src/components/Menu";
import { Night } from "../src/components/Night";
import { ApiError } from "../src/lib/api";
import { API_URL } from "../src/lib/env";
import "../src/styles/app.css";

// The launch page and the page to customise without any server behind them. This page answers for the api itself, with a made-up player.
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

const root = createRootRoute({
  component: () => (
    <Night beside={useLocation().pathname !== "/"}>
      <Outlet />
    </Night>
  ),
});
const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  component: () => (
    <Menu
      enterRoom={async () => {
        throw new ApiError("game-server-unavailable");
      }}
    />
  ),
});
const customise = createRoute({
  getParentRoute: () => root,
  path: "/customise",
  component: () => (
    <Binder>
      <Customise />
    </Binder>
  ),
});
const router = createRouter({ routeTree: root.addChildren([home, customise]), history: createMemoryHistory() });
createRoot(document.getElementById("root")!).render(<RouterProvider router={router as never} />);
