import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { mountMobileShell } from '../../../ts/src/mobile';

// Shared Studio mobile kit: viewport-fit=cover, safe areas, screen classes, and the arcade return pill kept clear of
// the header. Facility Escape is tap-a-tile, so no move pad.
mountMobileShell(window, document);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
