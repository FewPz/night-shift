import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, type Group, type Mesh, type MeshBasicMaterial, type Sprite, SRGBColorSpace } from "three";
import { CEILING, DARK, doorAt, FLED, litAt, outAt, SETS } from "./ending";

const secondsOf = (since: number) => (performance.now() - since) / 1000;

/** Bright in the middle, and nothing at its edge. */
function drawGlow(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const brush = canvas.getContext("2d")!;
  const glow = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, level] of [[0, 1], [0.2, 0.62], [0.45, 0.24], [0.7, 0.07], [1, 0]] as const) glow.addColorStop(at, `rgba(255,255,255,${level})`);
  brush.fillStyle = glow;
  brush.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
function useGlow(): CanvasTexture {
  const glow = useMemo(drawGlow, []);
  useEffect(() => () => glow.dispose(), [glow]);
  return glow;
}

/** The main door: half of how wide it is, how high, and how wide each of its four leaves is. */
const DOOR = { half: 1.5, high: 2.4, leaf: 0.77, frame: 0.055 } as const;
/** So bright that nobody sees what is out there. */
const MORNING = new Color(9, 6.6, 4.1);
const GLARE = new Color(1, 0.78, 0.5);
/** Sheets of light in front of the door, so many metres away. Whoever runs through them is lost in the light bit by bit. */
const SHEETS = [0.12, 0.3, 0.5, 0.72, 0.98, 1.3, 1.7];

/** The main door, which slides open to the morning and shuts again. It stands in front of the one of the building, which never opens. */
export function MainDoor({ since }: { since: number }) {
  const glow = useGlow();
  const sheets = useRef<(Sprite | null)[]>([]);
  const [left, right, light, glare] = [useRef<Group>(null), useRef<Group>(null), useRef<Mesh>(null), useRef<Sprite>(null)];
  useFrame(() => {
    const seconds = secondsOf(since);
    const open = doorAt(seconds);
    for (const [leaf, way] of [[left, -1], [right, 1]] as const) leaf.current!.position.x = way * (DOOR.leaf / 2 + open * (DOOR.leaf - 0.06));
    // When it has shut, the light behind its panes goes out as well.
    const still = seconds < FLED.shuts[1] ? 1 : Math.exp(-3 * (seconds - FLED.shuts[1]));
    (light.current!.material as MeshBasicMaterial).color.copy(MORNING).multiplyScalar((0.35 + 0.65 * open) * still);
    for (const sheet of sheets.current) sheet!.material.opacity = 0.24 * open;
    glare.current!.material.opacity = (0.1 + 0.6 * open) * still;
  });
  return (
    <group position={SETS.fled.at}>
      <mesh ref={light} position={[0, DOOR.high / 2, -0.03]}>
        <planeGeometry args={[2 * DOOR.half, DOOR.high]} />
        <meshBasicMaterial fog={false} />
      </mesh>
      {[-1, 1].map((way) => <group key={way} position={[way * (DOOR.half - DOOR.leaf / 2), 0, 0.02]}><Leaf /></group>)}
      <group ref={left} position={[0, 0, 0.08]}><Leaf /></group>
      <group ref={right} position={[0, 0, 0.08]}><Leaf /></group>
      {SHEETS.map((far, i) => (
        <sprite key={far} ref={(sheet) => void (sheets.current[i] = sheet)} position={[0, 0.7, far]} scale={[3.4, 5, 1]} renderOrder={4}>
          <spriteMaterial map={glow} color="#fff0d8" blending={AdditiveBlending} transparent depthWrite={false} fog={false} />
        </sprite>
      ))}
      <sprite ref={glare} position={[0, 1.25, 0.3]} scale={[8, 6.5, 1]} renderOrder={5}>
        <spriteMaterial map={glow} color={GLARE} blending={AdditiveBlending} transparent depthWrite={false} depthTest={false} fog={false} />
      </sprite>
    </group>
  );
}

function Leaf() {
  const { leaf, high, frame } = DOOR;
  return (
    <>
      {[-1, 1].map((way) => (
        <mesh key={way} castShadow position={[(way * (leaf - frame)) / 2, high / 2, 0]}>
          <boxGeometry args={[frame, high, 0.04]} />
          <meshBasicMaterial color="#050607" />
        </mesh>
      ))}
      {[0.06, high - frame / 2].map((y) => (
        <mesh key={y} castShadow position={[0, y, 0]}>
          <boxGeometry args={[leaf, y < 1 ? 0.12 : frame, 0.04]} />
          <meshBasicMaterial color="#050607" />
        </mesh>
      ))}
      <mesh castShadow position={[0, high / 2, 0]}>
        <planeGeometry args={[leaf - 2 * frame, high]} />
        <meshBasicMaterial color="#0a0d0d" transparent opacity={0.8} side={2} />
      </mesh>
    </>
  );
}

const TUBE = new Color(3.4, 3.9, 3.5);

/** The lamps of the corridor that go out one after the other. */
export function Corridor({ since }: { since: number }) {
  const glow = useGlow();
  const lamps = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const seconds = secondsOf(since);
    const out = outAt(seconds);
    for (const [i, lamp] of lamps.current.entries()) lamp!.visible = i > out || (i === out && (litAt(seconds) === 1 || out > 0 && seconds < DARK.outs[out - 1]! + 0.3));
  });
  const { at, yaw } = SETS.dark;
  return (
    <group position={at} rotation-y={yaw}>
      {DARK.lamps.map((far, i) => (
        <group key={far} position={[0, 0, far]} ref={(lamp) => void (lamps.current[i] = lamp)}>
          <mesh position={[0, CEILING + 0.06, 0]}>
            <boxGeometry args={[0.16, 0.05, 1.2]} />
            <meshBasicMaterial color={TUBE} />
          </mesh>
          <sprite position={[0, CEILING - 0.02, 0]} scale={[2.2, 1.5, 1]}>
            <spriteMaterial map={glow} color="#cfe6d8" opacity={0.5} blending={AdditiveBlending} transparent depthWrite={false} />
          </sprite>
          <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[2.9, 4.4]} />
            <meshBasicMaterial map={glow} color="#5d6f66" opacity={0.4} blending={AdditiveBlending} transparent depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
