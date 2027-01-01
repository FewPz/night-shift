import { createFileRoute, Outlet, useMatch } from "@tanstack/react-router";
import { Night } from "../components/Night";

export const Route = createFileRoute("/_night")({ component: NightPages });

/** The launch page and the binder. Whoever goes from one to the other stays in the same scene. */
function NightPages() {
  const reads = useMatch({ from: "/_night/_binder", shouldThrow: false, select: () => true });
  return (
    <Night beside={reads === true}>
      <Outlet />
    </Night>
  );
}
