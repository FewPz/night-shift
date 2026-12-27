export interface Box {
  w: number;
  h: number;
}
export interface Placed {
  page: number;
  x: number;
  y: number;
}
interface Free extends Box {
  x: number;
  y: number;
}

/** Lays boxes out on square pages. Gives up when they do not fit. */
export function packBoxes(boxes: readonly Box[], size: number, pages: number): Placed[] | undefined {
  const orders: ((a: Box, b: Box) => number)[] = [
    (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
    (a, b) => b.w * b.h - a.w * a.h,
    (a, b) => b.h - a.h || b.w - a.w,
    (a, b) => b.w - a.w || b.h - a.h,
  ];
  for (const order of orders) {
    const placed = tryOrder(boxes, order, size, pages);
    if (placed) return placed;
  }
  return undefined;
}

function tryOrder(boxes: readonly Box[], order: (a: Box, b: Box) => number, size: number, pages: number): Placed[] | undefined {
  const spaces: Free[][] = Array.from({ length: pages }, () => [{ x: 0, y: 0, w: size, h: size }]);
  const placed: Placed[] = [];
  const queue = boxes.map((box, i) => ({ ...box, i })).sort(order);
  for (const { w, h, i } of queue) {
    // Goes where the least is left over beside it.
    let best: (Placed & { rest: number }) | undefined;
    spaces.forEach((free, page) => {
      for (const space of free) {
        if (space.w < w || space.h < h) continue;
        const rest = Math.min(space.w - w, space.h - h) + page * 0.01;
        if (!best || rest < best.rest) best = { page, x: space.x, y: space.y, rest };
      }
    });
    if (!best) return undefined;
    const { page, x, y } = best;
    placed[i] = { page, x, y };
    spaces[page] = cut(spaces[page]!, { x, y, w, h });
  }
  return placed;
}

/** Takes a box out of the free spaces, which may overlap each other. */
function cut(spaces: readonly Free[], taken: Free): Free[] {
  const parts = spaces.flatMap((space): Free[] => {
    const [right, bottom] = [space.x + space.w, space.y + space.h];
    const [endX, endY] = [taken.x + taken.w, taken.y + taken.h];
    if (taken.x >= right || endX <= space.x || taken.y >= bottom || endY <= space.y) return [space];
    return [
      { x: space.x, y: space.y, w: taken.x - space.x, h: space.h },
      { x: endX, y: space.y, w: right - endX, h: space.h },
      { x: space.x, y: space.y, w: space.w, h: taken.y - space.y },
      { x: space.x, y: endY, w: space.w, h: bottom - endY },
    ].filter(({ w, h }) => w > 0 && h > 0);
  });
  const inside = (a: Free, b: Free) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  return parts.filter((part, i) => !parts.some((other, k) => k !== i && inside(part, other) && (k < i || !inside(other, part))));
}
