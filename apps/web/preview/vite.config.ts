import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Temporary, like the pages themselves: vite build --config preview/vite.config.ts --outDir <folder>
export default defineConfig({
  root: import.meta.dirname,
  plugins: [viteReact(), tailwindcss()],
  worker: { format: "es" },
  // Nobody can ever answer at these addresses. The pages work without a server.
  define: {
    "import.meta.env.VITE_API_URL": JSON.stringify("https://api.invalid"),
    "import.meta.env.VITE_GAME_SERVER_URL": JSON.stringify("https://game.invalid"),
  },
  build: {
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: ["index.html", "menu.html"].map((page) => join(import.meta.dirname, page)) },
  },
});
