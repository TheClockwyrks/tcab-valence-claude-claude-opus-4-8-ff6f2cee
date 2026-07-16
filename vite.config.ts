import { defineConfig } from "vite";

// `base: "./"` is required: the built site is served from a per-run sub-path, so every
// emitted JS/CSS/asset URL must resolve relative to the page rather than the origin root.
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    assetsInlineLimit: 0,
    target: "es2022",
  },
});
