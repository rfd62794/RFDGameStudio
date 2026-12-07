/** Code-drawn impact bursts, centred at (320, 240) before cropping. */

type Point = [number, number];

const points = (list: Point[]): string => list.map(([x, y]) => `${x},${y}`).join(' ');
const poly = (list: Point[], fill: string, opacity = 1): string =>
  `<polygon points="${points(list)}" fill="${fill}" fill-opacity="${opacity}"/>`;
const circle = ([x, y]: Point, r: number, fill: string, opacity = 1): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${opacity}"/>`;

function rays(cx: number, cy: number, inner: number, outer: number, count: number, turn: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < count * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const a = turn + (Math.PI * i) / count;
    out.push([Math.round(cx + radius * Math.cos(a)), Math.round(cy + radius * Math.sin(a))]);
  }
  return out;
}

/** The full hit flash: a hard yellow centre inside a red-orange burst. */
export function burstHit(): string {
  return poly(rays(320, 240, 34, 78, 12, -0.2), '#d73e2e', 0.92)
    + poly(rays(320, 240, 22, 57, 10, 0.12), '#ff9b35', 0.95)
    + circle([320, 240], 24, '#fff2a6', 0.96)
    + circle([320, 240], 10, '#ffffff', 0.95);
}

/** The smaller glancing flash, open and uneven rather than a full explosion. */
export function burstGlance(): string {
  return poly(rays(320, 240, 22, 52, 9, 0.25), '#d85c32', 0.82)
    + poly([[286, 228], [322, 218], [356, 232], [333, 246], [348, 270], [315, 256], [292, 270], [300, 244]], '#ffc857', 0.9)
    + circle([320, 240], 12, '#fff1a8', 0.9);
}
