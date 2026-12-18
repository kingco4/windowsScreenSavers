/* Name Rain — a Matrix-style digital rain where the falling streams spell your name.
 * `run` is fully self-contained (no outside references) so it can be serialised
 * into a standalone download with Function.prototype.toString(). */
window.Savers = window.Savers || {};
window.Savers.matrix = {
  id: 'matrix',
  title: 'Name Rain',
  tagline: 'Digital rain, but every stream spells your name.',
  defaults: {
    name: 'YOUR NAME',
    charset: 'name+katakana',
    color: '#22ff55',
    nameColor: '#eafff0',
    fontSize: 18,
    speed: 1,
    density: 0.85,
    trail: 1.4,
    nameStreams: 0.35,
    reveal: true,
    glow: true
  },
  schema: [
    { key: 'name', label: 'Your name', type: 'text', max: 24 },
    { key: 'charset', label: 'Characters', type: 'select', options: [
      ['name', 'Name letters only'],
      ['name+katakana', 'Name + katakana glyphs'],
      ['name+binary', 'Name + binary 0/1'],
      ['name+latin', 'Name + letters & digits']
    ] },
    { key: 'nameStreams', label: 'Streams spelling your name', type: 'range', min: 0.05, max: 1, step: 0.05, fmt: 'pct', when: c => c.charset !== 'name' },
    { key: 'reveal', label: 'Rain reveals your name in the middle', type: 'toggle' },
    { key: 'color', label: 'Rain colour', type: 'color' },
    { key: 'nameColor', label: 'Name highlight colour', type: 'color' },
    { key: 'fontSize', label: 'Character size', type: 'range', min: 10, max: 40, step: 1, fmt: 'px' },
    { key: 'speed', label: 'Fall speed', type: 'range', min: 0.2, max: 3, step: 0.05, fmt: 'x' },
    { key: 'density', label: 'Density', type: 'range', min: 0.15, max: 1, step: 0.05, fmt: 'pct' },
    { key: 'trail', label: 'Trail length', type: 'range', min: 0.3, max: 4, step: 0.1, fmt: 's' },
    { key: 'glow', label: 'Glowing heads', type: 'toggle' }
  ],
  run: function runMatrix(canvas, initialCfg) {
    var cfg = Object.assign({}, initialCfg);
    var ctx = canvas.getContext('2d');
    var KATAKANA = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ012345789Z:.=*+-<>¦';
    var LATIN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var W = 0, H = 0, dpr = 1, cell = 16, cols = 0, rows = 0;
    var chars = [], bright, kind, touched, mask, drops = [];
    var box = null; // bounding box of the revealed name (with a margin)
    var cycleT = 0, raf = 0, last = 0, paused = false, dead = false;

    function nameStr() {
      var n = String(cfg.name || '').toUpperCase().replace(/\s+/g, ' ').trim();
      return n.length ? n : 'MATRIX';
    }
    function randomGlyph() {
      var set = cfg.charset === 'name+binary' ? '01' : cfg.charset === 'name+latin' ? LATIN : KATAKANA;
      return set.charAt((Math.random() * set.length) | 0);
    }
    function newDrop(d, initial) {
      d.y = initial ? -Math.random() * rows * 1.2 : -Math.random() * rows * 0.6 - 1;
      d.row = Math.floor(d.y);
      d.speed = 0.55 + Math.random() * 0.9;
      d.idx = 0;
      d.active = Math.random() < cfg.density;
      d.wait = d.active ? 0 : Math.random() * 3;
      d.isName = cfg.charset === 'name' || Math.random() < cfg.nameStreams;
    }
    function computeMask() {
      mask = new Uint8Array(cols * rows);
      touched = new Uint8Array(cols * rows);
      box = null;
      if (!cfg.reveal || cols < 8 || rows < 6) return;
      var off = document.createElement('canvas');
      off.width = cols; off.height = rows;
      var o = off.getContext('2d');
      var text = nameStr();
      var size = rows * 0.42;
      o.font = '900 ' + size + 'px Arial, Helvetica, sans-serif';
      var w = o.measureText(text).width;
      if (w > cols * 0.86) { size *= (cols * 0.86) / w; o.font = '900 ' + size + 'px Arial, Helvetica, sans-serif'; }
      o.textAlign = 'center'; o.textBaseline = 'middle';
      o.fillStyle = '#fff';
      o.fillText(text, cols / 2, rows / 2);
      var data = o.getImageData(0, 0, cols, rows).data;
      var c0 = cols, c1 = -1, r0 = rows, r1 = -1;
      for (var i = 0; i < cols * rows; i++) {
        mask[i] = data[i * 4 + 3] > 110 ? 1 : 0;
        if (mask[i]) { var cc = i % cols, rr = (i / cols) | 0; c0 = Math.min(c0, cc); c1 = Math.max(c1, cc); r0 = Math.min(r0, rr); r1 = Math.max(r1, rr); }
      }
      if (c1 >= 0) box = { c0: c0 - 2, c1: c1 + 2, r0: r0 - 2, r1: r1 + 2 };
    }
    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      H = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
      // keep the character size relative to a 1080p screen so previews look like the real thing
      var scale = Math.min(1, canvas.clientWidth / 1280) || 1;
      cell = Math.max(6, Math.round(cfg.fontSize * dpr * Math.max(scale, 0.45)));
      cols = Math.ceil(W / cell);
      rows = Math.ceil(H / cell) + 1;
      chars = new Array(cols * rows).fill('');
      bright = new Float32Array(cols * rows);
      kind = new Uint8Array(cols * rows);
      drops = [];
      for (var c = 0; c < cols; c++) { var d = {}; newDrop(d, true); drops.push(d); }
      cycleT = 0;
      computeMask();
      for (var w = 0; w < 150; w++) step(1 / 60); // pre-warm so the screen is already raining
    }

    function step(dt) {
      var name = nameStr();
      var rate = 16 * cfg.speed;
      var decay = dt / Math.max(0.1, cfg.trail);
      for (var i = 0; i < bright.length; i++) if (bright[i] > 0) bright[i] -= decay;

      // occasional glyph flicker on lit cells, like the original
      var flicks = Math.ceil(cols * rows * 0.002);
      for (var f = 0; f < flicks; f++) {
        var k = (Math.random() * chars.length) | 0;
        if (bright[k] > 0 && !kind[k] && cfg.charset !== 'name') chars[k] = randomGlyph();
      }

      for (var c = 0; c < cols; c++) {
        var d = drops[c];
        if (!d.active) {
          d.wait -= dt;
          if (d.wait <= 0) newDrop(d, false);
          continue;
        }
        d.y += dt * rate * d.speed;
        var target = Math.floor(d.y);
        while (d.row < target) {
          d.row++;
          if (d.row >= 0 && d.row < rows) {
            var j = d.row * cols + c, ch;
            if (d.isName) {
              ch = name.charAt(d.idx % name.length);
              d.idx++;
            } else ch = randomGlyph();
            chars[j] = ch;
            bright[j] = 1;
            kind[j] = d.isName ? 1 : 0;
            if (mask[j]) touched[j] = 1;
          }
        }
        if (d.row > rows + 2) newDrop(d, false);
      }

      if (cfg.reveal) {
        cycleT += dt;
        if (cycleT > 18) {
          for (var t = 0; t < touched.length; t++) if (touched[t] && Math.random() < dt * 0.9) touched[t] = 0;
        }
        if (cycleT > 22) { touched.fill(0); cycleT = 0; }
      }
    }

    function hexToRgb(h) {
      var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || '');
      return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [34, 255, 85];
    }

    function draw() {
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.font = Math.round(cell * 0.92) + 'px "MS Gothic", "Osaka-Mono", "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var rain = hexToRgb(cfg.color), hl = hexToRgb(cfg.nameColor);
      var rainCss = 'rgb(' + rain + ')', hlCss = 'rgb(' + hl + ')';
      var half = cell / 2;
      var normalFont = ctx.font, boldFont = 'bold ' + normalFont;

      // trails (rain around the revealed name is dimmed so the letters stand out)
      for (var r = 0; r < rows; r++) {
        var inRows = box && r >= box.r0 && r <= box.r1;
        for (var c = 0; c < cols; c++) {
          var i = r * cols + c;
          var b = bright[i];
          if (b <= 0.02 || !chars[i] || touched[i]) continue;
          if (inRows && c >= box.c0 && c <= box.c1) b *= 0.3;
          ctx.globalAlpha = Math.min(1, b);
          ctx.fillStyle = kind[i] && cfg.charset !== 'name' ? hlCss : rainCss;
          ctx.fillText(chars[i], c * cell + half, r * cell + half);
        }
      }
      // revealed name cells, bright and bold
      if (box) {
        ctx.font = boldFont;
        ctx.fillStyle = hlCss;
        for (var rr = Math.max(0, box.r0); rr <= Math.min(rows - 1, box.r1); rr++) {
          for (var cc = Math.max(0, box.c0); cc <= Math.min(cols - 1, box.c1); cc++) {
            var k2 = rr * cols + cc;
            if (!touched[k2] || !chars[k2]) continue;
            ctx.globalAlpha = Math.min(1, 0.8 + bright[k2] * 0.2);
            ctx.fillText(chars[k2], cc * cell + half, rr * cell + half);
          }
        }
        ctx.font = normalFont;
      }
      // bright heads
      ctx.globalAlpha = 1;
      if (cfg.glow) { ctx.shadowColor = rainCss; ctx.shadowBlur = cell * 0.8; }
      ctx.fillStyle = '#f2fff4';
      for (var k = 0; k < cols; k++) {
        var d = drops[k];
        if (!d.active || d.row < 0 || d.row >= rows) continue;
        var j = d.row * cols + k;
        if (chars[j]) ctx.fillText(chars[j], k * cell + half, d.row * cell + half);
      }
      ctx.shadowBlur = 0;
    }

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (paused) { last = now; return; }
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (Math.floor(canvas.clientWidth * dpr) !== W || Math.floor(canvas.clientHeight * dpr) !== H) build();
      step(dt);
      draw();
    }

    build();
    raf = requestAnimationFrame(frame);

    return {
      update: function (next) {
        var rebuild = next.fontSize !== cfg.fontSize || next.charset !== cfg.charset;
        var remask = next.name !== cfg.name || next.reveal !== cfg.reveal;
        var restream = next.nameStreams !== cfg.nameStreams || next.density !== cfg.density;
        cfg = Object.assign({}, next);
        if (rebuild) build();
        else {
          if (remask) { computeMask(); cycleT = 0; }
          if (restream || remask) drops.forEach(function (d) { d.isName = cfg.charset === 'name' || Math.random() < cfg.nameStreams; d.idx = 0; });
        }
      },
      setPaused: function (p) { paused = p; },
      destroy: function () { dead = true; cancelAnimationFrame(raf); }
    };
  }
};
