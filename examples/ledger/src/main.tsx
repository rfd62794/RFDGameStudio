import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const root = createRoot(document.getElementById('root')!);

void (async () => {
  let Root: typeof App = App;
  try {
    const { wrapWithArcadeShell } = await import('@arcade-shell/wrap');
    Root = wrapWithArcadeShell(App, {
      gameId: 'ledger',
      title: 'Ledger',
      lcdScanlines: false,
      enableOffline: true,
    });
  } catch {
    Root = App;
  }
  root.render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
})();
