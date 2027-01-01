import { createFileRoute, notFound } from "@tanstack/react-router";
import { Viewer } from "../game/building/Viewer";

// Only for looking at the building while it is being made. A built game has no such page.
export const Route = createFileRoute("/viewer")({
  ssr: !import.meta.env.DEV,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: import.meta.env.DEV ? Viewer : () => null,
});
