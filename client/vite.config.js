import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vite dev/build configuration.
//
// - react(): enables JSX transform + Fast Refresh (instant updates on save).
// - server.proxy: during development the client runs on port 5173 and the
//   API on 3001. Any request the browser makes to /api/* is forwarded to the
//   backend. This means our frontend code can just call "/api/search" with no
//   hardcoded host, and the same code works in production behind nginx.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
