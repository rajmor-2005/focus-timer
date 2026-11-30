// Draws the app icons as PNG files, with no dependencies.  Run:  node scripts/make-icons.mjs
//
// The logo is a progress ring, 3/4 full, in the Focus coral on charcoal.
// For each pixel we ask "is this point inside the ring / the arc / the background?"
// 16 times at slightly different positions (supersampling) and average the
// answers. That gives smooth, anti-aliased edges.
//
// A PNG file is: a signature, a header chunk (size, color type), the pixel
// rows compressed with zlib (built into Node), and an end chunk. Each chunk
// carries a CRC checksum so readers can detect corruption.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [0x14, 0x11, 0x13];
const TRACK = [0x3b, 0x31, 0x34];
const ACCENT = [0xff, 0x7a, 0x59];
const ARC = 0.75; // how much of the ring is filled

/**
 * size: pixels. rounded: true = rounded-square icon with transparent corners;
 * false = full-bleed square (the OS applies its own mask). ring: radius as a fraction of size.
 */
function drawIcon(size, { rounded, ring }) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = ring * size;
  const stroke = ring * size * 0.38;
  const corner = size * 0.22;
  const endAngle = ARC * 2 * Math.PI;
  const capEnd = { x: cx + radius * Math.sin(endAngle), y: cy - radius * Math.cos(endAngle) };
  const capStart = { x: cx, y: cy - radius };

  const insideRoundedSquare = (x, y) => {
    const dx = Math.max(corner - x, 0, x - (size - corner));
    const dy = Math.max(corner - y, 0, y - (size - corner));
    return dx * dx + dy * dy <= corner * corner;
  };

  const colorAt = (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    const onRing = Math.abs(d - radius) <= stroke / 2;
    // Angle measured clockwise from 12 o'clock, 0 … 2π.
    let angle = Math.atan2(x - cx, cy - y);
    if (angle < 0) angle += 2 * Math.PI;
    const onCap = Math.hypot(x - capStart.x, y - capStart.y) <= stroke / 2
      || Math.hypot(x - capEnd.x, y - capEnd.y) <= stroke / 2;
    if ((onRing && angle <= endAngle) || onCap) return ACCENT;
    if (onRing) return TRACK;
    if (!rounded || insideRoundedSquare(x, y)) return BG;
    return null; // transparent
  };

  const SAMPLES = 4; // 4 × 4 = 16 samples per pixel
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const color = colorAt(px + (sx + 0.5) / SAMPLES, py + (sy + 0.5) / SAMPLES);
          if (!color) continue;
          r += color[0]; g += color[1]; b += color[2]; a += 1;
        }
      }
      const i = (py * size + px) * 4;
      if (a) {
        pixels[i] = Math.round(r / a);
        pixels[i + 1] = Math.round(g / a);
        pixels[i + 2] = Math.round(b / a);
      }
      pixels[i + 3] = Math.round((a / (SAMPLES * SAMPLES)) * 255);
    }
  }
  return encodePng(size, size, pixels);
}

// --- Minimal PNG encoder -----------------------------------------------------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bits per channel
  header[9] = 6; // color type 6 = RGBA
  // Each row starts with a "filter type" byte; 0 = no filter.
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), // PNG signature
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- The files ------------------------------------------------------------------

const outDir = new URL('../icons/', import.meta.url);
mkdirSync(outDir, { recursive: true });
const icons = {
  'icon-32.png': drawIcon(32, { rounded: true, ring: 0.28 }),
  'icon-192.png': drawIcon(192, { rounded: true, ring: 0.28 }),
  'icon-512.png': drawIcon(512, { rounded: true, ring: 0.28 }),
  // Maskable: the OS may crop to a circle, so the logo stays inside the central 80% "safe zone".
  'icon-maskable-512.png': drawIcon(512, { rounded: false, ring: 0.24 }),
  // iOS rounds the corners itself, so it wants a full square.
  'apple-touch-icon.png': drawIcon(180, { rounded: false, ring: 0.28 }),
};
for (const [name, png] of Object.entries(icons)) {
  writeFileSync(new URL(name, outDir), png);
  console.log(`icons/${name}  ${png.length.toLocaleString()} bytes`);
}
