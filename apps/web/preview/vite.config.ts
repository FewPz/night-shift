import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Temporary, like the page itself: vite build --config preview/vite.config.ts --outDir <folder>
export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteReact(), tailwindcss()],
  worker: { format: "es" },
  build: { emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
