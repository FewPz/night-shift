import { type Look, LOOKS, type Perk, PERKS } from "@night-shift/shared";
import { type ReactNode, useId } from "react";
import { PerkIcon } from "../game/hud/PerkIcon";
import { PERK_DOES, PERK_TEXT } from "../lib/perk-text";
import { LOOK_TEXT } from "../lib/role-text";
import "../styles/ticks.css";

interface TickProps {
  /** Only one box of a group has a tick. */
  group: string;
  ticked: boolean;
  onTick: () => void;
  picture?: ReactNode;
  name: string;
  /** What it means to tick this one. */
  does?: string;
}

/** A tick of the pen, in a box. `says` is for whoever cannot see it, if nothing else tells them. */
export const PenTick = ({ says }: { says?: string }) => (
  <svg viewBox="0 0 34 34" role={says && "img"} aria-label={says} aria-hidden={!says}>
    <path d="M6 17 C9 20 11 24 13 28 C17 17 23 9 32 3" />
  </svg>
);

/** A box on a form that somebody has ticked with a pen, or could tick. */
function Tick({ group, ticked, onTick, picture, name, does }: TickProps) {
  const id = useId();
  return (
    <label className="tick">
      <input type="radio" name={group} checked={ticked} onChange={onTick} aria-labelledby={`${id}-name`} aria-describedby={does && `${id}-does`} />
      <span className="tick-box">
        {ticked && <PenTick />}
      </span>
      {picture}
      <span>
        <b id={`${id}-name`}>{name}</b>
        {does && <small id={`${id}-does`}>{does}</small>}
      </span>
    </label>
  );
}

interface TicksProps<T> {
  chosen: T;
  onChoose: (choice: T) => void;
}

/** What a survivor wears. */
export const LookTicks = ({ chosen, onChoose }: TicksProps<Look>) => (
  <fieldset className="ticks ticks-row">
    <legend>ชุดนักศึกษา</legend>
    {LOOKS.map((look) => (
      <Tick key={look} group="look" ticked={look === chosen} onTick={() => onChoose(look)} name={LOOK_TEXT[look]} />
    ))}
  </fieldset>
);

/** What a survivor is good at, with what each of it does. */
export const PerkTicks = ({ chosen, onChoose }: TicksProps<Perk>) => (
  <fieldset className="ticks">
    <legend>
      ความถนัด <small>เลือกได้ 1 ข้อ</small>
    </legend>
    {PERKS.map((perk) => (
      <Tick key={perk} group="perk" ticked={perk === chosen} onTick={() => onChoose(perk)} picture={<PerkIcon perk={perk} />} name={PERK_TEXT[perk]} does={PERK_DOES[perk]} />
    ))}
  </fieldset>
);
