// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/** Canvas drawing for __LABEL__. No game rules here: it only reads the state. */
import { PLAYER_RADIUS, WORLD } from './logic';
import type { GameState } from './logic';

export function draw(ctx: CanvasRenderingContext2D, state: GameState): void {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  for (const item of state.items) {
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fillStyle = item.kind === 'orb' ? '#34d399' : '#f87171';
    ctx.fill();
    if (item.kind === 'bomb') {
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 3;
  ctx.stroke();
}
