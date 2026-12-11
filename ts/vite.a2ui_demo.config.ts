import { defineConfig } from 'vite';
import { makeStandaloneConfig } from './vite.standalone.factory';

/**
 * A2UI pilot demo (studio tech demo, not an arcade game): `npm run build:a2ui_demo` writes
 * ts/dist-a2ui_demo/, which studio_deploy_arcade copies to /arcade/a2ui_demo/ like any
 * standalone build. It has no config.ts, so it is not in GAME_REGISTRY or the arcade catalog.
 * The factory's copy-game-assets step is dropped: the demo loads no Lua game files.
 */
const base = makeStandaloneConfig('a2ui_demo');

export default defineConfig({
  ...base,
  plugins: (base.plugins ?? []).filter((p) => !(p && typeof p === 'object' && 'name' in p && p.name === 'copy-game-assets')),
});
