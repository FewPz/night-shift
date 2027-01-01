// The part of the tool that runs in a browser, because that can paint. It is added to the page of the picture studio.
import { frame, ground, MIDDLE, path, SIZE } from "./frame";
import { ITEM_INK, ITEM_LAMP, ITEM_PICTURES, type ItemPicture } from "./items";
import { type Panel, PANELS, type Place, type View } from "./panels";
import { type Paint, PICTURES, type Pose } from "./pictures";
import { PIECES } from "./pieces";
import { PINS } from "./pins";
import { blurred, comicGround, comicPeople, inked, newCanvas, newField, plateOf, printed, step, worn } from "./plate";

/** What that page offers, see `apps/web/preview/studio.tsx`. */
declare const studio: {
  stage: { frames: number; lamp: unknown };
  view: { group: { visible: boolean } };
  scene: { background: unknown; fog: unknown };
  renderer: { domElement: HTMLCanvasElement };
  camera: { fov: number; updateProjectionMatrix(): void; updateMatrixWorld(): void; lookAt(...at: Place): void; position: Vector };
  show(model: string, at: readonly number[], turn: number, state: Pose["state"]): Promise<void>;
  look(from: Pose["camera"], to: Pose["to"]): void;
  light(from: Pose["lamp"], to: Pose["to"]): void;
  alone(bald?: boolean): void;
  add(model: string, at: Place, turn: number, state: Pose["state"], turns?: Record<string, Place>): Promise<void>;
  shine(from: Place, to: Place, color: string, bright: number): void;
  clear(): void;
};
interface Vector {
  x: number;
  y: number;
  set(...at: Place): Vector;
  clone(): Vector;
  project(camera: unknown): Vector;
}

/** Side of the picture of an item, in pixels. */
const ITEM_SIZE = 192;
/** The night around the building. It is gone after somebody was photographed in front of nothing. */
const { background, fog } = studio.scene;

/** What the camera sees after a few frames. */
async function seen(): Promise<HTMLCanvasElement> {
  const { frames } = studio.stage;
  await new Promise<void>((done) => {
    const wait = () => (studio.stage.frames > frames + 12 ? done() : requestAnimationFrame(wait));
    wait();
  });
  return studio.renderer.domElement;
}

/** A model in front of nothing, lit from one side. It stands in a common room, whose lamps are dim enough. */
async function photograph({ model, state, camera, to, wide, lamp, bald }: Pose): Promise<HTMLCanvasElement> {
  await studio.show(model, [3, 4.8, 8], 0, state);
  studio.look(camera, to);
  studio.light(lamp, to);
  studio.alone(bald);
  studio.camera.fov = wide;
  studio.camera.updateProjectionMatrix();
  return seen();
}

/** The ground of a panel, and the people in front of it. They are apart, so that they can move, and reach over its edge. */
async function comic({ size: [width, height], at: [x, y, z], camera, to, wide, people, lamps, room, tones, behind, front }: Panel): Promise<Record<string, string>> {
  const { stage, view: building, scene, camera: lens } = studio;
  const place = ([a, b, c]: Place): Place => [x + a, y + b, z + c];
  const side = Math.max(width, height);
  const cut = (canvas: HTMLCanvasElement, quality: number) => {
    const [whole, brush] = newCanvas(width, height);
    brush.drawImage(canvas, (width - side) / 2, (height - side) / 2);
    return whole.toDataURL("image/webp", quality);
  };
  lens.position.set(...place(camera));
  lens.lookAt(...place(to));
  lens.fov = wide;
  lens.updateProjectionMatrix();
  lens.updateMatrixWorld();
  // The torch itself is not needed.
  stage.lamp = [lens.position.clone().set(0, 900, 0), lens.position.clone().set(0, 901, 0)];
  const view: View = (at) => {
    const { x, y } = lens.position.clone().set(...place(at)).project(lens);
    return [(0.5 + x / 2) * side, (0.5 - y / 2) * side];
  };
  const shine = (all: Panel["lamps"]) => all.forEach(({ from, to, color = "#fff3df", bright = 1 }) => studio.shine(place(from), place(to), color, bright));

  studio.clear();
  building.group.visible = true;
  Object.assign(scene, { background, fog });
  if (room) shine(room);
  const ground = comicGround(room && await seen(), side, tones, (brush) => behind?.(brush, view, side));
  studio.clear();

  for (const { model, at, turn, state, turns } of people) await studio.add(model, place(at), turn, state, turns);
  shine(lamps);
  building.group.visible = false;
  scene.background = scene.fog = null;
  const cast = comicPeople(await seen(), side);
  front?.(cast.getContext("2d")!, view, side);
  return { "": cut(ground, 0.8), "-front": cut(cast, 0.86) };
}

const saved = (canvas: HTMLCanvasElement, width: number, height = width): string => {
  const [small, brush] = newCanvas(Math.round(width), Math.round(height));
  brush.imageSmoothingQuality = "high";
  brush.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL("image/webp", 0.9);
};

/** One thing by itself, with a dark rim, so that it can be read in front of anything. */
async function itemOf({ model: name, camera, to, wide, lamp = ITEM_LAMP, ink, leans = 0 }: ItemPicture): Promise<HTMLCanvasElement> {
  const model = await photograph({ model: name, state: { seconds: 0.1 }, camera, to, wide, lamp });
  const [whole, pen] = newCanvas(SIZE);
  pen.imageSmoothingQuality = "high";
  pen.translate(SIZE / 2, SIZE / 2);
  pen.rotate((leans * Math.PI) / 180);
  pen.drawImage(model, -SIZE / 2, -SIZE / 2, SIZE, SIZE);
  const { light, mask } = plateOf(whole, SIZE, 1);
  const near = blurred(mask, 9);
  const rim = newField(SIZE, (x, y) => step(0.06, 0.16, near.values[y * SIZE + x]!));
  const [canvas, brush] = newCanvas(SIZE);
  brush.drawImage(printed(newField(SIZE), rim), 0, 0);
  brush.drawImage(printed(inked(light, mask, { ...ITEM_INK, ...ink }), mask), 0, 0);
  return canvas;
}

/** Makes one picture, or both layers of a panel. They come as data URLs, by what is added to the name. */
async function draw(name: string): Promise<Record<string, string>> {
  const panel = PANELS[name];
  if (panel) return comic(panel);
  const piece = PIECES[name] ?? PINS[name];
  if (piece) {
    const [canvas, brush] = newCanvas(piece.width, piece.height);
    piece.paint(brush);
    return { "": saved(piece.wear ? worn(canvas, piece.wear) : canvas, piece.width * piece.scale, piece.height * piece.scale) };
  }
  const item = ITEM_PICTURES[name];
  if (item) return { "": saved(await itemOf(item), ITEM_SIZE) };
  const { pose, ink, behind, over, ground: paint, front, heavy, size } = PICTURES[name]!;
  const model = await photograph(pose);
  const [whole, pen] = newCanvas(SIZE);
  pen.imageSmoothingQuality = "high";
  behind?.(pen);
  pen.drawImage(model, 0, 0, SIZE, SIZE);
  over?.(pen);
  const { light, mask } = plateOf(whole, SIZE, ink.blue ?? 1);

  const [canvas, brush] = newCanvas(SIZE);
  const add = (what?: Paint) => {
    if (!what) return;
    const [layer, own] = newCanvas(SIZE);
    what(own);
    brush.drawImage(worn(layer, { eaten: 0.24, shift: 1.6 }), 0, 0);
  };
  ground(brush);
  add(paint);
  brush.drawImage(frame(heavy), 0, 0);
  // Below the middle the frame cuts it off, and above it nothing does.
  brush.save();
  path(brush, -9 * heavy);
  brush.rect(0, 0, SIZE, MIDDLE[1]);
  brush.clip();
  brush.drawImage(printed(inked(light, mask, ink), mask), 0, 0);
  brush.restore();
  add(front);
  return { "": saved(canvas, size) };
}
Object.assign(window, { draw });
