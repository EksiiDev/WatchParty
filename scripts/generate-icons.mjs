#!/usr/bin/env node
/**
 * Generates crisp antialiased PNG extension icons (16, 32, 48, 128px)
 * for WatchParty — Open Source by EksiiDev (https://github.com/EksiiDev).
 * Matte broadcast charcoal + machined steel ring + crisp white play mark + tally red dot.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = resolve(process.cwd(), 'extension/icons');
mkdirSync(OUT_DIR, { recursive: true });

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d = Math.min(
    sdSegment(px, py, ax, ay, bx, by),
    sdSegment(px, py, bx, by, cx, cy),
    sdSegment(px, py, cx, cy, ax, ay)
  );
  return pointInTriangle(px, py, ax, ay, bx, by, cx, cy) ? -d : d;
}

function sdArc(px, py, cx, cy, radius, halfThickness, angleMin, angleMax) {
  const dx = px - cx;
  const dy = py - cy;
  const angle = Math.atan2(dy, dx);
  const dist = Math.hypot(dx, dy);
  if (angle >= angleMin && angle <= angleMax) {
    return Math.abs(dist - radius) - halfThickness;
  }
  const e1x = cx + Math.cos(angleMin) * radius;
  const e1y = cy + Math.sin(angleMin) * radius;
  const e2x = cx + Math.cos(angleMax) * radius;
  const e2y = cy + Math.sin(angleMax) * radius;
  return Math.min(Math.hypot(px - e1x, py - e1y), Math.hypot(px - e2x, py - e2y)) - halfThickness;
}

function blendOver(dst, sr, sg, sb, sa) {
  const a = clamp(sa);
  const inv = 1 - a;
  dst[0] = sr * a + dst[0] * inv;
  dst[1] = sg * a + dst[1] * inv;
  dst[2] = sb * a + dst[2] * inv;
  dst[3] = a + dst[3] * inv;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const samples = size <= 32 ? 4 : 3;
  const invSamples = 1 / samples;
  const invTotal = 1 / (samples * samples);
  const aa = 1.1 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const nx = ((x + (sx + 0.5) * invSamples) / size) * 2 - 1;
          const ny = ((y + (sy + 0.5) * invSamples) / size) * 2 - 1;
          const col = [0, 0, 0, 0];

          // Matte studio charcoal squircle (#111317 -> #191C21 subtle vertical hardware sheen)
          const dBox = sdRoundedBox(nx, ny, 0.9, 0.9, 0.34);
          const boxAlpha = 1 - smoothstep(-aa, aa, dBox);
          if (boxAlpha > 0) {
            const v = clamp((ny + 1) * 0.5);
            blendOver(col, 24 - v * 9, 26 - v * 9, 30 - v * 9, boxAlpha);

            // Subtle machined steel hairline border (#3C424B)
            const border = 1 - smoothstep(0, aa * 1.6, Math.abs(dBox + 0.032) - 0.02);
            if (border > 0) {
              blendOver(col, 68, 74, 84, border * 0.85 * boxAlpha);
            }
          }

          // Clean broadcast signal arcs (neutral silver-steel & broadcast tally red)
          const w = size <= 16 ? 0.072 : 0.052;
          const arc1 = sdArc(nx, ny, -0.1, 0, 0.46, w, -0.74, 0.74);
          const arc2 = sdArc(nx, ny, -0.1, 0, 0.67, w * 0.88, -0.78, 0.78);

          const a1 = 1 - smoothstep(-aa, aa, arc1);
          if (a1 > 0) blendOver(col, 229, 72, 77, a1); // Broadcast tally red (#E5484D)

          const a2 = 1 - smoothstep(-aa, aa, arc2);
          if (a2 > 0) blendOver(col, 155, 163, 175, a2 * 0.78); // Steel silver (#9BA3AF)

          // Crisp off-white play triangle (#F4F5F7)
          const dPlay = sdTriangle(nx, ny, -0.45, -0.42, -0.45, 0.42, 0.24, 0.0) - 0.05;
          const playAlpha = 1 - smoothstep(-aa, aa, dPlay);
          if (playAlpha > 0) {
            blendOver(col, 244, 245, 247, playAlpha);
          }

          accR += col[0];
          accG += col[1];
          accB += col[2];
          accA += col[3];
        }
      }

      const idx = (y * size + x) * 4;
      const a = clamp(accA * invTotal);
      if (a > 0) {
        buf[idx] = Math.round(clamp((accR * invTotal) / a, 0, 255));
        buf[idx + 1] = Math.round(clamp((accG * invTotal) / a, 0, 255));
        buf[idx + 2] = Math.round(clamp((accB * invTotal) / a, 0, 255));
        buf[idx + 3] = Math.round(a * 255);
      }
    }
  }
  return encodePng(size, size, buf);
}

for (const size of SIZES) {
  const png = renderIcon(size);
  const filePath = resolve(OUT_DIR, `icon-${size}.png`);
  writeFileSync(filePath, png);
  console.log(`[icons] Generated ${filePath} (${png.length} bytes)`);
}
