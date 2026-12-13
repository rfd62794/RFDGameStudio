// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameRendererProps } from '../../engine/types';
import { GameShell } from '../../components';
import { useGameLoop } from '../../hooks';
import { sfx } from '../../engine/shared/sfx';
import { A2uiSurface } from '../../ui/a2ui/react/A2uiSurface';
import settingsScreen from './ui/settings.json';
import { clamp } from '../../engine/shared/math';
import { createState, step, WORLD } from './logic';
import type { GameState, Input } from './logic';
import { draw } from './render';
import { loadBest, recordScore } from './save';

interface Hud {
  score: number;
  lives: number;
  seconds: number;
  over: boolean;
  best: number;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
  ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
  ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
};

function newSeed(): string {
  return `${Date.now().toString(36)}`;
}

/** Starter game: keys or touch/mouse drag. Replace logic.ts and render.ts, keep this wiring. */
export default function App(_props: GameRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(createState(newSeed()));
  const keysRef = useRef<Set<string>>(new Set());
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const bestRef = useRef<number>(loadBest());
  const [hud, setHud] = useState<Hud>({ score: 0, lives: 3, seconds: 45, over: false, best: bestRef.current });
  // Sound starts off until the player's first tap (browsers block audio before that); the A2UI
  // settings panel (ui/settings.yaml) owns the sound switch and the volume slider.
  const [settings] = useState(() => ({ '/settings/sound': true, '/settings/volume': Math.round(sfx.getVolume() * 100) }));

  const restart = useCallback(() => {
    stateRef.current = createState(newSeed());
    pointerRef.current = null;
  }, []);

  useEffect(() => {
    sfx.autoUnlock();
    const down = (e: KeyboardEvent) => {
      if (e.key in KEYS) { keysRef.current.add(e.key); e.preventDefault(); }
      if (e.key === 'r' || e.key === 'R') restart();
    };
    const up = (e: KeyboardEvent) => { keysRef.current.delete(e.key); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [restart]);

  const readInput = useCallback((): Input => {
    let dx = 0;
    let dy = 0;
    for (const k of keysRef.current) { dx += KEYS[k][0]; dy += KEYS[k][1]; }
    const p = pointerRef.current;
    if (p && dx === 0 && dy === 0) {
      const me = stateRef.current.player;
      dx = clamp((p.x - me.x) / 12, -1, 1);
      dy = clamp((p.y - me.y) / 12, -1, 1);
    }
    return { dx, dy };
  }, []);

  useGameLoop((dt) => {
    const state = stateRef.current;
    const wasOver = state.over;
    step(state, readInput(), dt);
    for (const ev of state.events) sfx.play(ev === 'hit' ? 'hit' : ev === 'pickup' ? 'pickup' : ev === 'win' ? 'win' : 'lose');
    if (state.over && !wasOver) bestRef.current = recordScore(state.score);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) draw(ctx, state);
    const seconds = Math.ceil(state.timeLeft);
    setHud((h) =>
      h.score === state.score && h.lives === state.lives && h.seconds === seconds && h.over === state.over && h.best === bestRef.current
        ? h
        : { score: state.score, lives: state.lives, seconds, over: state.over, best: bestRef.current },
    );
  });

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current = {
      x: ((e.clientX - rect.left) / rect.width) * WORLD.width,
      y: ((e.clientY - rect.top) / rect.height) * WORLD.height,
    };
  };

  const status = useMemo(
    () => (
      <span>
        Score {hud.score} · Lives {hud.lives} · {hud.seconds}s · Best {hud.best}
      </span>
    ),
    [hud],
  );

  return (
    <GameShell gameLabel="__LABEL__" gameId="__ID__" statusArea={status}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 12 }}>
        <canvas
          ref={canvasRef}
          width={WORLD.width}
          height={WORLD.height}
          aria-label="__LABEL__ play area"
          style={{ width: 'min(100%, 360px)', aspectRatio: `${WORLD.width} / ${WORLD.height}`, touchAction: 'none', borderRadius: 12 }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onPointer(e); }}
          onPointerMove={(e) => { if (pointerRef.current) onPointer(e); }}
          onPointerUp={() => { pointerRef.current = null; }}
          onPointerCancel={() => { pointerRef.current = null; }}
        />
        {hud.over && <strong>{hud.lives <= 0 ? 'Out of lives.' : 'Time!'} Score {hud.score}</strong>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={restart}>{hud.over ? 'Play again' : 'Restart'}</button>
          <A2uiSurface
            screen={settingsScreen}
            data={settings}
            onChange={(core) => {
              const on = core.getData('/settings/sound') !== false;
              if (on) sfx.unlock();
              sfx.setMuted(!on);
              const v = Number(core.getData('/settings/volume'));
              if (Number.isFinite(v)) sfx.setVolume(clamp(v, 0, 100) / 100);
            }}
          />
        </div>
        <small>Arrow keys or WASD, or drag on the screen. R restarts.</small>
      </div>
    </GameShell>
  );
}
