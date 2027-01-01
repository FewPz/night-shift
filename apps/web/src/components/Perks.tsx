import { type Chosen, type Perk, PERKS } from "@night-shift/shared";
import { useState } from "react";
import frame from "../assets/hud/frame.webp";
import { PerkIcon } from "../game/hud/PerkIcon";
import { ink } from "../game/hud/Portrait";
import { PERK_DOES, PERK_TEXT } from "../lib/perk-text";

/** What a survivor can be good at in the next match. It says what the one does that the mouse is on, or else the chosen one. */
export function Perks({ chosen, onChoose }: { chosen: Chosen; onChoose: (perk: Perk) => void }) {
  const [over, setOver] = useState<Perk>();
  const told = over ?? chosen;
  return (
    <fieldset className="perks">
      <legend>ความถนัดของคุณ</legend>
      <div>
        {PERKS.map((perk) => (
          <label key={perk} onPointerEnter={() => setOver(perk)} onPointerLeave={() => setOver(undefined)}>
            <input type="radio" name="perk" checked={perk === chosen} onChange={() => onChoose(perk)} aria-describedby={perk === chosen ? "perk-does" : undefined} />
            <span className="ink" style={ink(frame)}><PerkIcon perk={perk} /></span>
            <span className="sr-only">{PERK_TEXT[perk]}</span>
          </label>
        ))}
      </div>
      <p id="perk-does">{told && <><b>{PERK_TEXT[told]}</b> {PERK_DOES[told]}</>}</p>
    </fieldset>
  );
}
