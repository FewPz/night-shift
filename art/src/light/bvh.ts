// A tree of boxes around the triangles of the building, to find out quickly what a ray hits.

export interface Bvh {
  /**
   * Sixteen numbers per node, eight for each of its two halves: lowest corner, link, highest
   * corner and count. A half with a count holds that many triangles from its link on, and the
   * link of any other half is another node.
   */
  nodes: Float32Array<ArrayBuffer>;
  /** The triangles in the order of the tree. */
  order: Uint32Array;
}

const BINS = 16;
const LEAF = 4;

export function buildBvh(corners: Float32Array): Bvh {
  const count = corners.length / 9;
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const nodes = new Float32Array(count * 2 * 8);
  const ints = new Uint32Array(nodes.buffer);
  const low = new Float32Array(count * 3);
  const high = new Float32Array(count * 3);
  const middle = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const a = corners[i * 9 + k]!;
      const b = corners[i * 9 + 3 + k]!;
      const c = corners[i * 9 + 6 + k]!;
      low[i * 3 + k] = Math.min(a, b, c);
      high[i * 3 + k] = Math.max(a, b, c);
      middle[i * 3 + k] = (low[i * 3 + k]! + high[i * 3 + k]!) / 2;
    }
  }

  const bound = (node: number, first: number, total: number) => {
    const at = node * 8;
    for (let k = 0; k < 3; k++) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      for (let i = first; i < first + total; i++) {
        const triangle = order[i]! * 3 + k;
        if (low[triangle]! < min) min = low[triangle]!;
        if (high[triangle]! > max) max = high[triangle]!;
      }
      // A little larger, so that flat boxes are not missed.
      nodes[at + k] = min - 1e-4;
      nodes[at + 4 + k] = max + 1e-4;
    }
    ints[at + 3] = first;
    ints[at + 7] = total;
  };

  let used = 1;
  bound(0, 0, count);
  const todo = [0];
  const binLow = new Float32Array(BINS * 3);
  const binHigh = new Float32Array(BINS * 3);
  const binCount = new Uint32Array(BINS);
  const rightCost = new Float32Array(BINS);
  for (let node = todo.pop(); node !== undefined; node = todo.pop()) {
    const at = node * 8;
    const first = ints[at + 3]!;
    const total = ints[at + 7]!;
    if (total <= LEAF) continue;

    let bestCost = Number.POSITIVE_INFINITY;
    let bestAxis = -1;
    let bestSplit = 0;
    let bestFrom = 0;
    let bestScale = 0;
    for (let axis = 0; axis < 3; axis++) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      for (let i = first; i < first + total; i++) {
        const value = middle[order[i]! * 3 + axis]!;
        if (value < min) min = value;
        if (value > max) max = value;
      }
      if (max - min < 1e-5) continue;
      const scale = BINS / (max - min);
      binLow.fill(Number.POSITIVE_INFINITY);
      binHigh.fill(Number.NEGATIVE_INFINITY);
      binCount.fill(0);
      for (let i = first; i < first + total; i++) {
        const triangle = order[i]! * 3;
        const bin = Math.min(BINS - 1, Math.floor((middle[triangle + axis]! - min) * scale));
        binCount[bin]!++;
        for (let k = 0; k < 3; k++) {
          if (low[triangle + k]! < binLow[bin * 3 + k]!) binLow[bin * 3 + k] = low[triangle + k]!;
          if (high[triangle + k]! > binHigh[bin * 3 + k]!) binHigh[bin * 3 + k] = high[triangle + k]!;
        }
      }
      // Cost of every possible cut, first from the right and then from the left.
      let [ax, ay, az, bx, by, bz, sum] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, 0];
      const grow = (bin: number) => {
        ax = Math.min(ax, binLow[bin * 3]!);
        ay = Math.min(ay, binLow[bin * 3 + 1]!);
        az = Math.min(az, binLow[bin * 3 + 2]!);
        bx = Math.max(bx, binHigh[bin * 3]!);
        by = Math.max(by, binHigh[bin * 3 + 1]!);
        bz = Math.max(bz, binHigh[bin * 3 + 2]!);
        sum += binCount[bin]!;
        return sum === 0 ? 0 : ((bx - ax) * (by - ay) + (by - ay) * (bz - az) + (bz - az) * (bx - ax)) * sum;
      };
      for (let bin = BINS - 1; bin > 0; bin--) rightCost[bin] = grow(bin);
      [ax, ay, az, bx, by, bz, sum] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, 0];
      for (let bin = 0; bin < BINS - 1; bin++) {
        const cost = grow(bin) + rightCost[bin + 1]!;
        if (sum > 0 && sum < total && cost < bestCost) {
          bestCost = cost;
          bestAxis = axis;
          bestSplit = bin + 1;
          bestFrom = min;
          bestScale = scale;
        }
      }
    }
    if (bestAxis < 0) continue;

    let left = first;
    let right = first + total - 1;
    while (left <= right) {
      const triangle = order[left]!;
      const bin = Math.min(BINS - 1, Math.floor((middle[triangle * 3 + bestAxis]! - bestFrom) * bestScale));
      if (bin < bestSplit) left++;
      else {
        order[left] = order[right]!;
        order[right--] = triangle;
      }
    }
    const leftTotal = left - first;
    if (leftTotal === 0 || leftTotal === total) continue;
    const child = used;
    used += 2;
    bound(child, first, leftTotal);
    bound(child + 1, left, total - leftTotal);
    ints[at + 3] = child;
    ints[at + 7] = 0;
    todo.push(child, child + 1);
  }

  // Every node takes in the boxes of its two halves, so that they are read together.
  const numbers = new Uint32Array(used);
  let inner = 0;
  for (let node = 0; node < used; node++) if (ints[node * 8 + 7] === 0) numbers[node] = inner++;
  const paired = new Float32Array(inner * 16);
  const links = new Uint32Array(paired.buffer);
  for (let node = 0; node < used; node++) {
    if (ints[node * 8 + 7] !== 0) continue;
    const child = ints[node * 8 + 3]!;
    for (const half of [0, 1]) {
      const from = (child + half) * 8;
      const to = numbers[node]! * 16 + half * 8;
      paired.set(nodes.subarray(from, from + 8), to);
      if (ints[from + 7] === 0) links[to + 3] = numbers[child + half]!;
    }
  }
  return { nodes: paired, order };
}
