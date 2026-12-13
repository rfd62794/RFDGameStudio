// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- builds the headless Shoal sim as one ES module.
import { defineConfig, type Plugin } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * shoalSimulation.ts imports its math from the engine/shared barrel, whose index also
 * re-exports the sfx engine (AudioContext + window listeners), persistence and more. Bundled
 * as-is, that drags browser-only code into a headless build (measured: 53 KB vs about 36 KB).
 * Inside the Shoal sim folder only, point that one import at engine/shared/math.ts, which is
 * the exact module that defines every function the sim uses. Source files are untouched.
 */
function narrowSharedBarrel(): Plugin {
  const sharedIndex = path.resolve(here, 'src/engine/shared/index.ts');
  const sharedMath = path.resolve(here, 'src/engine/shared/math.ts');
  const simDir = path.resolve(here, 'src/games/shoal/simulation') + path.sep;
  return {
    name: 'shoal-sim-narrow-shared-barrel',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !path.resolve(importer).startsWith(simDir)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved && path.resolve(resolved.id) === sharedIndex ? sharedMath : null;
    },
  };
}

// Library mode, ESM, one file. No React, no Tailwind, no HTML: just the sim.
// Usage (from ts/): npm run build:shoal-sim  ->  dist-shoal-sim/shoal-sim.js
export default defineConfig({
  root: here,
  publicDir: false,
  logLevel: 'warn',
  plugins: [narrowSharedBarrel()],
  build: {
    outDir: path.resolve(here, 'dist-shoal-sim'),
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: false,
    minify: 'esbuild',
    lib: {
      entry: path.resolve(here, 'src/games/shoal/simulation/index.ts'),
      formats: ['es'],
      fileName: () => 'shoal-sim.js',
    },
  },
});
