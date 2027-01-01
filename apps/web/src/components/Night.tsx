import type { Look, Perk, Role } from "@night-shift/shared";
import { CatchBoundary, ClientOnly } from "@tanstack/react-router";
import { createContext, lazy, type ReactNode, type RefObject, Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Backdrop } from "../game/menu/Backdrop";
import { loadLook, loadPerk, loadPreferredRole, saveLook, savePerk, savePreferredRole } from "../lib/storage";

const MenuScene = lazy(() => import("../game/scene/MenuScene"));

/** What somebody wants to be in the next match. */
interface Wishes {
  role: Role;
  look: Look;
  perk: Perk;
}
interface Tonight extends Wishes {
  /** Changes some of it, and keeps that for every room from now on. */
  choose: (wishes: Partial<Wishes>) => void;
  /** The sheet that was left for the launch page, which gives the focus back to what led there. */
  cameFrom: RefObject<string | undefined>;
}

const TonightContext = createContext<Tonight | undefined>(undefined);

export function useTonight(): Tonight {
  const tonight = use(TonightContext);
  if (!tonight) throw new Error("Only pages in front of the night know what was chosen for it");
  return tonight;
}

interface NightProps {
  /** Makes room for a sheet: whoever stands there is beside it, or above it on upright screens. */
  beside: boolean;
  children: ReactNode;
}

/** The scene behind the launch page and the binder, with whoever somebody wants to be. It goes on while they turn the pages. */
export function Night({ beside, children }: NightProps) {
  const [wishes, setWishes] = useState<Wishes>({ role: "survivor", look: "trousers", perk: "hands" });
  const cameFrom = useRef<string>(undefined);

  // Storage is not available while the server renders the page.
  useEffect(() => setWishes({ role: loadPreferredRole(), look: loadLook(), perk: loadPerk() }), []);

  const choose = useCallback((some: Partial<Wishes>) => {
    setWishes((all) => ({ ...all, ...some }));
    if (some.role) savePreferredRole(some.role);
    if (some.look) saveLook(some.look);
    if (some.perk) savePerk(some.perk);
  }, []);
  const tonight = useMemo(() => ({ ...wishes, choose, cameFrom }), [wishes, choose]);
  const { role, look } = wishes;

  return (
    <TonightContext value={tonight}>
      <div className="night" data-beside={beside || undefined}>
        <Backdrop role={role} />
        <ClientOnly>
          {/* The still picture stays when the scene cannot be loaded. */}
          <CatchBoundary getResetKey={() => "scene"} errorComponent={() => null}>
            <Suspense>
              <MenuScene role={role} look={look} beside={beside} />
            </Suspense>
          </CatchBoundary>
        </ClientOnly>
      </div>
      {children}
    </TonightContext>
  );
}
