import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Binder } from "../components/Binder";

export const Route = createFileRoute("/_night/_binder")({ component: () => <Binder><Outlet /></Binder> });
