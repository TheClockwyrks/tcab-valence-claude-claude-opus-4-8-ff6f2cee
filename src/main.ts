import { App } from "./app";

const canvas = document.getElementById("stage") as HTMLCanvasElement | null;
const boot = document.getElementById("boot");

async function main() {
  if (!canvas) throw new Error("stage canvas is missing");
  const app = new App(canvas);
  await app.start();
  boot?.remove();
  // A verification handle, so the Playwright checks in `tools/` can drive the real build
  // and stage the exact situations the specs call out (a late round, a boss, a chosen
  // unit) instead of grinding 20 rounds to reach them. It reads and drives the same
  // simulation the player does — it adds no mechanic and changes no rule.
  (window as unknown as { __valence: App }).__valence = app;
}

void main();
