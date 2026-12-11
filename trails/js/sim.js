// Trail formation (active walker model, Helbing et al. 1997).
// No DOM, so it runs in the browser and in node.
(function (root) {
  'use strict';

  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(a, b) {
    var h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x27D4EB2F, 0xC2B2AE35);
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return h >>> 0;
  }

  var PARAMS = {
    W: 640, H: 400, cell: 4,
    speed: 0.75,        // px per step on grass
    speedBonus: 0.5,    // +50% on a saturated trail
    deposit: 0.03,      // wear per step (fraction of what is left before saturation)
    regrowT: 3500,      // regrowth time (steps): G decays as exp(-t/T)
    blurR: 2, blurPasses: 3, // reach of the attraction (decays with distance)
    lookDist: 18,       // look-ahead distance (px)
    coneDeg: 70,        // half-angle of the vision cone
    attraction: 3.2,    // weight of trail attraction
    noise: 0.35,        // angular noise (rad)
    inertia: 0.6,       // keeps part of the previous heading
    pauseMin: 20, pauseMax: 140,
    trailThr: 0.25,     // "established trail" threshold (for metrics)
    statWindow: 600    // sliding metrics window (steps)
  };

  var NAMES = ['Library', 'Lecture Hall', 'Laboratory', 'Cafeteria', 'Dorms', 'Gym'];
  function defaultBuildings() {
    // x,y = top-left corner (world px), w,h in px; style = roof
    return [
      { name: NAMES[0], x: 56,  y: 40,  w: 64, h: 48, style: 0 },
      { name: NAMES[1], x: 300, y: 24,  w: 64, h: 48, style: 1 },
      { name: NAMES[2], x: 528, y: 88,  w: 48, h: 48, style: 0 },
      { name: NAMES[3], x: 72,  y: 268, w: 48, h: 48, style: 1 },
      { name: NAMES[4], x: 304, y: 300, w: 64, h: 48, style: 0 },
      { name: NAMES[5], x: 520, y: 290, w: 64, h: 48, style: 1 }
    ];
  }
  function door(b) { return { x: b.x + b.w / 2, y: b.y + b.h + 6 }; }

  function makeTrees(seed, buildings, W, H) {
    var r = rngFrom(hash2(seed, 777)), trees = [], tries = 0;
    while (trees.length < 26 && tries++ < 2000) {
      // mostly along the edges, a few in the middle
      var edge = r() < 0.7, x, y;
      if (edge) {
        var s = Math.floor(r() * 4);
        if (s === 0) { x = r() * W; y = 6 + r() * 14; }
        else if (s === 1) { x = r() * W; y = H - 6 - r() * 10; }
        else if (s === 2) { x = 6 + r() * 14; y = r() * H; }
        else { x = W - 6 - r() * 14; y = r() * H; }
      } else { x = 60 + r() * (W - 120); y = 60 + r() * (H - 120); }
      var ok = true;
      for (var i = 0; i < buildings.length && ok; i++) {
        var b = buildings[i];
        if (x > b.x - 14 && x < b.x + b.w + 14 && y > b.y - 10 && y < b.y + b.h + 30) ok = false;
      }
      for (var j = 0; j < trees.length && ok; j++) {
        var dx = trees[j].x - x, dy = trees[j].y - y;
        if (dx * dx + dy * dy < 22 * 22) ok = false;
      }
      if (ok) trees.push({ x: x, y: y, r: 5, kind: Math.floor(r() * 4) });
    }
    return trees;
  }

  function Sim(opts) {
    opts = opts || {};
    this.p = {};
    for (var k in PARAMS) this.p[k] = PARAMS[k];
    if (opts.params) for (var k2 in opts.params) this.p[k2] = opts.params[k2];
    this.seed = opts.seed == null ? 1 : opts.seed;
    this.buildings = opts.buildings ? opts.buildings.map(function (b) { return Object.assign({}, b); }) : defaultBuildings();
    this.trees = opts.trees || makeTrees(this.seed, this.buildings, this.p.W, this.p.H);
    this.gw = Math.ceil(this.p.W / this.p.cell);
    this.gh = Math.ceil(this.p.H / this.p.cell);
    var n = this.gw * this.gh;
    this.G = new Float32Array(n);     // grass wear, 0..1
    this.V = new Float32Array(n);     // perceived attraction (blurred wear)
    this.tmp = new Float32Array(n);
    this.t = 0;
    this.agents = [];
    this.stats = { hist: [], trips: 0, last: 0, lastDetour: null };
    this._win = { steps: 0, onTrail: 0, walked: 0, direct: 0 };
    this.setAgentCount(opts.n == null ? 60 : opts.n);
    this.updatePotential();
  }

  Sim.prototype.makeAgent = function (id) {
    var rnd = rngFrom(hash2(this.seed, id + 1));
    var nb = this.buildings.length;
    var from = Math.floor(rnd() * nb);
    var a = { id: id, rnd: rnd, from: from, to: 0, x: 0, y: 0, hx: 0, hy: 1,
              wait: Math.floor(rnd() * 160), look: Math.floor(rnd() * 1e6), px: 0, py: 0,
              pathLen: 0, sx: 0, sy: 0, moving: false };
    var d = door(this.buildings[from]);
    a.x = a.px = d.x; a.y = a.py = d.y;
    this.pickDest(a);
    return a;
  };

  Sim.prototype.pickDest = function (a) {
    var nb = this.buildings.length;
    var to = Math.floor(a.rnd() * (nb - 1));
    if (to >= a.from) to++;
    a.to = to; a.pathLen = 0; a.sx = a.x; a.sy = a.y;
  };

  Sim.prototype.setAgentCount = function (n) {
    while (this.agents.length < n) this.agents.push(this.makeAgent(this.agents.length));
    if (this.agents.length > n) this.agents.length = n;
  };

  Sim.prototype.setParam = function (k, v) { this.p[k] = v; };

  // Attraction = blurred wear: the farther a track, the less it attracts.
  Sim.prototype.updatePotential = function () {
    var gw = this.gw, gh = this.gh, R = this.p.blurR, src = this.G, V = this.V, T = this.tmp;
    V.set(src);
    var norm = 1 / (2 * R + 1);
    for (var pass = 0; pass < this.p.blurPasses; pass++) {
      for (var y = 0; y < gh; y++) {           // horizontal
        var row = y * gw, acc = 0;
        for (var i = -R; i <= R; i++) acc += V[row + Math.min(gw - 1, Math.max(0, i))];
        for (var x = 0; x < gw; x++) {
          T[row + x] = acc * norm;
          acc += V[row + Math.min(gw - 1, x + R + 1)] - V[row + Math.max(0, x - R)];
        }
      }
      for (var x2 = 0; x2 < gw; x2++) {        // vertical
        var acc2 = 0;
        for (var j = -R; j <= R; j++) acc2 += T[Math.min(gh - 1, Math.max(0, j)) * gw + x2];
        for (var y2 = 0; y2 < gh; y2++) {
          V[y2 * gw + x2] = acc2 * norm;
          acc2 += T[Math.min(gh - 1, y2 + R + 1) * gw + x2] - T[Math.max(0, y2 - R) * gw + x2];
        }
      }
    }
  };

  Sim.prototype.sample = function (F, x, y) {
    var c = this.p.cell, gx = x / c - 0.5, gy = y / c - 0.5, gw = this.gw, gh = this.gh;
    if (gx < 0) gx = 0; if (gy < 0) gy = 0;
    if (gx > gw - 1.001) gx = gw - 1.001; if (gy > gh - 1.001) gy = gh - 1.001;
    var ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, i = iy * gw + ix;
    return (F[i] * (1 - fx) + F[i + 1] * fx) * (1 - fy) + (F[i + gw] * (1 - fx) + F[i + gw + 1] * fx) * fy;
  };

  Sim.prototype.wear = function (x, y, amount) {
    var c = this.p.cell, gx = x / c - 0.5, gy = y / c - 0.5, gw = this.gw, gh = this.gh, G = this.G;
    if (gx < 0 || gy < 0 || gx >= gw - 1 || gy >= gh - 1) return;
    var ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, i = iy * gw + ix;
    var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    G[i] += amount * w00 * (1 - G[i]);
    G[i + 1] += amount * w10 * (1 - G[i + 1]);
    G[i + gw] += amount * w01 * (1 - G[i + gw]);
    G[i + gw + 1] += amount * w11 * (1 - G[i + gw + 1]);
  };

  // Visible obstacle: footprint rectangle of a building, grown by a margin.
  function footRect(b, m) { return { x0: b.x - m, y0: b.y + 8 - m, x1: b.x + b.w + m, y1: b.y + b.h + Math.min(m, 2) }; }
  function segHitsRect(ax, ay, bx, by, R) { // Liang-Barsky test (strict interior)
    var t0 = 0, t1 = 1, dx = bx - ax, dy = by - ay;
    var P = [-dx, dx, -dy, dy], Q = [ax - R.x0, R.x1 - ax, ay - R.y0, R.y1 - ay];
    for (var i = 0; i < 4; i++) {
      if (P[i] === 0) { if (Q[i] <= 0) return false; }
      else { var r = Q[i] / P[i]; if (P[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } }
    }
    return t1 - t0 > 1e-4;
  }

  // If a nearby building blocks the way, aim for one of its corners.
  Sim.prototype.steerTarget = function (a, tx, ty) {
    var bs = this.buildings, best = null, bestD = 1e9;
    for (var i = 0; i < bs.length; i++) {
      var R = footRect(bs[i], 7);
      if (a.x > R.x0 && a.x < R.x1 && a.y > R.y0 && a.y < R.y1) R = footRect(bs[i], 0.5); // already inside the margin
      // distance to the rectangle
      var qx = a.x < R.x0 ? R.x0 : (a.x > R.x1 ? R.x1 : a.x), qy = a.y < R.y0 ? R.y0 : (a.y > R.y1 ? R.y1 : a.y);
      var d = Math.hypot(a.x - qx, a.y - qy);
      if (d > 50 || d >= bestD) continue;
      if (!segHitsRect(a.x, a.y, tx, ty, R)) continue;
      var E = footRect(bs[i], 11), C = [[E.x0, E.y0], [E.x1, E.y0], [E.x0, E.y1 + 2], [E.x1, E.y1 + 2]], bc = null, bcost = 1e9;
      for (var k = 0; k < 4; k++) {
        var cx = C[k][0], cy = C[k][1];
        var dc = Math.hypot(cx - a.x, cy - a.y);
        if (dc < 4 || segHitsRect(a.x, a.y, cx, cy, R)) continue;
        var cost = dc + Math.hypot(tx - cx, ty - cy) + (segHitsRect(cx, cy, tx, ty, R) ? 40 : 0);
        if (cost < bcost) { bcost = cost; bc = C[k]; }
      }
      if (bc) { best = bc; bestD = d; }
    }
    return best;
  };

  Sim.prototype.avoid = function (a) {
    var fx = 0, fy = 0, bs = this.buildings;
    for (var i = 0; i < bs.length; i++) { // emergency exit if a building was dropped on it
      var R = footRect(bs[i], 1);
      if (a.x > R.x0 && a.x < R.x1 && a.y > R.y0 && a.y < R.y1) {
        var l = a.x - R.x0, r = R.x1 - a.x, t = a.y - R.y0, bo = R.y1 - a.y, m = Math.min(l, r, t, bo);
        if (m === l) a.x = R.x0 - 1; else if (m === r) a.x = R.x1 + 1; else if (m === t) a.y = R.y0 - 1; else a.y = R.y1 + 1;
      }
    }
    var ts = this.trees;
    for (var j = 0; j < ts.length; j++) {
      var tr = ts[j], ox = a.x - tr.x, oy = a.y - tr.y, dd = ox * ox + oy * oy, RR = tr.r + 6;
      if (dd < RR * RR && dd > 1e-6) {
        var dl = Math.sqrt(dd), s2 = (RR - dl) / RR;
        fx += ox / dl * s2 * 1.5; fy += oy / dl * s2 * 1.5;
      }
    }
    return [fx, fy];
  };

  Sim.prototype.stepAgent = function (a) {
    var p = this.p, bs = this.buildings;
    a.px = a.x; a.py = a.y;
    if (a.wait > 0) {
      a.wait--; a.moving = false;
      if (a.wait === 0) { // comes out of the door (even if the building was moved)
        var d0 = door(bs[a.from]); a.x = a.px = d0.x; a.y = a.py = d0.y;
        this.pickDest(a);
      }
      return;
    }
    var dst = door(bs[a.to]);
    var dx = dst.x - a.x, dy = dst.y - a.y, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 5) { // arrived: goes inside the building for a while
      var straight = Math.sqrt((dst.x - a.sx) * (dst.x - a.sx) + (dst.y - a.sy) * (dst.y - a.sy));
      a.pathLen += dist;
      if (straight > 60) { this.stats.trips++; this._win.walked += a.pathLen; this._win.direct += straight; }
      a.x = dst.x; a.y = dst.y; a.from = a.to; a.moving = false;
      a.wait = p.pauseMin + Math.floor(a.rnd() * (p.pauseMax - p.pauseMin));
      return;
    }
    var wp = this.steerTarget(a, dst.x, dst.y), detour = !!wp;
    if (wp) { dx = wp[0] - a.x; dy = wp[1] - a.y; dist = Math.sqrt(dx * dx + dy * dy) || 1; }
    dx /= dist; dy /= dist;
    // sample the grass in a cone around the target direction
    var base = Math.atan2(dy, dx), cone = p.coneDeg * Math.PI / 180;
    var vals = [], mean = 0, K = 5, L = Math.min(p.lookDist, dist);
    for (var k = 0; k < K; k++) {
      var ang = base + cone * (k / (K - 1) * 2 - 1);
      var v = this.sample(this.V, a.x + Math.cos(ang) * L, a.y + Math.sin(ang) * L);
      vals.push(v); mean += v;
    }
    mean /= K;
    var ax = 0, ay = 0;
    for (var k2 = 0; k2 < K; k2++) {
      var ang2 = base + cone * (k2 / (K - 1) * 2 - 1), w = vals[k2] - mean;
      ax += Math.cos(ang2) * w; ay += Math.sin(ang2) * w;
    }
    var att = detour ? p.attraction * 0.3 : p.attraction;
    var vx = dx + att * ax, vy = dy + att * ay;
    var av = this.avoid(a);
    vx += av[0]; vy += av[1];
    var n = Math.sqrt(vx * vx + vy * vy) || 1; vx /= n; vy /= n;
    // inertia + a little noise
    var hx = p.inertia * a.hx + (1 - p.inertia) * vx, hy = p.inertia * a.hy + (1 - p.inertia) * vy;
    var th = Math.atan2(hy, hx) + (a.rnd() - 0.5) * p.noise;
    a.hx = Math.cos(th); a.hy = Math.sin(th);
    var g = this.sample(this.G, a.x, a.y);
    var sp = p.speed * (1 + p.speedBonus * g);
    a.x += a.hx * sp; a.y += a.hy * sp;
    if (a.x < 2) a.x = 2; if (a.y < 2) a.y = 2; if (a.x > p.W - 2) a.x = p.W - 2; if (a.y > p.H - 2) a.y = p.H - 2;
    a.pathLen += sp; a.moving = true;
    // wear the grass in proportion to the distance walked
    this.wear(a.x, a.y, p.deposit * sp / p.speed);
    if (!nearDoor(this, a.x, a.y)) { // areas around doors are not counted (always trampled)
      this._win.steps++;
      if (g > p.trailThr) this._win.onTrail++;
    }
  };

  Sim.prototype.step = function () {
    var p = this.p;
    this.t++;
    for (var i = 0; i < this.agents.length; i++) this.stepAgent(this.agents[i]);
    if (this.t % 8 === 0) { // grass regrowth (applied in blocks of 8 steps)
      var f = Math.exp(-8 / p.regrowT), G = this.G;
      for (var j = 0; j < G.length; j++) G[j] *= f;
    }
    if (this.t % 4 === 0) this.updatePotential();
    if (this.t % p.statWindow === 0) this.closeWindow();
  };

  Sim.prototype.closeWindow = function () {
    var w = this._win, st = this.stats;
    st.last = w.steps ? w.onTrail / w.steps : 0;
    if (w.direct > 0) st.lastDetour = w.walked / w.direct;
    st.hist.push({ t: this.t, onTrail: st.last, len: this.networkLength() });
    if (st.hist.length > 600) st.hist.shift();
    w.steps = 0; w.onTrail = 0;
    if (w.direct > 3000) { w.walked = 0; w.direct = 0; } // detour: needs at least a few trips
  };

  // Share of recent steps taken on a trail
  Sim.prototype.onTrailFraction = function () {
    var w = this._win;
    if (w.steps > 200) return w.onTrail / w.steps;
    return this.stats.last || 0;
  };

  function nearDoor(sim, x, y) {
    for (var i = 0; i < sim.buildings.length; i++) {
      var d = door(sim.buildings[i]), ex = d.x - x, ey = d.y - y;
      if (ex * ex + ey * ey < 36 * 36) return true;
    }
    return false;
  }

  // Network length (px) via the Cauchy-Crofton formula: count how many times
  // grid rows and columns cross a trail. Independent of trail width.
  Sim.prototype.networkLength = function () {
    var G = this.G, thr = this.p.trailThr, gw = this.gw, gh = this.gh, runs = 0, x, y, inside;
    for (y = 0; y < gh; y++) { inside = false; for (x = 0; x < gw; x++) { var v = G[y * gw + x] > thr; if (v && !inside) runs++; inside = v; } }
    for (x = 0; x < gw; x++) { inside = false; for (y = 0; y < gh; y++) { var w = G[y * gw + x] > thr; if (w && !inside) runs++; inside = w; } }
    return Math.PI / 4 * this.p.cell * runs;
  };

  // Total length of the door-to-door straight lines (px)
  Sim.prototype.straightTotal = function () {
    var bs = this.buildings, s = 0;
    for (var a = 0; a < bs.length; a++) for (var b = a + 1; b < bs.length; b++) {
      var A = door(bs[a]), B = door(bs[b]); s += Math.hypot(B.x - A.x, B.y - A.y);
    }
    return s;
  };

  Sim.prototype.moveBuilding = function (i, x, y) {
    var b = this.buildings[i];
    b.x = Math.round(Math.max(4, Math.min(this.p.W - b.w - 4, x)));
    b.y = Math.round(Math.max(4, Math.min(this.p.H - b.h - 12, y)));
  };

  var api = { Sim: Sim, PARAMS: PARAMS, door: door, defaultBuildings: defaultBuildings };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Trails = api;
})(this);
