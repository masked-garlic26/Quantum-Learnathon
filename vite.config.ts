/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";

/** npm run dev also starts the one Node program (the bank and its /api), once. */
function relockServer(): Plugin {
  return {
    name: "relock-server",
    apply: "serve",
    async configureServer() {
      if (process.env.VITEST) return;
      const g = globalThis as { __relockServer?: boolean };
      if (g.__relockServer) return;
      g.__relockServer = true;
      const { startServer } = await import("./server/index.mjs");
      startServer().catch(() => {});
    },
  };
}

// Always 127.0.0.1: "localhost" can resolve to IPv6 and fail (section 12).
export default defineConfig({
  plugins: [react(), relockServer()],
  server: {
    host: "127.0.0.1",
    port: 5273,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:4273",
    },
  },
  preview: { host: "127.0.0.1" },
  test: {
    include: ["src/**/*.test.{ts,tsx,js,mjs}", "server/**/*.test.{js,mjs}"],
  },
});
