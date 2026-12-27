import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

const WIDTH = 512;
const HEIGHT = 96;

export function NameTag({ name }: { name: string }) {
  const texture = useMemo(() => drawName(name), [name]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite position={[0, 2.05, 0]} scale={[1.6, (1.6 * HEIGHT) / WIDTH, 1]}>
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
