import { useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Boxes as BuildingBoxes } from "../boxes/Boxes";
import { type PromptHandle, SearchPrompt } from "../boxes/SearchPrompt";
import type { ViewerPlace } from "./Viewer";

/** Where the number key 0 leads to: one box of each kind, next to each other. */
export const BOX_PLACE: ViewerPlace = { name: "กล่องค้นของ", at: [14.75, 1.6, 27.55], look: [14.62, 0.75, 29.6] };

/** The boxes that can be searched, for the preview page. Open ones can be closed and searched again. */
export function Boxes() {
  const { gl } = useThree();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const prompt = useRef<PromptHandle>(null);

  // The icon belongs to the page, which React cannot reach from inside a canvas.
  useEffect(() => {
    const layer = document.createElement("div");
    gl.domElement.parentElement!.append(layer);
    const root = createRoot(layer);
    root.render(<SearchPrompt ref={prompt} />);
    return () => {
      layer.remove();
      queueMicrotask(() => root.unmount());
    };
  }, [gl]);

  const turn = useCallback((id: string) => setOpen((before) => new Set(before.has(id) ? [...before].filter((other) => other !== id) : [...before, id])), []);
  return <BuildingBoxes open={open} prompt={prompt} onPress={turn} />;
}
