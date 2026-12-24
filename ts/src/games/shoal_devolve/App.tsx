// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shoal Devolve: the 2D side-view reverse-port of Shoal Evolve, registered in the RFDGameStudio web arcade inside GameShell.
import { useEffect, useRef } from 'react';
import { GameShell } from '../../components';
import type { GameRendererProps } from '../../engine/types';
import '../../../../games/shoal_devolve/shoal-devolve.css';

declare global {
  interface Window {
    ShoalDevolveGame?: { mount: (el: HTMLElement, opts?: { mode?: 'web' | 'miyoo'; seed?: string }) => { destroy: () => void } };
  }
}

export interface ShoalDevolveAppProps extends Partial<GameRendererProps> {
  mode?: 'arcade' | 'standalone';
  arcadeBaseUrl?: string;
  device?: 'web' | 'miyoo';
}

// The Shared Core and the game runtime are classic scripts (they also run as plain <script> tags on the Miyoo page),
// so they are loaded in order as script tags rather than imported as modules.
const SCRIPT_URLS = [
  new URL('../../../../shared/shoal-evolve/shoal-evolve-core.js', import.meta.url).href,
  new URL('../../../../games/shoal_devolve/core/sideview.js', import.meta.url).href,
  new URL('../../../../games/shoal_devolve/core/render.js', import.meta.url).href,
  new URL('../../../../games/shoal_devolve/core/game.js', import.meta.url).href,
];

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-sd-src="' + src + '"]');
    if (existing) {
      if (existing.dataset.loaded) resolve();
      else { existing.addEventListener('load', () => resolve()); existing.addEventListener('error', () => reject(new Error('failed to load ' + src))); }
      return;
    }
    const el = document.createElement('script');
    el.src = src;
    el.async = false;
    el.dataset.sdSrc = src;
    el.onload = () => { el.dataset.loaded = '1'; resolve(); };
    el.onerror = () => reject(new Error('failed to load ' + src));
    document.head.appendChild(el);
  });
}

export default function App({ mode = 'arcade', arcadeBaseUrl, device = 'web' }: ShoalDevolveAppProps) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let game: { destroy: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        for (const u of SCRIPT_URLS) await loadScript(u);
      } catch (e) {
        console.error(e);
        return;
      }
      if (cancelled || !host.current || !window.ShoalDevolveGame) return;
      const miyoo = device === 'miyoo' || new URLSearchParams(window.location.search).get('device') === 'miyoo';
      game = window.ShoalDevolveGame.mount(host.current, { mode: miyoo ? 'miyoo' : 'web' });
    })();
    return () => { cancelled = true; game?.destroy(); };
  }, [device]);

  if (device === 'miyoo') return <div ref={host} className="sd-miyoo-host" />;
  return (
    <GameShell gameLabel="SHOAL DEVOLVE" gameId="shoal_devolve" mode={mode} arcadeBaseUrl={arcadeBaseUrl}
      statusArea={<span className="text-slate-400 font-mono text-xs">2D side-view · Pond → Reef → Ocean</span>}>
      <div ref={host} style={{ flex: 1, minHeight: 0, display: 'flex' }} />
    </GameShell>
  );
}
