import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/src-tauri/**", "**/maquette/**"] } },
  // Moteurs visés : WebView2 (Windows 10 et 11) et Safari de macOS 13.
  build: { target: ["chrome120", "safari16.4"], outDir: "dist", emptyOutDir: true }
});
