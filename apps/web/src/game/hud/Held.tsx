import { type Item, isWeapon, type Part, WEAPON_USES } from "@night-shift/shared";
import { type CSSProperties, useEffect, useRef } from "react";
import frame from "../../assets/hud/frame.webp";
import coffee from "../../assets/hud/item-coffee.webp";
import duster from "../../assets/hud/item-duster.webp";
import firewall from "../../assets/hud/item-firewall.webp";
import keyboard from "../../assets/hud/item-keyboard.webp";
import keycaps from "../../assets/hud/item-keycaps.webp";
import mouse from "../../assets/hud/item-mouse.webp";
import noodles from "../../assets/hud/item-noodles.webp";
import trap from "../../assets/hud/item-trap.webp";
import lan from "../../assets/hud/lan.webp";
import usb from "../../assets/hud/usb.webp";
import { behindThai, THING_TEXT, USE_TEXT } from "../../lib/thing-text";
import { ink } from "./Portrait";

const PICTURES: Readonly<Record<Part | Item, string>> = { usb, lan, duster, keycaps, keyboard, mouse, trap, firewall, noodles, coffee };

/** Something that somebody carries, or a place for it that is still empty. */
export function ThingPicture({ kind, missing = false }: { kind: Part | Item; missing?: boolean }) {
  return <img src={PICTURES[kind]} alt={missing ? `ยังไม่มี${behindThai(THING_TEXT[kind])}` : THING_TEXT[kind]} />;
}

/**
 * The item that the player carries, and what they can do with it. Without one, the frame tells that there is a place for it. Of a
 * weapon it also says how often it can still be used, and for how many seconds their arm has to `rest` before.
 */
export function Held({ item, left, rest }: { item: Item | ""; left: number; rest: number }) {
  // It counts down, so that whatever it began with is the whole of it.
  const whole = useRef(1);
  useEffect(() => void (whole.current = rest === 0 ? 1 : Math.max(whole.current, rest)), [rest]);
  const strikes = item !== "" && isWeapon(item);
  const rests = strikes && rest > 0;
  return (
    <div className="hud-item" data-empty={!item || undefined} data-rests={rests || undefined}>
      <div>
        <span className="ink" style={ink(frame)}>{item && <ThingPicture kind={item} />}</span>
        {rests && (
          <>
            {/* It is where it will be a second later, and takes that long to get there. */}
            <span className="skill-pause" style={{ "--done": 1 - (rest - 1) / Math.max(whole.current, rest) } as CSSProperties} />
            <b role="timer" aria-label="ใช้อาวุธได้อีกครั้งในกี่วินาที">{rest}</b>
          </>
        )}
        {strikes && (
          <span className="hud-left" role="img" aria-label={`ใช้ได้อีก ${left} ครั้ง`}>
            {Array.from({ length: WEAPON_USES }, (_, i) => <i key={i} data-spent={i >= left || undefined} />)}
          </span>
        )}
      </div>
      {item && (
        <dl>
          <div>
            <dt><span role="img" aria-label="คลิกซ้าย" className="skill-mouse" data-left /></dt>
            <dd>{USE_TEXT[item]}</dd>
          </div>
          <div>
            <dt><kbd>G</kbd></dt>
            <dd>วางลง</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
