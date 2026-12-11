// Huddle simulation. No DOM, so it runs in the browser and in node.
// 1 unit = one penguin radius (about 0.2 m), 60 steps = 1 simulated second.
(function (root) {
  'use strict';

  var DEF = {
    Ta: -30,        // air temperature (°C)
    P: 72,          // heat production (arbitrary units, per °C)
    gMin: 0.1,      // minimum loss (even fully surrounded)
    gOpen: 1.0,     // loss through unsheltered surface
    gWind: 1.25,    // extra loss from received wind (wind chill)
    C: 10000,        // thermal inertia (steps)
    Tmax: 38,       // above this, excess heat is released
    kappa: 0.6,     // plumage insulation (surface <-> core)
    tauS: 150,      // skin reaction time (steps)
    Scold: 0,       // surface temperature below which it feels cold (°C)
    Tnumb: 28,      // numb: can no longer walk
    Tfrozen: 22,    // frozen (visual)
    T0: 37.6,       // starting temperature
    speed: 0.042,   // walking speed (units/step)
    wWind: 0.8,     // weight of "back to the wind"
    wHeat: 1.0,     // weight of "towards neighbours"
    perc: 18,       // perception radius (units) ≈ 3.6 m
    contact: 2.6,   // contact distance (shelter)
    shadeLen: 8,    // reach of the wind shelter
    Fok: 0.75,      // felt exposure considered "bearable"
    stopRatio: 0.75, // it stops when exposure drops below Fok × stopRatio
    sectors: 16
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function Sim(opts) {
    opts = opts || {};
    this.n = opts.n || 80;
    this.seed = opts.seed || 1;
    this.windAngle = opts.windAngle != null ? opts.windAngle : 0; // direction the wind blows towards
    this.windStrength = opts.windStrength != null ? opts.windStrength : 0.7; // 0..1
    this.p = {};
    for (var k in DEF) this.p[k] = DEF[k];
    if (opts.params) for (k in opts.params) this.p[k] = opts.params[k];
    this.reset();
  }

  Sim.prototype.reset = function () {
    var rnd = this.rnd = mulberry32(this.seed * 7919 + this.n * 31);
    var n = this.n, A = this.agents = [];
    var R = this.n === 1 ? 0 : Math.min(26, Math.sqrt(n) * 3.0);  // initial spread
    for (var i = 0; i < n; i++) {
      var x, y, ok, tries = 0;
      do {
        var a = rnd() * Math.PI * 2, rr = R * Math.sqrt(rnd());
        x = Math.cos(a) * rr; y = Math.sin(a) * rr; ok = true;
        for (var j = 0; j < A.length; j++) {
          var dx = A[j].x - x, dy = A[j].y - y;
          if (dx * dx + dy * dy < 9) { ok = false; break; }
        }
      } while (!ok && ++tries < 200);
      A.push({
        id: i, x: x, y: y, T: this.p.T0 + (rnd() - 0.5) * 0.3, S: 10,
        walking: false, side: rnd() < 0.5 ? -1 : 1, heading: rnd() * 6.283,
        open: 1, windFelt: 0, F: 1, balance: 0, contacts: 0,
        vx: 0, vy: 0, anim: rnd() * 10, numb: false, frozen: false,
        // used for metrics
        wasEdge: false, wasCore: false, cycPhase: 0, cycles: 0
      });
    }
    this.t = 0;
    this.formed = -1;          // step at which the compact group is detected
    this.drift = 0;            // cumulative downwind drift (units)
    this.cx = 0; this.cy = 0;
    this.centroid();
    this.formX = null; this.formY = null;
    this.hist = [];            // history for the chart
    this.stats = this.computeStats();
  };

  Sim.prototype.centroid = function () {
    var A = this.agents, sx = 0, sy = 0;
    for (var i = 0; i < A.length; i++) { sx += A[i].x; sy += A[i].y; }
    this.cx = sx / A.length; this.cy = sy / A.length;
  };

  Sim.prototype.step = function () {
    var p = this.p, A = this.agents, n = A.length, rnd = this.rnd;
    var W = this.windStrength, wa = this.windAngle;
    var wx = Math.cos(wa), wy = Math.sin(wa);       // where the wind blows to
    var ux = -wx, uy = -wy;                          // where it comes from
    var perc2 = p.perc * p.perc, con2 = p.contact * p.contact, NS = p.sectors;
    var i, j, a, b, dx, dy, d2, d;

    // perception
    for (i = 0; i < n; i++) {
      a = A[i];
      var mask = 0, shade = 1, hx = 0, hy = 0, cnt = 0, contacts = 0;
      for (j = 0; j < n; j++) {
        if (j === i) continue;
        b = A[j];
        dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy;
        if (d2 > perc2) continue;
        d = Math.sqrt(d2) || 1e-6;
        hx += dx / d; hy += dy / d; cnt++;          // direction of visible neighbours
        if (d2 < con2) {                            // touching neighbour: shelters a sector of the body
          contacts++;
          var phi = Math.atan2(dy, dx), hw = Math.asin(Math.min(1, 1.2 / d));
          for (var k = 0; k < NS; k++) {
            var c = (k + 0.5) * 6.283185 / NS - Math.PI;
            var df = Math.abs(((phi - c + 9.42478) % 6.283185) - 3.14159);
            if (df <= hw) mask |= (1 << k);
          }
        }
        // wind shelter: neighbour upwind, roughly in line
        var along = dx * ux + dy * uy;
        if (along > 0.5 && along < p.shadeLen) {
          var lat = Math.abs(dx * uy - dy * ux);
          if (lat < 1.8) shade *= 1 - 0.8 * Math.min(1, (1.8 - lat) / 0.9) * (1 - 0.4 * along / p.shadeLen);
        }
      }
      var closed = 0; for (k = 0; k < NS; k++) if (mask & (1 << k)) closed++;
      a.open = 1 - closed / NS;
      a.windFelt = W * shade;
      a.contacts = contacts;
      a.hx = cnt ? hx / cnt : 0; a.hy = cnt ? hy / cnt : 0;
    }

    // heat and decision
    for (i = 0; i < n; i++) {
      a = A[i];
      a.F = p.gMin + p.gOpen * a.open + p.gWind * a.windFelt;
      a.balance = p.P - a.F * (a.T - p.Ta);
      a.T += a.balance / p.C;
      if (a.T > p.Tmax) a.T = p.Tmax;
      // surface temperature reacts much faster than body temperature
      var Seq = p.Ta + (a.T - p.Ta) * p.kappa / (p.kappa + a.F);
      a.S += (Seq - a.S) / p.tauS;
      a.numb = a.T < p.Tnumb;
      a.frozen = a.T < p.Tfrozen;
      if (a.numb) a.walking = false;
      else if (!a.walking) {
        if (a.S < p.Scold && a.F > p.Fok) { a.walking = true; a.side = rnd() < 0.5 ? -1 : 1; }
      } else if (a.F < p.Fok * p.stopRatio) a.walking = false;
    }

    // walking
    for (i = 0; i < n; i++) {
      a = A[i];
      if (!a.walking) { a.vx *= 0.6; a.vy *= 0.6; continue; }
      var hl = Math.hypot(a.hx, a.hy);
      var gx = p.wWind * W * wx + (hl > 1e-6 ? p.wHeat * a.hx / hl : 0);
      var gy = p.wWind * W * wy + (hl > 1e-6 ? p.wHeat * a.hy / hl : 0);
      var gl = Math.hypot(gx, gy);
      if (gl < 0.15) {             // nothing to guide it: it wanders
        a.heading += (rnd() - 0.5) * 0.4;
        gx = Math.cos(a.heading); gy = Math.sin(a.heading);
      } else { gx /= gl; gy /= gl; }
      // go around a neighbour in the way (along its side)
      var best = 0.25, nx = 0, ny = 0;
      for (j = 0; j < n; j++) {
        if (j === i) continue; b = A[j];
        dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy;
        if (d2 > 2.3 * 2.3) continue;
        d = Math.sqrt(d2);
        var dot = (gx * dx + gy * dy) / d;
        if (dot > best) { best = dot; nx = dx / d; ny = dy / d; }
      }
      if (best > 0.25) {
        var tx = -ny * a.side, ty = nx * a.side;   // tangent on the chosen side
        gx = tx * 0.9 + nx * 0.1; gy = ty * 0.9 + ny * 0.1;
      }
      // limit the turn rate
      var want = Math.atan2(gy, gx), dh = ((want - a.heading + 9.42478) % 6.283185) - 3.14159;
      a.heading += Math.max(-0.12, Math.min(0.12, dh));
      a.vx = Math.cos(a.heading) * p.speed; a.vy = Math.sin(a.heading) * p.speed;
    }
    for (i = 0; i < n; i++) {
      a = A[i]; a.x += a.vx; a.y += a.vy;
      a.anim += Math.hypot(a.vx, a.vy) * 4.5;
    }

    // collisions
    for (var it = 0; it < 2; it++) {
      for (i = 0; i < n; i++) {
        a = A[i];
        for (j = i + 1; j < n; j++) {
          b = A[j];
          dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy;
          if (d2 >= 4 || d2 < 1e-9) continue;
          d = Math.sqrt(d2);
          var push = (2 - d) / d * 0.5;
          // a walking penguin gets pushed more than a still one
          var shareA = a.walking && !b.walking ? 0.8 : (!a.walking && b.walking ? 0.2 : 0.5);
          a.x -= dx * push * 2 * shareA; a.y -= dy * push * 2 * shareA;
          b.x += dx * push * 2 * (1 - shareA); b.y += dy * push * 2 * (1 - shareA);
        }
      }
    }

    this.t++;
    this.observe(wx, wy);
  };

  // metrics
  Sim.prototype.observe = function (wx, wy) {
    var A = this.agents, n = A.length, i;
    var ox = this.cx, oy = this.cy;
    this.centroid();
    if (n > 1 && this.formed < 0 && this.t % 15 === 0) {
      // group formed: ≥ 90% of penguins in a single contact cluster
      if (this.largestCluster() >= 0.9 * n) {
        this.formed = this.t; this.formX = this.cx; this.formY = this.cy;
      }
    }
    if (this.formed >= 0) {
      this.drift += (this.cx - ox) * wx + (this.cy - oy) * wy;
      for (i = 0; i < n; i++) {
        var a = A[i];
        var edge = a.open >= 0.3, core = a.open < 0.01 && a.contacts >= 5;
        if (edge) a.wasEdge = true;
        if (core) a.wasCore = true;
        // full cycle: inside -> edge -> inside
        if (a.cycPhase === 0 && core) a.cycPhase = 1;
        else if (a.cycPhase === 1 && edge) a.cycPhase = 2;
        else if (a.cycPhase === 2 && core) { a.cycPhase = 1; a.cycles++; }
      }
    }
    if (this.t % 30 === 0) {
      this.stats = this.computeStats();
      this.hist.push({ t: this.t, T: this.stats.meanT, rot: this.stats.rotation, drift: this.stats.driftM });
      if (this.hist.length > 4000) this.hist.splice(0, 2000);
    }
  };

  Sim.prototype.largestCluster = function () {
    var A = this.agents, n = A.length, seen = new Uint8Array(n), best = 0;
    for (var s = 0; s < n; s++) {
      if (seen[s]) continue;
      var stack = [s], size = 0; seen[s] = 1;
      while (stack.length) {
        var i = stack.pop(); size++;
        for (var j = 0; j < n; j++) {
          if (seen[j]) continue;
          var dx = A[j].x - A[i].x, dy = A[j].y - A[i].y;
          if (dx * dx + dy * dy < 6.76) { seen[j] = 1; stack.push(j); }
        }
      }
      if (size > best) best = size;
    }
    return best;
  };

  Sim.prototype.computeStats = function () {
    var A = this.agents, n = A.length, sT = 0, mn = 99, mx = -99, both = 0, cyc = 0;
    for (var i = 0; i < n; i++) {
      var a = A[i]; sT += a.T; if (a.T < mn) mn = a.T; if (a.T > mx) mx = a.T;
      if (a.wasEdge && a.wasCore) both++;
      if (a.cycles > 0 || a.cycPhase === 2) cyc++;
    }
    return {
      t: this.t, meanT: sT / n, minT: mn, maxT: mx,
      rotation: n > 1 ? both / n : 0,   // share seen both on the edge and inside since the group formed
      cycled: n > 1 ? cyc / n : 0,      // share that went from inside back out to the edge
      formed: this.formed, driftM: this.drift * 0.2
    };
  };

  var api = { Sim: Sim, DEF: DEF, rng: mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Penguins = api;
})(typeof window !== 'undefined' ? window : this);
