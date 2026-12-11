// Zoom buttons and path mini-map.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('mapCanvas'), g = cv.getContext('2d'), hero = $('frame').parentNode;

  function setZoom(f) {
    var v = window.groupView, z = v.overview ? v.shownZoom : v.zoom;
    v.overview = false; v.zoom = Math.max(0.15, Math.min(1.8, z * f));
    $('zall').textContent = 'Show path';
  }
  $('zout').onclick = function () { setZoom(1 / 1.4); };
  $('zin').onclick = function () { setZoom(1.4); };
  $('zall').onclick = function () {
    var v = window.groupView;
    v.overview = !v.overview; if (!v.overview) v.zoom = 1;
    this.textContent = v.overview ? 'Back to close-up' : 'Show path';
  };

  function draw() {
    var v = window.groupView, big = $('stage').querySelector('canvas').id === 'cGroup';
    hero.classList.toggle('solo-big', !big);
    var P = v.path, W = cv.width, H = cv.height;
    g.fillStyle = '#f7fbff'; g.fillRect(0, 0, W, H);
    if (P.length < 2) return;
    var F = P.filter(function (q) { return q.id === v.follow && v.follow >= 0; });
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    function grow(x, y) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    P.forEach(function (q) { grow(q.x, q.y); });
    F.forEach(function (q) { grow(q.fx, q.fy); });
    var k = Math.min((W - 90) / Math.max(25, x1 - x0), (H - 70) / Math.max(15, y1 - y0));
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    function X(x) { return W / 2 + (x - mx) * k; }
    function Y(y) { return H / 2 + (y - my) * k; }
    // grid: 1 cell = 2 m (10 units)
    g.strokeStyle = '#d3e6f4'; g.lineWidth = 2; g.beginPath();
    for (var gx = Math.ceil((mx - W / 2 / k) / 10) * 10; X(gx) < W; gx += 10) { g.moveTo(X(gx), 0); g.lineTo(X(gx), H); }
    for (var gy = Math.ceil((my - H / 2 / k) / 10) * 10; Y(gy) < H; gy += 10) { g.moveTo(0, Y(gy)); g.lineTo(W, Y(gy)); }
    g.stroke();
    function line(pts, key, color, width) {
      g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.beginPath();
      pts.forEach(function (q, i) { var x = X(q[key[0]]), y = Y(q[key[1]]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.stroke();
    }
    line(F, ['fx', 'fy'], 'rgba(214,40,140,.75)', 3);
    line(P, ['x', 'y'], '#b5372e', 6);
    var a = P[0], b = v.sim;
    function dot(x, y, color) { g.fillStyle = color; g.strokeStyle = '#123a5c'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9, 0, 6.2832); g.fill(); g.stroke(); }
    dot(X(a.x), Y(a.y), '#ffffff'); dot(X(b.cx), Y(b.cy), '#b5372e');
    g.font = 'bold 22px monospace'; g.fillStyle = '#123a5c'; g.textAlign = 'center';
    g.fillText('start', X(a.x), Y(a.y) - 16);
    var d = Math.sqrt((b.cx - a.x) * (b.cx - a.x) + (b.cy - a.y) * (b.cy - a.y)) * 0.2;
    $('dist').textContent = d.toFixed(1) + ' m from start';
  }
  setInterval(draw, 250);
  draw();
})();
