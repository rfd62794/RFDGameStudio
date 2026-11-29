/**
 * The showcase's script, bundled into the page: a tier, size, pose, palette and
 * view switcher for one asset, and a tier switcher for the galleries.
 */

import { createIdScope } from '../../artGen/primitives';
import { createLibrary } from '../art/library';
import { TIERS, TIER_NAMES, type AssetDef, type Tier, type View } from '../art/types';
import { VIEWS } from '../art/views';
import { renderScreen } from '../ui/screen';
import type { LayoutFile, ThemeFile } from '../ui/types';

export const PICKER_SIZES: readonly [string, number, number][] = [
  ['32', 32, 32], ['64', 64, 64], ['128', 128, 128], ['192', 192, 192],
  ['256x320', 256, 320], ['512', 512, 512],
];

function start(): void {
  const data = document.getElementById('shape-kit-data');
  if (!data) return;
  const library = createLibrary(JSON.parse(data.textContent ?? '[]') as AssetDef[]);
  const scope = createIdScope('js');
  const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const state = { asset: 'creature/forest/fox', tier: 3 as Tier, size: 3, pose: 'idle', variant: 'default', view: '' };

  const fit = (id: string, width: number, height: number) => {
    const def = library.get(id);
    const k = Math.min(width / def.design.width, height / def.design.height);
    return { width: Math.round(def.design.width * k), height: Math.round(def.design.height * k) };
  };
  const draw = (id: string, tier: Tier, width: number, height: number, view?: string) =>
    library.svg(id, {
      tier, ...fit(id, width, height), ids: scope, pose: state.pose, variant: state.variant,
      view: (view || undefined) as View | undefined,
    });
  const figure = (svg: string, caption: string) => `<figure>${svg}<figcaption>${caption}</figcaption></figure>`;

  const select = (id: string, values: readonly string[], current: string, onPick: (v: string) => void) => {
    const element = byId<HTMLSelectElement>(id);
    element.innerHTML = values.map(v => `<option${v === current ? ' selected' : ''}>${v}</option>`).join('');
    element.onchange = () => onPick(element.value);
  };
  const buttons = (id: string, labels: readonly string[], current: number, onPick: (i: number) => void) => {
    const element = byId(id);
    element.innerHTML = labels.map(
      (l, i) => `<button type="button" aria-pressed="${i === current}">${l}</button>`).join('');
    [...element.children].forEach((child, i) => { (child as HTMLButtonElement).onclick = () => onPick(i); });
  };

  const update = () => {
    const [, w, h] = PICKER_SIZES[state.size];
    select('pick-pose', library.poses(state.asset), state.pose, v => { state.pose = v; update(); });
    select('pick-variant', library.variants(state.asset), state.variant, v => { state.variant = v; update(); });
    buttons('pick-tier', TIERS.map(t => TIER_NAMES[t]), state.tier, i => { state.tier = i as Tier; update(); });
    buttons('pick-size', PICKER_SIZES.map(s => s[0]), state.size, i => { state.size = i; update(); });
    const coverage = library.coverage(state.asset);
    const view = state.view || VIEWS.find(v => coverage[v] === 'authored') || 'front';
    buttons('pick-view', VIEWS.map(v => `${v} (${coverage[v]})`), VIEWS.indexOf(view as View),
      i => { state.view = VIEWS[i]; update(); });
    const drawing = library.drawing(state.asset, state.pose, state.variant, undefined, view as View);
    const svg = draw(state.asset, state.tier, w, h, view);
    byId('pick-main').innerHTML = figure(
      svg, `${w}x${h} at ${TIER_NAMES[state.tier]}: ${library.shapes(state.asset, state.tier, state.pose)} shapes, ` +
        `${(svg.length / 1024).toFixed(1)} KB of SVG, view ${view} (${drawing.viewSource})`);
    byId('pick-tiers').innerHTML = TIERS.map(
      t => figure(draw(state.asset, t, 150, 190, view), `q${t}`)).join('');
    byId('pick-sizes').innerHTML = PICKER_SIZES.slice(0, 5).map(
      ([label, sw, sh]) => figure(draw(state.asset, state.tier, sw, sh, view), label)).join('');
    byId('pick-views').innerHTML = VIEWS.map(
      v => figure(draw(state.asset, state.tier, 150, 190, v), `${v}: ${coverage[v]}`)).join('');
  };

  const ui = JSON.parse(document.getElementById('shape-kit-ui')?.textContent ?? 'null') as
    { theme: ThemeFile; layouts: LayoutFile[] } | null;
  document.querySelectorAll<HTMLElement>('[data-screen]').forEach(figureElement => {
    const layout = ui?.layouts.find(l => l.layout === figureElement.dataset.screen);
    if (ui && layout) {
      figureElement.insertAdjacentHTML(
        'afterbegin', renderScreen(layout, 'desktop', { library, theme: ui.theme, ids: scope }));
    }
  });

  select('pick-asset', library.ids().sort(), state.asset, v => {
    Object.assign(state, { asset: v, pose: 'idle', variant: 'default', view: '' });
    update();
  });
  update();

  document.querySelectorAll<HTMLElement>('[data-show]').forEach(button => {
    button.onclick = () => {
      const wanted = button.dataset.show;
      document.querySelectorAll<HTMLElement>('[data-show]').forEach(
        b => b.setAttribute('aria-pressed', String(b === button)));
      document.querySelectorAll<HTMLElement>('section[data-group]').forEach(
        s => { s.hidden = wanted !== 'all' && s.dataset.group !== wanted; });
    };
  });
  document.querySelectorAll<HTMLElement>('[data-gallery-tier]').forEach(button => {
    button.onclick = () => {
      const tier = Number(button.dataset.galleryTier) as Tier;
      document.querySelectorAll<HTMLElement>('[data-gallery-tier]').forEach(
        b => b.setAttribute('aria-pressed', String(b === button)));
      document.querySelectorAll<HTMLElement>('[data-art]').forEach(card => {
        const id = card.dataset.art as string;
        const size = Number(card.dataset.px);
        const svg = library.svg(id, { tier, ...fit(id, size, size), ids: scope });
        const old = card.querySelector(':scope > svg');
        if (old) old.outerHTML = svg;
      });
    };
  });
  document.querySelectorAll<HTMLElement>('[data-pick]').forEach(card => {
    card.onclick = () => {
      Object.assign(state, { asset: card.dataset.pick, pose: 'idle', variant: 'default', view: '' });
      byId<HTMLSelectElement>('pick-asset').value = state.asset;
      update();
      byId('inspect').scrollIntoView({ behavior: 'smooth' });
    };
  });
  const mode = byId<HTMLButtonElement>('toggle-theme');
  mode.onclick = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
  };
  const cards = byId<HTMLButtonElement>('toggle-cards');
  cards.onclick = () => { document.body.classList.toggle('flip-cards'); };
}

start();
