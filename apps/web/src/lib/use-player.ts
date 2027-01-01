import { useCallback, useEffect, useState } from "react";
import { createGuest, fetchPlayer, type Player, renamePlayer } from "./api";
import { errorText } from "./error-text";

/** Who it was the last time, so that nobody waits for their name again on the next page. */
let known: Player | undefined;

/** The guest behind this browser. `undefined` while loading, null before a name is chosen. */
export function usePlayer() {
  const [player, setPlayer] = useState<Player | null | undefined>(known);
  useEffect(() => {
    if (player !== undefined) known = player ?? undefined;
  }, [player]);
  const [loadError, setLoadError] = useState<string>();

  useEffect(() => {
    let active = true;
    fetchPlayer().then(
      (found) => active && setPlayer(found),
      (error: unknown) => active && setLoadError(errorText(error)),
    );
    return () => {
      active = false;
    };
  }, []);

  const saveName = useCallback(
    async (name: string) => setPlayer(await (player ? renamePlayer(name) : createGuest(name))),
    [player],
  );

  return { player, loadError, saveName };
}
