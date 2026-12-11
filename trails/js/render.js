// Pixel-art drawing of a simulation on a canvas.
(function (root) {
  'use strict';
  var T = 16; // size of a Kenney tile

  // tiny-town tiles (row, column)
  var GRASS = [[0, 0], [0, 1], [0, 2]];
  var DIRT = [1, 1];
  var ROOF = [{ top: [[4, 0], [4, 1], [4, 2]], bot: [[5, 0], [5, 1], [5, 2]], win: [7, 0], door: [7, 1], dd: [[7, 2], [7, 3]] },
              { top: [[4, 4], [4, 5], [4, 6]], bot: [[5, 4], [5, 5], [5, 6]], win: [7, 4], door: [7, 5], dd: [[7, 6], [7, 7]] }];
  // Trees: [row, column, height in tiles]
  var TREES = [[0, 4, 2], [2, 4, 1], [0, 5, 1], [0, 3, 2]];
  // tiny-dungeon characters
  var PEOPLE = [[7, 1], [7, 4], [8, 3], [7, 2], [8, 4], [7, 0], [8, 2], [7, 3], [9, 4], [9, 1]];

  function hash(x, y) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function tilePixels(img) {
    var c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    var x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return x.getImageData(0, 0, img.width, img.height);
  }

  function Renderer(canvas, sim, sheets) {
    this.canvas = canvas; this.sim = sim; this.sheets = sheets;
    var W = sim.p.W, H = sim.p.H;
    this.S = 2;
    canvas.width = W * this.S; canvas.height = H * this.S;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.terrain = document.createElement('canvas'); this.terrain.width = W; this.terrain.height = H;
    this.tctx = this.terrain.getContext('2d');
    this.img = this.tctx.createImageData(W, H);
    this.buildBase();
    this.lines = false;
    this.drag = -1; this.hover = -1;
  }

  // Base textures (grass and dirt) precomputed per pixel + dithering noise.
  Renderer.prototype.buildBase = function () {
    var W = this.sim.p.W, H = this.sim.p.H, px = tilePixels(this.sheets.town), sw = px.width, d = px.data;
    var grass = new Uint8ClampedArray(W * H * 3), dirt = new Uint8ClampedArray(W * H * 3), noise = new Float32Array(W * H);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var tx = (x / T) | 0, ty = (y / T) | 0, r = hash(tx + 11, ty * 7 + 3);
      var g = r < 0.94 ? GRASS[0] : (r < 0.97 ? GRASS[1] : GRASS[2]);
      // mirror some tiles
      var lx = x % T, ly = y % T; if (hash(tx, ty) < 0.5) lx = T - 1 - lx;
      var si = ((g[0] * T + ly) * sw + g[1] * T + lx) * 4, o = (y * W + x) * 3;
      grass[o] = d[si]; grass[o + 1] = d[si + 1]; grass[o + 2] = d[si + 2];
      var dx = (x + 5) % 12 + 2, dy = (y + 3) % 12 + 2; // centre of the dirt tile (no border)
      var di = ((DIRT[0] * T + dy) * sw + DIRT[1] * T + dx) * 4;
      dirt[o] = d[di]; dirt[o + 1] = d[di + 1]; dirt[o + 2] = d[di + 2];
      // 4x4 ordered dithering + noise
      var bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] / 16;
      noise[y * W + x] = (bayer - 0.5) * 0.10 + (hash(x * 3 + 1, y * 5 + 2) - 0.5) * 0.06;
    }
    this.grass = grass; this.dirt = dirt; this.noise = noise;
  };

  Renderer.prototype.renderTerrain = function () {
    var sim = this.sim, W = sim.p.W, H = sim.p.H, G = sim.G, gw = sim.gw, gh = sim.gh, c = sim.p.cell;
    var out = this.img.data, gr = this.grass, di = this.dirt, nz = this.noise;
    // "trampled grass" colour
    var wr = 176, wg = 178, wb = 92;
    for (var y = 0; y < H; y++) {
      var gy = (y + 0.5) / c - 0.5; if (gy < 0) gy = 0; if (gy > gh - 1.001) gy = gh - 1.001;
      var iy = gy | 0, fy = gy - iy;
      for (var x = 0; x < W; x++) {
        var gx = (x + 0.5) / c - 0.5; if (gx < 0) gx = 0; if (gx > gw - 1.001) gx = gw - 1.001;
        var ix = gx | 0, fx = gx - ix, i = iy * gw + ix;
        var g = (G[i] * (1 - fx) + G[i + 1] * fx) * (1 - fy) + (G[i + gw] * (1 - fx) + G[i + gw + 1] * fx) * fy;
        var k = y * W + x, t = g + nz[k], o = k * 3, q = k * 4, r, gg, b;
        if (t < 0.09) { r = gr[o]; gg = gr[o + 1]; b = gr[o + 2]; }
        else if (t < 0.2) { r = gr[o] * 0.62 + wr * 0.38; gg = gr[o + 1] * 0.62 + wg * 0.38; b = gr[o + 2] * 0.62 + wb * 0.38; }
        else if (t < 0.34) { r = (wr + di[o]) * 0.5; gg = (wg + di[o + 1]) * 0.5; b = (wb + di[o + 2]) * 0.5; }
        else if (t < 0.62) { r = di[o]; gg = di[o + 1]; b = di[o + 2]; }
        else { r = di[o] * 0.9; gg = di[o + 1] * 0.88; b = di[o + 2] * 0.86; } // packed earth, darker
        out[q] = r; out[q + 1] = gg; out[q + 2] = b; out[q + 3] = 255;
      }
    }
    this.tctx.putImageData(this.img, 0, 0);
  };

  Renderer.prototype.tile = function (sheet, rc, dx, dy, dw, dh, flip) {
    var ctx = this.ctx;
    if (flip) {
      ctx.save(); ctx.translate(dx + dw, dy); ctx.scale(-1, 1);
      ctx.drawImage(sheet, rc[1] * T, rc[0] * T, T, T, 0, 0, dw, dh); ctx.restore();
    } else ctx.drawImage(sheet, rc[1] * T, rc[0] * T, T, T, dx, dy, dw, dh);
  };

  Renderer.prototype.drawBuilding = function (b, i) {
    var ctx = this.ctx, S = this.S, town = this.sheets.town, st = ROOF[b.style || 0];
    var n = Math.round(b.w / T), x0 = b.x * S, y0 = b.y * S, ts = T * S;
    ctx.fillStyle = 'rgba(20,40,10,0.28)';
    ctx.fillRect(x0 + 3 * S, y0 + 10 * S, b.w * S, b.h * S - 6 * S);
    for (var k = 0; k < n; k++) {
      var col = k === 0 ? 0 : (k === n - 1 ? 2 : 1);
      this.tile(town, st.top[col], x0 + k * ts, y0, ts, ts);
      this.tile(town, st.bot[col], x0 + k * ts, y0 + ts, ts, ts);
      var w;
      if (n % 2 === 1) w = k === (n - 1) / 2 ? st.door : st.win;
      else w = k === n / 2 - 1 ? st.dd[0] : (k === n / 2 ? st.dd[1] : st.win);
      this.tile(town, w, x0 + k * ts, y0 + 2 * ts, ts, ts);
    }
    if (i === this.hover || i === this.drag) {
      ctx.strokeStyle = i === this.drag ? '#ffe27a' : 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2 * S; ctx.setLineDash([4 * S, 3 * S]);
      ctx.strokeRect(x0 - 2 * S, y0 - 2 * S, b.w * S + 4 * S, b.h * S + 4 * S);
      ctx.setLineDash([]);
    }
  };

  Renderer.prototype.drawLabel = function (b) {
    var ctx = this.ctx, S = this.S;
    ctx.font = '600 ' + (7 * S) + 'px system-ui, "Segoe UI", sans-serif';
    var tw = ctx.measureText(b.name).width, cx = (b.x + b.w / 2) * S, y = (b.y - 4) * S;
    var pw = tw + 8 * S, ph = 10 * S;
    ctx.fillStyle = 'rgba(30,24,18,0.78)';
    roundRect(ctx, cx - pw / 2, y - ph, pw, ph, 3 * S); ctx.fill();
    ctx.fillStyle = '#fff6e0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.name, cx, y - ph / 2 + 0.5 * S);
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  Renderer.prototype.drawTree = function (tr) {
    var S = this.S, k = TREES[tr.kind % TREES.length], hT = k[2], ts = T * S;
    var x = (tr.x - T / 2) * S, yb = (tr.y + 4) * S;
    var ctx = this.ctx;
    ctx.fillStyle = 'rgba(20,40,10,0.25)';
    ctx.beginPath(); ctx.ellipse(tr.x * S, (tr.y + 3) * S, 6 * S, 2.5 * S, 0, 0, Math.PI * 2); ctx.fill();
    for (var j = 0; j < hT; j++) this.tile(this.sheets.town, [k[0] + j, k[1]], x, yb - (hT - j) * ts, ts, ts);
  };

  Renderer.prototype.drawAgent = function (a, alpha, sz) {
    var S = this.S, ctx = this.ctx;
    var x = a.px + (a.x - a.px) * alpha, y = a.py + (a.y - a.py) * alpha;
    var bob = a.moving ? Math.abs(Math.sin((this.sim.t + alpha + a.id * 7) * 0.35)) * 1.2 : 0;
    ctx.fillStyle = 'rgba(20,30,10,0.3)';
    ctx.beginPath(); ctx.ellipse(x * S, (y + 1) * S, sz * 0.32 * S, sz * 0.13 * S, 0, 0, Math.PI * 2); ctx.fill();
    var rc = PEOPLE[a.look % PEOPLE.length];
    this.tile(this.sheets.dungeon, rc, (x - sz / 2) * S, (y - sz + 1 - bob) * S, sz * S, sz * S, a.hx < 0);
  };

  Renderer.prototype.draw = function (alpha, refreshTerrain) {
    var sim = this.sim, ctx = this.ctx, S = this.S;
    if (refreshTerrain) this.renderTerrain();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.terrain, 0, 0, sim.p.W * S, sim.p.H * S);
    var bs = sim.buildings, i;
    if (this.lines) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5 * S; ctx.setLineDash([5 * S, 4 * S]);
      for (i = 0; i < bs.length; i++) for (var j = i + 1; j < bs.length; j++) {
        var A = root.Trails.door(bs[i]), B = root.Trails.door(bs[j]);
        ctx.beginPath(); ctx.moveTo(A.x * S, A.y * S); ctx.lineTo(B.x * S, B.y * S); ctx.stroke();
      }
      ctx.restore();
    }
    // depth sort: trees, buildings, walkers
    var list = [];
    for (i = 0; i < sim.trees.length; i++) list.push({ y: sim.trees[i].y, k: 0, o: sim.trees[i] });
    for (i = 0; i < bs.length; i++) list.push({ y: bs[i].y + bs[i].h, k: 1, o: bs[i], i: i });
    var sz = sim.agents.length > 120 ? 10 : 12;
    for (i = 0; i < sim.agents.length; i++) if (sim.agents[i].wait === 0 || sim.agents[i].moving) list.push({ y: sim.agents[i].y, k: 2, o: sim.agents[i] });
    list.sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.k === 0) this.drawTree(e.o); else if (e.k === 1) this.drawBuilding(e.o, e.i); else this.drawAgent(e.o, alpha, sz);
    }
    for (i = 0; i < bs.length; i++) this.drawLabel(bs[i]);
  };

  root.TrailsRender = { Renderer: Renderer };
})(this);
