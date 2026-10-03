import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  server: {
    port: 5173,
    // The backend runs separately on :3000. Proxying keeps /api same-origin,
    // so the session cookie works exactly as it does behind nginx in production.
    proxy: { "/api": "http://localhost:3000" },
  },
});
