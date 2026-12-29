import { useEffect, useRef } from "react";

/** Where the mouse is, from -1 to 1 in both directions. Fingers do not move the camera. */
export function usePointer() {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const follow = ({ pointerType, clientX, clientY }: PointerEvent) => {
      if (pointerType === "mouse") pointer.current = { x: (clientX / innerWidth) * 2 - 1, y: 1 - (clientY / innerHeight) * 2 };
    };
    window.addEventListener("pointermove", follow);
    return () => window.removeEventListener("pointermove", follow);
  }, []);
  return pointer;
}
