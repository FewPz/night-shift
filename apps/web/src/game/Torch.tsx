import { useFrame } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { CanvasTexture, ShaderChunk, SRGBColorSpace, type SpotLight } from "three";

/** How bright the middle of the beam would be one metre away, if nobody's eyes adapted to it. */
const BRIGHTNESS = 165;
/**
 * Light really falls off with the square of the distance. Eyes and cameras adapt to that, and a
 * little less of it keeps near walls from turning white while the far end of a hall can be seen.
 */
const FALL_OFF = 1.45;
/** What eyes take away close by. Without it nobody could read a white notice by torchlight. */
const ADAPTED = 5;

// three.js has no such lamp, so the torch is told from the others by its fall-off.
const THEIRS = "max( pow( lightDistance, decayExponent ), 0.01 )";
const OURS = `( ${THEIRS} + ( abs( decayExponent - ${FALL_OFF} ) < 0.001 ? ${ADAPTED.toFixed(1)} : 0.0 ) )`;
if (!ShaderChunk.lights_pars_begin.includes(OURS)) {
  if (!ShaderChunk.lights_pars_begin.includes(THEIRS)) throw new Error("three.js dims its lamps in another way now");
  ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(THEIRS, OURS);
}
/** Half of the angle that the light of a torch fills, in radians. */
const ANGLE = 0.47;
/** Seconds that the bulb needs to come on, and to fade. */
const WARM_UP = 0.05;
const COOL_DOWN = 0.12;

/** What the lens of a cheap torch does to its light: a bright middle, rings, and a little dirt. */
function drawBeam(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const brush = canvas.getContext("2d")!;
  const half = size / 2;
  const glow = brush.createRadialGradient(half, half, 0, half, half, half);
  // Pictures store brightness the way screens show it, so these are lighter than they sound.
  for (const [at, level] of [[0, 255], [0.16, 250], [0.24, 206], [0.3, 190], [0.36, 198], [0.42, 168], [0.62, 142], [0.7, 150], [0.76, 118], [0.9, 70], [1, 0]] as const) {
    glow.addColorStop(at, `rgb(${level} ${Math.round(level * 0.985)} ${Math.round(level * (0.9 + 0.06 * (1 - at)))})`);
  }
  brush.fillStyle = glow;
  brush.fillRect(0, 0, size, size);
  brush.globalAlpha = 0.1;
  brush.strokeStyle = brush.fillStyle = "#000";
  for (const [x, y, r] of [[0.36, 0.3, 5], [0.63, 0.58, 8], [0.7, 0.33, 3.5], [0.42, 0.7, 6]] as const) {
    brush.beginPath();
    brush.arc(x * size, y * size, r, 0, Math.PI * 2);
    brush.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

interface TorchProps {
  light: RefObject<SpotLight | null>;
  startsOn?: boolean;
  color?: string;
  /** Before a match nobody holds it. It hangs somewhere, always shines like this, and F does nothing. */
  hangs?: { color: string; brightness: number; angle: number };
  /** Nothing of its light gets out right now. */
  covered?: RefObject<boolean>;
  /** How much of its light it gives where it hangs, from 0 to 1. */
  share?: RefObject<number>;
}

/**
 * The light in the player's hand. Where it is held and what it points at is up to whoever has the `light`.
 */
export function Torch({ light, startsOn = false, color = "#fff3df", hangs, covered, share }: TorchProps) {
  const on = useRef(startsOn);
  const beam = useMemo(drawBeam, []);
  useEffect(() => () => beam.dispose(), [beam]);
  // Drawn once in the dark, so that the first press does not have to wait for new shaders.
  useEffect(() => {
    if (light.current) light.current.shadow.needsUpdate = true;
  }, [light]);

  useEffect(() => {
    if (hangs) return;
    const press = (event: KeyboardEvent) => {
      if (event.code === "KeyF" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) on.current = !on.current;
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [hangs]);

  useFrame((_, delta) => {
    const lamp = light.current;
    if (!lamp) return;
    const wanted = hangs ? hangs.brightness * (share?.current ?? 1) : (on.current && !covered?.current ? BRIGHTNESS : 0);
    const change = (Math.max(BRIGHTNESS, hangs?.brightness ?? 0) * delta) / (wanted > lamp.intensity ? WARM_UP : COOL_DOWN);
    lamp.intensity += Math.max(-change, Math.min(change, wanted - lamp.intensity));
    // It stays in the scene when it is off, because three.js would build every shader again
    // for another number of lamps. Only its shadows are not drawn then.
    lamp.shadow.autoUpdate = lamp.intensity > 0;
  });

  return (
    <spotLight
      ref={light}
      color={hangs?.color ?? color}
      map={beam}
      intensity={0}
      distance={38}
      decay={FALL_OFF}
      angle={hangs?.angle ?? ANGLE}
      penumbra={0.35}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-near={0.12}
    />
  );
}
