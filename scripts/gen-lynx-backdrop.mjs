import fs from 'node:fs';
import zlib from 'node:zlib';

const buf = fs.readFileSync('assets/logo-transparent.png');
let pos = 8;
let width = 0;
let height = 0;
let colorType = 0;
const idats = [];

while (pos < buf.length) {
  const len = buf.readUInt32BE(pos);
  const type = buf.toString('ascii', pos + 4, pos + 8);
  const data = buf.subarray(pos + 8, pos + 8 + len);
  if (type === 'IHDR') {
    width = data.readUInt32BE(0);
    height = data.readUInt32BE(4);
    colorType = data[9];
  } else if (type === 'IDAT') {
    idats.push(data);
  }
  pos += 12 + len;
}

const raw = zlib.inflateSync(Buffer.concat(idats));
const bpp = colorType === 6 ? 4 : 3;
const stride = width * bpp;
const pixels = Buffer.alloc(height * stride);

for (let y = 0; y < height; y++) {
  const filter = raw[y * (stride + 1)];
  const srcOff = y * (stride + 1) + 1;
  const dstOff = y * stride;
  for (let x = 0; x < stride; x++) {
    const a = x >= bpp ? pixels[dstOff + x - bpp] : 0;
    const b = y > 0 ? pixels[dstOff - stride + x] : 0;
    const c = x >= bpp && y > 0 ? pixels[dstOff - stride + x - bpp] : 0;
    let val = raw[srcOff + x];
    if (filter === 1) val = (val + a) & 255;
    else if (filter === 2) val = (val + b) & 255;
    else if (filter === 3) val = (val + ((a + b) >> 1)) & 255;
    else if (filter === 4) {
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      val = (val + pr) & 255;
    }
    pixels[dstOff + x] = val;
  }
}

let minX = width;
let maxX = 0;
let minY = height;
let maxY = 0;
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const A = pixels[(y * width + x) * bpp + 3];
    if (A > 40) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}
const cropW = maxX - minX + 1;
const cropH = maxY - minY + 1;

// 36 cols x 18 rows -> 72x72 subpixel Braille canvas (fits cleanly in right cockpit stage)
const cols = 36;
const rows = 18;
const pw = cols * 2;
const ph = rows * 4;
const dotBits = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

const chars = [];
const tones = [];

for (let r = 0; r < rows; r++) {
  let line = '';
  let toneLine = '';
  for (let c = 0; c < cols; c++) {
    let bits = 0;
    let glowHits = 0;
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const sx = minX + Math.floor(((c * 2 + dx) / pw) * cropW);
        const sy = minY + Math.floor(((r * 4 + dy) / ph) * cropH);
        const idx = (sy * width + sx) * bpp;
        const R = pixels[idx];
        const G = pixels[idx + 1];
        const B = pixels[idx + 2];
        const A = pixels[idx + 3];
        const lum = 0.299 * R + 0.587 * G + 0.114 * B;
        const isWarmGlow = A > 140 && R > 190 && G > 165 && R - B > 25;
        if (isWarmGlow) {
          bits |= dotBits[dy][dx];
          glowHits++;
        } else if (A > 110 && lum > 95) {
          bits |= dotBits[dy][dx];
        }
      }
    }
    line += bits === 0 ? ' ' : String.fromCharCode(0x2800 + bits);
    toneLine += bits === 0 ? ' ' : glowHits >= 2 ? 'e' : 'b';
  }
  chars.push(line);
  tones.push(toneLine);
}

const out = [
  '// Auto-generated from assets/logo-transparent.png (2x4 Unicode Braille backdrop)',
  'export const LYNX_BACKDROP_CHARS: readonly string[] = ' + JSON.stringify(chars, null, 2) + ';',
  '',
  'export const LYNX_BACKDROP_TONES: readonly string[] = ' + JSON.stringify(tones, null, 2) + ';',
  '',
].join('\n');

fs.writeFileSync('src/tui/lynxBackdrop.ts', out, 'utf8');
console.log(chars.join('\n'));
