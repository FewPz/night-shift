import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Backdrop } from "../game/menu/Backdrop";
import { loadPreferredRole } from "../lib/storage";
import { Phrases } from "./Phrases";

/** Something that went wrong, in front of the picture of the launch page. */
export function Notice({
  text,
  retry,
}: {
  text: string;
  /** Offers to load the page again, under this name if it is a text. */
  retry?: boolean | string;
}): ReactNode {
  const role = loadPreferredRole();
  return (
    <main data-role={role} className="menu">
      <Backdrop role={role} />
      <div className="notice">
        <div className="paper torn">
          <p role="alert">
            <Phrases text={text} />
          </p>
          <div className="notice-actions">
            {retry && (
              <button type="button" onClick={() => window.location.reload()}>
                {typeof retry === "string" ? retry : "ลองใหม่"}
              </button>
            )}
            <Link to="/">กลับหน้าแรก</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
