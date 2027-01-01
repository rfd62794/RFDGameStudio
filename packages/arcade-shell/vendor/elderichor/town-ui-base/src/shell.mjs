// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// The town UI base shell: the shared screen frame for the town UIs, in the look of the Micro Town HUD.
// Core, always on screen (the "kept" rows of docs/design/town-ui-features.md):
//   movement   the movement layer over the stage (the shared controls component mounts here or on the stage)
//   context    ONE thumb-size context button (the HUD kit prompt)
//   pack       the top bar of chips: status, carry, bag
//   map        the map corner (top right)
//   menu       the menu button and its sheet
// Optional: the More drawer, which lists the plug-ins of the register. A plug-in that is on gets a host in the drawer body.
//
// The look comes from the shared HUD kit (agents/lib/hudkit.js), passed IN as `hudkit` so this folder imports nothing outside itself.
// Without it the shell still builds the same DOM with the same hk-* class names, so a page that links the kit sheet looks the same.
//
//   const ui = createTownUiShell({ doc, hudkit, style, register, words, mount, insets });
//   ui.slots.pack / .map / .menu / .movement / .context / .more      elements a game fills
//   ui.setContext({ label, hidden, onClick })  ui.openMenu() ui.closeMenu()  ui.openMore() ui.closeMore()
//   ui.attachControls(surface, options, controls?)   hands the surface to the shared controls component (RfdControls), passed in
//   ui.layout(w, h)   ui.destroy()

export const CORE_SLOTS = Object.freeze(["movement", "context", "pack", "map", "menu"]);
const WORDS = Object.freeze({ menu: "Menu", more: "More", close: "Close", context: "Do", moreEmpty: "Nothing here yet. Optional features arrive as plug-ins.",
  ownDemos: "Own demos", ownerTools: "Owner tools" });

export function createTownUiShell({ doc = globalThis.document, hudkit = null, style = null, register = null, words = {},
  mount = null, insets = null, owner = false, data = {}, adopt = null } = {}) {
  if (!doc) throw new Error("town ui base: no document");
  const W = { ...WORDS, ...words };
  const P = hudkit && typeof hudkit.parts === "function" ? hudkit.parts(doc) : null;
  const host = mount || doc.body;
  const mk = (tag, cls, id, parent) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (id) e.id = id;
    if (parent) parent.appendChild(e); return e; };
  const button = (id, text, parent, o = {}) => {
    const b = P ? (o.round ? P.roundButton({ id, parent }) : o.prompt ? P.prompt({ id, parent }) : P.button({ id,
      parent })) : mk("button", o.round ? "hk-btn hk-btn--round" : o.prompt ? "hk-btn hk-prompt" : "hk-btn", id,
      parent);
    b.type = "button"; b.textContent = text; if (o.tone) b.setAttribute("data-tone", o.tone); if (o.hidden) b.hidden = true; return b;
  };

  // adopt: a page that already draws its own core (Micro Town) hands the shell its elements: {pack, map, context, movement}. Nothing of the page is
  // re-drawn or moved: the shell's own chrome (movement layer, Menu, More, their sheets) is built detached, so the API works and the screen is the page's own.
  const root = adopt ? doc.createElement("div") : mk("div", "tub", "tubRoot", host);
  const A = adopt || {};
  const movement = A.movement || mk("div", "tub-movement", "tubMovement", root);
  if (!A.movement) movement.setAttribute("aria-hidden", "true");
  const pack = A.pack || (P ? P.bar({ id: "tubPack", kind: "top", parent: root }) : mk("div", "hk-bar hk-bar--top", "tubPack", root));
  if (!A.pack) pack.classList.add("tub-pack");
  const map = A.map || mk("div", "tub-map", "tubMap", root);
  const menuBtn = button("tubMenuBtn", W.menu, root, { tone: "slate" });
  menuBtn.classList.add("tub-menu-btn"); menuBtn.setAttribute("aria-expanded", "false"); menuBtn.setAttribute("aria-controls", "tubMenu");
  const moreBtn = button("tubMoreBtn", W.more, root, { tone: "quiet" });
  moreBtn.classList.add("tub-more-btn"); moreBtn.setAttribute("aria-expanded", "false"); moreBtn.setAttribute("aria-controls", "tubMore");
  const context = A.context || button("tubContext", W.context, root, { prompt: true, hidden: true });

  const panel = (id, titleText) => {
    if (P) { const p = P.panel({ id, parent: root, hidden: true, closeId: id + "Close" }); p.title.textContent = titleText;
      p.close.textContent = W.close; return { root: p.root, body: p.body, close: p.close, title: p.title }; }
    const r = mk("section", "hk-sheet", id, root); r.hidden = true;
    const head = mk("div", "hk-sheet__head", null, r), title = mk("h2", "hk-sheet__title", null, head);
    title.textContent = titleText;
    const close = mk("button", "hk-btn", id + "Close", head); close.type = "button"; close.textContent = W.close; close.setAttribute("data-tone", "quiet");
    const body = mk("div", "hk-sheet__body", null, r);
    return { root: r, body, close, title };
  };
  const menu = panel("tubMenu", W.menu);
  const more = panel("tubMore", W.more);
  more.root.classList.add("tub-more");
  const moreList = mk("div", "tub-more__list", "tubMoreList", more.body);
  const moreHosts = mk("div", "tub-more__hosts", "tubMoreHosts", more.body);

  let contextHandler = null, controlsHandle = null, destroyed = false;
  const mounted = new Map(); // plug-in id -> host element

  if (!A.context) context.addEventListener("click", () => { if (contextHandler) contextHandler(); });
  const show = (p, on, btn) => { p.root.hidden = !on; if (btn) btn.setAttribute("aria-expanded", String(on)); };
  menuBtn.addEventListener("click", () => { const open = menu.root.hidden; show(more, false, moreBtn); show(menu, open, menuBtn); });
  menu.close.addEventListener("click", () => show(menu, false, menuBtn));
  moreBtn.addEventListener("click", () => { const open = more.root.hidden; show(menu, false, menuBtn); show(more, open, moreBtn); if (open) drawMore(); });
  more.close.addEventListener("click", () => show(more, false, moreBtn));

  function syncPlugins() {
    if (!register) return;
    const on = new Set(register.list().filter((p) => p.enabled).map((p) => p.id));
    for (const [id, h] of mounted) if (!on.has(id)) {
      const rec = register._record(id); if (rec && rec.unmount) { try { rec.unmount(h); } catch { /* the plug-in's own error */ } }
      h.remove(); mounted.delete(id);
    }
    for (const id of on) if (!mounted.has(id)) {
      const rec = register._record(id); if (!rec) continue;
      const h = mk("section", "tub-plugin", null, moreHosts); h.dataset.plugin = id;
      const t = mk("h3", "tub-plugin__title", null, h); t.textContent = rec.title;
      const body = mk("div", "tub-plugin__body", null, h);
      mounted.set(id, h);
      const note = (text) => { const n = mk("p", "hk-note", null, body); n.textContent = text; return n; };
      // the data it needs: a missing name leaves the plug-in waiting (nothing of it runs); the rest of the screen is untouched
      const have = (n) => { try { const v = typeof data === "function" ? data(n) : data[n]; return v !== undefined && v !== null; } catch { return false; } };
      const missing = rec.needs.filter((n) => !have(n));
      if (missing.length) { h.dataset.state = "waiting"; note("Waiting for: " + missing.join(", ")); continue; }
      const getData = (n) => (typeof data === "function" ? data(n) : data[n]);
      const guard = (fn) => (...a) => { try { return fn(...a); } catch (e) { h.dataset.state = "broken"; register.markBroken(id, e); return undefined; } };
      if (rec.button) { const b = button(null, rec.button.label, body); b.dataset.pluginButton = id; b.addEventListener("click",
        guard(() => rec.button.onClick({ doc, shell: api, data: getData }))); }
      if (rec.mount) { try { rec.mount(body, { doc, shell: api, data: getData }); } catch (e) { h.dataset.state = "broken";
        note("This feature has a problem and is off the screen: " + String(e && e.message ? e.message : e)); register.markBroken(id,
        e); } }
    }
  }

  function drawMore() {
    moreList.replaceChildren();
    if (!register) return;
    const rows = register.more();
    if (!rows.length) { const n = mk("p", "hk-note tub-more__empty", null, moreList); n.textContent = W.moreEmpty; }
    for (const p of rows) {
      const r = P ? P.row({ parent: moreList }).root : mk("div", "hk-row", null, moreList);
      r.classList.add("tub-more__row"); r.dataset.plugin = p.id;
      const label = mk("span", "tub-more__label", null, r); label.textContent = p.title;
      const b = button(null, p.enabled ? "On" : "Off", r, { tone: p.enabled ? undefined : "brown" });
      b.dataset.pluginToggle = p.id; b.setAttribute("aria-pressed", String(p.enabled));
      b.addEventListener("click", () => { register.toggle(p.id); });
    }
    if (register.isOwner()) {
      const demos = register.list({ placement: "own-demo" });
      if (demos.length) { const h = mk("h3", "tub-more__group", null, moreList); h.textContent = W.ownDemos; for (const p of demos) { const r = mk("div",
        "hk-row tub-more__row tub-more__row--listed", null, moreList); r.dataset.plugin = p.id; r.textContent = p.title;
        } }
    }
    syncPlugins();
  }

  const place = (e, r) => { e.style.left = r.x + "px"; e.style.top = r.y + "px"; e.style.width = r.w + "px"; e.style.height = r.h + "px"; };
  const api = {
    root, slots: { movement, context, pack, map, menu: menu.body, menuButton: menuBtn, more: more.body, moreButton: moreBtn },
    register,
    setContext({ label, hidden, onClick } = {}) {
      if (label != null) context.textContent = label;
      if (hidden != null) context.hidden = !!hidden;
      if (onClick !== undefined) contextHandler = onClick;
      return context;
    },
    openMenu() { show(more, false, moreBtn); show(menu, true, menuBtn); },
    closeMenu() { show(menu, false, menuBtn); },
    openMore() { show(menu, false, menuBtn); show(more, true, moreBtn); drawMore(); },
    closeMore() { show(more, false, moreBtn); },
    isMoreOpen: () => !more.root.hidden,
    isMenuOpen: () => !menu.root.hidden,
    refresh: () => { syncPlugins(); if (!more.root.hidden) drawMore(); },
    mountedPlugins: () => [...mounted.keys()],
    /** the HUD kit's screen regions, when the kit and its style were passed in */
    layout(w, h, ins = insets) { return hudkit && style && typeof hudkit.layout === "function" ? hudkit.layout(style, w, h, ins || undefined) : null; },
    /** put the prompt where the kit says it stands (right side, under the top band) */
    placePrompt(w, h) { const L = api.layout(w, h); if (L) place(context, L.prompt); return L; },
    /**
     * Hand a surface to the shared controls component. `controls` is RfdControls (passed in, or the page global).
     * The base never reads game state: the caller passes onIntent and reads the returned handle.
     */
    attachControls(surface, options = {}, controls = globalThis.RfdControls) {
      if (!controls || typeof controls.create !== "function") throw new Error("town ui base: the shared controls component (RfdControls) was not passed in");
      if (controlsHandle && typeof controlsHandle.destroy === "function") controlsHandle.destroy();
      controlsHandle = controls.create({ surface: surface || movement, profile: "onfoot", ...options });
      root.dataset.controls = "attached";
      return controlsHandle;
    },
    controls: () => controlsHandle,
    destroy() {
      if (destroyed) return; destroyed = true;
      if (controlsHandle && typeof controlsHandle.destroy === "function") controlsHandle.destroy();
      controlsHandle = null;
      for (const [id, h] of mounted) { const rec = register && register._record(id); if (rec && rec.unmount) { try { rec.unmount(h);
        } catch { /* its own */ } } }
      mounted.clear();
      if (off) off();
      root.remove();
    },
  };
  const off = register ? register.onChange(() => api.refresh()) : null;
  if (owner && register) register.setOwner(true);
  syncPlugins();
  return api;
}
