import { type Chosen, type Perk, PERKS } from "@night-shift/shared";
import { useState } from "react";
import { PerkIcon } from "../game/hud/PerkIcon";
import { PERK_DOES, PERK_TEXT } from "../lib/perk-text";

/** What a survivor can be good at in the next match. It says what the one does that the mouse is on, or else the chosen one. */
export function Perks({ chosen, onChoose }: { chosen: Chosen; onChoose: (perk: Perk) => void }) {
  const [over, setOver] = useState<Perk>();
  const told = over ?? chosen;
  return (
    <fieldset className="perks">
      <legend>ความถนัดของคุณ</legend>
      <div className="perk-boxes">
        {PERKS.map((perk) => (
          <label key={perk} onPointerEnter={() => setOver(perk)} onPointerLeave={() => setOver(undefined)}>
            <input type="radio" name="perk" checked={perk === chosen} onChange={() => onChoose(perk)} aria-describedby={`${perk}-does`} />
            <PerkIcon perk={perk} />
            <span className="sr-only">{PERK_TEXT[perk]}</span>
          </label>
        ))}
      </div>
      <div className="perk-does">
        {PERKS.map((perk) => (
          <p key={perk} id={`${perk}-does`} data-told={perk === told || undefined}>
            <b>{PERK_TEXT[perk]}</b> {PERK_DOES[perk]}
          </p>
        ))}
      </div>
    </fieldset>
  );
}
