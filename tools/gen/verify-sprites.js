#!/usr/bin/env node
// Verify every sprite this directory's generators are responsible for: that it exists,
// is a real non-empty PNG, has the exact dimensions the game loads it at, and is not
// blank / fully transparent. Also asserts the track tiles seamlessly left-right and
// that the rotating heads/projectiles stay inside the rotation circle.
//
//   node tools/gen/verify-sprites.js
//
// Exits non-zero and lists every failure.
const fs = require('fs'), z = require('zlib'), path = require('path');
const ASSETS = process.env.ASSETS || path.resolve(__dirname, '../../assets');

function decode(file) {
  const b = fs.readFileSync(file);
  if (b.length < 8 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a)
    throw new Error('bad PNG signature');
  let o = 8, idat = [], w, h, bd, ct, sawIEND = false;
  while (o + 8 <= b.length) {
    const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8);
    if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); bd = b[o + 16]; ct = b[o + 17]; }
    else if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    else if (type === 'IEND') { sawIEND = true; break; }
    o += 12 + len;
  }
  if (!sawIEND) throw new Error('truncated PNG (no IEND)');
  if (bd !== 8 || ct !== 6) throw new Error(`expected 8-bit RGBA, got bitDepth=${bd} colorType=${ct}`);
  if (!idat.length) throw new Error('no IDAT');
  const raw = z.inflateSync(Buffer.concat(idat));
  const bpp = 4, stride = w * bpp, out = Buffer.alloc(h * stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++], cur = out.subarray(y * stride, (y + 1) * stride);
    raw.copy(cur, 0, p, p + stride); p += stride;
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, bb = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = cur[x];
      if (f === 1) v += a; else if (f === 2) v += bb; else if (f === 3) v += (a + bb) >> 1;
      else if (f === 4) {
        const pp = a + bb - c, pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? bb : c);
      }
      cur[x] = v & 0xff;
    }
  }
  return { w, h, data: out, bytes: b.length, at: (x, y) => out.subarray((y * w + x) * 4, (y * w + x) * 4 + 4) };
}

// ---- expected manifest (mirrors tools/ASSET_BRIEF.md's file layout) ----
const expect = [];
const add = (p, w, h) => expect.push({ p, w, h });
add('board/track.png', 32, 32);
add('board/inlet.png', 48, 48);
add('board/collector.png', 48, 48);
for (const t of ['emitter', 'ionizer', 'cleaver', 'reactor', 'beam']) {
  add(`towers/${t}/base.png`, 36, 36);
  for (const k of ['t1', 't2', 't3a', 't3b']) add(`towers/${t}/head_${k}.png`, 36, 36);
}
for (const t of ['catalyst', 'moderator']) for (const k of ['t1', 't2', 't3a', 't3b']) add(`towers/${t}/${k}.png`, 36, 36);
for (const p of ['energy', 'kinetic', 'nuclear']) add(`projectiles/${p}.png`, 12, 12);
add('icons/energy.png', 16, 16);
add('icons/integrity.png', 16, 16);
for (const t of ['emitter', 'ionizer', 'cleaver', 'reactor', 'beam', 'catalyst', 'moderator']) add(`icons/tower_${t}.png`, 20, 20);

const fail = [];
let okCount = 0;
for (const { p, w, h } of expect) {
  const file = path.join(ASSETS, p);
  try {
    const st = fs.statSync(file);
    if (st.size === 0) throw new Error('zero-byte file');
    const img = decode(file);
    if (img.w !== w || img.h !== h) throw new Error(`expected ${w}x${h}, got ${img.w}x${img.h}`);
    // not blank: count non-transparent and fully-opaque pixels
    let opaque = 0, nonTransparent = 0, distinct = new Set();
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const [r, g, b, a] = img.at(x, y);
      if (a > 0) { nonTransparent++; distinct.add(`${r},${g},${b},${a}`); }
      if (a === 255) opaque++;
    }
    const area = img.w * img.h;
    if (nonTransparent === 0) throw new Error('fully transparent (blank)');
    if (nonTransparent < area * 0.05) throw new Error(`nearly blank: only ${nonTransparent}/${area} px drawn`);
    if (opaque === 0) throw new Error('no fully-opaque pixels — sprite has no solid body');
    // "no flat rectangles": require a real tone ramp, not one or two colours
    if (distinct.size < 4) throw new Error(`only ${distinct.size} distinct colours — needs outline+mid+highlight+glow`);
    console.log(`ok   ${p.padEnd(30)} ${img.w}x${img.h}  ${String(img.bytes).padStart(5)}B  ` +
      `${nonTransparent} px, ${distinct.size} colours`);
    okCount++;
  } catch (e) { fail.push(`${p}: ${e.message}`); console.log(`FAIL ${p}: ${e.message}`); }
}

// ---- track must tile seamlessly left-right ----
try {
  const t = decode(path.join(ASSETS, 'board/track.png'));
  let seam = 0;
  for (let y = 0; y < t.h; y++) {
    // column 31 abuts column 0 of the next tile: the run must stay continuous, i.e.
    // each row's left and right edge pixels must match.
    const l = [...t.at(0, y)], r = [...t.at(t.w - 1, y)];
    if (l.join() !== r.join()) seam++;
  }
  if (seam > 0) { fail.push(`board/track.png: ${seam} row(s) mismatch across the tiling seam`); console.log(`FAIL track seam: ${seam} rows`); }
  else console.log('ok   board/track.png tiles seamlessly left-right (32 rows match across the seam)');
} catch (e) { fail.push('track seam check: ' + e.message); }

// ---- rotating sprites: the solid body must stay inside the rotation circle ----
// The game rotates these about the canvas centre (w/2, h/2). Measured at pixel centres,
// and only for substantially-opaque pixels — soft glow bleeding into the canvas corners
// is intentional and costs nothing if a corner is shaved.
for (const { p, w, h } of expect) {
  if (!/head_|projectiles\//.test(p)) continue;
  try {
    const img = decode(path.join(ASSETS, p));
    const cx = w / 2, cy = h / 2, lim = w / 2;
    let worst = 0, worstAt = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (img.at(x, y)[3] < 128) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > worst) { worst = d; worstAt = `${x},${y}`; }
    }
    if (worst > lim) { fail.push(`${p}: solid body reaches r=${worst.toFixed(1)} > ${lim} at (${worstAt}) — clips when rotated`); console.log(`FAIL ${p}: r=${worst.toFixed(1)} > ${lim} at (${worstAt})`); }
    else console.log(`ok   ${p.padEnd(30)} body within rotation circle (r=${worst.toFixed(1)} <= ${lim})`);
  } catch (e) { fail.push(`${p} rotation check: ${e.message}`); }
}

console.log(`\n${okCount}/${expect.length} sprites ok`);
if (fail.length) { console.error(`\n${fail.length} FAILURE(S):\n` + fail.map(f => '  - ' + f).join('\n')); process.exit(1); }
console.log('all sprite checks passed');
