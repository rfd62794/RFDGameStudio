import { lazy, Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { navigateHome, isEmbed } from '../arcade/routing';
import { FourDoors } from './FourDoors';
import { getGlossary, GlossaryPanel, glossaryPanelRequested } from '../foundation/glossary';
import { ErrorBoundary } from '../ui/components/ErrorBoundary';
import { installGlobalDiagnostics } from '../engine/diagnostics/diagnostics';
import { devTuningEnabled } from '../engine/tuning';
import { mountMobileShell, enrollGame } from '../mobile';
import { manifestFor } from '../mobile/manifests';

const TuningPanel = lazy(() => import('./TuningPanel'));

export interface GameShellProps {
  /** Display name used in the marquee title treatment */
  gameLabel: string;
  /** Machine-readable game id rendered in monospace */
  gameId: string;
  /** Optional build phase badge (e.g. "PHASE A.1") */
  phase?: string;
  /** Game-specific status readout — funds, roster, room, score, etc. */
  statusArea?: ReactNode;
  /** Main content — tabs, canvas, or free layout */
  children: ReactNode;
  /** Optional footer region */
  footer?: ReactNode;
  /** Optional extra content rendered next to the back button (e.g. game-specific nav) */
  headerExtra?: ReactNode;
  /** 'arcade' (embedded, strips ?game=) or 'standalone' (navigates to arcadeBaseUrl) */
  mode?: 'arcade' | 'standalone';
  /** External arcade URL for standalone/itch builds */
  arcadeBaseUrl?: string;
  className?: string;
  /** Optional class applied to .game-shell-main (e.g. for scrollable overflow) */
  mainClassName?: string;
}


/** Phones and short landscape screens: the footer (usually "More Games By Me") collapses behind a compact toggle
 *  so it never takes a fixed 175-230px strip under active gameplay. Desktop keeps the footer open as before. */
export const COMPACT_FOOTER_QUERY = '(max-width: 820px), (max-height: 450px)';

function useCompactFooter(): boolean {
  const read = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(COMPACT_FOOTER_QUERY).matches
      : false;
  const [compact, setCompact] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(COMPACT_FOOTER_QUERY);
    const onChange = () => setCompact(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return compact;
}

function GameShellFooter({ children }: { children: ReactNode }) {
  const compact = useCompactFooter();
  const [open, setOpen] = useState(false);
  if (!compact) return <div className="game-shell-footer">{children}</div>;
  return (
    <div className={`game-shell-footer game-shell-footer--compact${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="game-shell-footer-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>More Games &amp; Links</span>
        <span aria-hidden="true">{open ? '\u25be' : '\u25b4'}</span>
      </button>
      {open && <div className="game-shell-footer-body">{children}</div>}
    </div>
  );
}
/**
 * Structural wrapper for a game's App component.
 * Renders the shared cabinet-marquee header (title, phase, back link) and
 * leaves the actual stat readout to each game via `statusArea`.
 */
export function GameShell({
  gameLabel,
  gameId,
  phase,
  statusArea,
  children,
  footer,
  headerExtra,
  mode = 'arcade',
  arcadeBaseUrl,
  className = '',
  mainClassName = '',
}: GameShellProps) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    return installGlobalDiagnostics(window);
  }, []);

  // Shared mobile kit: viewport-fit=cover, safe areas, screen classes, and the site's arcade pill hidden in favour of
  // this header's own back button so it never covers the page header on a phone.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // A game with ts/src/games/<gameId>/studio-ui.ts (or examples/<name>/src/studio-ui.ts) is enrolled in the Studio UI framework (HUD zones, input layer,
    // manifest classes); every other game gets the light shell exactly as before.
    const manifest = manifestFor(gameId);
    const shell = manifest ? enrollGame(manifest) : mountMobileShell(window, document);
    return () => shell.destroy();
  }, [gameId]);

  return (
    <div className={`game-shell ${className}`}>
      {!isEmbed() && <FourDoors />}
      <header className="game-shell-header">
        <div className="game-shell-header-inner">
          <div className="game-shell-back-group">
            {!isEmbed() && (
              <button
                type="button"
                className="game-shell-back"
                onClick={() => navigateHome(mode, arcadeBaseUrl)}
                aria-label="Back to Arcade"
              >
                ← Arcade
              </button>
            )}
            {headerExtra}
          </div>

          <div className="game-shell-brand">
            <h1 className="game-shell-title">{gameLabel}</h1>
            <span className="game-shell-id">{gameId}</span>
            {phase && <span className="game-shell-phase">{phase}</span>}
          </div>

          {statusArea && <div className="game-shell-status">{statusArea}</div>}
        </div>
      </header>

      <div className={`game-shell-main ${mainClassName}`} id="main">
        <ErrorBoundary gameId={gameId}>{children}</ErrorBoundary>
      </div>

      {typeof window !== 'undefined' && glossaryPanelRequested(window.location.search) && (() => {
        const result = getGlossary(gameId);
        return result ? <GlossaryPanel result={result} /> : null;
      })()}

      {typeof window !== 'undefined' && devTuningEnabled(window.location.search) && (
        <Suspense fallback={null}><TuningPanel gameId={gameId} /></Suspense>
      )}

      {footer && <GameShellFooter>{footer}</GameShellFooter>}
    </div>
  );
}
