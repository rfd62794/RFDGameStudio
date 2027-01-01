import ReactDOM from 'react-dom/client';
import '../../index.css';
import App from '../../games/slither_rogue/App';
import { buildStandaloneSession } from '../../engine/standaloneLoader';

import dataRaw from '../../../../games/slither_rogue/data.yaml?raw';
import uiRaw from '../../../../games/slither_rogue/ui.yaml?raw';
import systemsRaw from '../../../../games/slither_rogue/systems.yaml?raw';

const gameLuaModules = import.meta.glob('../../../../games/slither_rogue/*.lua', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function toGameLuaFiles(modules: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [modulePath, content] of Object.entries(modules)) {
    out[modulePath.split('/').pop()!] = content;
  }
  return out;
}

const engineLuaModules = import.meta.glob('../../../../engine/primitives/*.lua', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const engineSystemModules = import.meta.glob('../../../../engine/systems/*.lua', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function toEngineLuaFiles(
  modules: Record<string, string>,
  subdir: string
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [modulePath, content] of Object.entries(modules)) {
    const fileName = modulePath.split('/').pop()!;
    out[`${subdir}/${fileName}`] = content;
  }
  return out;
}

const gameId = 'slither_rogue';

const session = buildStandaloneSession({
  gameId,
  dataRaw,
  uiRaw,
  systemsRaw,
  gameLuaFiles: toGameLuaFiles(gameLuaModules),
  engineLuaFiles: {
    ...toEngineLuaFiles(engineLuaModules, 'primitives'),
    ...toEngineLuaFiles(engineSystemModules, 'systems'),
  },
});

const rootEl = document.getElementById('root');
if (rootEl) {
  void (async () => {
    let Root: typeof App = App;
    try {
      const { resolveArcadeApp } = await import('../../../../packages/arcade-shell/src/lazyGame');
      Root = await resolveArcadeApp(App, {
        gameId: 'slither_rogue',
        title: 'Snake Roguelike',
        lcdScanlines: true,
        enableOffline: true,
      });
    } catch {
      Root = App;
    }
    ReactDOM.createRoot(rootEl).render(<Root session={session} />);
  })();
}
