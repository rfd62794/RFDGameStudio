/**
 * The geometry the Miyoo mechs are drawn with: polygons, circles, lines, paths,
 * superellipses, regular polygons and tapered limb segments, as SVG text.
 *
 * A form filled with `SHADE` is painted as the art plan's detailed tier: the
 * part's gradient, surface markings, a hard-edged shadow and a rim of light, all
 * clipped to the form and lit from the top left of the screen. The heavy line
 * round a whole part is added by the rasteriser. Everything comes from numbers;
 * no picture is read.
 */

export type Point = [number, number];

/** A part's colours, light to dark, and the colour of what glows on it. */
export interface Palette {
  light: string;
  mid: string;
  dark: string;
  glow: string;
}

/** The markings on a part's larger forms. */
export type Surface = 'plain' | 'panels' | 'vents' | 'bands' | 'scales' | 'rings' | 'facets';

/** Left, top, right, bottom. */
export type Bounds = [number, number, number, number];

export const INK = '#05070c';
/** The fill of a part's main forms. */
export const SHADE = 'url(#shade)';

/** The line between the forms of one part. */
const SEAM = 2.2;
/** How far the shadow and the rim of light reach in from a form's edge, on screen. */
const SHADOW: Point = [-5, -6];
const RIM: Point = [2.5, 3];
/** Forms narrower than this carry no markings. */
const MARKED_FROM = 22;

/** The part being drawn: its markings, how far it is turned, and its form count. */
const part = { surface: 'plain' as Surface, turn: 0, forms: 0, ink: 1, details: true };

const n = (value: number): string => String(Math.round(value * 10) / 10);
const list = (points: Point[]): string => points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');

/** Starts a new part: one is drawn per file. */
export function begin(surface: Surface, ink = 1, details = true): void {
  part.surface = surface;
  part.turn = 0;
  part.forms = 0;
  part.ink = ink;
  part.details = details;
}

/** An ink width at the part size's weight. */
function inked(width: number): number {
  if (part.ink === 1) return width;
  return Math.round((width + Math.min(width, 3) * (part.ink - 1)) * 100) / 100;
}

/** A rivet dot, left out of the small size where detail would read as noise. */
export function rivet(centre: Point, r: number, fill: string, width = 2): string {
  return part.details ? circle(centre, r, fill, width) : '';
}

export function gradient({ light, mid, dark }: Palette): string {
  return '<linearGradient id="shade" x1="0" y1="0" x2="0.8" y2="1">'
    + `<stop offset="0" stop-color="${light}"/><stop offset="0.45" stop-color="${mid}"/>`
    + `<stop offset="1" stop-color="${dark}"/></linearGradient>`;
}

export function add(a: Point, b: Point): Point {
  return [a[0] + b[0], a[1] + b[1]];
}

/** Turned clockwise on screen by `degrees` about the origin. */
export function rotate([x, y]: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

/** The surface's markings across a form's bounds. */
function markings([left, top, right, bottom]: Bounds): string {
  const w = right - left;
  const h = bottom - top;
  if (part.surface === 'plain' || Math.min(w, h) < MARKED_FROM) return '';
  const draw = (d: string) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${inked(2)}" `
    + 'stroke-opacity="0.4" stroke-linecap="round"/>';
  const across = (y: number, sag: number) => `M ${n(left)} ${n(y)} Q ${n(left + w / 2)} ${n(y + sag)} `
    + `${n(right)} ${n(y)} `;
  const every = (step: number, from: number, to: number) =>
    Array.from({ length: Math.max(0, Math.ceil((to - from) / step)) }, (_, i) => from + i * step);
  switch (part.surface) {
    case 'panels': {
      // A seam with a rivet each side.
      const y = top + h * 0.66;
      const rivets = [0.24, 0.76].map((share) => `<circle cx="${n(left + w * share)}" cy="${n(y + 5)}" `
        + `r="2" fill="${INK}" fill-opacity="0.6"/>`).join('');
      return draw(across(y, 0)) + rivets;
    }
    case 'vents':
      return draw(every(11, top + h * 0.55, bottom - 4)
        .map((y) => `M ${n(left)} ${n(y - 6)} L ${n(left + w / 2)} ${n(y)} L ${n(right)} ${n(y - 6)} `)
        .join(''));
    case 'bands':
      return draw(across(top + h * 0.36, 5) + across(top + h * 0.72, 5));
    case 'rings':
      return draw(every(12, top + 12, bottom - 5).map((y) => across(y, 6)).join(''));
    case 'facets': {
      const middle = `${n(left + w * 0.55)} ${n(top + h * 0.55)}`;
      return draw(`M ${n(left)} ${n(top + h * 0.3)} L ${middle} L ${n(right)} ${n(top + h * 0.25)} `
        + `M ${middle} L ${n(left + w * 0.45)} ${n(bottom)}`);
    }
    case 'scales':
      return draw(every(10, top + 9, bottom - 3).map((y, row) =>
        every(12, left + (row % 2) * 6, right).map((x) => `M ${n(x)} ${n(y)} q 5 7 10 0 `).join(''))
        .join(''));
  }
}

/** A shaded form: `element` writes its shape with the attributes it is given. */
function form(element: (attributes: string) => string, bounds: Bounds, width: number): string {
  part.forms += 1;
  const id = `form${part.forms}`;
  const everywhere = 'x="-999" y="-999" width="1998" height="1998"';
  // The strip of the form that a copy of it, moved by `by`, leaves uncovered.
  const strip = (name: string, by: Point, colour: string, opacity: number) => {
    const [dx, dy] = rotate(by, -part.turn);
    return `<mask id="${id}${name}" maskUnits="userSpaceOnUse" ${everywhere}>`
      + `<rect ${everywhere} fill="#ffffff"/>`
      + `<g transform="translate(${n(dx)} ${n(dy)})">${element('fill="#000000"')}</g></mask>`
      + `<g mask="url(#${id}${name})">${element(`fill="${colour}" fill-opacity="${opacity}"`)}</g>`;
  };
  return `<clipPath id="${id}">${element('')}</clipPath>`
    + element(`fill="${SHADE}"`)
    + `<g clip-path="url(#${id})">${markings(bounds)}</g>`
    + strip('shadow', SHADOW, '#000000', 0.3)
    + strip('rim', RIM, '#ffffff', 0.45)
    + element(`fill="none" stroke="${INK}" stroke-width="${inked(width)}" stroke-linejoin="round"`);
}

export function poly(points: Point[], fill: string, width = SEAM): string {
  const element = (attributes: string) => `<polygon points="${list(points)}" ${attributes}/>`;
  if (fill !== SHADE) {
    return element(`fill="${fill}" stroke="${INK}" stroke-width="${inked(width)}" stroke-linejoin="round"`);
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return form(element, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], width);
}

export function circle(centre: Point, r: number, fill: string, width = SEAM): string {
  if (fill === SHADE) return poly(superellipse(centre, r, r, 2), fill, width);
  const [x, y] = centre;
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${INK}" `
    + `stroke-width="${inked(width)}"/>`;
}

export function line(a: Point, b: Point, colour: string, width: number): string {
  return `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="${colour}" `
    + `stroke-width="${inked(width)}" stroke-linecap="round"/>`;
}

/** A closed shape from path data. A shaded one needs its bounds. */
export function path(d: string, fill: string, bounds?: Bounds, width = SEAM): string {
  const element = (attributes: string) => `<path d="${d}" ${attributes}/>`;
  if (fill === SHADE && bounds) return form(element, bounds, width);
  return element(`fill="${fill}" stroke="${INK}" stroke-width="${inked(width)}" stroke-linejoin="round"`);
}

export function stroke(d: string, colour: string, width: number): string {
  return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${inked(width)}" `
    + 'stroke-linecap="round" stroke-linejoin="round"/>';
}

/** A quadratic curve as a coloured bar with a dark outline. */
export function curve(a: Point, bend: Point, b: Point, colour: string, width: number): string {
  const d = `M ${n(a[0])} ${n(a[1])} Q ${n(bend[0])} ${n(bend[1])} ${n(b[0])} ${n(b[1])}`;
  return stroke(d, INK, width + 4) + stroke(d, colour, width);
}

/** `content` drawn only inside the shape `d`. */
export function clipped(d: string, content: string): string {
  return `<clipPath id="inside"><path d="${d}"/></clipPath><g clip-path="url(#inside)">${content}</g>`;
}

/** |x/a|^n + |y/b|^n = 1: n = 2 is an ellipse, a larger n squares the corners. */
export function superellipse([cx, cy]: Point, a: number, b: number, exponent: number, steps = 48): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const t = (2 * Math.PI * i) / steps;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return [
      cx + a * Math.sign(c) * Math.abs(c) ** (2 / exponent),
      cy + b * Math.sign(s) * Math.abs(s) ** (2 / exponent),
    ] as Point;
  });
}

export function ngon([cx, cy]: Point, r: number, sides: number, turn = -Math.PI / 2, sx = 1, sy = 1): Point[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = turn + (2 * Math.PI * i) / sides;
    return [cx + sx * r * Math.cos(a), cy + sy * r * Math.sin(a)] as Point;
  });
}

/** A limb segment: two circles joined by their outline, from joint `a` to joint `b`. */
export function taper(a: Point, b: Point, ra: number, rb: number, steps = 10): Point[] {
  const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const cap = ([x, y]: Point, r: number, from: number): Point[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = heading + from + (Math.PI * i) / steps;
      return [x + r * Math.cos(t), y + r * Math.sin(t)] as Point;
    });
  return [...cap(a, ra, Math.PI / 2), ...cap(b, rb, -Math.PI / 2)];
}

/** The point a share `t` of the way from `a` to `b`, pushed sideways by `off`. */
export function along(a: Point, b: Point, t: number, off = 0): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * t - (dy / length) * off, a[1] + dy * t + (dx / length) * off];
}

/** What `draw` draws about the origin, moved to `at` and turned, still lit from the top left. */
export function placed([x, y]: Point, degrees: number, draw: () => string): string {
  const before = part.turn;
  part.turn += degrees;
  const content = draw();
  part.turn = before;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(degrees)})">${content}</g>`;
}

/** What `draw` draws about the origin, moved, turned and squashed in its local x. */
export function placedSquash([x, y]: Point, degrees: number, squash: number, draw: () => string): string {
  const before = part.turn;
  part.turn += degrees;
  const content = draw();
  part.turn = before;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(degrees)}) scale(${n(squash)} 1)">${content}</g>`;
}
