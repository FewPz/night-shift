import { defineConfig } from "vite";

// Temporary: shows furniture models on their own. vite --config preview/models.config.ts
export default defineConfig({
  root: import.meta.dirname,
  cacheDir: "../node_modules/.vite-models",
  server: { port: 3102, strictPort: true, hmr: false },
  worker: { format: "es" },
});
