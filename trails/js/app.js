// UI: one lone walker and one group side by side, controls, metrics and chart.
(function () {
  'use strict';
  var S = window.Trails, R = window.TrailsRender;
  var PX2M = 0.25; // 1 world px = 25 cm (the campus is 160 m × 100 m)

  // URL parameters, e.g. ?steps=6000&pause=1
  var Q = {};
  location.search.replace(/^\?/, '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); Q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } });

  var $ = function (id) { return document.getElementById(id); };
  var state = {
    seed: +Q.seed || 1,
    n: Q.n ? Math.max(1, Math.min(200, +Q.n)) : 60,
    playing: Q.pause !== '1',
    params: {},
    acc: 0
  };
  ['attraction', 'deposit', 'regrowT'].forEach(function (k) { state.params[k] = S.PARAMS[k]; });
  if (Q.att != null) state.params.attraction = +Q.att;

  var buildings = S.defaultBuildings();
  var solo, group, rSolo, rGroup, sheets = {};

  function speedFromSlider(v) { var f = 0.1 * Math.pow(400, v / 100); return Math.abs(f - 1) < 0.07 ? 1 : f; }
  function sliderFromSpeed(f) { return Math.round(100 * Math.log(f / 0.1) / Math.log(400)); }
  function fmtSpeed(f) { return '×' + (f < 0.95 ? f.toFixed(2).replace(/0$/, '') : f < 9.5 ? f.toFixed(1).replace(/\.0$/, '') : Math.round(f)); }

  function makeSims() {
    var p = Object.assign({}, state.params);
    solo = new S.Sim({ seed: state.seed, n: 1, buildings: buildings, params: p });
    group = new S.Sim({ seed: state.seed, n: state.n, buildings: buildings, params: p });
    if (rSolo) { rSolo.sim = solo; rGroup.sim = group; }
    state.acc = 0;
    lastHist = -1;
  }

  function stepBoth() { solo.step(); group.step(); }

  // controls
  function setPlaying(p) {
    state.playing = p;
    $('play').innerHTML = p ? 'Pause' : 'Play';
  }
  function bindRange(id, outId, fmt, onChange) {
    var el = $(id), out = $(outId);
    var upd = function () { out.textContent = fmt(+el.value); onChange(+el.value); };
    el.addEventListener('input', upd);
    return upd;
  }

  function initControls() {
    $('play').onclick = function () { setPlaying(!state.playing); };
    $('reset').onclick = function () { makeSims(); dirty = true; };
    $('layout').onclick = function () {
      buildings = S.defaultBuildings();
      [solo, group].forEach(function (s) { s.buildings.forEach(function (b, i) { s.moveBuilding(i, buildings[i].x, buildings[i].y); }); });
      dirty = true;
    };
    $('n').value = state.n;
    bindRange('n', 'nOut', String, function (v) { state.n = v; group.setAgentCount(v); $('groupTag').textContent = v + ' walkers'; })();
    var sp = $('speed');
    sp.value = Q.speed ? sliderFromSpeed(+Q.speed) : 38;
    bindRange('speed', 'speedOut', function (v) { return fmtSpeed(speedFromSlider(v)); }, function (v) { state.spf = speedFromSlider(v); })();
    $('lines').checked = Q.lines === '1';
    $('lines').onchange = function () { rSolo.lines = rGroup.lines = $('lines').checked; dirty = true; };
    rSolo.lines = rGroup.lines = $('lines').checked;
    var setP = function (k) { return function (v) { state.params[k] = v; solo.setParam(k, v); group.setParam(k, v); }; };
    $('att').value = state.params.attraction; $('dep').value = state.params.deposit; $('reg').value = state.params.regrowT;
    bindRange('att', 'attOut', function (v) { return v.toFixed(1); }, setP('attraction'))();
    bindRange('dep', 'depOut', function (v) { return v.toFixed(3); }, setP('deposit'))();
    bindRange('reg', 'regOut', String, setP('regrowT'))();
    $('seed').value = state.seed;
    $('seed').onchange = function () { state.seed = Math.max(1, +$('seed').value | 0); makeSims(); dirty = true; };
    document.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT' && e.target.type === 'number') return;
      if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
      else if (e.key === 'r' || e.key === 'R') { makeSims(); dirty = true; }
    });
    initDrag($('cSolo'), rSolo); initDrag($('cGroup'), rGroup);
  }

  // drag buildings (applied to both simulations)
  function initDrag(cv, rend) {
    var off = null;
    function world(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * solo.p.W, y: (e.clientY - r.top) / r.height * solo.p.H }; }
    function hit(p) {
      var bs = group.buildings;
      for (var i = bs.length - 1; i >= 0; i--) { var b = bs[i]; if (p.x >= b.x - 2 && p.x <= b.x + b.w + 2 && p.y >= b.y - 14 && p.y <= b.y + b.h + 2) return i; }
      return -1;
    }
    cv.addEventListener('pointerdown', function (e) {
      var p = world(e), i = hit(p);
      if (i < 0) return;
      var b = group.buildings[i];
      off = { i: i, dx: p.x - b.x, dy: p.y - b.y };
      rSolo.drag = rGroup.drag = i; cv.classList.add('dragging');
      cv.setPointerCapture(e.pointerId); dirty = true;
    });
    cv.addEventListener('pointermove', function (e) {
      var p = world(e);
      if (off) {
        solo.moveBuilding(off.i, p.x - off.dx, p.y - off.dy);
        group.moveBuilding(off.i, p.x - off.dx, p.y - off.dy);
        buildings = group.buildings.map(function (b) { return Object.assign({}, b); });
        dirty = true;
      } else {
        var h = hit(p);
        if (h !== rend.hover) { rSolo.hover = rGroup.hover = h; dirty = true; }
        cv.style.cursor = h >= 0 ? 'grab' : 'default';
      }
    });
    var end = function () { if (off) { off = null; rSolo.drag = rGroup.drag = -1; cv.classList.remove('dragging'); dirty = true; } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', function () { if (!off && rend.hover >= 0) { rSolo.hover = rGroup.hover = -1; dirty = true; } });
  }

  // metrics
  function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
  function updateMetrics() {
    var straight = group.straightTotal() * PX2M;
    [[solo, 'solo'], [group, 'group']].forEach(function (e) {
      var on = e[0].onTrailFraction(), k = e[1];
      $(k + 'On').textContent = Math.round(on * 100) + '%';
      $(k + 'Bar').style.width = (on * 100).toFixed(1) + '%';
    });
    var len = group.networkLength() * PX2M, d = group.stats.lastDetour;
    $('groupLen').textContent = fmtInt(len) + ' m';
    $('groupLenL').innerHTML = len > 5 ? 'of trails, i.e. <b>' + Math.round(len / straight * 100) + '%</b> of the straight lines (' + fmtInt(straight) + ' m)'
      : 'of trails (straight lines between doors: ' + fmtInt(straight) + ' m)';
    $('groupDet').textContent = d == null ? '—' : '+' + Math.max(0, Math.round((d - 1) * 100)) + '%';
    var gOn = group.onTrailFraction(), sOn = solo.onTrailFraction(), ratio = group.networkLength() / group.straightTotal();
    var v = $('verdict');
    var onG = Math.round(gOn * 100) + '%', onS = Math.round(sOn * 100) + '%', len100 = Math.round(ratio * 100) + '%';
    if (group.t < 400) v.innerHTML = 'The grass is still fresh, so everyone walks straight to their destination.';
    else if (gOn > 0.5 && ratio > 0.15 && ratio < 0.85) v.innerHTML = 'A trail network has formed. <b>' + onG + '</b> of the group\'s steps are on it, and it is <b>' + len100 + '</b> as long as the straight paths. The lone walker: <b>' + onS + '</b>.';
    else if (ratio >= 0.85) v.innerHTML = 'Lots of tracks, but few are shared (network at ' + len100 + ' of the straight paths).';
    else v.innerHTML = 'Trails are starting to form: ' + onG + ' of the group\'s steps are on one (alone: ' + onS + ').';
    $('clock').textContent = 't = ' + fmtInt(group.t) + ' steps' + (state.lagging ? ' · running below the selected speed' : '');
  }

  // chart
  var lastHist = -1;
  function drawChart() {
    var cv = $('chart'), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    var L = 44, Rm = 12, T = 10, B = 28, pw = w - L - Rm, ph = h - T - B;
    var hg = group.stats.hist, hs = solo.stats.hist, tmax = Math.max(6000, group.t), t0 = hg.length ? Math.min(hg[0].t - group.p.statWindow, 0) : 0;
    if (hg.length && hg[0].t > group.p.statWindow) t0 = hg[0].t - group.p.statWindow;
    var X = function (t) { return L + (t - t0) / (tmax - t0) * pw; }, Y = function (v) { return T + (1 - v) * ph; };
    ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#6b665d'; ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 1;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (var g = 0; g <= 4; g++) { var yy = Y(g / 4); ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + pw, yy); ctx.stroke(); ctx.fillText(g * 25 + '%', L - 6, yy); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    var stepT = Math.pow(10, Math.floor(Math.log10((tmax - t0) / 4))); if ((tmax - t0) / stepT > 8) stepT *= 2.5; if ((tmax - t0) / stepT > 8) stepT *= 2;
    for (var tt = Math.ceil(t0 / stepT) * stepT; tt <= tmax; tt += stepT) if (X(tt) < L + pw - 18) ctx.fillText(fmtInt(tt), X(tt), T + ph + 6);
    ctx.textAlign = 'right'; ctx.fillText('time steps →', L + pw, T + ph - 16);
    function line(arr, f, color, dash) {
      if (!arr.length) return;
      ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.setLineDash(dash || []); ctx.beginPath();
      ctx.moveTo(X(Math.max(t0, arr[0].t - group.p.statWindow)), Y(0));
      for (var i = 0; i < arr.length; i++) ctx.lineTo(X(arr[i].t), Y(Math.min(1, f(arr[i]))));
      ctx.stroke(); ctx.setLineDash([]);
    }
    var st = group.straightTotal();
    line(hs, function (e) { return e.onTrail; }, '#4f6d8f');
    line(hg, function (e) { return e.len / st; }, '#2f7a5f', [7, 5]);
    line(hg, function (e) { return e.onTrail; }, '#a4501c');
  }

  // animation loop
  var dirty = true, frame = 0, lastTerrainT = -1;
  function loop() {
    frame++;
    var t0 = performance.now(), alpha = 1;
    if (state.playing) {
      state.acc += state.spf;
      var n = Math.floor(state.acc), done = 0;
      state.acc -= n;
      while (done < n) { stepBoth(); done++; if (performance.now() - t0 > 28) break; }
      state.lagging = done < n && state.spf > 4;
      if (done < n) state.acc = 0;
      alpha = state.spf < 1 ? state.acc : 1; // slow motion: interpolate positions between two steps
    }
    var busy = state.playing ? (state.spf > 6 ? 3 : 2) : 1;
    var refresh = (group.t !== lastTerrainT && frame % busy === 0) || dirty;
    if (state.playing || dirty) {
      rSolo.draw(alpha, refresh); rGroup.draw(alpha, refresh);
      if (refresh) lastTerrainT = group.t;
    }
    if (frame % 12 === 0 || dirty) updateMetrics();
    if (group.stats.hist.length !== lastHist || dirty) { lastHist = group.stats.hist.length; drawChart(); }
    dirty = false;
    requestAnimationFrame(loop);
  }

  function start() {
    makeSims();
    rSolo = new R.Renderer($('cSolo'), solo, sheets);
    rGroup = new R.Renderer($('cGroup'), group, sheets);
    initControls();
    setPlaying(state.playing);
    var ff = +Q.steps || 0;
    for (var i = 0; i < ff; i++) stepBoth();
    window.addEventListener('resize', function () { lastHist = -1; });
    requestAnimationFrame(loop);
  }

  var pending = 2;
  ['town', 'dungeon'].forEach(function (k) {
    var im = new Image();
    im.onload = function () { if (--pending === 0) start(); };
    im.src = SPRITES[k]; sheets[k] = im;
  });
})();
