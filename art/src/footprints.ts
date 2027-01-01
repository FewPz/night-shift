// Writes down what of every piece of furniture is in the way of somebody who walks: bun run footprints
import { join } from "node:path";
import { footprints } from "../../apps/web/src/game/building/furniture/footprints";

const OUTPUT = join(import.meta.dir, "../../packages/shared/src/map/footprints.json");
const all = footprints();
const lines = Object.entries(all).map(([kind, { variants, odd = [] }]) => {
  const list = (name: string, rows: readonly unknown[]) => `    "${name}": [\n${rows.map((row) => `      ${JSON.stringify(row)}`).join(",\n")}\n    ]`;
  return `  "${kind}": {\n${[list("variants", variants), ...(odd.length > 0 ? [list("odd", odd)] : [])].join(",\n")}\n  }`;
});
await Bun.write(OUTPUT, `{\n${lines.join(",\n")}\n}\n`);
console.log(`[footprints] ${lines.length} kinds of furniture`);
