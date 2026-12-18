import { existsSync } from "node:fs";
import { defineConfig } from "vite";
const tw = existsSync("node_modules/tailwindcss");
export default defineConfig({
  server: { proxy: { "/api": "http://127.0.0.1:8780" } },
  css: {
    postcss: {
      plugins: tw
        ? [(await import("tailwindcss")).default({ content: ["./src/*.tsx"] })]
        : [],
    },
  },
  resolve: {
    alias: {
      "lab-chart": existsSync("node_modules/chart.js")
        ? "chart.js/auto"
        : "/src/offline.js",
    },
  },
});
