import * as esbuild from 'esbuild-wasm';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webDir = path.join(rootDir, 'web');
const outDir = path.join(rootDir, 'dist', 'web');

await fs.mkdir(outDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(webDir, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  sourcemap: true,
  format: 'esm',
  jsx: 'automatic',
  target: ['es2022', 'chrome115', 'safari16'],
  outfile: path.join(outDir, 'app.js'),
  loader: {
    '.svg': 'dataurl',
    '.png': 'dataurl',
  },
});

const rawHtml = await fs.readFile(path.join(webDir, 'index.html'), 'utf8');
const builtHtml = rawHtml.replace(
  '<script type="module" src="/src/main.tsx"></script>',
  '<link rel="stylesheet" href="/app.css" />\n    <script type="module" src="/app.js"></script>'
);
await fs.writeFile(path.join(outDir, 'index.html'), builtHtml, 'utf8');

console.log('Built web dashboard -> dist/web/');
