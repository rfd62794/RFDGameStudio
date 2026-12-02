/** The optional foreground watcher, seen from behind in the lower left of the wide shot. */

type Point = [number, number];

const points = (list: Point[]): string => list.map(([x, y]) => `${x},${y}`).join(' ');
const poly = (list: Point[], fill: string, opacity = 1): string =>
  `<polygon points="${points(list)}" fill="${fill}" fill-opacity="${opacity}"/>`;
const circle = ([x, y]: Point, r: number, fill: string, opacity = 1): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${opacity}"/>`;
const line = (a: Point, b: Point, colour: string, width: number, opacity = 1): string =>
  `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${colour}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round"/>`;

/** One generic spectator-mechanic, large enough to frame the shot and simple enough to swap. */
export function foregroundA(): string {
  const hood = '#171c25';
  const coat = '#202633';
  const deep = '#10151d';
  const rim = '#c97955';
  return line([33, 374], [18, 452], deep, 19)
    + line([126, 372], [139, 452], deep, 19)
    + poly([[45, 333], [32, 372], [27, 438], [49, 431], [55, 356]], deep)
    + poly([[113, 333], [130, 370], [137, 438], [113, 431], [105, 356]], deep)
    + poly([[48, 326], [111, 326], [129, 382], [124, 480], [35, 480], [30, 382]], coat)
    + poly([[57, 326], [103, 326], [112, 480], [47, 480]], '#252d3b')
    + poly([[56, 314], [104, 314], [119, 338], [42, 338]], hood)
    + circle([80, 292], 24, hood)
    + poly([[58, 292], [65, 270], [95, 268], [104, 292], [98, 315], [63, 315]], '#202736')
    + poly([[62, 296], [98, 296], [94, 309], [66, 309]], '#111720')
    + line([101, 278], [108, 303], rim, 4, 0.72)
    + line([111, 334], [124, 382], rim, 4, 0.48)
    + line([48, 337], [36, 385], '#596071', 3, 0.35)
    + poly([[63, 358], [98, 358], [102, 374], [58, 374]], '#151b24')
    + circle([80, 366], 5, '#6f5660')
    + line([52, 402], [108, 402], '#151b24', 7)
    + line([56, 429], [104, 429], '#151b24', 5, 0.8);
}
