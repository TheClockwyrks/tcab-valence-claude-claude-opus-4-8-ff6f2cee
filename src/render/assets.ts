/**
 * Asset loading (specs/assets.md).
 *
 * Every produced file is pulled in through a Vite glob, so the bundler emits it and hands
 * back a **page-relative** URL. Nothing here ever builds a root-absolute `/…` URL — the
 * built site is served from a per-run sub-path, and a leading `/` would 404 there.
 */
import type { ParticleSystem } from "@test-cabinet/particle-runtime";

const pngUrls = import.meta.glob("../../assets/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const fxSystems = import.meta.glob("../../assets/fx/*.json", { eager: true }) as Record<
  string,
  { default: ParticleSystem }
>;

const wavUrls = import.meta.glob("../../assets/audio/*.wav", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

/** `assets/towers/beam/base.png` → the bundled URL. */
const urlFor = (rec: Record<string, string>, rel: string): string | undefined =>
  rec[`../../assets/${rel}`];

export const wavUrl = (name: string): string | undefined => urlFor(wavUrls, `audio/${name}`);

export const systemFor = (name: string): ParticleSystem | undefined =>
  fxSystems[`../../assets/fx/${name}.json`]?.default;

export const fxNames = (): string[] =>
  Object.keys(fxSystems).map((k) => k.replace("../../assets/fx/", "").replace(".json", ""));

const images = new Map<string, HTMLImageElement>();

/** A loaded sprite, or `undefined` if the asset is absent. Never throws mid-render. */
export const img = (rel: string): HTMLImageElement | undefined => images.get(rel);

/** Every produced sprite path the build bundled, relative to `assets/`. */
export const spritePaths = (): string[] =>
  Object.keys(pngUrls).map((k) => k.replace("../../assets/", ""));

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`failed to load ${url}`));
    im.src = url;
  });
}

/** Decode every produced sprite up front, so the board never pops in mid-round. */
export async function loadSprites(): Promise<void> {
  await Promise.all(
    Object.entries(pngUrls).map(async ([key, url]) => {
      const rel = key.replace("../../assets/", "");
      try {
        images.set(rel, await loadImage(url));
      } catch {
        // A missing sprite must not take the game down; the draw helpers skip absent art.
      }
    }),
  );
}

/**
 * A numbered animation cycle, e.g. `frames("matter/boss/boss", 8)` →
 * `matter/boss/boss_00.png` … `boss_07.png`.
 */
export function frames(prefix: string, count: number): HTMLImageElement[] {
  const out: HTMLImageElement[] = [];
  for (let i = 0; i < count; i++) {
    const im = img(`${prefix}_${String(i).padStart(2, "0")}.png`);
    if (im) out.push(im);
  }
  return out;
}
