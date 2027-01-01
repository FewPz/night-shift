import { createFileRoute } from "@tanstack/react-router";
import { Customise } from "../components/Customise";

export const Route = createFileRoute("/_night/_binder/customise")({
  // Only the browser knows what was chosen the last time.
  ssr: false,
  head: () => ({ meta: [{ title: "ปรับแต่ง · เวรดึก" }] }),
  component: Customise,
});
