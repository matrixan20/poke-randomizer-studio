// Bundles server/index.ts + all src/core/* TypeScript modules into one standalone
// zero-dependency ESM file: dist-server/server.mjs (no node_modules or tsx needed at runtime!).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outFile = path.join(root, 'dist-server', 'server.mjs');

fs.mkdirSync(path.dirname(outFile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'server', 'index.ts')],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: false,
  minify: true,
  logLevel: 'info',
});

const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`✓ Standalone server bundle ready: dist-server/server.mjs (${sizeKb} KB, zero node_modules required)`);
