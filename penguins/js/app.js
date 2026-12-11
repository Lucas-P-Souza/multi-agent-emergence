// UI: buttons, animation loop, metrics, charts.
(function () {
  'use strict';
  var M = window.Penguins, R = window.Render;
  // URL parameters, e.g. ?n=80&wind=70&seed=1
  var Q = {};
  location.search.replace(/^\?/, '').split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); Q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });

  var $ = function (id) { return document.getElementById(id); };
  var state = {
    n: +Q.n || 80, seed: +Q.seed || 1,
    windAngle: (Q.dir != null ? +Q.dir : 0) * Math.PI / 180,
    windStrength: (Q.wind != null ? +Q.wind : 70) / 100,
    running: Q.pause !== '1', params: {}
  };
  state.params.Ta = M.DEF.Ta; state.params.perc = M.DEF.perc;

  function fmt(x, d) { return x.toFixed(d == null ? 1 : d); }
  function speedMult(v) { return 0.1 * Math.pow(300, v / 100); }
  function speedVal(m) { return Math.log(m / 0.1) / Math.log(300) * 100; }

  var DEFAULT_FOLLOW = 7;
  var solo, group, vSolo, vGroup;
  function build() {
    var o = { seed: state.seed, windAngle: state.windAngle, windStrength: state.windStrength, params: state.params };
    solo = new M.Sim(Object.assign({ n: 1 }, o));
    group = new M.Sim(Object.assign({ n: state.n }, o));
    if (!vSolo) { vSolo = new R.View($('cSolo'), solo); vGroup = new R.View($('cGroup'), group); }
    else { vSolo.setSim(solo); vGroup.setSim(group); }
    vGroup.follow = $('follow').checked ? Math.min(group.n - 1, Q.follow != null ? +Q.follow : DEFAULT_FOLLOW) : -1;
    $('groupTag').textContent = state.n + ' penguins';
    window.groupView = vGroup;
    vGroup.recordPath();
    acc = 0; lastUI = 0;
  }

  // controls
  var speedEl = $('speed'), mult;
  if (Q.speed) speedEl.value = speedVal(+Q.speed);
  function updSpeed() { var m = mult = speedMult(+speedEl.value); $('speedOut').textContent = '×' + (m < 1 ? fmt(m, m < 0.3 ? 2 : 1) : m < 10 ? fmt(m, 1).replace('.0', '') : Math.round(m)); }
  speedEl.addEventListener('input', updSpeed); updSpeed();

  $('n').value = state.n; $('nOut').textContent = state.n;
  $('n').addEventListener('input', function () { $('nOut').textContent = this.value; });
  $('n').addEventListener('change', function () { state.n = +this.value; build(); });
  $('reset').addEventListener('click', function () { state.seed = +$('seed').value || 1; build(); });
  $('seed').value = state.seed;
  $('seed').addEventListener('change', function () { state.seed = +this.value || 1; build(); });
  function setPlay(r) { state.running = r; $('play').innerHTML = r ? 'Pause' : 'Play'; }
  $('play').addEventListener('click', function () { setPlay(!state.running); });
  document.addEventListener('keydown', function (e) { if (e.code === 'Space' && e.target.tagName !== 'INPUT') { e.preventDefault(); setPlay(!state.running); } });
  setPlay(state.running);

  $('wind').value = Math.round(state.windStrength * 100);
  function updWind() {
    state.windStrength = +$('wind').value / 100;
    $('windOut').textContent = $('wind').value + ' km/h';
    solo.windStrength = group.windStrength = state.windStrength;
    updDial();
  }
  $('wind').addEventListener('input', updWind);

  var DIRS = ['West', 'Northwest', 'North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest'];
  function updDial() {
    var deg = state.windAngle * 180 / Math.PI;
    $('dialArrow').setAttribute('transform', 'rotate(' + deg.toFixed(1) + ')');
    // wind is named after where it comes from (screen: up = north)
    var o = state.windAngle + Math.PI, tw = 2 * Math.PI;              // where the wind comes from (y points down)
    var idx = Math.round((((o - Math.PI) % tw + tw) % tw) / (Math.PI / 4)) % 8;
    $('windName').textContent = state.windStrength > 0 ? DIRS[idx] + ' wind' : 'No wind';
    if (solo) { solo.windAngle = group.windAngle = state.windAngle; }
  }
  (function () {
    var dial = $('dial'), down = false;
    function set(e) {
      var r = dial.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
      if (x * x + y * y < 4) return;
      state.windAngle = Math.atan2(y, x); updDial();
    }
    dial.addEventListener('pointerdown', function (e) { down = true; dial.setPointerCapture(e.pointerId); set(e); });
    dial.addEventListener('pointermove', function (e) { if (down) set(e); });
    dial.addEventListener('pointerup', function () { down = false; });
  })();

  $('ta').value = state.params.Ta; $('taOut').textContent = state.params.Ta + ' °C';
  $('ta').addEventListener('input', function () { state.params.Ta = +this.value; $('taOut').textContent = this.value + ' °C'; solo.p.Ta = group.p.Ta = state.params.Ta; });
  $('perc').value = state.params.perc; $('percOut').textContent = fmt(state.params.perc * 0.2) + ' m';
  $('perc').addEventListener('input', function () { state.params.perc = +this.value; $('percOut').textContent = fmt(this.value * 0.2) + ' m'; solo.p.perc = group.p.perc = state.params.perc; });
  $('follow').addEventListener('change', function () { vGroup.follow = this.checked ? DEFAULT_FOLLOW % group.n : -1; vGroup.trail = []; });
  $('cGroup').addEventListener('click', function (e) {
    var r = this.getBoundingClientRect(), px = (e.clientX - r.left) * vGroup.dpr, py = (e.clientY - r.top) * vGroup.dpr;
    var w = vGroup.toWorld(px, py + 1.1 * vGroup.s * R.K), best = -1, bd = 9;
    group.agents.forEach(function (a, i) { var d = (a.x - w[0]) * (a.x - w[0]) + (a.y - w[1]) * (a.y - w[1]); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { vGroup.follow = best; vGroup.trail = []; $('follow').checked = true; }
  });
  window.addEventListener('resize', function () { vSolo.resize(); vGroup.resize(); drawCharts(); });

  // animation loop
  var acc = 0, lastUI = 0, lastT = performance.now(), frame = 0;
  function stepBoth() {
    solo.step(); group.step();
    if (group.t % 30 === 0) vGroup.recordPath();
    if (group.t % 10 === 0 && vGroup.follow >= 0) vGroup.recordTrail();
  }
  function loop(now) {
    var dtF = Math.min(3, (now - lastT) / 16.667); lastT = now; frame++;
    if (state.running) {
      acc += mult * dtF;
      var t0 = performance.now();
      while (acc >= 1) { stepBoth(); acc -= 1; if (performance.now() - t0 > 30) { acc = 0; break; } }
    }
    var vis = state.running ? mult : 0;
    vSolo.draw(dtF, vis); vGroup.draw(dtF, vis);
    if (frame - lastUI >= 8) { lastUI = frame; updateUI(); }
    requestAnimationFrame(loop);
  }

  // metrics
  function updateUI() {
    var g = group.stats, a = solo.agents[0];
    var secs = group.t / 60, mn = Math.floor(secs / 60);
    $('clock').textContent = 't = ' + (mn ? mn + ' min ' : '') + Math.floor(secs % 60) + ' s simulated';
    $('soloT').innerHTML = '<span class="' + (a.T < 34 ? 'cold' : 'warm') + '">' + fmt(a.T) + ' °C</span>';
    $('soloBar').style.width = Math.max(0, Math.min(100, (a.T - 15) / 23 * 100)) + '%';
    $('soloState').textContent = a.frozen ? 'Frozen' : a.numb ? 'Numb' : a.walking ? 'Walking' : 'Standing';
    $('groupT').innerHTML = '<span class="' + (g.meanT < 34 ? 'cold' : 'warm') + '">' + fmt(g.meanT) + ' °C</span>';
    $('groupBar').style.width = Math.max(0, Math.min(100, (g.meanT - 15) / 23 * 100)) + '%';
    $('groupRot').textContent = Math.round(g.rotation * 100) + '%';
    $('rotBar').style.width = (g.rotation * 100) + '%';
    $('groupDrift').textContent = fmt(g.driftM) + ' m';
    var f = group.agents[vGroup.follow];
    if (f) {
      var where = f.walking ? 'walking around the group to reach shelter' : f.open >= 0.3 ? 'on the edge, exposed' : f.open < 0.01 && f.contacts >= 5 ? 'inside, sheltered' : 'between edge and inside';
      $('followInfo').innerHTML = 'Penguin #' + f.id + ' (pink): <b>' + fmt(f.T) + ' °C</b>, <b>' + where + '</b>. Trips from the middle to the edge and back: <b>' + f.cycles + '</b>.';
    } else $('followInfo').textContent = 'Click a penguin to follow it.';
    // summary sentence
    var v = $('verdict'), ok = group.formed >= 0 && g.rotation > 0.5 && g.driftM > 1 && g.meanT > a.T + 5;
    if (ok) v.innerHTML = 'Colony: ' + fmt(g.meanT) + ' °C on average. Lone penguin: ' + fmt(a.T) + ' °C. ' + Math.round(g.rotation * 100) + '% of the penguins have been both on the edge and inside, and the group has drifted ' + fmt(g.driftM) + ' m downwind.';
    else if (state.windStrength < 0.05 && group.formed >= 0) v.innerHTML = 'Without wind, the group still forms but stops rotating and drifting.';
    else if (group.formed < 0) v.innerHTML = 'The penguins are getting cold and walking towards each other.';
    else v.innerHTML = 'The group has formed. Watch the blue side: cold penguins leave and walk round to the sheltered side.';
    if (frame % 32 < 8) drawCharts();
  }

  // charts
  function setupCanvas(c) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return { g: g, w: w, h: h };
  }
  function axes(o, x0, x1, y0, y1, yl, yr, fmtL, fmtR) {
    var g = o.g, L = 38, Rr = yr ? 36 : 22, T = 8, B = 22, pw = o.w - L - Rr, ph = o.h - T - B;
    g.strokeStyle = '#d9d3c7'; g.fillStyle = '#6b665d'; g.font = '11px system-ui'; g.lineWidth = 1;
    for (var i = 0; i <= 4; i++) {
      var y = T + ph * i / 4; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke();
      g.textAlign = 'right'; g.fillText(fmtL(y1 - (y1 - y0) * i / 4), L - 4, y + 4);
      if (yr) { g.textAlign = 'left'; g.fillText(fmtR(yr[1] - (yr[1] - yr[0]) * i / 4), L + pw + 4, y + 4); }
    }
    g.textAlign = 'center';
    for (i = 0; i <= 4; i++) { var t = x0 + (x1 - x0) * i / 4; g.fillText(Math.round(t / 60) + ' s', L + pw * i / 4, o.h - 6); }
    return function (t, v, r) { var rg = r || [y0, y1]; return [L + (t - x0) / Math.max(1, x1 - x0) * pw, T + (1 - (v - rg[0]) / (rg[1] - rg[0])) * ph]; };
  }
  function line(g, pts, col, w, dash) { if (pts.length < 2) return; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); g.setLineDash([]); }
  function drawCharts() {
    if (!group) return;
    var H = group.hist, S = solo.hist, x1 = Math.max(600, group.t);
    var x0 = H.length && H[0].t > 60 ? H[0].t : 0;
    var o = setupCanvas($('chartT')), Tmin = 0;
    var map = axes(o, x0, x1, Tmin, 40, null, null, function (v) { return Math.round(v) + '°'; });
    line(o.g, S.map(function (h) { return map(h.t, Math.max(Tmin, h.T)); }), '#4f6d8f', 2.5);
    line(o.g, H.map(function (h) { return map(h.t, h.T); }), '#a4501c', 3);
    var o2 = setupCanvas($('chartR')), dmax = 2;
    H.forEach(function (h) { if (h.drift > dmax) dmax = h.drift; }); dmax = Math.ceil(dmax / 4) * 4;
    var m2 = axes(o2, x0, x1, 0, 100, null, [0, dmax], function (v) { return Math.round(v) + '%'; }, function (v) { return Math.round(v) + ' m'; });
    line(o2.g, H.map(function (h) { return m2(h.t, h.rot * 100); }), '#a3195f', 3);
    line(o2.g, H.map(function (h) { return m2(h.t, h.drift, [0, dmax]); }), '#2f7a5f', 2.5, [6, 4]);
    if (group.formed >= 0) { var p = m2(group.formed, 0); o2.g.fillStyle = '#6b665d'; o2.g.fillRect(p[0], 8, 1, o2.h - 30); o2.g.font = '11px system-ui'; o2.g.textAlign = 'left'; o2.g.fillText('group formed', p[0] + 4, 20); }
  }

  // startup
  build(); updWind(); updDial();
  var ff = +Q.steps || 0;
  for (var i = 0; i < ff; i++) stepBoth();
  updateUI(); drawCharts();
  requestAnimationFrame(loop);
})();
