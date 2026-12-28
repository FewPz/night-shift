import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Sprite, SRGBColorSpace, Vector3 } from "three";

const WIDTH = 512;
const HEIGHT = 96;
/** Metres. A name that is closer than `near` gets no larger on the screen, so that nobody's name hides what they work on together. */
const SIZE = { wide: 1.6, near: 4 };
const at = new Vector3();

export function NameTag({ name }: { name: string }) {
  const texture = useMemo(() => drawName(name), [name]);
  useEffect(() => () => texture.dispose(), [texture]);
  const tag = useRef<Sprite>(null);
  useFrame(({ camera }) => {
    const wide = SIZE.wide * Math.min(1, (tag.current?.getWorldPosition(at).distanceTo(camera.position) ?? 0) / SIZE.near);
    tag.current?.scale.set(wide, (wide * HEIGHT) / WIDTH, 1);
  });

  return (
    <sprite ref={tag} position={[0, 2.05, 0]}>
      <spriteMaterial map={texture} transparent depthWrite={false} fog={false} />
    </sprite>
  );
}

function drawName(name: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = '600 44px "Leelawadee UI", "Noto Sans Thai", Thonburi, sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = 8;
    context.strokeStyle = "rgba(0, 0, 0, 0.8)";
    context.fillStyle = "#f2f5f8";
    context.strokeText(name, WIDTH / 2, HEIGHT / 2, WIDTH - 16);
    context.fillText(name, WIDTH / 2, HEIGHT / 2, WIDTH - 16);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
