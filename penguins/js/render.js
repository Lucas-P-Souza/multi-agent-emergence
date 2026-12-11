// Canvas drawing: ice, snow, wind, penguins.
(function (root) {
  'use strict';
  var K = 0.78;           // vertical squash (slightly top-down view)
  var VIEW_W = 58;        // view width in units (≈ 11.6 m)
  var NB = 12;            // number of precomputed tints

  // colour scale for surface temperature (°C)
  var STOPS = [[-14, [58, 92, 214]], [-6, [64, 160, 240]], [2, [120, 214, 236]], [10, [190, 236, 200]],
    [17, [255, 214, 90]], [23, [255, 150, 60]], [28, [240, 80, 50]]];
  function tempRGB(t) {
    if (t <= STOPS[0][0]) return STOPS[0][1].slice();
    for (var i = 1; i < STOPS.length; i++) {
      if (t <= STOPS[i][0]) {
        var a = STOPS[i - 1], b = STOPS[i], f = (t - a[0]) / (b[0] - a[0]);
        return [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * f); });
      }
    }
    return STOPS[STOPS.length - 1][1].slice();
  }
  function rgb(c, a) { return a == null ? 'rgb(' + c + ')' : 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function bucketTemp(b) { return -14 + (b + 0.5) * (42 / NB); }
  function tempBucket(t) { return Math.max(0, Math.min(NB - 1, Math.floor((t + 14) / (42 / NB)))); }

  // sprites: side, front and back views, in NB tints plus frozen
  var SW = 72, SH = 92;   // sprite size in px (drawn at 1 unit = 30 px)
  function mk() { var c = document.createElement('canvas'); c.width = SW; c.height = SH; return c; }
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }

  function drawPenguin(g, view, belly, glow, frozen) {
    var cx = SW / 2, base = SH - 8;
    var black = frozen ? '#6f8fa8' : '#1b2330', black2 = frozen ? '#89a9c0' : '#2c3747';
    var yellow = frozen ? '#cfe6f2' : '#ffb63a', beak = frozen ? '#9fb6c6' : '#f08a24', feet = frozen ? '#a9c3d4' : '#f39a3a';
    g.save();
    if (glow) { g.shadowColor = glow; g.shadowBlur = 16; g.shadowOffsetY = 0; }
    // feet
    g.fillStyle = feet;
    ell(g, cx - 9, base - 2, 8, 4); g.fill(); ell(g, cx + 9, base - 2, 8, 4); g.fill();
    // body
    g.fillStyle = black;
    g.beginPath();
    g.moveTo(cx, 10);
    g.bezierCurveTo(cx + 22, 10, cx + 30, 40, cx + 27, 62);
    g.bezierCurveTo(cx + 25, 78, cx + 14, base, cx, base);
    g.bezierCurveTo(cx - 14, base, cx - 25, 78, cx - 27, 62);
    g.bezierCurveTo(cx - 30, 40, cx - 22, 10, cx, 10);
    g.fill();
    g.shadowBlur = 0;
    if (view === 'back') {
      g.fillStyle = black2; ell(g, cx, 48, 15, 24); g.fill();
      g.fillStyle = black; ell(g, cx - 25, 52, 6, 18, 0.25); g.fill(); ell(g, cx + 25, 52, 6, 18, -0.25); g.fill();
      g.fillStyle = yellow; ell(g, cx - 15, 24, 3.5, 6, 0.4); g.fill(); ell(g, cx + 15, 24, 3.5, 6, -0.4); g.fill();
    } else if (view === 'front') {
      g.fillStyle = belly; g.beginPath();
      g.moveTo(cx, 26); g.bezierCurveTo(cx + 19, 28, cx + 21, 58, cx + 17, 72);
      g.bezierCurveTo(cx + 12, base - 3, cx - 12, base - 3, cx - 17, 72);
      g.bezierCurveTo(cx - 21, 58, cx - 19, 28, cx, 26); g.fill();
      g.fillStyle = yellow; ell(g, cx - 14, 27, 5, 7, 0.5); g.fill(); ell(g, cx + 14, 27, 5, 7, -0.5); g.fill();
      g.fillStyle = black; ell(g, cx - 26, 55, 5.5, 17, 0.18); g.fill(); ell(g, cx + 26, 55, 5.5, 17, -0.18); g.fill();
      // eyes
      g.fillStyle = '#fff'; ell(g, cx - 7, 21, 3.6, 4); g.fill(); ell(g, cx + 7, 21, 3.6, 4); g.fill();
      g.fillStyle = '#0b0f16';
      if (frozen) { g.fillRect(cx - 10, 21, 6, 1.6); g.fillRect(cx + 4, 21, 6, 1.6); }
      else { ell(g, cx - 6.5, 21.5, 1.9, 2.2); g.fill(); ell(g, cx + 6.5, 21.5, 1.9, 2.2); g.fill(); }
      g.fillStyle = beak; g.beginPath(); g.moveTo(cx - 4, 26); g.lineTo(cx + 4, 26); g.lineTo(cx, 33); g.fill();
      // cheeks
      if (!frozen) { g.fillStyle = 'rgba(255,140,150,.45)'; ell(g, cx - 11, 31, 3.5, 2); g.fill(); ell(g, cx + 11, 31, 3.5, 2); g.fill(); }
    } else { // side view facing right
      g.fillStyle = belly; g.beginPath();
      g.moveTo(cx + 8, 26); g.bezierCurveTo(cx + 26, 34, cx + 26, 60, cx + 21, 74);
      g.bezierCurveTo(cx + 15, base - 2, cx + 2, base - 2, cx - 2, 76);
      g.bezierCurveTo(cx + 2, 56, cx + 2, 36, cx + 8, 26); g.fill();
      g.fillStyle = yellow; ell(g, cx + 9, 26, 5, 7.5, -0.3); g.fill();
      g.fillStyle = black2; ell(g, cx - 5, 54, 7, 20, 0.12); g.fill();
      g.fillStyle = '#fff'; ell(g, cx + 12, 19, 3.6, 4); g.fill();
      g.fillStyle = '#0b0f16';
      if (frozen) g.fillRect(cx + 9, 19, 6.5, 1.6); else { ell(g, cx + 13, 19.5, 1.9, 2.2); g.fill(); }
      g.fillStyle = beak; g.beginPath(); g.moveTo(cx + 19, 20); g.lineTo(cx + 33, 24); g.lineTo(cx + 19, 26); g.fill();
      if (!frozen) { g.fillStyle = 'rgba(255,140,150,.45)'; ell(g, cx + 15, 27, 3, 1.8); g.fill(); }
    }
    if (frozen) { // frost and snow on the head
      g.fillStyle = 'rgba(235,248,255,.95)'; ell(g, cx, 13, 16, 6); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2;
      for (var i = 0; i < 7; i++) { var x = cx - 22 + i * 7, y = 40 + (i % 3) * 12; g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke(); }
      g.fillStyle = 'rgba(220,240,255,.9)';
      for (i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx - 16 + i * 10, 74); g.lineTo(cx - 12 + i * 10, 74); g.lineTo(cx - 14 + i * 10, 84); g.fill(); }
    }
    g.restore();
  }

  var SPR = null;
  function buildSprites() {
    SPR = { side: [], front: [], back: [], frozen: {} };
    ['side', 'front', 'back'].forEach(function (v) {
      for (var b = 0; b < NB; b++) {
        var c = mk(), col = tempRGB(bucketTemp(b));
        var belly = rgb([Math.round(255 * 0.3 + col[0] * 0.7), Math.round(255 * 0.3 + col[1] * 0.7), Math.round(255 * 0.3 + col[2] * 0.7)]);
        var cg = c.getContext('2d');
        // drawn twice for a stronger glow
        drawPenguin(cg, v, belly, rgb(col, 1), false); drawPenguin(cg, v, belly, rgb(col, 1), false);
        SPR[v].push(c);
      }
      var f = mk(); drawPenguin(f.getContext('2d'), v, '#e4f3fb', 'rgba(200,235,255,.9)', true); SPR.frozen[v] = f;
    });
  }

  // sea ice texture, one tile repeated
  var TILE = null, TILE_U = 40;
  function buildTile() {
    var c = document.createElement('canvas'); c.width = c.height = 512; var g = c.getContext('2d');
    var r = Penguins.rng(42);
    g.fillStyle = '#d4e4ef'; g.fillRect(0, 0, 512, 512);
    function wrapDraw(fn) { for (var ox = -512; ox <= 512; ox += 512) for (var oy = -512; oy <= 512; oy += 512) { g.save(); g.translate(ox, oy); fn(); g.restore(); } }
    for (var i = 0; i < 70; i++) {
      var x = r() * 512, y = r() * 512, rad = 20 + r() * 70, w = r() < 0.5;
      wrapDraw(function () { var gg = g.createRadialGradient(x, y, 0, x, y, rad); gg.addColorStop(0, w ? 'rgba(255,255,255,.55)' : 'rgba(160,195,220,.25)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); });
    }
    // sastrugi (snow ridges) and cracks
    for (i = 0; i < 26; i++) {
      var sx = r() * 512, sy = r() * 512, len = 30 + r() * 70, ang = (r() - 0.5) * 0.5;
      wrapDraw(function () { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + len / 2, sy - 6 + ang * 20, sx + len, sy + ang * len); g.stroke();
        g.strokeStyle = 'rgba(120,160,190,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(sx, sy + 3); g.quadraticCurveTo(sx + len / 2, sy - 3 + ang * 20, sx + len, sy + 3 + ang * len); g.stroke(); });
    }
    for (i = 0; i < 9; i++) {
      var px = r() * 512, py = r() * 512, pts = [[px, py]];
      for (var k = 0; k < 7; k++) { px += (r() - 0.5) * 50; py += (r() - 0.3) * 40; pts.push([px, py]); }
      wrapDraw(function () { g.strokeStyle = 'rgba(90,130,165,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var q = 1; q < pts.length; q++) g.lineTo(pts[q][0], pts[q][1]); g.stroke(); });
    }
    TILE = c;
  }

  // a view is a canvas with its own camera and snow
  function View(canvas, sim) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.sim = sim;
    this.camX = 0; this.camY = 0; this.snapped = false;
    this.flakes = []; this.streaks = [];
    this.follow = -1; this.trail = []; this.time = 0;
    this.zoom = 1; this.overview = false; this.path = [];
    if (!SPR) buildSprites();
    if (!TILE) buildTile();
    this.resize();
  }
  View.prototype.resize = function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = this.c.clientWidth || 640, h = this.c.clientHeight || 400;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.W = this.c.width; this.H = this.c.height; this.s = this.W / VIEW_W; this.dpr = dpr;
    this.flakes = []; this.streaks = [];
    var r = Penguins.rng(7 + this.W);
    for (var i = 0; i < 260; i++) this.flakes.push({ x: r() * this.W, y: r() * this.H, z: 0.4 + r() * 1.3, p: r() * 6 });
    for (i = 0; i < 26; i++) this.streaks.push({ x: r() * this.W, y: r() * this.H, l: 40 + r() * 120, v: 0.7 + r() * 0.8 });
  };
  View.prototype.setSim = function (sim) { this.sim = sim; this.snapped = false; this.trail = []; this.path = []; };
  View.prototype.toScreen = function (x, y) { return [(x - this.camX) * this.s + this.W / 2, (y - this.camY) * this.s * K + this.H / 2]; };
  View.prototype.toWorld = function (px, py) { return [(px - this.W / 2) / this.s + this.camX, (py - this.H / 2) / (this.s * K) + this.camY]; };

  // path of the group and of the followed penguin
  View.prototype.recordPath = function () {
    var sim = this.sim, fo = sim.agents[this.follow];
    this.path.push({ t: sim.t, x: sim.cx, y: sim.cy, id: this.follow, fx: fo ? fo.x : 0, fy: fo ? fo.y : 0 });
    if (this.path.length > 4000) this.path = this.path.filter(function (_, i) { return i % 2 === 0; });
  };

  View.prototype.recordTrail = function () {
    var sim = this.sim, a = sim.agents[this.follow];
    if (!a) return;
    // the trail is stored in the group's frame (relative to the centroid)
    this.trail.push([a.x - sim.cx, a.y - sim.cy]);
    if (this.trail.length > 900) this.trail.shift();
  };

  View.prototype.draw = function (dtFrames, simSpeed) {
    var g = this.g, sim = this.sim, A = sim.agents, s = this.s, W = this.W, H = this.H, self = this;
    this.time += dtFrames;
    // camera follows the group
    var tx = sim.cx, ty = sim.cy;
    var small = this.c.clientWidth < 320, base = W / VIEW_W, zoom = small ? 1 : this.zoom;
    if (this.overview && !small) {            // frame the whole path, start included
      var x0 = sim.cx, x1 = sim.cx, y0 = sim.cy, y1 = sim.cy;
      this.path.forEach(function (q) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      tx = (x0 + x1) / 2; ty = (y0 + y1) / 2;
      zoom = Math.max(0.15, Math.min(0.45, W / (x1 - x0 + 45) / base, H / ((y1 - y0 + 45) * K) / base));
    }
    this.shownZoom = this.shownZoom ? this.shownZoom + (zoom - this.shownZoom) * Math.min(1, 0.12 * dtFrames) : zoom;
    if (small) this.shownZoom = 1;
    s = this.s = base * this.shownZoom;
    if (!this.snapped) { this.camX = tx; this.camY = ty; this.snapped = true; }
    else { var f = Math.min(1, 0.04 * dtFrames); this.camX += (tx - this.camX) * f; this.camY += (ty - this.camY) * f; }

    // ground
    var tp = TILE_U * s, ox = (((-this.camX * s + W / 2) % tp) + tp) % tp - tp, oy = (((-this.camY * s * K + H / 2) % (tp * K)) + tp * K) % (tp * K) - tp * K;
    for (var x = ox; x < W; x += tp) for (var y = oy; y < H; y += tp * K) g.drawImage(TILE, x, y, tp + 1, tp * K + 1);

    var wa = sim.windAngle, ws = sim.windStrength, wx = Math.cos(wa), wy = Math.sin(wa);

    // path of the group since the start
    var fp = sim.formX != null ? this.toScreen(sim.formX, sim.formY) : null;
    if (!small && this.path.length > 1) {
      g.save(); g.strokeStyle = 'rgba(181,55,46,.85)'; g.setLineDash([8 * this.dpr, 6 * this.dpr]); g.lineWidth = 3 * this.dpr;
      g.beginPath();
      this.path.forEach(function (q, i) { var u = self.toScreen(q.x, q.y); if (i) g.lineTo(u[0], u[1]); else g.moveTo(u[0], u[1]); });
      g.stroke(); g.restore();
    }

    // heat halos
    g.save();
    for (var i = 0; i < A.length; i++) {
      var a = A[i], p = this.toScreen(a.x, a.y), col = tempRGB(a.S), rr = 2.7 * s;
      var gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr);
      gr.addColorStop(0, rgb(col, 0.75)); gr.addColorStop(1, rgb(col, 0));
      g.fillStyle = gr; g.beginPath(); g.ellipse(p[0], p[1], rr, rr * K, 0, 0, 6.2832); g.fill();
    }
    g.restore();

    // trail of the followed penguin
    var fa = A[this.follow];
    if (fa && this.trail.length > 1) {
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      var n = this.trail.length;
      for (i = 1; i < n; i++) {
        var p0 = this.toScreen(sim.cx + this.trail[i - 1][0], sim.cy + this.trail[i - 1][1]);
        var p1 = this.toScreen(sim.cx + this.trail[i][0], sim.cy + this.trail[i][1]);
        g.strokeStyle = 'rgba(214,40,140,' + (0.1 + 0.8 * i / n).toFixed(3) + ')'; g.lineWidth = (1.5 + 2.5 * i / n) * this.dpr;
        g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke();
      }
      g.restore();
    }

    // shadows
    g.fillStyle = 'rgba(40,70,100,.22)';
    for (i = 0; i < A.length; i++) { p = this.toScreen(A[i].x, A[i].y); g.beginPath(); g.ellipse(p[0] + 0.25 * s, p[1] + 0.15 * s, 1.05 * s, 0.55 * s, 0, 0, 6.2832); g.fill(); }

    // penguins, sorted by depth
    var order = A.slice().sort(function (u, v) { return u.y - v.y; });
    var sw = 2.25 * s, sh = sw * SH / SW;
    for (i = 0; i < order.length; i++) {
      a = order[i]; p = this.toScreen(a.x, a.y);
      var dir = a.walking ? a.heading : wa;      // standing: back to the wind
      var dx = Math.cos(dir), dy = Math.sin(dir) * K, view, flip = false;
      if (Math.abs(dx) > 0.55) { view = 'side'; flip = dx < 0; } else view = dy > 0 ? 'front' : 'back';
      var img = a.frozen ? SPR.frozen[view] : SPR[view][tempBucket(a.S)];
      var rot = 0, bob = 0, sq = 1;
      if (a.walking) { rot = Math.sin(a.anim) * 0.16; bob = Math.abs(Math.sin(a.anim)) * 0.18 * s; }
      else if (!a.numb) { sq = 1 + Math.sin(this.time * 0.05 + a.id * 1.7) * 0.015; }
      else if (a.numb && !a.frozen) { rot = Math.sin(this.time * 0.9 + a.id) * 0.03; } // shivering
      g.save(); g.translate(p[0], p[1] + 0.45 * s * K - bob); g.rotate(rot); if (flip) g.scale(-1, 1); g.scale(1, sq);
      g.drawImage(img, -sw / 2, -sh, sw, sh);
      g.restore();
    }

    // flag at the formation point, above the penguins so it stays visible
    if (sim.formX != null) {
      var fs = Math.max(s, 9 * this.dpr);
      drawFlag(g, fp[0], fp[1], fs);
      label(g, fp[0], fp[1] - 3.9 * fs, 'group start', '#b5372e', this.dpr);
    }

    // ring around the followed penguin
    if (fa) {
      p = this.toScreen(fa.x, fa.y);
      g.save(); g.strokeStyle = '#d6288c'; g.lineWidth = 3 * this.dpr; g.beginPath(); g.ellipse(p[0], p[1] - 1.1 * s, 1.75 * s, 1.75 * s * 1.05, 0, 0, 6.2832); g.stroke();
      label(g, p[0], p[1] - 3.4 * s, 'followed: ' + fa.T.toFixed(1) + ' °C', '#d6288c', this.dpr);
      g.restore();
    }

    // "windward" / "leeward" labels (group only)
    if (A.length > 1 && sim.formed >= 0 && ws > 0.05 && this.shownZoom > 0.7) {
      var R = Math.sqrt(A.length) * 1.1 + 7;
      var pw = this.toScreen(sim.cx - wx * R, sim.cy - wy * R), pl = this.toScreen(sim.cx + wx * R, sim.cy + wy * R);
      label(g, pw[0], pw[1], 'windward side: cold', '#2f6fd6', this.dpr);
      label(g, pl[0], pl[1], 'leeward side: shelter', '#c0621a', this.dpr);
    }
    if (A.length === 1) {
      a = A[0]; p = this.toScreen(a.x, a.y);
      var st = a.frozen ? 'frozen' : a.numb ? 'numb, can no longer walk' : a.walking ? 'looking for shelter' : 'standing';
      label(g, p[0], p[1] - 3.6 * s, st, a.frozen ? '#3a77c9' : '#46586b', this.dpr);
    }

    // wind: streaks + snow
    var k = Math.max(0.15, Math.min(3, simSpeed || 1)) * dtFrames;
    g.save(); g.lineCap = 'round';
    for (i = 0; i < this.streaks.length; i++) {
      var st2 = this.streaks[i], v = (4 + 22 * ws) * st2.v * this.dpr * k;
      st2.x += wx * v; st2.y += wy * K * v;
      wrap(st2, W, H, 140);
      if (ws < 0.03) continue;
      var lg = st2.l * this.dpr * (0.4 + ws);
      var grd = g.createLinearGradient(st2.x - wx * lg, st2.y - wy * K * lg, st2.x, st2.y);
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(1, 'rgba(255,255,255,' + (0.18 + 0.3 * ws).toFixed(2) + ')');
      g.strokeStyle = grd; g.lineWidth = 1.6 * this.dpr; g.beginPath(); g.moveTo(st2.x - wx * lg, st2.y - wy * K * lg); g.lineTo(st2.x, st2.y); g.stroke();
    }
    g.fillStyle = '#fff';
    for (i = 0; i < this.flakes.length; i++) {
      var fl = this.flakes[i], sp = (1.2 + 14 * ws) * fl.z * this.dpr * k * 0.5;
      fl.x += wx * sp + Math.sin(this.time * 0.05 + fl.p) * 0.3 * k; fl.y += wy * K * sp + 0.9 * fl.z * this.dpr * k;
      wrap(fl, W, H, 10);
      g.globalAlpha = 0.45 + 0.4 * (fl.z / 1.7);
      g.beginPath(); g.arc(fl.x, fl.y, fl.z * 1.3 * this.dpr, 0, 6.2832); g.fill();
    }
    g.restore();
    // blizzard haze around the edges
    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, 'rgba(235,245,255,0)'); vg.addColorStop(1, 'rgba(225,238,250,' + (0.25 + 0.35 * ws).toFixed(2) + ')');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    // wind compass
    if (this.c.clientWidth >= 320) drawWindBadge(g, W - 62 * this.dpr, 50 * this.dpr, wa, ws, this.dpr);
  };

  function wrap(o, W, H, m) {
    if (o.x < -m) o.x += W + 2 * m; else if (o.x > W + m) o.x -= W + 2 * m;
    if (o.y < -m) o.y += H + 2 * m; else if (o.y > H + m) o.y -= H + 2 * m;
  }
  function label(g, x, y, txt, col, dpr) {
    if (g.canvas.clientWidth < 320) return; // mini view: no labels
    g.save(); g.font = '600 ' + (12.5 * dpr) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = g.measureText(txt).width + 14 * dpr, h = 20 * dpr;
    g.fillStyle = 'rgba(255,255,255,.86)'; g.strokeStyle = col; g.lineWidth = 1.5 * dpr;
    roundRect(g, x - w / 2, y - h / 2, w, h, 9 * dpr); g.fill(); g.stroke();
    g.fillStyle = col; g.fillText(txt, x, y + 0.5); g.restore();
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function drawFlag(g, x, y, s) {
    g.save(); g.strokeStyle = '#4a3a2a'; g.lineWidth = Math.max(2, s * 0.12); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 3.2 * s); g.stroke();
    g.fillStyle = '#e0453a'; g.beginPath(); g.moveTo(x, y - 3.2 * s); g.lineTo(x + 1.8 * s, y - 2.7 * s); g.lineTo(x, y - 2.2 * s); g.fill();
    g.restore();
  }
  function drawWindBadge(g, x, y, wa, ws, dpr) {
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(20,40,60,.55)'; g.beginPath(); g.arc(0, 0, 34 * dpr, 0, 6.2832); g.fill();
    g.rotate(Math.atan2(Math.sin(wa) * K, Math.cos(wa)));
    var L = (10 + 16 * ws) * dpr;
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 3 * dpr; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-L, 0); g.lineTo(L - 6 * dpr, 0); g.stroke();
    g.beginPath(); g.moveTo(L + 2 * dpr, 0); g.lineTo(L - 9 * dpr, -7 * dpr); g.lineTo(L - 9 * dpr, 7 * dpr); g.fill();
    g.restore();
    var txt = 'wind ' + Math.round(ws * 100) + ' km/h';
    g.save(); g.font = '700 ' + (12 * dpr) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = g.measureText(txt).width + 14 * dpr;
    g.fillStyle = 'rgba(20,40,60,.85)'; roundRect(g, x - w / 2, y + 40 * dpr, w, 20 * dpr, 9 * dpr); g.fill();
    g.fillStyle = '#fff'; g.fillText(txt, x, y + 50.5 * dpr); g.restore();
  }

  root.Render = { View: View, K: K };
})(window);
