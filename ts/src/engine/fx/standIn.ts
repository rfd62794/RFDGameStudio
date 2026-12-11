// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { FxContext } from './types';

export const VIEW = { w: 320, h: 240 };

/** Anchors for two simple stand-in bodies: source on the left, target on the right. */
export function standInContext(facing: 1 | -1 = 1): FxContext {
  const a = (x: number, y: number) => ({ x: facing === 1 ? x : VIEW.w - x, y });
  return {
    view: VIEW,
    facing,
    anchors: {
      source_part: a(112, 112),
      target_part: a(208, 104),
      source_core: a(80, 130),
      target_core: a(240, 130),
      ground: a(240, 196),
      screen: { x: VIEW.w / 2, y: VIEW.h / 2 },
    },
  };
}

function body(cx: number, colour: string, dir: 1 | -1): string {
  const armX = cx + dir * 30;
  const head = dir === 1 ? cx + 4 : cx - 4;
  return (
    `<rect x="${cx - 30}" y="${190}" width="60" height="6" rx="3" fill="#00000033"/>` +
    `<rect x="${cx - 14}" y="${165}" width="10" height="26" fill="${colour}" opacity=".7"/>` +
    `<rect x="${cx + 4}" y="${165}" width="10" height="26" fill="${colour}" opacity=".7"/>` +
    `<rect x="${cx - 22}" y="${100}" width="44" height="64" rx="6" fill="${colour}"/>` +
    `<circle cx="${cx}" cy="${130}" r="9" fill="#ffffff" fill-opacity=".35" stroke="#ffffff" stroke-opacity=".6"/>` +
    `<circle cx="${head}" cy="${86}" r="14" fill="${colour}" opacity=".85"/>` +
    `<rect x="${Math.min(cx + dir * 22, armX) }" y="${108}" width="22" height="8" rx="4" fill="${colour}" opacity=".8"/>`
  );
}

/** SVG for the two stand-in bodies. No effect logic lives here: it only draws silhouettes. */
export function standInSvg(facing: 1 | -1 = 1): string {
  const sx = facing === 1 ? 80 : VIEW.w - 80;
  const tx = facing === 1 ? 240 : VIEW.w - 240;
  const dirS = facing;
  const dirT = (facing === 1 ? -1 : 1) as 1 | -1;
  return body(sx, '#4b6a8c', dirS) + body(tx, '#8c5a4b', dirT);
}
