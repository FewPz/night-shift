import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, use, useEffect, useRef, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { loadBoxes } from "./load-boxes";
import { boxInReach } from "./reach";
import type { PromptHandle } from "./SearchPrompt";
import { sightOf } from "./sight";

/** Metres above the floor where the icon floats: over the lid, and over the handle of the case. */
const ICON_HEIGHT = { general: 0.62, equipment: 1.02 };

interface BoxesProps {
  /** Ids of the boxes that stand open. */
  open: ReadonlySet<string>;
  /** Shows that a box can be searched. It is part of the page around the canvas. */
  prompt: RefObject<PromptHandle | null>;
  /** The eyes of the one who searches, if the camera is not there. */
  eyes?: Vector3;
  /** Whether E would do something at this box now. Asked in every frame. */
  isFree?: (id: string) => boolean;
  /** E was pressed at a box, whether it stands open or not. */
  onPress: (id: string) => void;
}

/** All boxes of the building that can be searched. */
export function Boxes({ open, prompt, eyes, isFree = () => true, onPress }: BoxesProps) {
  const { gl, camera, size } = useThree();
  const boxes = use(loadBoxes(gl));
  const pressed = usePress("KeyE");
  const [icon] = useState(() => new Vector3());

  useEffect(() => {
    for (const [id, box] of boxes) box.open = open.has(id);
  }, [boxes, open]);

  useFrame(({ clock }, delta) => {
    // Somebody may have turned it since it was drawn, and the icon must not lag behind the box.
    camera.updateMatrixWorld();
    const isInSight = sightOf(camera);
    for (const box of boxes.values()) {
      box.group.visible = isInSight(box);
      box.update(clock.elapsedTime, Math.min(delta, 0.1));
    }

    const [id, box] = boxInReach(boxes, eyes ?? camera.position, camera.matrixWorld) ?? [];
    const free = id !== undefined && isFree(id);
    if (pressed.current && free) onPress(id);
    pressed.current = false;
    if (!free || !box || box.open) return prompt.current?.hide();
    const { x, y, z } = box.group.position;
    const { x: right, y: above } = icon.set(x, y + ICON_HEIGHT[box.kind], z).project(camera);
    prompt.current?.show(box.kind, box.worked, ((1 + right) / 2) * size.width, ((1 - above) / 2) * size.height);
  });

  return [...boxes].map(([id, { group }]) => <primitive key={id} object={group as Object3D} />);
}

/** Whether a key was pressed since somebody last looked. */
function usePress(code: string): RefObject<boolean> {
  const pressed = useRef(false);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.code === code && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) pressed.current = true;
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [code]);
  return pressed;
}
