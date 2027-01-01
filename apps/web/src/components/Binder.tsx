import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { useTonight } from "./Night";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** How many pages ago somebody was on the launch page, if they have only turned sheets since then. */
    away?: number;
  }
}

/** The sheets in the binder, in the order of their tabs. The launch page leads to all of them. */
export const SHEETS = [
  { to: "/customise", name: "ปรับแต่ง" },
  { to: "/profile", name: "ประวัติของคุณ" },
  { to: "/leaderboard", name: "ตารางอันดับ" },
] as const;

/** The files of the night shift, in front of the scene of the launch page. */
export function Binder({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { pathname, state: { away } } = useLocation();
  const { cameFrom } = useTonight();
  const tabs = useRef<HTMLElement>(null);

  // The link that somebody has pressed is gone. Keys and readers go on at the tab of the sheet that it has opened.
  useEffect(() => {
    if (away) tabs.current?.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true });
    // Only when the binder is opened, not with every sheet.
  }, []);
  useEffect(() => {
    // The address is already that of the launch page while the last sheet is still shown.
    if (pathname !== "/") cameFrom.current = pathname;
  }, [pathname, cameFrom]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      // A dialog takes this key for itself.
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (away) router.history.go(-away);
      else void router.navigate({ to: "/" });
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [router, away]);

  /** Goes back to where the launch page is in the history, so that the button of the browser does not lead here again. */
  function goBack(event: MouseEvent) {
    if (!away || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.history.go(-away);
  }

  return (
    <main className="binder">
      <nav ref={tabs} aria-label="แฟ้ม" className="binder-tabs">
        {SHEETS.map(({ to, name }) => (
          <Link key={to} to={to} state={{ away: away && (to === pathname ? away : away + 1) }}>
            {name}
          </Link>
        ))}
        <Link to="/" onClick={goBack} aria-keyshortcuts="Escape" className="binder-close">
          กลับหน้าแรก
        </Link>
      </nav>
      {children}
    </main>
  );
}
