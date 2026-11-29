/** Schemas of the theme, component catalogue and layout files. */

import { z } from 'zod';
import { assetId, viewName } from './asset';

const text = z.string().min(1);
const num = z.number().finite();
const int = z.number().int();
const colour = z.string().regex(/^#[0-9a-f]{6}$/);
const tone = z.enum(['accent', 'good', 'warn', 'bad', 'muted']);
const risk = z.enum(['low', 'medium', 'high', 'extreme']);
const unit = z.tuple([num.min(0).max(1), num.min(0).max(1)]);
const artRef = { art: assetId, pose: text.optional(), variant: text.optional() };
const slot = {
  art: assetId.optional(), variant: text.optional(), icon: text.optional(), label: text.optional(),
  count: int.nonnegative().optional(), rarity: z.enum(['common', 'rare', 'epic', 'legend']).optional(),
  locked: z.boolean().optional(),
};
const cursor = int.nonnegative().optional();

const o = <T extends z.ZodRawShape>(name: string, shape: T) =>
  z.strictObject({ component: z.literal(name), ...shape });

export const component: z.ZodType<unknown> = z.lazy(() => z.discriminatedUnion('component', [
  o('titleBar', { title: text, subtitle: text.optional(), stats: z.array(z.strictObject({ icon: text, value: text, tone: tone.optional() })).optional() }),
  o('footerHints', { hints: z.array(z.strictObject({ key: z.enum(['A', 'B', 'X', 'Y', 'L', 'R', 'START', 'SELECT', 'DPAD']), label: text })).min(1) }),
  o('panel', { title: text.optional(), lines: z.array(text).optional(), icon: text.optional(), tone: tone.optional() }),
  o('buttons', { buttons: z.array(z.strictObject({ label: text, icon: text.optional(), danger: z.boolean().optional(), disabled: z.boolean().optional() })).min(1), cursor, direction: z.enum(['row', 'column']).optional() }),
  o('list', { title: text.optional(), items: z.array(z.strictObject({ label: text, detail: text.optional(), icon: text.optional(), art: assetId.optional(), value: text.optional(), tone: tone.optional(), disabled: z.boolean().optional(), toggle: z.boolean().optional(), slider: num.min(0).max(1).optional() })).min(1), cursor }),
  o('grid', { title: text.optional(), cells: z.array(z.strictObject(slot)), columns: int.positive(), cursor }),
  o('tabs', { tabs: z.array(text).min(2), active: int.nonnegative(), shoulders: z.boolean().optional() }),
  o('statBars', { title: text.optional(), stats: z.array(z.strictObject({ label: text, value: num, max: num.positive(), tone: tone.optional(), delta: num.optional() })).min(1) }),
  o('budgetMeter', { label: text, used: num.nonnegative(), limit: num.positive(), pending: num.nonnegative().optional(), unit: text.optional() }),
  o('riskBadge', { level: risk, note: text.optional() }),
  o('comparison', { left: text, right: text, rows: z.array(z.strictObject({ label: text, a: num, b: num, lowerBetter: z.boolean().optional() })).min(1) }),
  o('modal', { title: text, text: text.optional(), options: z.array(z.strictObject({ label: text, icon: text.optional() })).min(1), cursor }),
  o('toast', { text, tone: tone.optional(), icon: text.optional() }),
  o('tooltip', { title: text.optional(), text, pointer: z.enum(['left', 'right', 'top', 'bottom']).optional() }),
  o('map', { nodes: z.array(z.strictObject({ id: text, at: unit, icon: text, state: z.enum(['done', 'current', 'open', 'locked']), label: text.optional(), risk: risk.optional() })).min(1), edges: z.array(z.strictObject({ from: text, to: text })), cursor: text.optional() }),
  o('slot', { ...slot, selected: z.boolean().optional() }),
  o('dialogue', { speaker: text, portrait: z.strictObject(artRef).optional(), text, choices: z.array(text).optional(), cursor }),
  o('resources', { items: z.array(z.strictObject({ icon: text, value: num, max: num.positive().optional(), label: text.optional(), tone: tone.optional() })).min(1) }),
  o('stage', { actors: z.array(z.strictObject({ ...artRef, at: unit, size: num.positive().max(1), view: viewName.optional() })), floor: assetId.optional(), sky: colour.optional(), caption: text.optional() }),
  o('scene', { legend: z.record(z.string().length(1), assetId), map: z.array(text).min(1), sprites: z.array(z.strictObject({ ...artRef, at: z.tuple([num, num]), scale: num.positive().optional() })).optional(), cursor: z.tuple([int, int]).optional() }),
  o('banner', { title: text, subtitle: text.optional(), tone: tone.optional() }),
  o('text', { text, size: z.enum(['sm', 'md', 'lg', 'xl']).optional(), align: z.enum(['start', 'middle', 'end']).optional(), tone: tone.optional() }),
  o('stack', { direction: z.enum(['row', 'column']).optional(), items: z.array(z.strictObject({ flex: num.positive(), node: component })).min(1) }),
]));

const colours = z.strictObject({
  bg: colour, surface: colour, surface2: colour, border: colour, text: colour, muted: colour,
  accent: colour, onAccent: colour, good: colour, warn: colour, bad: colour, focus: colour,
});

export const themeSchema = z.strictObject({
  version: int.positive(),
  spacing: int.positive(),
  radius: int.nonnegative(),
  font: z.strictObject({ sm: int.min(14), md: int.min(14), lg: int.min(14), xl: int.min(14), xxl: int.min(14) }),
  family: z.strictObject({ body: text, display: text }),
  themes: z.record(text, z.strictObject({ colours })),
});

export const componentDocSchema = z.strictObject({
  id: text,
  version: int.positive(),
  use: text,
  focusable: z.boolean(),
  examples: z.array(z.strictObject({ name: text, size: z.tuple([int.positive(), int.positive()]), props: component })).min(1),
});

/** Resolver trees may only use flex: fixed fractions differ between resolvers. */
const tree: z.ZodType<unknown> = z.lazy(() => z.strictObject({
  id: text.optional(),
  direction: z.enum(['column', 'row']).optional(),
  flex: num.positive().optional(),
  children: z.array(tree).optional(),
}));

export const layoutSchema = z.strictObject({
  layout: z.string().regex(/^[a-z0-9_]+$/),
  version: int.positive(),
  name: text,
  use: text,
  trees: z.strictObject({ handheld: tree, phone: tree.optional(), desktop: tree.optional() }),
  regions: z.record(text, component),
  tweaks: z.strictObject({ handheld: z.record(text, component).optional(), phone: z.record(text, component).optional(), desktop: z.record(text, component).optional() }).optional(),
  overlays: z.array(z.strictObject({ id: text, rect: z.tuple([num.min(0).max(1), num.min(0).max(1), num.positive().max(1), num.positive().max(1)]), node: component })).optional(),
});
