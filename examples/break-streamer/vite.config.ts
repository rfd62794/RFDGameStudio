import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: '/arcade/break_streamer/',
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
