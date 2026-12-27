import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { join } from "node:path";
import { defineConfig } from "vite";

// Temporary, like the page itself: vite build --config preview/studio.config.ts --outDir <folder>
export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteReact(), tailwindcss()],
  worker: { format: "es" },
  build: {
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      input: join(import.meta.dirname, "studio.html"),
      output: {
        // Models keep their names, so that the picture tool can put other ones in their place.
        assetFileNames: ({ originalFileNames }) => (originalFileNames.some((file) => /assets[\\/]figures[\\/]/.test(file)) ? "figures/[name][extname]" : "assets/[name]-[hash][extname]"),
      },
    },
  },
});
