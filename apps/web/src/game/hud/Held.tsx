import type { Item, Part } from "@night-shift/shared";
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

/** The item that the player carries, and what they can do with it. Without one, the frame tells that there is a place for it. */
export function Held({ item }: { item: Item | "" }) {
  return (
    <div className="hud-item" data-empty={!item || undefined}>
      <span className="ink" style={ink(frame)}>{item && <ThingPicture kind={item} />}</span>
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
