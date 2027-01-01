import ReactDOM from 'react-dom/client';
import '../../index.css';
import App from '../../games/choke_point/App';
import { buildStandaloneSession } from '../../engine/standaloneLoader';

import dataRaw from '../../../../games/choke_point/data.yaml?raw';
import uiRaw from '../../../../games/choke_point/ui.yaml?raw';
import systemsRaw from '../../../../games/choke_point/systems.yaml?raw';

const gameLuaModules = import.meta.glob('../../../../games/choke_point/*.lua', {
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

const gameId = 'choke_point';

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
        gameId: 'choke_point',
        title: 'Choke Point',
        lcdScanlines: true,
        enableOffline: true,
      });
    } catch {
      Root = App;
    }
    ReactDOM.createRoot(rootEl).render(<Root session={session} />);
  })();
}
