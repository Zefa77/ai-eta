// Renders the terminal (TUI) braille lynx from src/tui/lynxBackdrop.ts as an SVG,
// so the website/README logo is the exact same lynx people see in the terminal.
// Usage: node scripts/build-tui-logo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/tui/lynxBackdrop.ts'), 'utf8');

function parseArray(name) {
  const block = src.split(`export const ${name}`)[1].split('];')[0];
  return [...block.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`));
}

const chars = parseArray('LYNX_BACKDROP_CHARS');
const tones = parseArray('LYNX_BACKDROP_TONES');

// Same palette as src/tui/renderer.ts (LYNX_GRADIENT_STOPS + FG_WATERMARK_GLOW)
const STOPS = [
  [184, 191, 200],
  [153, 162, 172],
  [120, 128, 138],
  [92, 100, 110],
];
const GLOW = [214, 218, 223];

function lerp(t) {
  const s = Math.max(0, Math.min(1, t)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(s));
  const f = s - i;
  return STOPS[i].map((a, k) => Math.round(a + (STOPS[i + 1][k] - a) * f));
}
const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');

// Braille dot bit -> [x, y] inside a 2x4 cell
const DOTS = [
  [0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3],
];

const cols = Math.max(...chars.map((r) => [...r].length));
const rows = chars.length;
const W = cols * 2;
const H = rows * 4;
const R = 0.46;

const groups = new Map();
chars.forEach((line, row) => {
  const toneLine = [...(tones[row] ?? '')];
  const body = hex(lerp(rows > 1 ? row / (rows - 1) : 0));
  [...line].forEach((ch, col) => {
    const code = ch.codePointAt(0) - 0x2800;
    if (code <= 0 || code > 0xff) return;
    const fill = toneLine[col] === 'e' ? hex(GLOW) : body;
    if (!groups.has(fill)) groups.set(fill, []);
    DOTS.forEach(([dx, dy], bit) => {
      if (code & (1 << bit)) {
        const cx = col * 2 + dx + 0.5;
        const cy = row * 4 + dy + 0.5;
        groups.get(fill).push(`M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`);
      }
    });
  });
});

const paths = [...groups]
  .map(([fill, d]) => `  <path fill="${fill}" d="${d.join('')}"/>`)
  .join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 4}" height="${H * 4}" role="img" aria-label="Lynxpace lynx">
  <title>Lynxpace</title>
${paths}
</svg>
`;

writeFileSync(join(root, 'assets/logo-tui.svg'), svg);
console.log(`wrote assets/logo-tui.svg (${W}x${H} dots)`);
