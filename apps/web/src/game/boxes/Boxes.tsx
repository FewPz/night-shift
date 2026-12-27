import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, use, useEffect, useRef, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { loadBoxes } from "./load-boxes";
import { boxInReach } from "./reach";
import type { PromptHandle } from "./SearchPrompt";

/** Metres from which a box is only a few pixels in the haze. */
const OUT_OF_SIGHT = 40;
/** Seconds that E has to be held. */
const HOLD = 1.4;
/** Metres above the floor where the icon floats: over the lid, and over the handle of the case. */
const ICON_HEIGHT = { general: 0.62, equipment: 1.02 };

interface BoxesProps {
  /** Ids of the boxes that stand open. */
  open: ReadonlySet<string>;
  /** Shows that a box can be searched. It is part of the page around the canvas. */
  prompt: RefObject<PromptHandle | null>;
  /** E was held for long enough at a box that is closed. */
  onSearch: (id: string) => void;
  /** E was pressed at a box that stands open. */
  onClose: (id: string) => void;
}

/** All boxes of the building that can be searched, and the hand that searches them. */
export function Boxes({ open, prompt, onSearch, onClose }: BoxesProps) {
  const { gl, camera, size } = useThree();
  const boxes = use(loadBoxes(gl));
  const hand = useHand();
  const [search] = useState(() => ({ id: undefined as string | undefined, done: 0, icon: new Vector3() }));

  useEffect(() => {
    for (const [id, box] of boxes) box.open = open.has(id);
  }, [boxes, open]);

  useFrame(({ clock }, delta) => {
    const step = Math.min(delta, 0.1);
    for (const box of boxes.values()) {
      box.group.visible = box.group.position.distanceTo(camera.position) < OUT_OF_SIGHT;
      box.update(clock.elapsedTime, step);
    }

    const [id, box] = boxInReach(boxes, camera) ?? [];
    if (hand.current.pressed) {
      hand.current.pressed = false;
      search.id = box?.open ? undefined : id;
      search.done = 0;
      if (id && box?.open) onClose(id);
    }
    if (!hand.current.holds || id !== search.id) search.id = undefined;
    // Whoever lets go too early sees the ring run back.
    search.done = search.id ? search.done + step / HOLD : Math.max(0, search.done - step * 6);
    if (search.id && search.done >= 1) {
      onSearch(search.id);
      search.id = undefined;
    }

    if (!box || box.open) return prompt.current?.hide();
    const { x, y, z } = box.group.position;
    const { x: right, y: above } = search.icon.set(x, y + ICON_HEIGHT[box.kind], z).project(camera);
    prompt.current?.show(box.kind, ((1 + right) / 2) * size.width, ((1 - above) / 2) * size.height, search.done);
  });

  return [...boxes].map(([id, { group }]) => <primitive key={id} object={group as Object3D} />);
}

/** Whether E is held, and whether it was pressed since somebody last looked. */
function useHand(): RefObject<{ holds: boolean; pressed: boolean }> {
  const hand = useRef({ holds: false, pressed: false });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.code !== "KeyE" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      hand.current = { holds: true, pressed: true };
    };
    const letGo = () => {
      hand.current.holds = false;
    };
    const release = (event: KeyboardEvent) => {
      if (event.code === "KeyE") letGo();
    };
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", letGo);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", letGo);
    };
  }, []);
  return hand;
}
