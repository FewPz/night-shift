import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type Group, CanvasTexture, MathUtils, type Mesh, type MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Recoveries, Recovery } from "../match/recoveries";
import { drawSomebody, fontOf } from "../things/card-view";

/** As many as can go on at the same time: somebody has to carry the card of everybody who has died. */
const MOST = 2;
/** How large their pictures are, and seconds between two of them. */
const [WIDE, HIGH, PAUSE] = [640, 400, 0.08];
/** In front of the picture that is on the screen already, in metres. */
const RAISED = 0.035;
/** Seconds in which it comes and goes, and after which nothing is left of it when somebody has come out. */
const [FADES, ENDS] = [0.25, 2.6];

/** What the screens show on which somebody is brought back. */
export function RecoveryScreens({ recoveries }: { recoveries: Recoveries }) {
  const all = useRef<Group>(null);
  const [screens] = useState(() => Array.from({ length: MOST }, () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [WIDE, HIGH];
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { brush: canvas.getContext("2d")!, texture, drawn: 0 };
  }));
  useEffect(() => () => screens.forEach(({ texture }) => texture.dispose()), [screens]);
  useFrame(({ clock }, delta) => {
    const shown = recoveries.shown();
    screens.forEach((one, i) => {
      const mesh = all.current!.children[i] as Mesh;
      const material = mesh.material as MeshBasicMaterial;
      const recovery = shown[i];
      const isOver = !recovery || (recovery.state === "returns" && recovery.since > ENDS) || (recovery.state === "fails" && recovery.since > 1.2);
      material.opacity = MathUtils.clamp(material.opacity + (isOver ? -delta : delta) / FADES, 0, 1);
      mesh.visible = material.opacity > 0;
      if (!recovery) return;
      const { middle: { x, y, z }, turn, size } = recovery.screen;
      const angle = (turn * Math.PI) / 180;
      mesh.position.set(x + Math.sin(angle) * RAISED, y, z + Math.cos(angle) * RAISED);
      mesh.rotation.y = angle;
      mesh.scale.set(size[0], size[1], 1);
      if (clock.elapsedTime - one.drawn < PAUSE) return;
      one.drawn = clock.elapsedTime;
      draw(one.brush, recovery, size[0] / size[1]);
      one.texture.needsUpdate = true;
    });
  });
  return (
    <group ref={all}>
      {screens.map(({ texture }, i) => (
        <mesh key={i} renderOrder={3}>
          <planeGeometry />
          <meshBasicMaterial map={texture} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

const TITLES = { recovers: "กำลังกู้คืนผู้ใช้…", returns: "กู้คืนผู้ใช้สำเร็จ", fails: "การกู้คืนหยุดกลางคัน" } as const;

/** `shape` is how many times as wide as high the screen is. Nothing on it is stretched. */
function draw(brush: CanvasRenderingContext2D, { state, share, since }: Recovery, shape: number): void {
  const [ink, dim, ground] = state === "fails" ? ["#ff9c8c", "#7d2f2a", "#1b0705"] : ["#a5f3ff", "#1d6c8a", "#031420"];
  brush.setTransform(1, 0, 0, 1, 0, 0);
  brush.fillStyle = ground;
  brush.fillRect(0, 0, WIDE, HIGH);
  brush.fillStyle = state === "fails" ? "#260b08" : "#06202f";
  for (let y = 0; y < HIGH; y += 6) brush.fillRect(0, y, WIDE, 2);
  // Everything else is as high as the screen, and as wide as it would be there.
  const narrow = WIDE / HIGH / shape;
  brush.setTransform(narrow, 0, 0, 1, (WIDE * (1 - narrow)) / 2, 0);

  if (state === "returns") {
    // Light spreads from the middle, where they come out.
    for (let i = 0; i < 4; i++) {
      const far = ((since * 0.7 + i / 4) % 1) * 330;
      brush.strokeStyle = `rgb(120 235 255 / ${(0.75 * (1 - far / 330)).toFixed(3)})`;
      brush.lineWidth = 9;
      brush.strokeRect(WIDE / 2 - far * 1.3, 225 - far * 0.8, far * 2.6, far * 1.6);
    }
    const glow = brush.createRadialGradient(WIDE / 2, 240, 0, WIDE / 2, 240, 260);
    glow.addColorStop(0, "rgb(200 250 255 / 0.95)");
    glow.addColorStop(1, "rgb(60 190 235 / 0)");
    brush.fillStyle = glow;
    brush.fillRect(0, 0, WIDE, HIGH);
  } else drawSomebody(brush, 235, 82, 170, 200, 0.12 + 0.88 * share);

  brush.fillStyle = ink;
  brush.textAlign = "center";
  brush.textBaseline = "middle";
  brush.font = `700 46px ${fontOf()}`;
  brush.fillText(TITLES[state], WIDE / 2, 44);
  if (state === "returns") return;
  brush.strokeStyle = ink;
  brush.lineWidth = 4;
  brush.strokeRect(90, 304, 460, 34);
  brush.fillStyle = dim;
  brush.fillRect(96, 310, 448, 22);
  brush.fillStyle = ink;
  // The bar is made of squares as well.
  for (let i = 0; i < Math.floor(share * 28); i++) brush.fillRect(97 + i * 16, 311, 13, 20);
  brush.font = `600 30px ${fontOf()}`;
  brush.fillText(`${Math.floor(share * 100)}%`, WIDE / 2, 366);
}
