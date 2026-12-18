/* Shape Pipes — 3D pipes that snake through a grid, built from a cross-section shape
 * of your choice (circle, square, triangle, star or heart), either as one continuous
 * extruded tube or as a twisting chain of 3D shapes strung along the path.
 * Uses a tiny self-contained WebGL2 renderer (no libraries) so `run` can be serialised. */
window.Savers = window.Savers || {};
window.Savers.pipes = {
  id: 'pipes',
  title: 'Shape Pipes',
  tagline: 'Classic 3D pipes, rebuilt from the shape you pick.',
  defaults: {
    shape: 'star',
    style: 'tube',
    joints: 'match',
    pipes: 4,
    speed: 10,
    thickness: 0.3,
    straightness: 0.65,
    colorMode: 'random',
    color: '#c8c8c8',
    fill: 900,
    orbit: 0.15
  },
  schema: [
    { key: 'shape', label: 'Shape', type: 'shapes', options: [
      ['circle', 'Circle'], ['square', 'Square'], ['triangle', 'Triangle'], ['star', 'Star'], ['heart', 'Heart'], ['mix', 'Mix']
    ] },
    { key: 'style', label: 'Build pipes as', type: 'select', options: [
      ['tube', 'One continuous shape (extruded tube)'],
      ['beads', 'Shapes in a line (twisting chain)']
    ] },
    { key: 'joints', label: 'Elbows', type: 'select', options: [
      ['match', 'Match the shape'], ['ball', 'Classic ball joints']
    ], when: c => c.style === 'tube' },
    { key: 'colorMode', label: 'Colours', type: 'select', options: [
      ['random', 'Random per pipe'], ['rainbow', 'Rainbow along each pipe'], ['single', 'One colour']
    ] },
    { key: 'color', label: 'Pipe colour', type: 'color', when: c => c.colorMode === 'single' },
    { key: 'pipes', label: 'Pipes at once', type: 'range', min: 1, max: 10, step: 1 },
    { key: 'speed', label: 'Growth speed', type: 'range', min: 2, max: 40, step: 1 },
    { key: 'thickness', label: 'Thickness', type: 'range', min: 0.12, max: 0.45, step: 0.01 },
    { key: 'straightness', label: 'Straightness', type: 'range', min: 0, max: 0.95, step: 0.05, fmt: 'pct' },
    { key: 'fill', label: 'Pieces before reset', type: 'range', min: 200, max: 2500, step: 50 },
    { key: 'orbit', label: 'Camera orbit', type: 'range', min: 0, max: 1, step: 0.05, fmt: 'x' }
  ],
  run: function runPipes(canvas, initialCfg) {
    var cfg = Object.assign({}, initialCfg);
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) {
      var c2 = canvas.getContext('2d');
      canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight;
      c2.fillStyle = '#000'; c2.fillRect(0, 0, canvas.width, canvas.height);
      c2.fillStyle = '#aaa'; c2.font = '16px sans-serif'; c2.textAlign = 'center';
      c2.fillText('This screensaver needs WebGL2, which this browser does not support.', canvas.width / 2, canvas.height / 2);
      return { update: function () {}, setPaused: function () {}, destroy: function () {} };
    }

    // ---------- shaders ----------
    var VS = '#version 300 es\n' +
      'layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;\n' +
      'layout(location=2) in vec4 m0; layout(location=3) in vec4 m1; layout(location=4) in vec4 m2; layout(location=5) in vec4 m3;\n' +
      'layout(location=6) in vec4 aCol;\n' +
      'uniform mat4 uVP; out vec3 vN; out vec3 vW; out vec3 vC;\n' +
      'void main(){ mat4 m = mat4(m0,m1,m2,m3); vec4 w = m*vec4(aPos,1.0); vW = w.xyz; vN = mat3(m)*aNor; vC = aCol.rgb; gl_Position = uVP*w; }';
    var FS = '#version 300 es\nprecision highp float;\n' +
      'in vec3 vN; in vec3 vW; in vec3 vC; uniform vec3 uEye; uniform float uFade; out vec4 o;\n' +
      'void main(){ vec3 N = normalize(vN); vec3 V = normalize(uEye - vW);\n' +
      ' if (dot(N, V) < 0.0) N = -N;\n' +
      ' vec3 L1 = normalize(vec3(0.45, 0.8, 0.55)); vec3 L2 = normalize(vec3(-0.6, -0.2, 0.4));\n' +
      ' float d = max(dot(N, L1), 0.0) * 0.75 + max(dot(N, L2), 0.0) * 0.25;\n' +
      ' float s = pow(max(dot(N, normalize(L1 + V)), 0.0), 40.0);\n' +
      ' vec3 c = vC * (0.16 + 0.84 * d) + vec3(0.55) * s;\n' +
      ' o = vec4(c * uFade, 1.0); }';
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    var uVP = gl.getUniformLocation(prog, 'uVP'), uEye = gl.getUniformLocation(prog, 'uEye'), uFade = gl.getUniformLocation(prog, 'uFade');

    // ---------- geometry ----------
    function profile(name) {
      var pts = [], smooth = false, i, a, n;
      if (name === 'circle') { smooth = true; for (i = 0; i < 28; i++) { a = i / 28 * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); } }
      else if (name === 'square') pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      else if (name === 'triangle') { for (i = 0; i < 3; i++) { a = Math.PI / 2 + i * Math.PI * 2 / 3; pts.push([Math.cos(a), Math.sin(a)]); } }
      else if (name === 'star') { for (i = 0; i < 10; i++) { a = Math.PI / 2 + i * Math.PI / 5; var r = i % 2 ? 0.45 : 1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } }
      else { // heart
        smooth = true;
        for (i = 0; i < 48; i++) {
          var t = i / 48 * Math.PI * 2, s = Math.sin(t);
          pts.push([16 * s * s * s, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
        }
      }
      // centre on bounding box, scale to fit [-1,1]; squares are shrunk a little so they read the same size
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      pts.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
      var cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, k = 2 / Math.max(maxx - minx, maxy - miny);
      if (name === 'square') k *= 0.85;
      if (name === 'triangle') k *= 1.1;
      pts = pts.map(function (p) { return [(p[0] - cx) * k, (p[1] - cy) * k]; });
      var area = 0; n = pts.length;
      for (i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
      if (area < 0) pts.reverse();
      return { pts: pts, smooth: smooth };
    }
    function prism(pr, z0, z1) {
      var out = [], pts = pr.pts, n = pts.length, en = [], vn = [], i;
      function v(x, y, z, nx, ny, nz) { out.push(x, y, z, nx, ny, nz); }
      for (i = 0; i < n; i++) {
        var p = pts[i], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
        en.push([dy / l, -dx / l]);
      }
      for (i = 0; i < n; i++) {
        var e0 = en[(i - 1 + n) % n], e1 = en[i], ax = e0[0] + e1[0], ay = e0[1] + e1[1], al = Math.hypot(ax, ay) || 1;
        vn.push([ax / al, ay / al]);
      }
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n, a = pts[i], b = pts[j];
        var na = pr.smooth ? vn[i] : en[i], nb = pr.smooth ? vn[j] : en[i];
        v(a[0], a[1], z0, na[0], na[1], 0); v(b[0], b[1], z0, nb[0], nb[1], 0); v(b[0], b[1], z1, nb[0], nb[1], 0);
        v(a[0], a[1], z0, na[0], na[1], 0); v(b[0], b[1], z1, nb[0], nb[1], 0); v(a[0], a[1], z1, na[0], na[1], 0);
        // caps (fan from centre)
        v(0, 0, z1, 0, 0, 1); v(a[0], a[1], z1, 0, 0, 1); v(b[0], b[1], z1, 0, 0, 1);
        v(0, 0, z0, 0, 0, -1); v(b[0], b[1], z0, 0, 0, -1); v(a[0], a[1], z0, 0, 0, -1);
      }
      return new Float32Array(out);
    }
    function sphere() {
      var out = [], LAT = 14, LON = 22;
      function pt(i, j) { var th = i / LAT * Math.PI, ph = j / LON * Math.PI * 2; return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; }
      function v(p) { out.push(p[0], p[1], p[2], p[0], p[1], p[2]); }
      for (var i = 0; i < LAT; i++) for (var j = 0; j < LON; j++) {
        var a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
        v(a); v(b); v(c); v(a); v(c); v(d);
      }
      return new Float32Array(out);
    }

    var geos = {}; // key -> {vao, count, inst, cap, data, n}
    function geo(key) {
      if (geos[key]) return geos[key];
      var parts = key.split(':'), data;
      if (parts[0] === 'ball') data = sphere();
      else data = prism(profile(parts[1]), parts[0] === 'p' ? 0 : -0.5, parts[0] === 'p' ? 1 : 0.5);
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      var ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      for (var k = 0; k < 5; k++) {
        gl.enableVertexAttribArray(2 + k);
        gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, 80, k * 16);
        gl.vertexAttribDivisor(2 + k, 1);
      }
      gl.bindVertexArray(null);
      geos[key] = { vao: vao, count: data.length / 6, ib: ib, cap: 0, data: new Float32Array(20 * 64), n: 0 };
      return geos[key];
    }

    // ---------- scene ----------
    var GX = 14, GY = 10, GZ = 14;
    var DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart'];
    var PALETTE = [[0.86, 0.18, 0.18], [0.2, 0.68, 0.3], [0.15, 0.42, 0.85], [0.95, 0.76, 0.1], [0.05, 0.66, 0.6], [0.8, 0.2, 0.5], [0.85, 0.85, 0.85], [0.97, 0.45, 0.1], [0.5, 0.32, 0.92]];
    var occ, pipes, pieces, pieceCount, fading, fade, cam;

    function hexToRgb(h) {
      var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || '');
      return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0.8, 0.8, 0.8];
    }
    function hsl(h, s, l) {
      h = ((h % 360) + 360) % 360 / 360;
      function f(n) { var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
      return [f(0), f(8), f(4)];
    }
    function idx(x, y, z) { return x + GX * (y + GY * z); }
    function free(p) { return p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < GX && p[1] < GY && p[2] < GZ && !occ[idx(p[0], p[1], p[2])]; }
    function add(a, d) { return [a[0] + d[0], a[1] + d[1], a[2] + d[2]]; }
    function world(p) { return [p[0] - (GX - 1) / 2, p[1] - (GY - 1) / 2, p[2] - (GZ - 1) / 2]; }

    // instance matrix: local z along d, xy scaled by sx, z by sz, with a roll around d
    function mat(o, d, roll, sx, sz) {
      var u = Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
      var x = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]];
      var xl = Math.hypot(x[0], x[1], x[2]); x = [x[0] / xl, x[1] / xl, x[2] / xl];
      var y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
      var c = Math.cos(roll), s = Math.sin(roll);
      var X = [x[0] * c + y[0] * s, x[1] * c + y[1] * s, x[2] * c + y[2] * s];
      var Y = [y[0] * c - x[0] * s, y[1] * c - x[1] * s, y[2] * c - x[2] * s];
      return [X[0] * sx, X[1] * sx, X[2] * sx, 0, Y[0] * sx, Y[1] * sx, Y[2] * sx, 0, d[0] * sz, d[1] * sz, d[2] * sz, 0, o[0], o[1], o[2], 1];
    }
    function piece(list, key, m, col) { list.push({ key: key, m: m, c: col }); }

    function pipeColor(p) {
      if (cfg.colorMode === 'single') return hexToRgb(cfg.color);
      if (cfg.colorMode === 'rainbow') return hsl(p.hue, 0.85, 0.55);
      return p.color;
    }
    function addJoint(list, p, at, d) {
      var r = cfg.thickness, w = world(at), col = pipeColor(p);
      if (cfg.style === 'beads') { piece(list, 'ball', mat(w, d, 0, r * 0.55, r * 0.55), col); return; }
      if (cfg.joints === 'ball' || p.shape === 'circle') piece(list, 'ball', mat(w, d, 0, r * 1.15, r * 1.15), col);
      else piece(list, 'c:' + p.shape, mat(w, d, 0, r * 1.3, r * 2.6), col);
    }
    // pieces for one move from cell a along dir d, progress t (0..1)
    function movePieces(list, p, a, d, t) {
      var r = cfg.thickness, w = world(a), col = pipeColor(p);
      if (cfg.style === 'tube') {
        if (t > 0) piece(list, 'p:' + p.shape, mat(w, d, 0, r, t), col);
        return;
      }
      // beads: a thin string plus shapes spaced along it, each one twisted a bit more
      if (t > 0) piece(list, 'p:circle', mat(w, d, 0, r * 0.16, t), [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55]);
      var per = Math.max(1, Math.round(1 / (r * 2.3)));
      for (var j = 0; j < per; j++) {
        var off = (j + 0.5) / per;
        if (off > t) break;
        var o = [w[0] + d[0] * off, w[1] + d[1] * off, w[2] + d[2] * off];
        piece(list, 'c:' + p.shape, mat(o, d, p.roll + j * 0.45, r * 1.05, r * 0.75), col);
      }
    }

    function spawn() {
      for (var tries = 0; tries < 40; tries++) {
        var a = [(Math.random() * GX) | 0, (Math.random() * GY) | 0, (Math.random() * GZ) | 0];
        if (!free(a)) continue;
        occ[idx(a[0], a[1], a[2])] = 1;
        var p = {
          pos: a, dir: -1, t: 0,
          shape: cfg.shape === 'mix' ? SHAPES[(Math.random() * SHAPES.length) | 0] : cfg.shape,
          color: PALETTE[(Math.random() * PALETTE.length) | 0],
          hue: Math.random() * 360, roll: 0, alive: true
        };
        if (!nextDir(p)) { p.alive = false; return p; }
        addJoint(pieces, p, a, DIRS[p.dir]);
        return p;
      }
      return null;
    }
    function nextDir(p) {
      var opts = [];
      for (var i = 0; i < 6; i++) if (free(add(p.pos, DIRS[i])) && !(p.dir >= 0 && (i ^ 1) === p.dir)) opts.push(i);
      if (!opts.length) return false;
      var keep = p.dir >= 0 && opts.indexOf(p.dir) >= 0 && Math.random() < cfg.straightness;
      var nd = keep ? p.dir : opts[(Math.random() * opts.length) | 0];
      var turned = p.dir >= 0 && nd !== p.dir;
      p.dir = nd;
      var to = add(p.pos, DIRS[nd]);
      occ[idx(to[0], to[1], to[2])] = 1;
      if (turned) addJoint(pieces, p, p.pos, DIRS[nd]);
      return true;
    }

    function reset() {
      occ = new Uint8Array(GX * GY * GZ);
      pipes = []; pieces = []; pieceCount = 0; fading = false; fade = 1;
      cam = { yaw: (Math.random() - 0.5) * 1.6, pitch: 0.12 + Math.random() * 0.35, dist: 15.5 + Math.random() * 2.5 };
    }

    function step(dt) {
      if (fading) {
        fade -= dt * 1.4;
        if (fade <= 0) reset();
        return;
      }
      fill();
      if (!pipes.length) return;
      for (var i = 0; i < pipes.length; i++) {
        var p = pipes[i];
        if (!p.alive) continue;
        p.t += dt * cfg.speed;
        while (p.t >= 1 && p.alive) {
          p.t -= 1;
          var d = DIRS[p.dir];
          movePieces(pieces, p, p.pos, d, 1);
          pieceCount++;
          p.roll += Math.max(1, Math.round(1 / (cfg.thickness * 2.3))) * 0.45;
          p.hue += 7;
          p.pos = add(p.pos, d);
          if (!nextDir(p)) { addJoint(pieces, p, p.pos, d); p.alive = false; }
        }
      }
      // replace finished pipes
      pipes = pipes.filter(function (p) { return p.alive; });
      if (pieceCount >= cfg.fill) fading = true;
      else fill();
    }
    function fill() {
      for (var tries = 0; pipes.length < cfg.pipes && tries < 12; tries++) {
        var s = spawn();
        if (!s) break;
        if (s.alive) pipes.push(s);
      }
      if (!pipes.length) fading = true;
    }

    // ---------- matrices ----------
    function perspective(fov, asp, n, f) {
      var t = 1 / Math.tan(fov / 2);
      return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0];
    }
    function lookAt(e, c, u) {
      var z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], zl = Math.hypot(z[0], z[1], z[2]); z = [z[0] / zl, z[1] / zl, z[2] / zl];
      var x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]], xl = Math.hypot(x[0], x[1], x[2]); x = [x[0] / xl, x[1] / xl, x[2] / xl];
      var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
        -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
    }
    function mul(a, b) {
      var o = new Array(16);
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return o;
    }

    // ---------- render ----------
    var W = 0, H = 0, dpr = 1, raf = 0, last = 0, paused = false, dead = false;
    function draw() {
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(prog);
      var cp = Math.cos(cam.pitch);
      var eye = [Math.sin(cam.yaw) * cp * cam.dist, Math.sin(cam.pitch) * cam.dist, Math.cos(cam.yaw) * cp * cam.dist];
      var asp = W / H;
      var vp = mul(perspective(asp < 1 ? 1.1 : 0.8, asp, 0.5, 200), lookAt(eye, [0, 0, 0], [0, 1, 0]));
      gl.uniformMatrix4fv(uVP, false, new Float32Array(vp));
      gl.uniform3fv(uEye, eye);
      gl.uniform1f(uFade, Math.max(0, fade));

      // gather finished + growing pieces by geometry
      var live = [];
      pipes.forEach(function (p) { if (p.alive && p.dir >= 0) movePieces(live, p, p.pos, DIRS[p.dir], Math.min(1, p.t)); });
      Object.keys(geos).forEach(function (k) { geos[k].n = 0; });
      function put(pc) {
        var g = geo(pc.key);
        if ((g.n + 1) * 20 > g.data.length) { var nd = new Float32Array(g.data.length * 2); nd.set(g.data); g.data = nd; }
        g.data.set(pc.m, g.n * 20);
        g.data[g.n * 20 + 16] = pc.c[0]; g.data[g.n * 20 + 17] = pc.c[1]; g.data[g.n * 20 + 18] = pc.c[2]; g.data[g.n * 20 + 19] = 1;
        g.n++;
      }
      pieces.forEach(put); live.forEach(put);
      Object.keys(geos).forEach(function (k) {
        var g = geos[k];
        if (!g.n) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, g.ib);
        if (g.cap < g.data.length) { gl.bufferData(gl.ARRAY_BUFFER, g.data.byteLength, gl.DYNAMIC_DRAW); g.cap = g.data.length; }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.data, 0, g.n * 20);
        gl.bindVertexArray(g.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, g.count, g.n);
      });
      gl.bindVertexArray(null);
    }

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (paused) { last = now; return; }
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.floor(canvas.clientWidth * dpr)), h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; }
      cam.yaw += dt * cfg.orbit * 0.25;
      step(dt);
      draw();
    }

    reset();
    raf = requestAnimationFrame(frame);

    return {
      update: function (next) {
        var structural = ['shape', 'style', 'joints', 'thickness'].some(function (k) { return next[k] !== cfg[k]; });
        cfg = Object.assign({}, next);
        if (structural) reset();
      },
      setPaused: function (p) { paused = p; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); }
    };
  }
};
