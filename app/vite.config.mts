import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The React client lives in client/ and builds to client-dist/, which src/server.ts serves.
// In development, Vite serves the client and forwards API calls to the Node server on 3000.
const API = `http://localhost:${process.env.PORT || 3000}`;

export default defineConfig({
  root: "client",
  plugins: [react()],
  build: {
    outDir: "../client-dist",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": API,
      "/open": API, // also covers /open-vscode
      "/delete-branches": API,
      "/commit": API,
      "/stage": API,
      "/push": API,
      "/sync-default-branches": API,
    },
  },
});
