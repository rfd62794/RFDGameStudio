// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL DEVOLVE game runtime: side-view 2D reverse-port of Shoal Evolve on the synced Shared Core. Owns the loop, input
// (keyboard, touch, gamepad, Miyoo Mini Plus buttons), HUD, evolution picker, ascend/death/apex screens and audio blips.
// Modes: "web" (desktop + phone inside GameShell) and "miyoo" (fixed 640x480 handheld layout, Miyoo button map).
(function (root) {
  "use strict";
  var Core = root.RFDShoalEvolveCore, Side = root.RFDShoalDevolveSide, Render = root.RFDShoalDevolveRender;

  var KEYMAP_WEB = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
    Space: "dash", ShiftLeft: "dash", ShiftRight: "dash", KeyJ: "dash",
    KeyE: "evolve", Enter: "confirm", KeyQ: "ascend", Escape: "pause", KeyP: "pause", KeyR: "restart",
    Digit1: "c1", Digit2: "c2", Digit3: "c3", Digit4: "c4",
  };
  // Miyoo Mini Plus: the browser/SDL key codes Onion's key map sends for each button.
  var KEYMAP_MIYOO = {
    ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
    Space: "dash",        // A
    ControlLeft: "back",  // B
    ShiftLeft: "evolve",  // X
    AltLeft: "ascend",    // Y
    ShiftRight: "evolve", // X (some builds)
    ControlRight: "pause",// SELECT
    Enter: "start",       // START
    Escape: "menu",       // MENU
    KeyE: "prev", Tab: "next", // L1 / R1 (Tab captured)
  };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function fmt(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  function mount(container, opts) {
    opts = opts || {};
    var mode = opts.mode === "miyoo" ? "miyoo" : "web";
    var keymap = mode === "miyoo" ? KEYMAP_MIYOO : KEYMAP_WEB;
    var params = new URLSearchParams(location.search);
    var seed = params.get("seed") || opts.seed || "devolve";
    var manual = params.has("manual");

    container.classList.add("sd-root", "sd-" + mode);
    container.innerHTML = "";
    var stage = el("div", "sd-stage");
    var canvas = el("canvas", "sd-canvas");
    stage.appendChild(canvas);
    var hud = el("div", "sd-hud");
    stage.appendChild(hud);
    var overlay = el("div", "sd-overlay");
    stage.appendChild(overlay);
    var touch = el("div", "sd-touch");
    // GameShell mounts only the light mobile shell (no mk-touch class), so decide touch UI here: coarse pointer / touch screen,
    // or ?touch=1 (tests), unless ?touch=0.
    if (mode === "web") {
      var tq = params.get("touch");
      var coarse = false; try { coarse = matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints || 0) > 0 && matchMedia("(hover: none)").matches; } catch (e) {}
      if (tq === "1" || (tq !== "0" && coarse)) container.classList.add("sd-force-touch");
    }
    stage.appendChild(touch);
    container.appendChild(stage);

    var side = Side.createSideGame({ seed: seed, core: Core });
    var g = side.game;
    var screen = "title"; // title | play | evolve | dead | apex | pause
    var held = {};
    var pressedEdge = {};
    var fx = [], banners = [];
    var time = 0, shake = 0;
    var evolveIndex = 0;
    var audio = null;
    var stats = { frames: 0 };

    // HUD parts
    var hudTop = el("div", "sd-hud-top");
    var tierEl = el("div", "sd-tier");
    var heartsEl = el("div", "sd-hearts");
    var dnaEl = el("div", "sd-dna");
    hudTop.appendChild(tierEl); hudTop.appendChild(heartsEl); hudTop.appendChild(dnaEl);
    var goalWrap = el("div", "sd-goal");
    var goalLabel = el("div", "sd-goal-label");
    var goalBar = el("div", "sd-bar"); var goalFill = el("div", "sd-bar-fill"); goalBar.appendChild(goalFill);
    goalWrap.appendChild(goalLabel); goalWrap.appendChild(goalBar);
    var traitRow = el("div", "sd-traits");
    var hint = el("div", "sd-hint");
    var bannerEl = el("div", "sd-banner");
    hud.appendChild(hudTop); hud.appendChild(goalWrap); hud.appendChild(traitRow); hud.appendChild(bannerEl); hud.appendChild(hint);

    function banner(text, secs) { banners.push({ text: text, until: time + (secs || 2.6) }); }

    function beep(freq, dur, type, vol) {
      try {
        if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === "suspended") audio.resume();
        var o = audio.createOscillator(), gn = audio.createGain();
        o.type = type || "sine"; o.frequency.value = freq;
        gn.gain.value = vol || 0.06; gn.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
        o.connect(gn); gn.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
      } catch (e) { /* audio optional */ }
    }

    // ---- touch controls (web phone) ----
    var stick = { x: 0, y: 0, id: null };
    if (mode === "web") {
      var pad = el("div", "sd-pad"); var knob = el("div", "sd-knob"); pad.appendChild(knob); touch.appendChild(pad);
      var btns = el("div", "sd-btns");
      [["dash", "DASH"], ["evolve", "EVOLVE"], ["ascend", "ASCEND"]].forEach(function (b) {
        var btn = el("button", "sd-btn sd-btn-" + b[0], b[1]); btn.type = "button"; btn.dataset.act = b[0];
        btn.addEventListener("pointerdown", function (e) { e.preventDefault(); press(b[0]); held[b[0]] = true; });
        btn.addEventListener("pointerup", function () { held[b[0]] = false; });
        btn.addEventListener("pointercancel", function () { held[b[0]] = false; });
        btns.appendChild(btn);
      });
      touch.appendChild(btns);
      function padMove(e) {
        var r = pad.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        var l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
        stick.x = dx; stick.y = -dy;
        knob.style.transform = "translate(" + dx * r.width * 0.3 + "px," + dy * r.height * 0.3 + "px)";
      }
      pad.addEventListener("pointerdown", function (e) { e.preventDefault(); stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); padMove(e); });
      pad.addEventListener("pointermove", function (e) { if (stick.id === e.pointerId) padMove(e); });
      function padEnd(e) { if (stick.id === e.pointerId) { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ""; } }
      pad.addEventListener("pointerup", padEnd); pad.addEventListener("pointercancel", padEnd);
      // drag anywhere on the canvas steers toward the finger (phone-friendly)
      var drag = null;
      canvas.addEventListener("pointerdown", function (e) { if (e.pointerType === "mouse" && !matchMedia("(pointer: coarse)").matches) return; drag = { x: e.clientX, y: e.clientY }; });
      canvas.addEventListener("pointermove", function (e) { if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; var l = Math.hypot(dx, dy); if (l < 8) { stick.x = stick.y = 0; return; } stick.x = dx / Math.max(l, 40); stick.y = -dy / Math.max(l, 40); });
      function dragEnd() { if (drag) { drag = null; if (stick.id === null) { stick.x = 0; stick.y = 0; } } }
      canvas.addEventListener("pointerup", dragEnd); canvas.addEventListener("pointercancel", dragEnd);
    }

    // ---- actions ----
    function press(act) {
      pressedEdge[act] = true;
      if (audio === null) beep(1, 0.01, "sine", 0.0001);
    }
    function availableTraits() { return Core.TRAIT_IDS.filter(function (t) { return g.player.traits.indexOf(t) < 0; }); }

    function openEvolve() {
      if (g.mode !== "play") return;
      screen = "evolve"; evolveIndex = 0; renderOverlay();
    }
    function chooseEvolve(id) {
      if (side.evolve(id)) { beep(660, 0.25, "triangle", 0.08); setTimeout(function () { beep(990, 0.3, "triangle", 0.07); }, 120); banner("Evolved: " + Core.TRAITS[id].name + "!", 2.4); checkSynergy(); }
      screen = "play"; renderOverlay();
    }
    var lastSyn = "";
    function checkSynergy() {
      var s = g.synergies().join(",");
      if (s && s !== lastSyn) { var names = g.synergies().map(function (x) { return Core.SYNERGIES[x].name; }); banner("Synergy: " + names.join(" + ") + "!", 3); beep(520, 0.2, "square", 0.04); }
      lastSyn = s;
    }
    function tryAscend() {
      if (side.ascend()) { beep(440, 0.3, "sine", 0.08); setTimeout(function () { beep(880, 0.5, "sine", 0.08); }, 200); banner("Ascending to " + Core.TIER_NAMES[g.tier].replace(/^Tier \d \u00b7 /, "") + "!", 3); fx = []; }
    }

    function handleEdges() {
      var e = pressedEdge; pressedEdge = {};
      var any = Object.keys(e).length > 0;
      if (screen === "title") {
        if (e.confirm || e.dash || e.start || e.ascend || e.evolve) { screen = "play"; renderOverlay(); banner("Eat smaller creatures. Hide in cover from bigger ones.", 3.5); }
        return;
      }
      if (screen === "evolve") {
        var opts2 = availableTraits();
        if (e.up || e.left || e.prev) evolveIndex = (evolveIndex + opts2.length - 1) % Math.max(1, opts2.length);
        if (e.down || e.right || e.next) evolveIndex = (evolveIndex + 1) % Math.max(1, opts2.length);
        for (var k = 1; k <= 4; k++) if (e["c" + k] && opts2[k - 1]) { chooseEvolve(opts2[k - 1]); return; }
        if (e.confirm || e.dash || e.start || e.evolve) {
          var id = opts2[evolveIndex];
          if (id && g.player.dna >= Core.TRAITS[id].cost) chooseEvolve(id); else if (!opts2.length) { screen = "play"; renderOverlay(); }
          return;
        }
        if (e.back || e.pause || e.menu || e.ascend && mode === "web") { screen = "play"; renderOverlay(); }
        renderOverlay();
        return;
      }
      if (screen === "dead") {
        if (e.confirm || e.dash || e.start) { side.respawnTier(); screen = "play"; renderOverlay(); }
        if (e.back || e.restart || e.evolve) { side.restartRun(); screen = "play"; renderOverlay(); lastSyn = ""; }
        return;
      }
      if (screen === "apex") {
        if (e.confirm || e.dash || e.start) { side.continueAfterApex(); screen = "play"; renderOverlay(); }
        if (e.back || e.restart || e.evolve) { side.restartRun(); screen = "play"; renderOverlay(); lastSyn = ""; }
        return;
      }
      if (screen === "pause") {
        if (e.pause || e.start || e.confirm || e.dash || e.back || e.menu) { screen = "play"; renderOverlay(); }
        if (e.restart || e.evolve && mode === "miyoo") { side.restartRun(); screen = "play"; renderOverlay(); }
        return;
      }
      if (screen === "play") {
        if (e.evolve) openEvolve();
        if (e.ascend) tryAscend();
        if (e.pause || e.start || e.menu) { screen = "pause"; renderOverlay(); }
        if (e.restart) { side.restartRun(); lastSyn = ""; }
        if (e.confirm && mode === "web") { if (g.ascendReady) tryAscend(); else if (g.canEvolve()) openEvolve(); }
      }
      void any;
    }

    function onKey(ev, down) {
      var act = keymap[ev.code] || keymap[ev.key];
      if (!act && mode === "miyoo" && ev.key === "y") act = "ascend";
      if (!act) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Tab", "Enter"].indexOf(ev.code) >= 0) ev.preventDefault();
      if (down) { if (!held[act]) press(act); held[act] = true; }
      else held[act] = false;
    }
    var kd = function (ev) { onKey(ev, true); }, ku = function (ev) { onKey(ev, false); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);

    // gamepad
    var gpPrev = {};
    function pollGamepad() {
      var pads = navigator.getGamepads ? navigator.getGamepads() : [];
      var v = { x: 0, y: 0 };
      for (var i = 0; i < pads.length; i++) {
        var gp = pads[i]; if (!gp) continue;
        var ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
        if (gp.buttons[14] && gp.buttons[14].pressed) ax = -1; if (gp.buttons[15] && gp.buttons[15].pressed) ax = 1;
        if (gp.buttons[12] && gp.buttons[12].pressed) ay = -1; if (gp.buttons[13] && gp.buttons[13].pressed) ay = 1;
        if (Math.abs(ax) > 0.2) v.x = ax; if (Math.abs(ay) > 0.2) v.y = -ay;
        var map = { 0: "dash", 1: "back", 2: "evolve", 3: "ascend", 9: "start", 8: "pause" };
        if (mode === "web") { map[1] = "evolve"; map[2] = "ascend"; }
        Object.keys(map).forEach(function (b) {
          var p = gp.buttons[b] && gp.buttons[b].pressed, key = i + ":" + b;
          if (p && !gpPrev[key]) press(map[b]);
          gpPrev[key] = p;
        });
        if (gp.buttons[0] && gp.buttons[0].pressed) held.dash = true; else if (gpPrev["d" + i]) held.dash = false;
        gpPrev["d" + i] = gp.buttons[0] && gp.buttons[0].pressed;
      }
      return v;
    }

    // ---- overlay screens ----
    function button(label, fn, cls) { var b = el("button", "sd-obtn " + (cls || ""), label); b.type = "button"; b.addEventListener("click", function (ev) { ev.stopPropagation(); fn(); }); return b; }
    function renderOverlay() {
      overlay.innerHTML = "";
      overlay.className = "sd-overlay";
      var keys = mode === "miyoo";
      if (screen === "play") { overlay.classList.add("sd-hidden"); return; }
      var card = el("div", "sd-card");
      if (screen === "title") {
        card.appendChild(el("h2", "sd-title", "Shoal Devolve"));
        card.appendChild(el("p", "sd-sub", "A side-view eat, survive, grow & evolve journey"));
        card.appendChild(el("p", "sd-copy", "Start as a tiny pond dweller. Eat smaller creatures to grow and to take on their colours and shape. Spend DNA on mutations, hide in cover from bigger hunters, and ascend: Pond \u2192 Sunlit Reef \u2192 Surreal Ocean."));
        card.appendChild(el("p", "sd-keys", keys ? "D-pad swim \u00b7 A dash \u00b7 X evolve \u00b7 Y ascend \u00b7 START pause" : "Move: WASD / arrows / stick / drag \u00b7 Dash: Space \u00b7 Evolve: E \u00b7 Ascend: Q"));
        card.appendChild(button(keys ? "Press A to dive in" : "Dive in", function () { screen = "play"; renderOverlay(); banner("Eat smaller creatures. Hide in cover from bigger ones.", 3.5); }, "sd-primary"));
      } else if (screen === "evolve") {
        card.appendChild(el("h2", "sd-title", "Evolve"));
        card.appendChild(el("p", "sd-sub", "DNA: " + g.player.dna));
        var listEl = el("div", "sd-choices");
        var opts3 = availableTraits();
        if (!opts3.length) card.appendChild(el("p", "sd-copy", "You carry every mutation."));
        opts3.forEach(function (id, i) {
          var T = Core.TRAITS[id], afford = g.player.dna >= T.cost;
          var row = el("button", "sd-choice" + (i === evolveIndex ? " sd-focus" : "") + (afford ? "" : " sd-dim")); row.type = "button";
          row.appendChild(el("span", "sd-choice-name", (keys ? "" : (i + 1) + ". ") + T.name));
          row.appendChild(el("span", "sd-choice-cost", T.cost + " DNA"));
          row.appendChild(el("span", "sd-choice-text", T.text));
          row.addEventListener("click", function () { evolveIndex = i; if (afford) chooseEvolve(id); else renderOverlay(); });
          listEl.appendChild(row);
        });
        // synergy preview
        var syn = Object.keys(Core.SYNERGIES).map(function (k) { return Core.SYNERGIES[k]; });
        var sy = el("div", "sd-syn");
        sy.appendChild(el("div", "sd-syn-title", "Synergies"));
        syn.forEach(function (S) {
          var owned = S.traits.filter(function (t) { return g.player.traits.indexOf(t) >= 0; }).length;
          sy.appendChild(el("div", "sd-syn-row" + (owned === 2 ? " sd-owned" : ""), S.text));
        });
        card.appendChild(listEl); card.appendChild(sy);
        card.appendChild(el("p", "sd-keys", keys ? "D-pad choose \u00b7 A pick \u00b7 B back" : "\u2191\u2193 choose \u00b7 Enter pick \u00b7 Esc back"));
        card.appendChild(button("Back", function () { screen = "play"; renderOverlay(); }));
      } else if (screen === "dead") {
        card.appendChild(el("h2", "sd-title", "Eaten!"));
        card.appendChild(el("p", "sd-copy", "Something bigger got you. Your growth and mutations stay with you."));
        card.appendChild(button(keys ? "A: try this tier again" : "Try this tier again", function () { side.respawnTier(); screen = "play"; renderOverlay(); }, "sd-primary"));
        card.appendChild(button(keys ? "B: new run" : "New run", function () { side.restartRun(); screen = "play"; renderOverlay(); lastSyn = ""; }));
      } else if (screen === "apex") {
        card.appendChild(el("h2", "sd-title", "Apex of the Surreal Ocean!"));
        card.appendChild(el("p", "sd-copy", "From a pond morsel-eater to the deep's apex. Meals eaten: " + g.stats.eaten + " \u00b7 evolutions: " + g.stats.evolutions + " \u00b7 time: " + Math.round(g.time) + "s."));
        card.appendChild(button(keys ? "A: keep swimming" : "Keep swimming", function () { side.continueAfterApex(); screen = "play"; renderOverlay(); }, "sd-primary"));
        card.appendChild(button(keys ? "B: new run" : "New run", function () { side.restartRun(); screen = "play"; renderOverlay(); lastSyn = ""; }));
      } else if (screen === "pause") {
        card.appendChild(el("h2", "sd-title", "Paused"));
        card.appendChild(el("p", "sd-keys", keys ? "D-pad swim \u00b7 A dash \u00b7 X evolve \u00b7 Y ascend" : "WASD/arrows move \u00b7 Space dash \u00b7 E evolve \u00b7 Q ascend"));
        card.appendChild(button("Resume", function () { screen = "play"; renderOverlay(); }, "sd-primary"));
        card.appendChild(button(keys ? "X: new run" : "New run", function () { side.restartRun(); screen = "play"; renderOverlay(); lastSyn = ""; }));
      }
      overlay.appendChild(card);
    }
    overlay.addEventListener("pointerdown", function () { if (screen === "title") { screen = "play"; renderOverlay(); } });

    // ---- sizing ----
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, dpr = 1;
    function resize() {
      var r = stage.getBoundingClientRect();
      if (mode === "miyoo") { W = 640; H = 480; dpr = 1; }
      else { W = Math.max(200, Math.round(r.width)); H = Math.max(160, Math.round(r.height)); dpr = Math.min(2, window.devicePixelRatio || 1); }
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(stage);
    window.addEventListener("resize", resize);
    resize();

    // ---- HUD ----
    function tierGoal() {
      var D = Core.TIER_DEF[g.tier], s = g.playerSize();
      if (g.tier === "ocean") return { label: g.apex ? "Apex reached" : "Grow to Apex: " + fmt(s) + " / " + fmt(D.apexSize), k: Math.min(1, s / D.apexSize) };
      return { label: g.ascendReady ? "Ready to ascend!" : "Grow to ascend: " + fmt(s) + " / " + fmt(D.ascendSize), k: Math.min(1, s / D.ascendSize) };
    }
    function updateHud() {
      var p = g.player;
      tierEl.textContent = Core.TIER_NAMES[g.tier].replace("Gentle Pond", "Pond");
      var hearts = "";
      for (var i = 0; i < g.maxHp(); i++) hearts += (p.hp >= i + 1) ? "\u2665" : "\u2661";
      heartsEl.textContent = hearts;
      dnaEl.textContent = "DNA " + p.dna + (g.canEvolve() ? " \u25b2" : "");
      dnaEl.classList.toggle("sd-ready", g.canEvolve());
      var tg = tierGoal(); goalLabel.textContent = tg.label; goalFill.style.width = (tg.k * 100).toFixed(1) + "%";
      goalWrap.classList.toggle("sd-ready", g.ascendReady);
      traitRow.innerHTML = "";
      p.traits.forEach(function (t) { traitRow.appendChild(el("span", "sd-chip", Core.TRAITS[t].name)); });
      g.synergies().forEach(function (s) { traitRow.appendChild(el("span", "sd-chip sd-chip-syn", Core.SYNERGIES[s].name)); });
      if (side.graceLeft() > 0 && screen === "play") traitRow.appendChild(el("span", "sd-chip sd-chip-grace", "Safe start " + Math.ceil(side.graceLeft()) + "s"));
      else if (p.hidden) traitRow.appendChild(el("span", "sd-chip sd-chip-hide", "Hidden"));
      banners = banners.filter(function (b) { return b.until > time; });
      bannerEl.textContent = banners.length ? banners[banners.length - 1].text : "";
      bannerEl.classList.toggle("sd-hidden", !banners.length);
      var prompt = "";
      if (g.ascendReady && g.tier !== "ocean") prompt = mode === "miyoo" ? "Press Y to ascend" : "Press Q (or ASCEND) to ascend";
      else if (g.canEvolve()) prompt = mode === "miyoo" ? "Press X to evolve" : "Press E (or EVOLVE) to evolve";
      hint.textContent = prompt;
      hint.classList.toggle("sd-hidden", !prompt || screen !== "play");
      hud.classList.toggle("sd-hidden", screen === "title");
    }

    // ---- loop ----
    var acc = 0, last = performance.now(), lastTier = g.tier;
    function inputVector(gpv) {
      var x = 0, y = 0;
      if (held.left) x -= 1; if (held.right) x += 1; if (held.up) y += 1; if (held.down) y -= 1;
      if (stick.x || stick.y) { x = stick.x; y = stick.y; }
      if (gpv && (gpv.x || gpv.y)) { x = gpv.x; y = gpv.y; }
      return { x: x, y: y };
    }
    function processEvents() {
      g.events.forEach(function (ev) {
        if (ev.type === "eat") { fx.push({ x: ev.x, y: ev.y, t0: time, text: "+" + Core.SPECIES[ev.kind].dna + " DNA", color: "#fff3b0" }); beep(740 + Math.random() * 80, 0.08, "sine", 0.05); }
        if (ev.type === "bite") { shake = 10; beep(140, 0.25, "sawtooth", 0.06); fx.push({ x: g.player.x, y: g.player.y + 1, t0: time, text: "Ouch!", color: "#ffb0a0" }); }
        if (ev.type === "dash") beep(300, 0.1, "triangle", 0.03);
      });
      if (g.mode === "dead" && screen === "play") { screen = "dead"; renderOverlay(); }
      if (g.mode === "victory" && screen === "play") { screen = "apex"; renderOverlay(); banner("Apex!", 3); }
    }
    function frame(now) {
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      var gpv = pollGamepad();
      handleEdges();
      if (screen === "play") {
        time += dt;
        acc += dt;
        var v = inputVector(gpv);
        var dash = !!held.dash; held.dash = false;
        while (acc >= Core.STEP) { side.step({ x: v.x, y: v.y, dash: dash }, Core.STEP); dash = false; acc -= Core.STEP; processEvents(); }
      } else { time += dt * 0.3; }
      shake = Math.max(0, shake - dt * 40);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Render.draw(ctx, side, { W: W, H: H, t: time, fx: fx, shake: shake });
      fx = fx.filter(function (f) { return time - f.t0 < 1.2; });
      updateHud();
      stats.frames++;
      if (!manual) raf = requestAnimationFrame(frame);
    }
    var raf = 0;
    renderOverlay();
    raf = requestAnimationFrame(frame);

    var api = {
      ready: true,
      mode: mode,
      side: side,
      get game() { return side.game; },
      screen: function () { return screen; },
      start: function () { if (screen === "title") { screen = "play"; renderOverlay(); } },
      /** advance the simulation by secs in manual mode (deterministic screenshots) */
      advance: function (secs) {
        var n = Math.round(secs / Core.STEP);
        for (var i = 0; i < n; i++) { if (screen === "play") { side.step(api._auto || {}, Core.STEP); processEvents(); } time += Core.STEP; }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        Render.draw(ctx, side, { W: W, H: H, t: time, fx: fx });
        updateHud();
      },
      setAuto: function (inp) { api._auto = inp; },
      press: function (a) { press(a); handleEdges(); },
      openEvolve: openEvolve,
      info: function () { var s = side.snapshot(); return { screen: screen, tier: s.tier, mode: s.mode, size: s.player.size, dna: s.player.dna, hp: s.player.hp, traits: s.player.traits, genome: s.player.genome, grace: side.graceLeft(), creatures: s.creatures.length, W: W, H: H, canvas: [canvas.width, canvas.height] }; },
      destroy: function () { cancelAnimationFrame(raf); window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); if (ro) ro.disconnect(); },
    };
    root.shoalDevolve = api;
    return api;
  }

  root.ShoalDevolveGame = { mount: mount, KEYMAP_MIYOO: KEYMAP_MIYOO, KEYMAP_WEB: KEYMAP_WEB };
})(typeof globalThis !== "undefined" ? globalThis : this);
