// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL DEVOLVE renderer: a side-view 2D aquarium cross-section on Canvas 2D. Painterly, Ghibli-inspired layered watercolour
// gradients (Jade Cocoon North Star), three depth-layered biomes (Pond, Sunlit Reef, Surreal Ocean), and a procedural
// paperdoll creature whose body proportions and palette follow the Shared Core's continuous morph genome, with punchy,
// visible trait mutations (Everything Is Crab): snapping crab claws, spiny shell plates, jet fins, a glowing angler lure.
// Reads state only; never changes the simulation.
(function (root) {
  "use strict";
  var R = {};
  var TAU = Math.PI * 2;
  function rgb(c, a) { return "rgba(" + Math.round(c[0] * 255) + "," + Math.round(c[1] * 255) + "," + Math.round(c[2] * 255) + "," + (a === undefined ? 1 : a) + ")"; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function shade(c, k) { return k >= 0 ? mix(c, [1, 1, 1], k) : mix(c, [0.05, 0.03, 0.08], -k); }
  function hex(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
  function hash01(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  var BIOME = {
    pond: { sky: ["#fbe7c2", "#f6cfa3"], water: ["#8fd3c7", "#4f9fa6", "#2f6f6a"], bed: ["#6f8a4a", "#4b6234"], far: "#6aa59a", ray: "rgba(255,248,214,0.20)" },
    reef: { sky: ["#d8f4ff", "#a6e3f5"], water: ["#5fd0e6", "#2496c4", "#14608f"], bed: ["#f1dfa8", "#d8bf82"], far: "#3d8fb5", ray: "rgba(255,255,240,0.22)" },
    ocean: { sky: ["#2a2f63", "#1d2250"], water: ["#26306e", "#161a48", "#080a24"], bed: ["#1c1a3a", "#0e0c22"], far: "#1a1f4d", ray: "rgba(140,170,255,0.08)" },
  };

  function grad(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function drawBackground(ctx, W, H, cam, tier, t, view) {
    var B = BIOME[tier] || BIOME.pond;
    var sy = cam.surfaceY, fy = cam.floorY;
    // sky / above-water band
    ctx.fillStyle = grad(ctx, 0, 0, 0, Math.max(1, sy), [[0, B.sky[0]], [1, B.sky[1]]]);
    ctx.fillRect(0, 0, W, Math.max(0, sy) + 2);
    if (tier === "pond") { // distant warm hills
      ctx.fillStyle = "rgba(150,170,120,0.55)";
      ctx.beginPath(); ctx.moveTo(0, sy);
      for (var hx = 0; hx <= W; hx += 20) ctx.lineTo(hx, sy - 18 - 14 * Math.sin((hx + cam.cx * 6) * 0.006) - 8 * Math.sin(hx * 0.017));
      ctx.lineTo(W, sy); ctx.fill();
    }
    // water column
    ctx.fillStyle = grad(ctx, 0, sy, 0, H, [[0, B.water[0]], [0.55, B.water[1]], [1, B.water[2]]]);
    ctx.fillRect(0, sy, W, H - sy);
    // watercolour blotches (soft washes)
    for (var i = 0; i < 14; i++) {
      var bx = ((hash01(i * 3.1) * 1.4 - 0.2) * W) - ((cam.cx * cam.scale * 0.25) % W);
      if (bx < -200) bx += W + 400;
      var by = sy + hash01(i * 7.7) * (fy - sy);
      var br = 60 + hash01(i * 1.9) * 120;
      var rg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      var tint = i % 2 ? "255,255,255" : (tier === "ocean" ? "120,90,220" : "20,80,110");
      rg.addColorStop(0, "rgba(" + tint + ",0.10)"); rg.addColorStop(1, "rgba(" + tint + ",0)");
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
    }
    // far silhouettes (parallax 0.4)
    ctx.save();
    var par = cam.cx * 0.4;
    if (tier === "pond") {
      ctx.fillStyle = "rgba(60,120,110,0.35)";
      for (var k = -4; k < 16; k++) {
        var sx = ((k * 9 - par) % 90 + 90) % 90 / 90 * (W + 200) - 100;
        stem(ctx, sx, fy, fy - (fy - sy) * (0.35 + 0.3 * hash01(k)), 6, t, k);
      }
    } else if (tier === "reef") {
      ctx.fillStyle = "rgba(20,80,130,0.35)";
      for (var m = -2; m < 8; m++) {
        var ax = ((m * 26 - par) % 120 + 120) % 120 / 120 * (W + 300) - 150;
        ctx.beginPath(); ctx.arc(ax, fy, 70 + 30 * hash01(m), Math.PI, TAU); ctx.lineTo(ax + 40, fy); ctx.arc(ax, fy, 40, TAU, Math.PI, true); ctx.fill();
      }
    } else {
      // giant silhouettes drifting far away
      ctx.fillStyle = "rgba(4,4,18,0.55)";
      var gx = W * 0.7 - ((cam.cx * cam.scale * 0.15 + t * 6) % (W * 2));
      whale(ctx, gx, sy + (fy - sy) * 0.42, Math.min(W, 520) * 0.6);
      var gx2 = W * 0.2 - ((cam.cx * cam.scale * 0.1 - t * 4) % (W * 2.5));
      whale(ctx, gx2 + W * 1.2, sy + (fy - sy) * 0.7, Math.min(W, 520) * 0.35);
    }
    ctx.restore();
    // light rays / caustics
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var r = 0; r < 6; r++) {
      var rx = ((r * 0.19 + 0.05) * W) + Math.sin(t * 0.3 + r) * 20 - ((cam.cx * cam.scale * 0.5) % (W / 3));
      ctx.fillStyle = B.ray;
      ctx.beginPath(); ctx.moveTo(rx, sy); ctx.lineTo(rx + 30 + r * 6, sy); ctx.lineTo(rx + 110 + r * 10, fy); ctx.lineTo(rx + 40, fy); ctx.closePath(); ctx.fill();
    }
    if (tier === "reef") {
      ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 2;
      for (var c = 0; c < 9; c++) {
        ctx.beginPath();
        var yy = sy + 12 + c * 14;
        for (var xx = 0; xx <= W; xx += 12) ctx.lineTo(xx, yy + Math.sin(xx * 0.03 + t * 1.4 + c) * 4 + Math.sin(xx * 0.011 - t) * 3);
        ctx.stroke();
      }
    }
    ctx.restore();
    // seabed
    ctx.fillStyle = grad(ctx, 0, fy, 0, H, [[0, B.bed[0]], [1, B.bed[1]]]);
    ctx.beginPath(); ctx.moveTo(0, H);
    for (var fx = 0; fx <= W + 8; fx += 8) ctx.lineTo(fx, fy + Math.sin((fx + cam.cx * cam.scale) * 0.02) * 4 + Math.sin((fx + cam.cx * cam.scale) * 0.007) * 5);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    // bed details
    for (var d = 0; d < 26; d++) {
      var wx = ((hash01(d * 5.3) * (cam.scale * 80) - cam.cx * cam.scale) % (W + 60) + W + 60) % (W + 60) - 30;
      var col = tier === "pond" ? "#7fae55" : tier === "reef" ? "#e58c7a" : "#5ef2d0";
      ctx.fillStyle = col; ctx.globalAlpha = tier === "ocean" ? 0.55 + 0.35 * Math.sin(t * 2 + d) : 0.8;
      if (tier === "reef") { ctx.beginPath(); ctx.arc(wx, fy + 8, 3 + hash01(d) * 4, 0, TAU); ctx.fill(); }
      else { ctx.beginPath(); ctx.ellipse(wx, fy + 6, 3, 6 + hash01(d) * 5, 0.3, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    if (tier === "ocean") { // glowing vents
      for (var v = 0; v < 4; v++) {
        var vx = ((v * 21 + 7) * cam.scale - cam.cx * cam.scale) % (W + 200); if (vx < -100) vx += W + 200;
        var vg = ctx.createRadialGradient(vx, fy, 0, vx, fy - 30, 90);
        vg.addColorStop(0, "rgba(255,120,200,0.45)"); vg.addColorStop(0.5, "rgba(120,90,255,0.18)"); vg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(vx, fy - 20, 90, 0, TAU); ctx.fill();
        ctx.fillStyle = "#2a2350"; ctx.beginPath(); ctx.moveTo(vx - 16, fy + 6); ctx.lineTo(vx - 7, fy - 26); ctx.lineTo(vx + 7, fy - 26); ctx.lineTo(vx + 16, fy + 6); ctx.fill();
      }
    }
    // surface line with ripples
    ctx.save();
    ctx.beginPath();
    for (var qx = 0; qx <= W; qx += 6) { var qy = sy + Math.sin(qx * 0.035 + t * 2.2) * 2.5 + Math.sin(qx * 0.013 - t * 1.3) * 2; if (qx === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy); }
    ctx.strokeStyle = tier === "ocean" ? "rgba(170,190,255,0.55)" : "rgba(255,255,255,0.8)"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    // plankton / motes
    for (var p = 0; p < 30; p++) {
      var px = (hash01(p * 2.3) * W + Math.sin(t * 0.4 + p) * 12 - cam.cx * cam.scale * 0.7) % W; if (px < 0) px += W;
      var py = sy + ((hash01(p * 4.1) * (fy - sy) + t * (4 + hash01(p) * 6)) % Math.max(1, fy - sy));
      ctx.fillStyle = tier === "ocean" ? "rgba(150,240,255," + (0.3 + 0.4 * Math.abs(Math.sin(t + p))) + ")" : "rgba(255,255,240,0.35)";
      ctx.beginPath(); ctx.arc(px, py, 1 + hash01(p * 9) * 1.6, 0, TAU); ctx.fill();
    }
  }

  function stem(ctx, x, y0, y1, w, t, k) {
    ctx.beginPath(); ctx.moveTo(x - w / 2, y0);
    ctx.quadraticCurveTo(x + Math.sin(t * 1.2 + k) * 14, (y0 + y1) / 2, x + Math.sin(t * 1.2 + k) * 20, y1);
    ctx.lineTo(x + Math.sin(t * 1.2 + k) * 20 + w, y1);
    ctx.quadraticCurveTo(x + Math.sin(t * 1.2 + k) * 14 + w, (y0 + y1) / 2, x + w / 2, y0);
    ctx.fill();
  }
  function whale(ctx, x, y, s) {
    ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.28, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - s * 0.9, y); ctx.lineTo(x - s * 1.3, y - s * 0.35); ctx.lineTo(x - s * 1.2, y + s * 0.3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.2); ctx.quadraticCurveTo(x + s * 0.1, y + s * 0.6, x + s * 0.35, y + s * 0.55); ctx.quadraticCurveTo(x + s * 0.15, y + s * 0.3, x + s * 0.2, y + s * 0.15); ctx.fill();
  }

  function drawCovers(ctx, cam, g, tier, t) {
    for (var i = 0; i < g.covers.length; i++) {
      var cv = g.covers[i], x = cam.toX(cv.x), rr = cv.r * cam.scale;
      if (x < -rr * 2 || x > ctx.canvas.width + rr * 2) continue;
      if (cv.kind === "lily") {
        var y = cam.surfaceY + 2;
        ctx.fillStyle = "#5aa857"; ctx.beginPath(); ctx.ellipse(x, y, rr * 0.8, rr * 0.13, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "#6fc26a"; ctx.beginPath(); ctx.ellipse(x - rr * 0.1, y - 2, rr * 0.8, rr * 0.1, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(60,120,60,0.7)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y + rr, x - 4, y + rr * 1.8); ctx.stroke();
        // duckweed flecks
        ctx.fillStyle = "#8fd36a"; for (var q = 0; q < 5; q++) { ctx.beginPath(); ctx.arc(x + (q - 2) * rr * 0.45, y + 4 + Math.sin(t + q) * 1.5, 3, 0, TAU); ctx.fill(); }
        if (i % 3 === 0) { ctx.fillStyle = "#f7b7d2"; ctx.beginPath(); ctx.arc(x + rr * 0.3, y - 6, 6, 0, TAU); ctx.fill(); ctx.fillStyle = "#ffe27a"; ctx.beginPath(); ctx.arc(x + rr * 0.3, y - 6, 2.5, 0, TAU); ctx.fill(); }
      } else if (cv.kind === "coral") {
        var yb = cam.floorY + 4;
        ctx.fillStyle = i % 2 ? "#e8736b" : "#d9608f";
        ctx.beginPath(); ctx.moveTo(x - rr * 0.9, yb); ctx.quadraticCurveTo(x - rr * 0.9, yb - rr * 1.2, x, yb - rr * 1.35);
        ctx.quadraticCurveTo(x + rr * 0.9, yb - rr * 1.2, x + rr * 0.9, yb); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,230,200,0.9)";
        ctx.beginPath(); ctx.moveTo(x - rr * 0.45, yb); ctx.quadraticCurveTo(x - rr * 0.45, yb - rr * 0.9, x, yb - rr * 0.95);
        ctx.quadraticCurveTo(x + rr * 0.45, yb - rr * 0.9, x + rr * 0.45, yb); ctx.closePath(); ctx.fill();
        // kelp beside the arch
        ctx.fillStyle = "rgba(70,150,80,0.85)";
        stem(ctx, x + rr * 1.1, yb, yb - rr * 1.6, 8, t, i);
      } else {
        var ys = cam.floorY + 4;
        ctx.strokeStyle = "#c86fd6"; ctx.lineWidth = 4;
        for (var f = -3; f <= 3; f++) {
          ctx.beginPath(); ctx.moveTo(x, ys);
          ctx.quadraticCurveTo(x + f * rr * 0.2 + Math.sin(t + f) * 6, ys - rr * 0.8, x + f * rr * 0.32 + Math.sin(t * 1.3 + f) * 10, ys - rr * (1.1 + 0.1 * Math.abs(f)));
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(255,140,220,0.35)"; ctx.beginPath(); ctx.arc(x, ys - rr * 0.7, rr * 0.9, 0, TAU); ctx.fill();
      }
    }
  }

  // ---- creatures ---------------------------------------------------------------------------------------------
  var SHAPE = {
    morsel: "blob", plankton: "blob", glow_mote: "blob",
    snail: "snail", frog: "frog", turtle: "turtle", reef_turtle: "turtle",
    glow_jelly: "jelly", abyss_eel: "eel", reef_shark: "shark", abyss_stalker: "angler", koi: "koi",
  };

  function eye(ctx, x, y, r) {
    ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = "#1d1a2a"; ctx.beginPath(); ctx.arc(x + r * 0.3, y, r * 0.55, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x + r * 0.45, y - r * 0.25, r * 0.2, 0, TAU); ctx.fill();
  }

  /** Draw one creature in side view, facing +x (caller flips). s = pixel radius. */
  function drawCreature(ctx, kind, s, pal, t, o) {
    o = o || {};
    var shape = SHAPE[kind] || "fish";
    var prim = pal.primary, acc = pal.accent, bel = pal.belly;
    var wag = Math.sin(t * (o.fast ? 16 : 8) + (o.phase || 0));
    ctx.lineJoin = "round";
    if (shape === "blob") {
      var gl = ctx.createRadialGradient(-s * 0.3, -s * 0.3, 0, 0, 0, s);
      gl.addColorStop(0, rgb(shade(prim, 0.5))); gl.addColorStop(1, rgb(prim));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, s * (0.9 + 0.08 * wag), 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(acc, 0.8); ctx.beginPath(); ctx.arc(s * 0.2, s * 0.2, s * 0.35, 0, TAU); ctx.fill();
      return;
    }
    if (shape === "jelly") {
      ctx.fillStyle = rgb(prim, 0.8); ctx.beginPath(); ctx.arc(0, -s * 0.1, s, Math.PI, TAU); ctx.quadraticCurveTo(0, s * 0.35 + wag * s * 0.1, -s, -s * 0.1); ctx.fill();
      ctx.strokeStyle = rgb(acc, 0.8); ctx.lineWidth = Math.max(1.5, s * 0.1);
      for (var j = -2; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(j * s * 0.35, s * 0.15); ctx.quadraticCurveTo(j * s * 0.35 + wag * s * 0.3, s * 0.8, j * s * 0.35 - wag * s * 0.2, s * 1.4); ctx.stroke(); }
      ctx.fillStyle = rgb(bel, 0.6); ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.45, s * 0.25, 0, TAU); ctx.fill();
      return;
    }
    if (shape === "snail") {
      ctx.fillStyle = rgb(bel); ctx.beginPath(); ctx.ellipse(0, s * 0.45, s * 1.2, s * 0.35, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(prim); ctx.beginPath(); ctx.arc(-s * 0.1, -s * 0.05, s * 0.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgb(acc); ctx.lineWidth = Math.max(1.5, s * 0.12); ctx.beginPath();
      for (var a = 0; a < 14; a++) { var an = a * 0.5, rd = s * 0.06 * a; var xx = -s * 0.1 + Math.cos(an) * rd, yy = -s * 0.05 + Math.sin(an) * rd; if (a === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy); }
      ctx.stroke();
      ctx.strokeStyle = rgb(bel); ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.beginPath(); ctx.moveTo(s * 0.9, s * 0.3); ctx.lineTo(s * 1.1, -s * 0.3); ctx.moveTo(s * 0.7, s * 0.3); ctx.lineTo(s * 0.75, -s * 0.35); ctx.stroke();
      return;
    }
    if (shape === "turtle") {
      ctx.fillStyle = rgb(bel); // head, flippers
      ctx.beginPath(); ctx.ellipse(s * 1.05, -s * 0.05, s * 0.38, s * 0.3, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.35, s * 0.5, s * 0.45, s * 0.16, 0.4 + wag * 0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-s * 0.6, s * 0.45, s * 0.35, s * 0.14, -0.3, 0, TAU); ctx.fill();
      var tg = ctx.createRadialGradient(-s * 0.2, -s * 0.4, 0, 0, 0, s);
      tg.addColorStop(0, rgb(shade(prim, 0.35))); tg.addColorStop(1, rgb(shade(prim, -0.2)));
      ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.95, s * 0.65, 0, Math.PI, TAU); ctx.lineTo(s * 0.95, s * 0.15); ctx.lineTo(-s * 0.95, s * 0.15); ctx.fill();
      ctx.strokeStyle = rgb(acc, 0.8); ctx.lineWidth = Math.max(1, s * 0.07);
      for (var h = -1; h <= 1; h++) { ctx.beginPath(); ctx.arc(h * s * 0.4, -s * 0.05, s * 0.2, Math.PI, TAU); ctx.stroke(); }
      eye(ctx, s * 1.15, -s * 0.12, s * 0.1);
      return;
    }
    if (shape === "frog") {
      ctx.fillStyle = rgb(prim);
      ctx.beginPath(); ctx.ellipse(-s * 0.5, s * 0.35, s * 0.55, s * 0.25, -0.3 + wag * 0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, s * 1.05, s * 0.7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(bel); ctx.beginPath(); ctx.ellipse(s * 0.15, s * 0.3, s * 0.7, s * 0.32, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(prim); ctx.beginPath(); ctx.arc(s * 0.35, -s * 0.55, s * 0.3, 0, TAU); ctx.arc(s * 0.75, -s * 0.5, s * 0.28, 0, TAU); ctx.fill();
      eye(ctx, s * 0.35, -s * 0.6, s * 0.2); eye(ctx, s * 0.75, -s * 0.55, s * 0.18);
      return;
    }
    // fish-like bodies
    var L = shape === "eel" ? 2.2 : shape === "shark" ? 1.6 : 1.25;
    var Hh = shape === "eel" ? 0.38 : 0.72;
    // tail
    ctx.fillStyle = rgb(shade(acc, -0.05));
    ctx.beginPath(); ctx.moveTo(-s * L * 0.8, 0);
    ctx.quadraticCurveTo(-s * L * 1.2, -s * 0.2 + wag * s * 0.3, -s * (L + 0.55), -s * 0.7 + wag * s * 0.45);
    ctx.lineTo(-s * (L + 0.35), wag * s * 0.3);
    ctx.lineTo(-s * (L + 0.55), s * 0.7 + wag * s * 0.45);
    ctx.quadraticCurveTo(-s * L * 1.2, s * 0.2 + wag * s * 0.3, -s * L * 0.8, 0); ctx.fill();
    // body with watercolour gradient
    var bg = ctx.createLinearGradient(0, -s * Hh, 0, s * Hh);
    bg.addColorStop(0, rgb(shade(prim, -0.12))); bg.addColorStop(0.5, rgb(prim)); bg.addColorStop(1, rgb(bel));
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(s * L, 0);
    ctx.bezierCurveTo(s * L * 0.6, -s * Hh * 1.25, -s * L * 0.6, -s * Hh * 1.1, -s * L, 0);
    ctx.bezierCurveTo(-s * L * 0.6, s * Hh * 1.1, s * L * 0.6, s * Hh * 1.25, s * L, 0);
    ctx.fill();
    // pattern
    ctx.fillStyle = rgb(acc, 0.75);
    if (shape === "koi") { ctx.beginPath(); ctx.ellipse(s * 0.2, -s * 0.15, s * 0.35, s * 0.25, 0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-s * 0.5, -s * 0.1, s * 0.25, s * 0.2, 0, 0, TAU); ctx.fill(); }
    else if (kind === "clownfish") { ctx.fillStyle = rgb(bel); ctx.fillRect(s * 0.25, -s * Hh, s * 0.18, s * Hh * 2); ctx.fillRect(-s * 0.35, -s * Hh, s * 0.18, s * Hh * 2); }
    else { ctx.beginPath(); ctx.ellipse(-s * 0.1, -s * 0.2, s * 0.5, s * 0.14, 0, 0, TAU); ctx.fill(); }
    // fins
    ctx.fillStyle = rgb(acc, 0.85);
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * Hh * 0.9); ctx.quadraticCurveTo(-s * 0.1, -s * Hh * 1.7, s * 0.35, -s * Hh * 0.95); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.1, s * 0.2); ctx.quadraticCurveTo(-s * 0.2, s * 0.8 + wag * s * 0.1, -s * 0.45, s * 0.35); ctx.fill();
    if (shape === "shark" || shape === "angler") {
      ctx.fillStyle = rgb(shade(prim, -0.25));
      ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * Hh * 0.95); ctx.lineTo(s * 0.05, -s * Hh * 2.0); ctx.lineTo(s * 0.45, -s * Hh * 0.9); ctx.fill();
    }
    if (shape === "angler") {
      ctx.strokeStyle = rgb(acc); ctx.lineWidth = Math.max(1.5, s * 0.06);
      ctx.beginPath(); ctx.moveTo(s * 0.6, -s * Hh * 0.8); ctx.quadraticCurveTo(s * 1.1, -s * 1.8, s * 1.5, -s * 1.1); ctx.stroke();
      var lg = ctx.createRadialGradient(s * 1.5, -s * 1.05, 0, s * 1.5, -s * 1.05, s * 0.6);
      lg.addColorStop(0, "rgba(255,120,190,0.95)"); lg.addColorStop(1, "rgba(255,120,190,0)");
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(s * 1.5, -s * 1.05, s * 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(s * 0.8, s * 0.1); for (var tt = 0; tt < 4; tt++) { ctx.lineTo(s * (0.9 + tt * 0.15), s * 0.32); ctx.lineTo(s * (0.97 + tt * 0.15), s * 0.1); } ctx.fill();
    }
    eye(ctx, s * L * 0.62, -s * 0.2, Math.max(2, s * 0.17));
  }

  /** The player: continuous genome morph + visible trait parts. */
  function drawPlayer(ctx, p, s, t, core, o) {
    o = o || {};
    var G = p.genome, traits = p.traits || [];
    var has = function (x) { return traits.indexOf(x) >= 0; };
    var prim = G.primary, acc = G.accent, bel = G.belly;
    var L = 1.2 * G.elongation, Hh = 0.7 * G.bulk;
    var wag = Math.sin(t * (o.dash ? 22 : 9));
    var bite = p.biteAnim > 0 ? p.biteAnim / 0.25 : 0;
    // morph flash ring
    if (p.morphFlash > 0) {
      ctx.save(); ctx.globalAlpha = p.morphFlash * 0.8; ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 3 + 6 * p.morphFlash;
      ctx.beginPath(); ctx.arc(0, 0, s * (1.6 + (1 - p.morphFlash) * 1.6), 0, TAU); ctx.stroke(); ctx.restore();
    }
    // lure glow halo behind
    if (G.lureGlow > 0.05) {
      var hg = ctx.createRadialGradient(s * 0.4, -s * 1.2, 0, s * 0.4, -s * 1.2, s * (2 + G.lureGlow * 2));
      hg.addColorStop(0, "rgba(255,236,160," + 0.35 * G.lureGlow + ")"); hg.addColorStop(1, "rgba(255,236,160,0)");
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(s * 0.4, -s * 1.2, s * (2 + G.lureGlow * 2), 0, TAU); ctx.fill();
    }
    // tail (sweeps more with finSweep)
    var sweep = 0.6 + G.finSweep * 0.9;
    ctx.fillStyle = rgb(shade(acc, -0.05));
    ctx.beginPath(); ctx.moveTo(-s * L * 0.8, 0);
    ctx.quadraticCurveTo(-s * L * 1.2, wag * s * 0.3, -s * (L + 0.6), -s * sweep + wag * s * 0.5);
    ctx.lineTo(-s * (L + 0.3), wag * s * 0.3);
    ctx.lineTo(-s * (L + 0.6), s * sweep + wag * s * 0.5);
    ctx.quadraticCurveTo(-s * L * 1.2, wag * s * 0.3, -s * L * 0.8, 0); ctx.fill();
    if (has("swift_fins")) { // jet fins: swept side fins + a speed streak
      ctx.fillStyle = rgb(shade(acc, 0.2), 0.95);
      ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.1); ctx.lineTo(-s * 1.1, s * (Hh + 0.9)); ctx.lineTo(-s * 0.2, s * Hh * 0.9); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.1); ctx.lineTo(-s * 1.2, -s * (Hh + 0.8)); ctx.lineTo(-s * 0.3, -s * Hh * 0.9); ctx.fill();
    }
    // body
    var bg = ctx.createLinearGradient(0, -s * Hh, 0, s * Hh);
    bg.addColorStop(0, rgb(shade(prim, -0.15))); bg.addColorStop(0.45, rgb(prim)); bg.addColorStop(1, rgb(bel));
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(s * L, 0);
    ctx.bezierCurveTo(s * L * 0.6, -s * Hh * 1.3, -s * L * 0.6, -s * Hh * 1.1, -s * L, 0);
    ctx.bezierCurveTo(-s * L * 0.6, s * Hh * 1.1, s * L * 0.6, s * Hh * 1.3, s * L, 0);
    ctx.fill();
    // belly wash
    ctx.fillStyle = rgb(bel, 0.55); ctx.beginPath(); ctx.ellipse(s * 0.1, s * Hh * 0.45, s * L * 0.65, s * Hh * 0.35, 0, 0, TAU); ctx.fill();
    // pattern spots from accent
    ctx.fillStyle = rgb(acc, 0.7);
    ctx.beginPath(); ctx.arc(-s * 0.3, -s * Hh * 0.3, s * 0.16, 0, TAU); ctx.arc(-s * 0.75, -s * Hh * 0.1, s * 0.12, 0, TAU); ctx.arc(s * 0.15, -s * Hh * 0.45, s * 0.12, 0, TAU); ctx.fill();
    // dorsal fin
    ctx.fillStyle = rgb(acc, 0.9);
    ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * Hh * 0.95); ctx.quadraticCurveTo(-s * 0.3, -s * (Hh + 0.55 + G.finSweep * 0.4), s * 0.35, -s * Hh * 0.9); ctx.fill();
    // pectoral fin
    ctx.beginPath(); ctx.moveTo(s * 0.15, s * 0.15); ctx.quadraticCurveTo(-s * 0.15, s * (Hh + 0.35) + wag * s * 0.12, -s * 0.5, s * 0.3); ctx.fill();
    // spiny shell plates + dorsal spines
    if (G.shellWeight > 0.08) {
      var sw = Math.min(1, G.shellWeight);
      ctx.fillStyle = rgb(shade(mix(prim, [0.55, 0.35, 0.25], 0.5), -0.1), 0.55 + 0.4 * sw);
      ctx.beginPath(); ctx.ellipse(-s * 0.15, -s * Hh * 0.25, s * L * 0.62 * (0.6 + 0.4 * sw), s * Hh * 0.75 * (0.6 + 0.4 * sw), 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = rgb(shade(acc, -0.3), 0.8); ctx.lineWidth = Math.max(1, s * 0.05);
      for (var q = -2; q <= 1; q++) { ctx.beginPath(); ctx.moveTo(q * s * 0.3, -s * Hh * 0.95); ctx.lineTo(q * s * 0.3 + s * 0.05, -s * Hh * 0.1); ctx.stroke(); }
      if (has("spiny_shell")) {
        ctx.fillStyle = "#f4e6c8";
        for (var sp = -2; sp <= 2; sp++) {
          var bx = sp * s * 0.3 - s * 0.1, by = -s * Hh * (0.95 - 0.08 * Math.abs(sp));
          ctx.beginPath(); ctx.moveTo(bx - s * 0.12, by); ctx.lineTo(bx - s * 0.02, by - s * (0.45 + 0.1 * Math.cos(sp))); ctx.lineTo(bx + s * 0.12, by); ctx.fill();
        }
      }
    }
    // mouth / jaws
    var jaw = G.jawWidth;
    ctx.strokeStyle = rgb(shade(prim, -0.45)); ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath(); ctx.moveTo(s * L * 0.98, s * 0.02); ctx.quadraticCurveTo(s * L * 0.8, s * (0.12 + jaw * 0.25 + bite * 0.25), s * L * 0.62, s * (0.1 + bite * 0.3)); ctx.stroke();
    // crab claws (Wide Jaws): snapping pincers in front of the mouth
    if (has("wide_jaws")) {
      var snap = 0.25 + 0.35 * Math.abs(Math.sin(t * 7)) + bite * 0.4;
      ctx.fillStyle = "#e8704a"; ctx.strokeStyle = "#9c3f24"; ctx.lineWidth = Math.max(1, s * 0.05);
      for (var side = -1; side <= 1; side += 2) {
        ctx.save(); ctx.translate(s * (L * 0.75), side * s * (0.35 + jaw * 0.2)); ctx.rotate(side * 0.25);
        ctx.beginPath(); ctx.moveTo(-s * 0.4, 0); ctx.lineTo(s * 0.1, -side * s * 0.05); ctx.lineTo(s * 0.1, side * s * 0.1); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.35, 0, s * 0.38, s * 0.26, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.rotate(-side * snap); ctx.beginPath(); ctx.moveTo(s * 0.35, -side * s * 0.05); ctx.quadraticCurveTo(s * 0.85, -side * s * 0.3, s * 0.8, side * s * 0.02); ctx.quadraticCurveTo(s * 0.55, -side * s * 0.02, s * 0.35, side * s * 0.05); ctx.fill(); ctx.restore();
        ctx.beginPath(); ctx.moveTo(s * 0.4, side * s * 0.08); ctx.quadraticCurveTo(s * 0.8, side * s * 0.28, s * 0.78, side * s * 0.02); ctx.fill();
        ctx.restore();
      }
    }
    // bioluminescent lure crest
    if (has("bio_lure") || G.lureGlow > 0.5) {
      ctx.strokeStyle = rgb(shade(acc, -0.2)); ctx.lineWidth = Math.max(1.5, s * 0.07);
      ctx.beginPath(); ctx.moveTo(s * 0.2, -s * Hh * 0.9); ctx.quadraticCurveTo(s * 0.5, -s * (Hh + 1.3), s * 1.05, -s * (Hh + 0.9)); ctx.stroke();
      var lx = s * 1.05, ly = -s * (Hh + 0.85);
      var lgr = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 0.7);
      lgr.addColorStop(0, "rgba(255,250,210,1)"); lgr.addColorStop(0.35, "rgba(140,250,255,0.9)"); lgr.addColorStop(1, "rgba(140,250,255,0)");
      ctx.fillStyle = lgr; ctx.beginPath(); ctx.arc(lx, ly, s * 0.7, 0, TAU); ctx.fill();
    }
    eye(ctx, s * L * 0.6, -s * Hh * 0.3, Math.max(2.5, s * 0.2));
    if (p.hidden) { ctx.fillStyle = "rgba(255,255,255,0.0)"; }
  }

  function paletteOf(core, kind) {
    var S = core.SPECIES[kind];
    return { primary: core.hex(S.palette.primary), accent: core.hex(S.palette.accent), belly: core.hex(S.palette.belly) };
  }

  /** Main draw. view: { W, H, t, fx: [{type,x,y,t0,text}], zoom } */
  function draw(ctx, side, view) {
    var core = side.core, g = side.game, W = view.W, H = view.H, t = view.t;
    var snap = side.snapshot();
    var cam = globalThis.RFDShoalDevolveSide.camera(W, H, core.WORLD, snap.player, view.zoom || 1);
    ctx.save();
    if (view.shake) ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
    drawBackground(ctx, W, H, cam, snap.tier, t, view);
    drawCovers(ctx, cam, g, snap.tier, t);
    // creatures: threats outlined warm red, prey unmarked (readable at 640x480)
    var list = snap.creatures.slice().sort(function (a, b) { return b.size - a.size; });
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var x = cam.toX(c.x), y = cam.toY(c.y);
      var s = Math.max(3, c.size * cam.scale * 0.95);
      if (x < -s * 4 || x > W + s * 4) continue;
      ctx.save(); ctx.translate(x, y);
      var face = Math.cos(c.yaw) >= 0 ? 1 : -1;
      ctx.scale(face, 1);
      if (c.relation === "threat") { // small warning chevron above bigger hunters, keeps the creature's own colours visible
        ctx.save();
        var cy = -s * 1.35 - 6 + Math.sin(t * 5 + c.id) * 1.5;
        ctx.fillStyle = "rgba(230,60,50,0.92)"; ctx.strokeStyle = "rgba(60,10,10,0.8)"; ctx.lineWidth = 1.5;
        var cs = Math.max(5, Math.min(11, s * 0.45));
        ctx.beginPath(); ctx.moveTo(-cs, cy - cs * 0.6); ctx.lineTo(cs, cy - cs * 0.6); ctx.lineTo(0, cy + cs * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (c.relation === "prey") {
        ctx.save(); ctx.fillStyle = "rgba(255,250,220,0.55)";
        ctx.beginPath(); ctx.arc(0, s * 1.25 + 3, Math.max(1.5, s * 0.12), 0, TAU); ctx.fill(); ctx.restore();
      }
      if (snap.tier === "ocean" && core.SPECIES[c.kind].palette) {
        var pg = core.SPECIES[c.kind];
        if (pg.hint && pg.hint.lureGlow) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "rgba(120,230,255,0.12)"; ctx.beginPath(); ctx.arc(0, 0, s * 2.2, 0, TAU); ctx.fill(); ctx.restore(); }
      }
      drawCreature(ctx, c.kind, s, paletteOf(core, c.kind), t, { phase: c.id });
      ctx.restore();
    }
    // player
    var p = snap.player;
    var px = cam.toX(p.x), py = cam.toY(p.y);
    var ps = Math.max(6, p.size * cam.scale * 1.05);
    ctx.save(); ctx.translate(px, py);
    var pf = Math.cos(p.yaw) >= 0 ? 1 : -1;
    ctx.scale(pf, 1);
    if (p.hidden) ctx.globalAlpha = 0.55;
    var blink = p.invuln > 0 && side.graceLeft() <= 0 && Math.floor(t * 12) % 2 === 0;
    if (!blink) drawPlayer(ctx, g.player, ps, t, core, {});
    ctx.restore();
    // darkness in the deep: vignette lit around the player (lure widens it)
    if (snap.tier === "ocean") {
      var rad = Math.min(W, H) * (0.42 + (g.player.traits.indexOf("bio_lure") >= 0 ? 0.25 : 0) + p.size * 0.05);
      var dg = ctx.createRadialGradient(px, py, rad * 0.4, px, py, rad * 1.6);
      dg.addColorStop(0, "rgba(0,0,10,0)"); dg.addColorStop(1, "rgba(0,0,12,0.72)");
      ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
    }
    // foreground reeds / kelp silhouettes at edges (parallax 1.2)
    ctx.fillStyle = snap.tier === "ocean" ? "rgba(6,6,24,0.6)" : "rgba(20,70,50,0.45)";
    for (var fr = 0; fr < 5; fr++) {
      var fx = ((fr * 23 + 3) * cam.scale - cam.cx * cam.scale * 1.2) % (W + 120); if (fx < -60) fx += W + 120;
      stem(ctx, fx, H, cam.floorY - (cam.floorY - cam.surfaceY) * (0.25 + 0.2 * hash01(fr)), 12, t, fr * 2);
    }
    // fx
    for (var f = 0; f < (view.fx || []).length; f++) {
      var e = view.fx[f], age = t - e.t0;
      if (age > 1.1) continue;
      ctx.save(); ctx.globalAlpha = 1 - age / 1.1;
      ctx.font = "bold " + Math.round(Math.max(12, H * 0.035)) + "px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(40,20,30,0.7)";
      var tx = cam.toX(e.x), ty = cam.toY(e.y) - age * 30;
      ctx.strokeText(e.text, tx, ty); ctx.fillStyle = e.color || "#fff6d8"; ctx.fillText(e.text, tx, ty);
      ctx.restore();
    }
    ctx.restore();
    return { cam: cam, px: px, py: py };
  }

  R.draw = draw;
  R.drawPlayer = drawPlayer;
  R.drawCreature = drawCreature;
  R.BIOME = BIOME;
  if (typeof module !== "undefined" && module.exports) module.exports = R; else root.RFDShoalDevolveRender = R;
})(typeof globalThis !== "undefined" ? globalThis : this);
