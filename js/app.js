/* Screensaver Studio — builds a live preview + control panel for each screensaver
 * and turns the current settings into a standalone, offline HTML download. */
(function () {
  var ORDER = ['matrix', 'ribbon', 'pipes'];
  var ICONS = {
    circle: '<circle cx="12" cy="12" r="8"/>',
    square: '<rect x="5" y="5" width="14" height="14"/>',
    triangle: '<path d="M12 4 L20.5 19 L3.5 19 Z"/>',
    star: '<path d="M12 3l2.6 5.8 6.3.6-4.8 4.2 1.4 6.2L12 16.6 6.5 19.8l1.4-6.2L3.1 9.4l6.3-.6z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10C19.5 15.4 12 20 12 20z"/>',
    mix: '<circle cx="8" cy="8" r="4"/><rect x="13" y="4" width="7" height="7"/><path d="M8 13l4 7H4z"/><path d="M17 13l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.9 2.8-.3z"/>'
  };

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function fmt(v, f) {
    if (f === 'pct') return Math.round(v * 100) + '%';
    if (f === 'x') return (+v).toFixed(2).replace(/\.?0+$/, '') + '×';
    if (f === 'px') return v + 'px';
    if (f === 's') return (+v).toFixed(1) + 's';
    return String(v);
  }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'screensaver'; }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- standalone download ----------
  function buildStandalone(saver, cfg) {
    var title = (cfg.name ? cfg.name + ' — ' : '') + saver.title;
    var json = JSON.stringify(cfg).replace(/</g, '\\u003c');
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(title) + '</title>\n' +
      '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}' +
      'canvas{display:block;width:100vw;height:100vh}body.idle{cursor:none}' +
      '#hint{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);font:14px/1.4 system-ui,sans-serif;color:#ddd;' +
      'background:rgba(20,20,20,.75);padding:10px 16px;border-radius:999px;transition:opacity .8s;pointer-events:none}' +
      '#hint.gone{opacity:0}</style>\n</head>\n<body>\n<canvas id="screen"></canvas>\n' +
      '<div id="hint">Double-click or press F to go full screen</div>\n<script>\n' +
      '/* ' + saver.title + ' — made with Screensaver Studio. Settings: */\n' +
      'var CONFIG = ' + json + ';\n' +
      'var run = ' + saver.run.toString() + ';\n' +
      'run(document.getElementById("screen"), CONFIG);\n' +
      '(function(){var hint=document.getElementById("hint"),t;' +
      'function fs(){var d=document;if(d.fullscreenElement){d.exitFullscreen();}else if(d.documentElement.requestFullscreen){d.documentElement.requestFullscreen().catch(function(){});}}' +
      'document.addEventListener("dblclick",fs);document.addEventListener("keydown",function(e){if(e.key==="f"||e.key==="F")fs();});' +
      'function wake(){document.body.classList.remove("idle");clearTimeout(t);t=setTimeout(function(){document.body.classList.add("idle");},2000);}' +
      'document.addEventListener("mousemove",wake);wake();setTimeout(function(){hint.classList.add("gone");},4000);})();\n' +
      '</script>\n</body>\n</html>\n';
  }
  // Inside a Claude artifact the page is sandboxed, so saves go through its downloads capability.
  var dlApi = null;
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(function (d) { dlApi = d; }).catch(function () {});
  }
  function download(filename, text) {
    if (dlApi) {
      dlApi.save({ filename: filename, data: text }).catch(function (e) {
        if (e && e.code !== 'declined' && e.code !== 'rate_limited') blobDownload(filename, text);
      });
      return;
    }
    blobDownload(filename, text);
  }
  function blobDownload(filename, text) {
    var blob = new Blob([text], { type: 'text/html' });
    var a = el('a', { href: URL.createObjectURL(blob), download: filename });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- controls ----------
  function control(item, cfg, onChange) {
    var wrap = el('div', { class: 'field field-' + item.type, 'data-key': item.key });
    var id = 'f-' + Math.random().toString(36).slice(2, 8);
    var input;
    if (item.type === 'toggle') {
      wrap.innerHTML = '<label class="toggle" for="' + id + '"><input type="checkbox" id="' + id + '"><span class="switch"></span><span>' + item.label + '</span></label>';
      input = wrap.querySelector('input');
      input.checked = !!cfg[item.key];
      input.addEventListener('change', function () { onChange(item.key, input.checked); });
      return wrap;
    }
    var label = el('label', { for: id }, '<span>' + item.label + '</span>');
    wrap.appendChild(label);
    if (item.type === 'text') {
      input = el('input', { type: 'text', id: id, maxlength: item.max || 24, spellcheck: 'false', autocomplete: 'off' });
      input.value = cfg[item.key];
      input.addEventListener('input', function () { onChange(item.key, input.value); });
    } else if (item.type === 'select') {
      input = el('select', { id: id });
      item.options.forEach(function (o) { var op = el('option', { value: o[0] }, o[1]); input.appendChild(op); });
      input.value = cfg[item.key];
      input.addEventListener('change', function () { onChange(item.key, input.value); });
    } else if (item.type === 'color') {
      input = el('input', { type: 'color', id: id });
      input.value = cfg[item.key];
      input.addEventListener('input', function () { onChange(item.key, input.value); });
    } else if (item.type === 'range') {
      var out = el('output', { for: id }, fmt(cfg[item.key], item.fmt));
      label.appendChild(out);
      input = el('input', { type: 'range', id: id, min: item.min, max: item.max, step: item.step });
      input.value = cfg[item.key];
      input.addEventListener('input', function () { out.textContent = fmt(input.value, item.fmt); onChange(item.key, +input.value); });
    } else if (item.type === 'shapes') {
      input = el('div', { class: 'shape-picker', role: 'radiogroup', 'aria-label': item.label });
      item.options.forEach(function (o) {
        var b = el('button', { type: 'button', role: 'radio', 'data-v': o[0], title: o[1] },
          '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[o[0]] + '</svg><span>' + o[1] + '</span>');
        b.setAttribute('aria-checked', String(cfg[item.key] === o[0]));
        b.addEventListener('click', function () {
          input.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-checked', 'false'); });
          b.setAttribute('aria-checked', 'true');
          onChange(item.key, o[0]);
        });
        input.appendChild(b);
      });
    }
    wrap.appendChild(input);
    return wrap;
  }

  // ---------- one section per screensaver ----------
  var instances = [];
  function mount(saver, host) {
    var cfg = Object.assign({}, saver.defaults);
    var stage = host.querySelector('.stage');
    var canvas = stage.querySelector('canvas');
    var form = host.querySelector('.controls');
    var fields = {};

    var inst = saver.run(canvas, cfg);
    instances.push({ inst: inst, stage: stage });

    function refreshVisibility() {
      saver.schema.forEach(function (item) {
        if (item.when) fields[item.key].hidden = !item.when(cfg);
      });
    }
    function buildForm() {
      form.innerHTML = '';
      saver.schema.forEach(function (item) {
        var f = control(item, cfg, function (k, v) {
          cfg[k] = v;
          inst.update(cfg);
          refreshVisibility();
        });
        fields[item.key] = f;
        form.appendChild(f);
      });
      refreshVisibility();
    }
    buildForm();

    host.querySelector('[data-act="fullscreen"]').addEventListener('click', function () {
      if (stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
      else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen();
    });
    stage.addEventListener('dblclick', function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
    });
    host.querySelector('[data-act="download"]').addEventListener('click', function () {
      download(slug(saver.title) + '-' + slug(cfg.name || saver.id) + '.html', buildStandalone(saver, cfg));
    });
    host.querySelector('[data-act="reset"]').addEventListener('click', function () {
      cfg = Object.assign({}, saver.defaults);
      buildForm();
      inst.update(cfg);
    });
  }

  function sectionHtml(saver, n) {
    return '<div class="saver-head"><span class="num">0' + n + '</span><div><h2>' + saver.title + '</h2><p>' + saver.tagline + '</p></div></div>' +
      '<div class="saver-body">' +
      '<div class="stage-col"><div class="stage"><canvas aria-label="' + saver.title + ' live preview"></canvas>' +
      '<span class="live">Live preview · double-click for full screen</span></div>' +
      '<div class="actions">' +
      '<button class="btn primary" data-act="download" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16"/></svg>Download my screensaver</button>' +
      '<button class="btn" data-act="fullscreen" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Full screen</button>' +
      '<button class="btn ghost" data-act="reset" type="button">Reset</button>' +
      '</div></div>' +
      '<form class="controls" onsubmit="return false"></form></div>';
  }

  function init() {
    ORDER.forEach(function (id, i) {
      var saver = window.Savers[id];
      var host = document.getElementById(id);
      host.innerHTML = sectionHtml(saver, i + 1);
      mount(saver, host);
    });
    // only animate previews that are on screen (or full screen)
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          instances.forEach(function (x) { if (x.stage === e.target) x.inst.setPaused(!e.isIntersecting); });
        });
      }, { threshold: 0.01 });
      instances.forEach(function (x) { io.observe(x.stage); });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
