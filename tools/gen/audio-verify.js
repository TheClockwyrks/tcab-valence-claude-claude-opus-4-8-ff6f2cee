#!/usr/bin/env node
//
// Valence — audio asset verification.
//
// Decodes every produced .wav in /work/assets/audio and asserts it is a real,
// audible file: exists, non-empty, valid RIFF/WAVE header, and NOT SILENT.
// Reports duration, peak and RMS amplitude (linear and dBFS) for each.
//
//   node /work/tools/gen/audio-verify.js
//
// Exits non-zero if any file is missing, malformed, or silent.

const fs = require('fs');
const path = require('path');

const DIR = '/work/assets/audio';
const EXPECTED = [
  'shot.wav', 'strip.wav', 'bond_snap.wav', 'nuclear_crack.wav',
  'neutralize.wav', 'build.wav', 'leak_alarm.wav', 'reveal.wav',
  'reactor_bed.wav',
];

// A peak below this is treated as silence — a total failure.
const SILENCE_PEAK = 0.001;

function parseWav(buf) {
  if (buf.length < 44) throw new Error('shorter than a WAV header');
  if (buf.toString('ascii', 0, 4) !== 'RIFF') throw new Error('missing RIFF magic');
  if (buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('missing WAVE type');

  const riffSize = buf.readUInt32LE(4);
  if (riffSize + 8 !== buf.length) {
    console.warn(`    note: RIFF size ${riffSize + 8} != file size ${buf.length}`);
  }

  let fmt = null, dataOff = -1, dataLen = 0;
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      dataOff = body;
      dataLen = Math.min(size, buf.length - body);
    }
    off = body + size + (size % 2); // chunks are word-aligned
  }
  if (!fmt) throw new Error('no fmt chunk');
  if (dataOff < 0) throw new Error('no data chunk');
  if (dataLen === 0) throw new Error('data chunk is empty');
  return { fmt, dataOff, dataLen };
}

// Decode PCM -> Float32 in [-1, 1].
function decode(buf, fmt, dataOff, dataLen) {
  const { format, bits } = fmt;
  const bytes = bits / 8;
  const n = Math.floor(dataLen / bytes);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = dataOff + i * bytes;
    if (format === 3 && bits === 32) {           // IEEE float
      out[i] = buf.readFloatLE(p);
    } else if (format === 1 && bits === 16) {    // PCM s16
      out[i] = buf.readInt16LE(p) / 32768;
    } else if (format === 1 && bits === 24) {    // PCM s24
      let v = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
      if (v & 0x800000) v |= ~0xffffff;
      out[i] = v / 8388608;
    } else if (format === 1 && bits === 32) {    // PCM s32
      out[i] = buf.readInt32LE(p) / 2147483648;
    } else if (format === 1 && bits === 8) {     // PCM u8
      out[i] = (buf[p] - 128) / 128;
    } else {
      throw new Error(`unsupported format=${format} bits=${bits}`);
    }
  }
  return out;
}

const db = (x) => (x <= 0 ? -Infinity : 20 * Math.log10(x));
const fmtDb = (x) => (x <= 0 ? '  -inf' : (20 * Math.log10(x)).toFixed(1).padStart(6));

let failures = 0;
const rows = [];

for (const name of EXPECTED) {
  const p = path.join(DIR, name);
  try {
    if (!fs.existsSync(p)) throw new Error('FILE DOES NOT EXIST');
    const buf = fs.readFileSync(p);
    if (buf.length === 0) throw new Error('FILE IS EMPTY');

    const { fmt, dataOff, dataLen } = parseWav(buf);
    const samples = decode(buf, fmt, dataOff, dataLen);
    const frames = samples.length / fmt.channels;
    const durMs = (frames / fmt.sampleRate) * 1000;

    let peak = 0, sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
      sumSq += samples[i] * samples[i];
    }
    const rms = Math.sqrt(sumSq / samples.length);

    if (!(peak > SILENCE_PEAK)) {
      throw new Error(`SILENT — peak ${peak.toExponential(2)} <= ${SILENCE_PEAK}`);
    }
    if (peak > 0.999) {
      console.warn(`    WARNING: ${name} may be clipping (peak ${peak.toFixed(4)})`);
    }

    rows.push({
      name, durMs, peak, rms,
      sr: fmt.sampleRate, ch: fmt.channels, bits: fmt.bits, bytes: buf.length,
    });
  } catch (e) {
    failures++;
    rows.push({ name, error: e.message });
  }
}

// .mid companion
const mid = path.join(DIR, 'reactor_bed.mid');
let midNote;
if (!fs.existsSync(mid)) { failures++; midNote = 'MISSING'; }
else {
  const b = fs.readFileSync(mid);
  const ok = b.length > 0 && b.toString('ascii', 0, 4) === 'MThd';
  if (!ok) { failures++; midNote = 'INVALID (no MThd header)'; }
  else midNote = `ok, ${b.length} bytes, valid MThd`;
}

const pad = (s, n) => String(s).padEnd(n);
const rpad = (s, n) => String(s).padStart(n);

console.log('');
console.log('  Valence — audio assets');
console.log('  ' + '-'.repeat(84));
console.log('  ' + pad('file', 20) + rpad('dur ms', 9) + rpad('peak', 9) + rpad('peak dB', 9) +
            rpad('rms', 9) + rpad('rms dB', 9) + '   format');
console.log('  ' + '-'.repeat(84));
for (const r of rows) {
  if (r.error) {
    console.log('  ' + pad(r.name, 20) + '  *** FAIL: ' + r.error);
    continue;
  }
  console.log('  ' + pad(r.name, 20) +
    rpad(r.durMs.toFixed(0), 9) +
    rpad(r.peak.toFixed(4), 9) + rpad(fmtDb(r.peak), 9) +
    rpad(r.rms.toFixed(4), 9) + rpad(fmtDb(r.rms), 9) +
    `   ${r.sr}Hz ${r.ch === 1 ? 'mono' : 'stereo'} ${r.bits}-bit`);
}
console.log('  ' + '-'.repeat(84));
console.log('  reactor_bed.mid: ' + midNote);

// Relative-level sanity: the bed must sit under the cues.
const bed = rows.find((r) => r.name === 'reactor_bed.wav' && !r.error);
const cues = rows.filter((r) => r.name !== 'reactor_bed.wav' && !r.error);
if (bed && cues.length) {
  const quietestCue = Math.min(...cues.map((c) => db(c.rms)));
  const headroom = quietestCue - db(bed.rms);
  console.log(`  bed RMS ${fmtDb(bed.rms).trim()} dB vs quietest cue ` +
              `${quietestCue.toFixed(1)} dB -> bed sits ${headroom.toFixed(1)} dB under it`);
  if (headroom <= 0) {
    console.log('  *** FAIL: the music bed is not quieter than every cue');
    failures++;
  }
}

// Loop-seam check: the bed's last 100ms should be near-silent so the splice
// back to sample 0 is inaudible.
if (bed) {
  const buf = fs.readFileSync(path.join(DIR, 'reactor_bed.wav'));
  const { fmt, dataOff, dataLen } = parseWav(buf);
  const s = decode(buf, fmt, dataOff, dataLen);
  const tail = Math.min(s.length, Math.floor(0.1 * fmt.sampleRate) * fmt.channels);
  let ts = 0;
  for (let i = s.length - tail; i < s.length; i++) ts += s[i] * s[i];
  const tailRms = Math.sqrt(ts / tail);
  console.log(`  bed loop seam: last 100ms RMS ${fmtDb(tailRms).trim()} dB ` +
              `(${tailRms < 0.02 ? 'clean splice' : 'CHECK — may click'})`);
}

console.log('');
if (failures) {
  console.log(`  ${failures} FAILURE(S)`);
  process.exit(1);
}
console.log('  all audio assets present, valid, and audible');
