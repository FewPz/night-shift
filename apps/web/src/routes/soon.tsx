import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import penFont from "../assets/ui/Mali-Regular.woff2?url";
import signFont from "../assets/ui/Sarabun-Bold.woff2?url";
import title from "../assets/ui/title.svg?url";
import { ComingSoon } from "../components/ComingSoon";
import { openingTime } from "../lib/opening";

const say = (time: number, how: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", ...how }).format(time);

/** The clock of the server counts, because those of visitors may be wrong. It also writes the date, so that both sides have the same words. */
const fetchOpening = createServerFn().handler(() => {
  const now = Date.now();
  const time = openingTime(process.env.OPENS_AT);
  if (time === undefined || time <= now) return null;
  return {
    time,
    now,
    weekday: say(time, { weekday: "long" }),
    day: say(time, { day: "numeric", month: "long" }),
    year: say(time, { year: "numeric" }).replace(/\D/g, ""),
    clock: say(time, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  };
});
export type Opening = NonNullable<Awaited<ReturnType<typeof fetchOpening>>>;

const preload = (href: string, as: "font" | "image") =>
  ({ rel: "preload", href, as, crossOrigin: "anonymous" }) as const;

/** All that anybody sees before `OPENS_AT`. `__root.tsx` sends them here. */
export const Route = createFileRoute("/soon")({
  loader: async () => {
    const opening = await fetchOpening();
    if (!opening) throw redirect({ to: "/" });
    return opening;
  },
  head: () => ({
    meta: [
      { title: "เวรดึก · Coming Soon" },
      { name: "description", content: "เกมผีออนไลน์ 4 ต่อ 1 เล่นบนเบราว์เซอร์ เร็ว ๆ นี้" },
    ],
    links: [preload(title, "image"), preload(signFont, "font"), preload(penFont, "font")],
  }),
  component: () => <ComingSoon opening={Route.useLoaderData()} />,
});
