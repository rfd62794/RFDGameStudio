import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function arcadeShellSrc() {
  const copied = path.resolve(__dirname, 'arcade-shell/src');
  const repo = path.resolve(__dirname, '../../packages/arcade-shell/src');
  return fs.existsSync(copied) ? copied : repo;
}

export default defineConfig(() => {
  return {
    base: '/arcade/ledger/',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        '@arcade-shell': arcadeShellSrc(),
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      fs: {
        allow: [path.resolve(__dirname, '../..')],
      },
    },
  };
});
