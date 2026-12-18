/* Screensaver Studio — builds a retro "Properties" window for each screensaver:
 * a live preview inside a monitor, grouped settings, and download buttons. */
(function () {
  var ORDER = ['matrix', 'ribbon', 'pipes'];
  var SHAPE_ICONS = {
    circle: '<circle cx="12" cy="12" r="8"/>',
    square: '<rect x="5" y="5" width="14" height="14"/>',
    triangle: '<path d="M12 4 L20.5 19 L3.5 19 Z"/>',
    star: '<path d="M12 3l2.6 5.8 6.3.6-4.8 4.2 1.4 6.2L12 16.6 6.5 19.8l1.4-6.2L3.1 9.4l6.3-.6z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10C19.5 15.4 12 20 12 20z"/>',
    mix: '<circle cx="8" cy="8" r="4"/><rect x="13" y="4" width="7" height="7"/><path d="M8 13l4 7H4z"/><path d="M17 13l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.9 2.8-.3z"/>'
  };
  // which group box each kind of control goes in
  var GROUPS = [
    ['Style', ['text', 'select', 'shapes']],
    ['Colours', ['color']],
    ['Adjust', ['range', 'toggle']]
  ];

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function fmt(v, f) {
    if (f === 'pct') return Math.round(v * 100) + '%';
    if (f === 'x') return (+v).toFixed(2).replace(/\.?0+$/, '') + 'x';
    if (f === 'px') return v + ' px';
    if (f === 's') return (+v).toFixed(1) + ' s';
    return String(v);
  }

  // ---------- saving files ----------
  // Inside a Claude artifact the page is sandboxed, so saves go through its downloads capability.
  var dlApi = null;
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(function (d) { dlApi = d; }).catch(function () {});
  }
  function save(file, status) {
    status('Saving ' + file.filename + '...');
    if (dlApi) {
      dlApi.save({ filename: file.filename, data: file.data }).then(function () {
        status('Saved ' + file.filename);
      }).catch(function (e) {
        if (e && (e.code === 'declined' || e.code === 'rate_limited')) status('Download cancelled');
        else { blobSave(file); status('Saved ' + file.filename); }
      });
      return;
    }
    blobSave(file);
    status('Saved ' + file.filename);
  }
  function blobSave(file) {
    var type = /\.zip$/.test(file.filename) ? 'application/zip' : 'text/html';
    var a = el('a', { href: URL.createObjectURL(new Blob([file.data], { type: type })), download: file.filename });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  // ---------- controls ----------
  function control(item, cfg, onChange) {
    var wrap = el('div', { class: 'field field-' + item.type, 'data-key': item.key });
    var id = 'f-' + item.key + '-' + Math.random().toString(36).slice(2, 6);
    var input;
    if (item.type === 'toggle') {
      wrap.innerHTML = '<input type="checkbox" id="' + id + '"><label for="' + id + '">' + item.label + '</label>';
      input = wrap.querySelector('input');
      input.checked = !!cfg[item.key];
      input.addEventListener('change', function () { onChange(item.key, input.checked); });
      return wrap;
    }
    var label = el('label', { for: id }, '<span>' + item.label + ':</span>');
    wrap.appendChild(label);
    if (item.type === 'text') {
      input = el('input', { type: 'text', id: id, maxlength: item.max || 24, spellcheck: 'false', autocomplete: 'off' });
      input.value = cfg[item.key];
      input.addEventListener('input', function () { onChange(item.key, input.value); });
    } else if (item.type === 'select') {
      input = el('select', { id: id });
      item.options.forEach(function (o) { input.appendChild(el('option', { value: o[0] }, o[1])); });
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
      label.removeAttribute('for');
      input = el('div', { class: 'shape-picker', role: 'radiogroup', 'aria-label': item.label });
      item.options.forEach(function (o) {
        var b = el('button', { type: 'button', role: 'radio', title: o[1] },
          '<svg viewBox="0 0 24 24" aria-hidden="true">' + SHAPE_ICONS[o[0]] + '</svg><span>' + o[1] + '</span>');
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

  // ---------- one "Properties" window per screensaver ----------
  var instances = [];
  function mount(saver, host) {
    var cfg = Object.assign({}, saver.defaults);
    var stage = host.querySelector('.stage');
    var form = host.querySelector('.controls');
    var statusEl = host.querySelector('.status-text');
    var fields = {};
    var inst = saver.run(stage.querySelector('canvas'), cfg);
    instances.push({ inst: inst, stage: stage });

    function status(t) { statusEl.textContent = t; }
    function refreshVisibility() {
      saver.schema.forEach(function (item) { if (item.when) fields[item.key].hidden = !item.when(cfg); });
      form.querySelectorAll('fieldset').forEach(function (fs) { fs.hidden = !fs.querySelector('.field:not([hidden])'); });
    }
    function changed(k, v) { cfg[k] = v; inst.update(cfg); refreshVisibility(); status('Ready'); }
    function buildForm() {
      form.innerHTML = '';
      GROUPS.forEach(function (g) {
        var items = saver.schema.filter(function (it) { return g[1].indexOf(it.type) >= 0; });
        if (!items.length) return;
        var fs = el('fieldset', null, '<legend>' + g[0] + '</legend>');
        items.forEach(function (item) { var f = control(item, cfg, changed); fields[item.key] = f; fs.appendChild(f); });
        form.appendChild(fs);
      });
      refreshVisibility();
    }
    buildForm();

    function fullscreen() {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
      if (req) { var p = req.call(stage); if (p && p.catch) p.catch(function () {}); }
    }
    stage.addEventListener('dblclick', fullscreen);
    window.StudioPreview = window.StudioPreview || {};
    window.StudioPreview[saver.id] = fullscreen;
    host.querySelector('[data-act="preview"]').addEventListener('click', fullscreen);
    host.querySelector('[data-act="scr"]').addEventListener('click', function () {
      try { save(window.Packager.windowsZip(saver, cfg), status); }
      catch (e) { status('Could not build the Windows screensaver: ' + e.message); }
    });
    host.querySelector('[data-act="mac"]').addEventListener('click', function () {
      try { save(window.Packager.macZip(saver, cfg), status); }
      catch (e) { status('Could not build the Mac screensaver: ' + e.message); }
    });
    host.querySelector('[data-act="html"]').addEventListener('click', function () { save(window.Packager.htmlFile(saver, cfg), status); });
    host.querySelector('[data-act="reset"]').addEventListener('click', function () {
      cfg = Object.assign({}, saver.defaults);
      buildForm();
      inst.update(cfg);
      status('Settings reset');
    });
  }

  // the shared title bar markup (Desktop wires up the buttons)
  function titleBar(title, iconId) {
    return '<div class="title-bar"><span class="title-text"><img data-icon="' + iconId + '" alt="" width="16" height="16"><span></span></span>' +
      '<span class="title-buttons">' +
      '<button type="button" data-win="min" aria-label="Minimize"><span class="g-min"></span></button>' +
      '<button type="button" data-win="max" aria-label="Maximize"><span class="g-max"></span></button>' +
      '<button type="button" data-win="close" aria-label="Close"><span class="g-close"></span></button></span></div>';
  }
  window.StudioTitleBar = titleBar;

  function windowHtml(saver) {
    return titleBar(saver.title + ' Properties', saver.id) +
      '<div class="window-body">' +
      '<p class="intro">' + saver.tagline + '</p>' +
      '<div class="props">' +
      '<div class="monitor-col"><div class="monitor"><div class="stage"><canvas aria-label="' + saver.title + ' live preview"></canvas></div>' +
      '<span class="led"></span></div><div class="monitor-stand"></div><div class="monitor-base"></div>' +
      '<p class="tip">Double-click the screen for full screen.</p></div>' +
      '<form class="controls" onsubmit="return false"></form>' +
      '</div>' +
      '<div class="dialog-buttons">' +
      '<button class="btn default" data-act="scr" type="button">Download for Windows (.scr)</button>' +
      '<button class="btn" data-act="mac" type="button">Download for Mac (.saver)</button>' +
      '<button class="btn" data-act="html" type="button">Download .html</button>' +
      '<button class="btn" data-act="preview" type="button">Preview</button>' +
      '<button class="btn" data-act="reset" type="button">Reset</button>' +
      '</div></div>' +
      '<div class="status-bar"><span class="status-text">Ready</span><span>Live preview</span></div>';
  }

  function init() {
    ORDER.forEach(function (id) {
      var saver = window.Savers[id];
      var host = document.getElementById(id);
      host.dataset.title = saver.title + ' Properties';
      host.dataset.icon = saver.id;
      host.innerHTML = windowHtml(saver);
      host.querySelector('.title-text > span').textContent = host.dataset.title;
      mount(saver, host);
    });
    // the static windows in index.html get the same title bar
    document.querySelectorAll('.window[data-chrome]').forEach(function (w) {
      w.insertAdjacentHTML('afterbegin', titleBar(w.dataset.title, w.dataset.icon));
      w.querySelector('.title-text > span').textContent = w.dataset.title;
    });
    // pause previews that aren't visible (closed, minimised or scrolled away)
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          instances.forEach(function (x) { if (x.stage === e.target) x.inst.setPaused(!e.isIntersecting); });
        });
      }, { threshold: 0.01 });
      instances.forEach(function (x) { io.observe(x.stage); });
    }
    window.Desktop.init();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
