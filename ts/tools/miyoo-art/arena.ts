/** Code-drawn arena backdrops for the battle view: evening sky, scrap, ring and watchers. */

type Point = [number, number];

const points = (list: Point[]): string => list.map(([x, y]) => `${x},${y}`).join(' ');
const poly = (list: Point[], fill: string, opacity = 1): string =>
  `<polygon points="${points(list)}" fill="${fill}" fill-opacity="${opacity}"/>`;
const line = (a: Point, b: Point, colour: string, width: number, opacity = 1): string =>
  `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${colour}" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round"/>`;
const circle = ([x, y]: Point, r: number, fill: string, opacity = 1): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${opacity}"/>`;
const rect = (x: number, y: number, width: number, height: number, fill: string, opacity = 1): string =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" fill-opacity="${opacity}"/>`;

function sky(): string {
  return '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#151d35"/><stop offset="0.55" stop-color="#49314a"/>'
    + '<stop offset="1" stop-color="#b86445"/></linearGradient>'
    + '<radialGradient id="lamp" cx="0.5" cy="0.5" r="0.5">'
    + '<stop offset="0" stop-color="#ffe7a0" stop-opacity="0.55"/>'
    + '<stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient>'
    + rect(0, 0, 640, 480, 'url(#sky)')
    + circle([132, 238], 34, '#f0a15b', 0.72)
    + circle([132, 238], 58, '#e38359', 0.16);
}

function mesas(): string {
  return poly([[0, 260], [54, 260], [70, 224], [150, 224], [164, 260], [240, 260], [240, 318], [0, 318]], '#2b2940')
    + poly([[220, 270], [292, 270], [310, 232], [388, 232], [404, 270], [492, 270], [492, 324], [220, 324]], '#25263a')
    + poly([[440, 264], [510, 264], [528, 238], [596, 238], [610, 264], [640, 264], [640, 326], [440, 326]], '#302b42');
}

function scrapHeap(x: number, y: number, scale: number, colour: string): string {
  const p = ([dx, dy]: Point): Point => [Math.round(x + dx * scale), Math.round(y + dy * scale)];
  return poly([p([-68, 28]), p([-44, -2]), p([-18, 10]), p([4, -24]), p([30, 4]), p([54, -8]), p([76, 28])], colour)
    + line(p([-38, 10]), p([-8, -8]), '#596071', Math.max(2, 3 * scale), 0.7)
    + line(p([8, 14]), p([48, 0]), '#161b24', Math.max(2, 4 * scale), 0.8)
    + circle(p([22, -2]), 5 * scale, '#8b6d55', 0.8);
}

function crane(x: number, flip: 1 | -1): string {
  const dark = '#141923';
  const mast = x;
  return poly([[mast - 8, 322], [mast + 8, 322], [mast + 4, 152], [mast - 4, 152]], dark)
    + line([mast, 168], [mast + flip * 126, 112], dark, 10)
    + line([mast, 190], [mast + flip * 96, 126], dark, 5)
    + line([mast + flip * 78, 128], [mast + flip * 78, 226], dark, 3)
    + poly([[mast + flip * 70, 226], [mast + flip * 86, 226], [mast + flip * 78, 242]], dark)
    + line([mast - 18, 208], [mast + 18, 246], dark, 4)
    + line([mast + 18, 208], [mast - 18, 246], dark, 4);
}

/** One spectator as a simple silhouette: head, shoulders and body. */
function spectator(x: number, y: number, scale: number, colour: string): string {
  return circle([x, y - 21 * scale], 7 * scale, colour)
    + poly([
      [x - 12 * scale, y + 12 * scale], [x - 10 * scale, y - 8 * scale],
      [x, y - 14 * scale], [x + 10 * scale, y - 8 * scale], [x + 12 * scale, y + 12 * scale],
    ], colour);
}

function watchers(y: number, scale: number, skip: [number, number]): string {
  const colours = ['#111720', '#181e28', '#202331'];
  return Array.from({ length: 22 }, (_, i) => {
    const x = 18 + i * 29 + (i % 3) * 4;
    if (x > skip[0] && x < skip[1]) return '';
    return spectator(x, y + (i % 4) * 3, scale * (0.85 + (i % 5) * 0.06), colours[i % colours.length]);
  }).join('');
}

function ring(floor: number, close: boolean): string {
  const left = close ? 96 : 142;
  const right = close ? 560 : 508;
  const front = floor + (close ? 42 : 28);
  const post = close ? 11 : 8;
  const rope = close ? 5 : 4;
  const posts = [left + 28, left + 118, right - 118, right - 28];
  return poly([[left - 36, floor], [right + 34, floor], [right + 72, front], [left - 72, front]], '#3a3034')
    + line([left - 36, floor], [right + 34, floor], '#7a6060', close ? 5 : 4)
    + poly([[left - 72, front], [right + 72, front], [right + 56, front + 20], [left - 58, front + 20]], '#211d23')
    + posts.map((x) => rect(x - post / 2, floor - (close ? 156 : 116), post, close ? 160 : 120, '#252835')
      + circle([x, floor - (close ? 156 : 116)], post * 0.8, '#8b4850')).join('')
    + [-72, -38, -10].map((up) => line(
      [posts[0], floor + up * (close ? 1.25 : 1)],
      [posts[3], floor + up * (close ? 1.25 : 1) - (close ? 8 : 5)],
      '#9e515a', rope, 0.9,
    )).join('')
    + [-72, -38, -10].map((up) => line(
      [posts[0], floor + up * (close ? 1.25 : 1)],
      [posts[1], floor + up * (close ? 1.18 : 0.94) + 8],
      '#743f49', rope * 0.75, 0.85,
    ) + line(
      [posts[2], floor + up * (close ? 1.18 : 0.94) + 8],
      [posts[3], floor + up * (close ? 1.25 : 1)],
      '#743f49', rope * 0.75, 0.85,
    )).join('');
}

function spotlights(floor: number): string {
  return circle([92, floor - 190], 72, 'url(#lamp)', 0.75)
    + circle([548, floor - 182], 76, 'url(#lamp)', 0.7)
    + poly([[82, floor - 188], [102, floor - 188], [238, floor + 8], [170, floor + 8]], '#ffe4a0', 0.08)
    + poly([[538, floor - 180], [558, floor - 180], [454, floor + 8], [386, floor + 8]], '#ffe4a0', 0.08)
    + line([74, floor - 178], [110, floor - 178], '#1a202b', 7)
    + line([530, floor - 170], [566, floor - 170], '#1a202b', 7);
}

function backdrop(floor: number, close: boolean): string {
  const ground = close ? '#342c31' : '#2d2930';
  return sky()
    + mesas()
    + scrapHeap(72, 332, close ? 1.15 : 0.88, '#202634')
    + scrapHeap(574, 330, close ? 1.25 : 0.92, '#1e2431')
    + scrapHeap(326, 344, close ? 0.85 : 0.62, '#242a38')
    + crane(close ? 492 : 470, -1)
    + rect(0, 318, 640, 162, ground)
    + poly([[0, 318], [640, 318], [640, 356], [0, 342]], '#3a3034')
    + watchers(floor - (close ? 88 : 66), close ? 1.2 : 0.86, close ? [170, 474] : [205, 440])
    + ring(floor, close)
    + spotlights(floor)
    + line([0, floor], [640, floor], '#96706b', close ? 3 : 2, 0.45);
}

/** The low wide shot. Its ring floor line is y 362. */
export function backdropWide(): string {
  return backdrop(362, false);
}

/** The closer pit shot. Its ring floor line is y 398. */
export function backdropPit(): string {
  return backdrop(398, true);
}
