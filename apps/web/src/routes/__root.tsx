import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { useEffect } from "react";
import { speakers } from "../game/sound/speakers";
import { openingTime } from "../lib/opening";
import appCss from "../styles/app.css?url";

/** What answers before the game is open: the countdown with what it needs, and the check whether the server is well. */
const ALWAYS_OPEN = /^\/(soon|health|_serverFn)(\/|$)/;

/** Sends everybody to the countdown until `OPENS_AT`. */
const doors = createMiddleware().server(({ next, pathname }) => {
  const time = openingTime(process.env.OPENS_AT);
  if (time === undefined || time <= Date.now() || ALWAYS_OPEN.test(pathname)) return next();
  return new Response(null, { status: 302, headers: { Location: "/soon", "Cache-Control": "no-store" } });
});

export const Route = createRootRoute({
  server: { middleware: [doors] },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "เวรดึก" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  component: RootComponent,
});

function RootComponent() {
  useEffect(() => speakers.attach(), []);
  return (
    <html lang="th">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
