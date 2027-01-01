import type { Look, Role } from "@night-shift/shared";
import { Canvas } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useState, useSyncExternalStore } from "react";
import { CustomToneMapping, HalfFloatType } from "three";
import { HAZE } from "../building/grade";
import { Stage } from "../menu/Stage";

/** How many pixels are drawn at most. A computer that cannot keep up gets the next number. */
const PIXELS = [3.2e6, 1.7e6, 0.9e6] as const;
/** Pixels for each one of the page. More than the screen has make thin lines calm. */
const SHARPEST = 1.5;

const onResize = (changed: () => void) => {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
};
const onCalm = (changed: () => void) => {
  const wish = matchMedia("(prefers-reduced-motion: reduce)");
  wish.addEventListener("change", changed);
  return () => wish.removeEventListener("change", changed);
};

/** Without WebGL, or when something cannot be loaded, the still picture behind the scene stays what it is. */
class OrNothing extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The lifts on the second floor at 02:14. Fades in over `Backdrop`, which shows the same view, as soon as it can be drawn. */
export default function MenuScene({ role, look, beside }: { role: Role; look: Look; beside: boolean }) {
  const [state, setState] = useState<"loading" | "live" | "lost">("loading");
  const [slower, setSlower] = useState(0);
  const area = useSyncExternalStore(onResize, () => innerWidth * innerHeight);
  const calm = useSyncExternalStore(onCalm, () => matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (state === "lost") return null;
  const live = state === "live";
  return (
    <div aria-hidden className={`absolute inset-0 transition-opacity duration-1000 ${live ? "" : "opacity-0"}`}>
      <OrNothing>
        <Canvas
          shadows="percentage"
          dpr={Math.min(SHARPEST, Math.sqrt(PIXELS[slower]! / area))}
          frameloop={calm && live ? "demand" : "always"}
          camera={{ near: 0.5, far: 90 }}
          // Computers without a graphics card would need a second for every picture.
          gl={{ toneMapping: CustomToneMapping, outputBufferType: HalfFloatType, failIfMajorPerformanceCaveat: true }}
          onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setState("lost"))}
        >
          <color attach="background" args={["#05070b"]} />
          <fogExp2 attach="fog" args={[HAZE.color, HAZE.density]} />
          <Suspense>
            <Stage role={role} look={look} beside={beside} calm={calm} onLive={() => setState("live")} onSlow={() => setSlower(Math.min(slower + 1, PIXELS.length - 1))} />
          </Suspense>
        </Canvas>
      </OrNothing>
    </div>
  );
}
