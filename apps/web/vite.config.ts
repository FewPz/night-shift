import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // The api only accepts WEB_ORIGIN, so fail instead of moving to another port.
  server: { port: 3000, strictPort: true },
  // The React plugin must come after the Start plugin.
  plugins: [tanstackStart(), viteReact(), tailwindcss()],
});
