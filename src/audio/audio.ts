/**
 * Audio (specs/assets.md): the produced `.wav`s, decoded and played through Web Audio.
 *
 * Nothing starts before the player interacts — browsers block autoplay — so the context is
 * created on the first gesture and the music bed starts there.
 */
import { wavUrl } from "../render/assets";

export type Cue =
  | "shot" | "strip" | "bond_snap" | "nuclear_crack"
  | "neutralize" | "build" | "leak_alarm" | "reveal";

const CUES: Cue[] = [
  "shot", "strip", "bond_snap", "nuclear_crack", "neutralize", "build", "leak_alarm", "reveal",
];

/** Per-cue gain, on top of the levels the produced files ship at. */
const GAIN: Record<Cue, number> = {
  shot: 0.13,
  strip: 0.2,
  bond_snap: 0.4,
  nuclear_crack: 0.55,
  neutralize: 0.3,
  build: 0.5,
  leak_alarm: 0.6,
  reveal: 0.35,
};

/** A cue fired more often than this (seconds) in a busy frame is coalesced. */
const THROTTLE: Partial<Record<Cue, number>> = {
  shot: 0.055,
  strip: 0.045,
  neutralize: 0.04,
  bond_snap: 0.05,
  nuclear_crack: 0.07,
};

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private music: AudioBufferSourceNode | null = null;
  private lastAt = new Map<string, number>();
  private started = false;

  muted = false;

  /** Called from the first real user gesture. Safe to call repeatedly. */
  async start(): Promise<void> {
    if (this.started) {
      if (this.ctx?.state === "suspended") await this.ctx.resume();
      return;
    }
    this.started = true;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.55;
      this.musicGain.connect(this.master);
      await this.decodeAll();
      this.startMusic();
    } catch {
      // No audio device / blocked context: the game stays fully playable in silence.
      this.ctx = null;
    }
  }

  private async decodeAll() {
    const ctx = this.ctx!;
    const names = [...CUES.map((c) => `${c}.wav`), "reactor_bed.wav"];
    await Promise.all(
      names.map(async (name) => {
        const url = wavUrl(name);
        if (!url) return;
        try {
          const res = await fetch(url);
          const buf = await res.arrayBuffer();
          this.buffers.set(name, await ctx.decodeAudioData(buf));
        } catch {
          // A cue that fails to decode simply does not play.
        }
      }),
    );
  }

  private startMusic() {
    const ctx = this.ctx;
    const buf = this.buffers.get("reactor_bed.wav");
    if (!ctx || !buf || !this.musicGain) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicGain);
    src.start();
    this.music = src;
  }

  play(cue: Cue, volume = 1): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const gap = THROTTLE[cue];
    if (gap !== undefined) {
      const last = this.lastAt.get(cue) ?? -1;
      if (now - last < gap) return;
      this.lastAt.set(cue, now);
    }
    const buf = this.buffers.get(`${cue}.wav`);
    if (!buf || !this.master) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = GAIN[cue] * volume;
    src.connect(g);
    g.connect(this.master);
    src.start();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Stop the bed (used when a run ends and the menus take over). */
  stopMusic(): void {
    try {
      this.music?.stop();
    } catch {
      /* already stopped */
    }
    this.music = null;
  }

  resumeMusic(): void {
    if (!this.music) this.startMusic();
  }
}
