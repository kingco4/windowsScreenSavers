/* Name Ribbon — a wireframe ribbon of trailing curves that sweeps through 3D space
 * and periodically folds itself into your name. Self-contained `run` (see matrix.js). */
window.Savers = window.Savers || {};
window.Savers.ribbon = {
  id: 'ribbon',
  title: 'Name Ribbon',
  tagline: 'A flowing wireframe ribbon that folds itself into your name.',
  defaults: {
    name: 'YOUR NAME',
    nameMode: 'cycle',
    colorMode: 'solid',
    color: '#ff1f1f',
    color2: '#ffb000',
    lines: 60,
    gap: 2,
    bends: 5,
    wildness: 1,
    curl: 0.15,
    twist: 0.35,
    lineWidth: 1,
    fade: true
  },
  schema: [
    { key: 'name', label: 'Your name', type: 'text', max: 16 },
    { key: 'nameMode', label: 'Name behaviour', type: 'select', options: [
      ['cycle', 'Fold into my name now and then'],
      ['always', 'Always spell my name'],
      ['off', 'Just the ribbon']
    ] },
    { key: 'colorMode', label: 'Colour style', type: 'select', options: [
      ['solid', 'Single colour'],
      ['gradient', 'Two-colour gradient'],
      ['rainbow', 'Rainbow cycle']
    ] },
    { key: 'color', label: 'Colour', type: 'color', when: c => c.colorMode !== 'rainbow' },
    { key: 'color2', label: 'Second colour', type: 'color', when: c => c.colorMode === 'gradient' },
    { key: 'lines', label: 'Number of lines', type: 'range', min: 2, max: 160, step: 1 },
    { key: 'gap', label: 'Line spacing', type: 'range', min: 1, max: 8, step: 1 },
    { key: 'bends', label: 'Bends', type: 'range', min: 2, max: 10, step: 1 },
    { key: 'wildness', label: 'Bend speed', type: 'range', min: 0.1, max: 3, step: 0.05, fmt: 'x' },
    { key: 'curl', label: 'Curl / wave', type: 'range', min: 0, max: 1, step: 0.01, fmt: 'pct' },
    { key: 'twist', label: '3D tumble', type: 'range', min: 0, max: 2, step: 0.05, fmt: 'x' },
    { key: 'lineWidth', label: 'Line thickness', type: 'range', min: 0.5, max: 4, step: 0.25, fmt: 'px' },
    { key: 'fade', label: 'Fade older lines', type: 'toggle' }
  ],
  run: function runRibbon(canvas, initialCfg) {
    var cfg = Object.assign({}, initialCfg);
    var ctx = canvas.getContext('2d');
    var N = 320;              // samples per curve
    var HIST = 8 * 160 + 2;   // max history needed (gap * lines)

    // ---- single-stroke font on a 4 x 6 grid (y up) ----
    var O = '1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0', P = '0,0 0,6 3,6 4,5 4,4 3,3 0,3';
    var FONT = {
      A: ['0,0 2,6 4,0', '1,3 3,3'], B: ['0,0 0,6 3,6 4,5 4,4 3,3 0,3', '3,3 4,2 4,1 3,0 0,0'],
      C: ['4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1'], D: ['0,0 0,6 2,6 4,4 4,2 2,0 0,0'],
      E: ['4,6 0,6 0,0 4,0', '0,3 3,3'], F: ['4,6 0,6 0,0', '0,3 3,3'],
      G: ['4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2,3'], H: ['0,0 0,6', '4,0 4,6', '0,3 4,3'],
      I: ['1,6 3,6', '2,6 2,0', '1,0 3,0'], J: ['1,6 4,6', '3,6 3,1 2,0 1,0 0,1'],
      K: ['0,0 0,6', '4,6 0,2', '1,3 4,0'], L: ['0,6 0,0 4,0'], M: ['0,0 0,6 2,3 4,6 4,0'],
      N: ['0,0 0,6 4,0 4,6'], O: [O], P: [P], Q: [O, '2,2 4,0'], R: [P, '2,3 4,0'],
      S: ['4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1'], T: ['0,6 4,6', '2,6 2,0'],
      U: ['0,6 0,1 1,0 3,0 4,1 4,6'], V: ['0,6 2,0 4,6'], W: ['0,6 1,0 2,4 3,0 4,6'],
      X: ['0,6 4,0', '4,6 0,0'], Y: ['0,6 2,3 4,6', '2,3 2,0'], Z: ['0,6 4,6 0,0 4,0'],
      '0': [O, '0,1 4,5'], '1': ['1,5 2,6 2,0', '1,0 3,0'], '2': ['0,5 1,6 3,6 4,5 4,4 0,0 4,0'],
      '3': ['0,5 1,6 3,6 4,5 4,4 3,3 4,2 4,1 3,0 1,0 0,1', '1,3 3,3'], '4': ['3,0 3,6 0,2 4,2'],
      '5': ['4,6 0,6 0,3 3,3 4,2 4,1 3,0 0,0'], '6': ['4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,2 3,3 0,3'],
      '7': ['0,6 4,6 1,0'], '8': ['1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3 1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3'],
      '9': ['4,3 1,3 0,4 0,5 1,6 3,6 4,5 4,1 3,0 1,0'], '!': ['2,6 2,2', '2,0.6 2,0'],
      '?': ['0,5 1,6 3,6 4,5 4,4 2,3 2,2', '2,0.6 2,0'], '.': ['2,0.6 2,0'], '-': ['1,3 3,3'],
      "'": ['2,6 2,4.8'], '+': ['2,1.5 2,4.5', '0.5,3 3.5,3'], '&': ['4,0 1,4 1,5 2,6 3,5 3,4 0,2 0,1 1,0 2,0 4,2'],
      '♥': ['2,0 0,3 0,5 1,6 2,5 3,6 4,5 4,3 2,0']
    };

    // Build the name as a list of polylines, then resample to N points with pen-up flags.
    var namePts = null, nameJump = null;
    function buildName() {
      var text = String(cfg.name || '').toUpperCase().replace(/<3/g, '♥');
      var strokes = [], x = 0;
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i), g = FONT[ch];
        if (!g) { x += 3.5; continue; }
        g.forEach(function (s) {
          strokes.push(s.split(' ').map(function (p) { var a = p.split(','); return [x + +a[0], +a[1]]; }));
        });
        x += 6;
      }
      if (!strokes.length) { namePts = null; return; }
      var width = x - 2, scale = 1.9 / Math.max(width, 10);
      // flatten to one path with jump flags on pen-up moves
      var path = [], jump = [];
      strokes.forEach(function (s, si) {
        s.forEach(function (p, pi) {
          path.push([(p[0] - width / 2) * scale, (p[1] - 3) * scale]);
          jump.push(pi === 0 && si > 0 ? 1 : 0); // segment ending here was a jump
        });
      });
      var lens = [0];
      for (var k = 1; k < path.length; k++) {
        var dx = path[k][0] - path[k - 1][0], dy = path[k][1] - path[k - 1][1];
        // jumps count as short so most samples land on real strokes
        lens.push(lens[k - 1] + Math.hypot(dx, dy) * (jump[k] ? 0.15 : 1));
      }
      var total = lens[lens.length - 1] || 1;
      namePts = new Float32Array(N * 2); nameJump = new Uint8Array(N);
      var seg = 1;
      for (var n = 0; n < N; n++) {
        var t = (n / (N - 1)) * total;
        while (seg < path.length - 1 && lens[seg] < t) seg++;
        var a = path[seg - 1], b = path[seg], l = lens[seg] - lens[seg - 1];
        var u = l > 0 ? (t - lens[seg - 1]) / l : 0;
        namePts[n * 2] = a[0] + (b[0] - a[0]) * u;
        namePts[n * 2 + 1] = a[1] + (b[1] - a[1]) * u;
        nameJump[n] = jump[seg] && u > 0 && u < 1 ? 1 : 0;
      }
    }

    // ---- free-flowing control points bouncing in a box ----
    var ctrl = [];
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function buildCtrl() {
      var old = ctrl; ctrl = [];
      for (var i = 0; i < cfg.bends; i++) {
        ctrl.push(old[i] || { p: [rnd(-0.9, 0.9), rnd(-0.6, 0.6), rnd(-0.6, 0.6)], v: [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)] });
      }
    }
    var BOX = [1.05, 0.7, 0.7];
    function moveCtrl(dt) {
      var sp = 0.55 * cfg.wildness;
      ctrl.forEach(function (c) {
        for (var a = 0; a < 3; a++) {
          c.p[a] += c.v[a] * sp * dt;
          if (c.p[a] > BOX[a]) { c.p[a] = BOX[a]; c.v[a] = -Math.abs(c.v[a]) * rnd(0.8, 1.2); }
          if (c.p[a] < -BOX[a]) { c.p[a] = -BOX[a]; c.v[a] = Math.abs(c.v[a]) * rnd(0.8, 1.2); }
          c.v[a] = Math.max(-1.6, Math.min(1.6, c.v[a]));
        }
      });
    }
    function catmull(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    }

    var hist = [], histHead = 0, time = 0, morph = 0, phase = 0, phaseT = 0;
    var W = 0, H = 0, dpr = 1, raf = 0, last = 0, acc = 0, paused = false, dead = false;

    function curveNow() {
      var out = new Float32Array(N * 4); // x,y,z,jump
      var K = ctrl.length;
      for (var n = 0; n < N; n++) {
        var s = (n / (N - 1)) * (K - 1);
        var i = Math.min(K - 2, Math.floor(s)), t = s - i;
        var a = ctrl[Math.max(0, i - 1)].p, b = ctrl[i].p, c = ctrl[i + 1].p, d = ctrl[Math.min(K - 1, i + 2)].p;
        var x = catmull(a[0], b[0], c[0], d[0], t), y = catmull(a[1], b[1], c[1], d[1], t), z = catmull(a[2], b[2], c[2], d[2], t);
        if (cfg.curl > 0) {
          var w = n / (N - 1) * Math.PI * 2 * (1 + cfg.bends * 0.5);
          x += Math.sin(w * 0.5 + time * 1.3) * 0.06 * cfg.curl;
          y += Math.sin(w + time * 1.7) * 0.22 * cfg.curl;
          z += Math.cos(w + time * 1.1) * 0.22 * cfg.curl;
        }
        var j = 0;
        if (morph > 0 && namePts) {
          var e = morph * morph * (3 - 2 * morph);
          var nx = namePts[n * 2], ny = namePts[n * 2 + 1];
          var nz = Math.sin(nx * 2.2 + time * 1.4) * 0.18 + Math.sin(time * 0.7) * 0.1;
          nx += Math.sin(time * 0.9) * 0.05;
          ny += Math.sin(nx * 3 + time * 2) * 0.03;
          x += (nx - x) * e; y += (ny - y) * e; z += (nz - z) * e;
          j = nameJump[n] && e > 0.55 ? 1 : 0;
        }
        out[n * 4] = x; out[n * 4 + 1] = y; out[n * 4 + 2] = z; out[n * 4 + 3] = j;
      }
      return out;
    }

    function stepSim(dt) {
      time += dt;
      moveCtrl(dt);
      // name timeline: flow -> fold in -> hold -> release
      var target = 0;
      if (cfg.nameMode === 'always') target = 1;
      else if (cfg.nameMode === 'cycle') {
        phaseT += dt;
        var dur = [9, 2.2, 4.5, 2.2][phase];
        if (phaseT > dur) { phaseT = 0; phase = (phase + 1) % 4; }
        target = phase === 0 ? 0 : phase === 1 ? phaseT / 2.2 : phase === 2 ? 1 : 1 - phaseT / 2.2;
      }
      if (cfg.nameMode !== 'cycle') morph += (target - morph) * Math.min(1, dt * 1.5);
      else morph = Math.max(0, Math.min(1, target));
      if (!namePts) morph = 0;
      hist[histHead] = curveNow();
      histHead = (histHead + 1) % HIST;
    }

    function hexToRgb(h) {
      var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || '');
      return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 30, 30];
    }

    function draw() {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      // free tumble; while spelling the name, ease towards a gentle sway that faces the viewer
      var e = morph * morph * (3 - 2 * morph);
      var tumbleY = time * 0.25 * cfg.twist, tumbleX = Math.sin(time * 0.17) * 0.35 * cfg.twist;
      var sway = Math.sin(time * 0.5) * 0.4;
      // shortest angular blend from the tumble angle to the sway angle
      var dy = Math.atan2(Math.sin(sway - tumbleY), Math.cos(sway - tumbleY));
      var rotY = tumbleY + dy * e, rotX = tumbleX * (1 - e);
      var cy = Math.cos(rotY), sy = Math.sin(rotY), cx = Math.cos(rotX), sx = Math.sin(rotX);
      var f = Math.min(W, H * 1.6) * 0.62;
      var c1 = hexToRgb(cfg.color), c2 = hexToRgb(cfg.color2);
      ctx.lineWidth = cfg.lineWidth * dpr * Math.max(0.6, Math.min(1, W / (1280 * dpr)) + 0.2);
      ctx.lineJoin = 'round';
      var lines = Math.max(1, cfg.lines | 0), gap = Math.max(1, cfg.gap | 0);
      for (var l = lines - 1; l >= 0; l--) {
        var curve = hist[(histHead - 1 - l * gap + HIST * 4) % HIST];
        if (!curve) continue;
        var t = lines > 1 ? 1 - l / (lines - 1) : 1; // 1 = newest
        var col;
        if (cfg.colorMode === 'rainbow') col = 'hsl(' + ((time * 40 + t * 140) % 360) + ',100%,55%)';
        else if (cfg.colorMode === 'gradient') col = 'rgb(' + Math.round(c2[0] + (c1[0] - c2[0]) * t) + ',' + Math.round(c2[1] + (c1[1] - c2[1]) * t) + ',' + Math.round(c2[2] + (c1[2] - c2[2]) * t) + ')';
        else col = 'rgb(' + c1 + ')';
        ctx.strokeStyle = col;
        ctx.globalAlpha = cfg.fade ? 0.12 + 0.88 * t : 0.9;
        ctx.beginPath();
        var pen = false;
        for (var n = 0; n < N; n++) {
          var x = curve[n * 4], y = curve[n * 4 + 1], z = curve[n * 4 + 2];
          var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
          var y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
          var depth = 3.2 + z2;
          var px = W / 2 + (x1 / depth) * f * 2.6, py = H / 2 - (y1 / depth) * f * 2.6;
          if (curve[n * 4 + 3] || !pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      H = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
    }

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (paused) { last = now; return; }
      var dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      if (Math.floor(canvas.clientWidth * dpr) !== W || Math.floor(canvas.clientHeight * dpr) !== H) resize();
      acc += dt;
      var STEP = 1 / 60;
      while (acc >= STEP) { stepSim(STEP); acc -= STEP; }
      draw();
    }

    buildName();
    buildCtrl();
    resize();
    for (var w = 0; w < 400; w++) stepSim(1 / 60); // pre-warm so the trail is full immediately
    if (cfg.nameMode === 'cycle') { phase = 0; phaseT = 4; }
    raf = requestAnimationFrame(frame);

    return {
      update: function (next) {
        var nameChanged = next.name !== cfg.name;
        var modeChanged = next.nameMode !== cfg.nameMode;
        cfg = Object.assign({}, next);
        if (nameChanged) buildName();
        if (ctrl.length !== cfg.bends) buildCtrl();
        if ((nameChanged || modeChanged) && cfg.nameMode === 'cycle') { phase = 1; phaseT = 0; }
      },
      setPaused: function (p) { paused = p; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); }
    };
  }
};
