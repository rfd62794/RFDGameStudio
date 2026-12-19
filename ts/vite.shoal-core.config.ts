// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core crossing (step C1) -- builds the renderer-free Shoal Evolve core as one ES module.
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Library mode, ESM, one file. The kit imports only its own folder and shared/seededRandom (never the shared barrel), so nothing
// browser-only can enter the bundle. Usage (from ts/): npm run build:shoal-core  ->  dist-shoal-core/shoal-core.js
export default defineConfig({
  root: here,
  publicDir: false,
  logLevel: 'warn',
  build: {
    outDir: path.resolve(here, 'dist-shoal-core'),
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: false,
    minify: 'esbuild',
    lib: {
      entry: path.resolve(here, 'src/engine/kit/shoalCore/index.ts'),
      formats: ['es'],
      fileName: () => 'shoal-core.js',
    },
  },
});
