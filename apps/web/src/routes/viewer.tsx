import { createFileRoute } from "@tanstack/react-router";
import { Viewer } from "../game/building/Viewer";

// Only for looking at the building while it is being made. Removed before it is finished.
export const Route = createFileRoute("/viewer")({ ssr: false, component: Viewer });
