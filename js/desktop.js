/* Screensaver Studio: the late-90s desktop.
 * Window manager (open, focus, drag, minimise, maximise/restore, close), taskbar buttons,
 * Start menu, desktop icons and a procedurally painted cloud wallpaper. */
window.Desktop = (function () {
  var desktop, taskList, startBtn, startMenu;
  var z = 10, cascade = 0, active = null;
  var small = window.matchMedia('(max-width: 760px)');

  function icon(id) { return 'data:image/svg+xml,' + encodeURIComponent(window.StudioIcons[id]); }
  function wins() { return Array.prototype.slice.call(document.querySelectorAll('.window')); }
  function byId(id) { var w = document.getElementById(id); return w && w.classList.contains('window') ? w : null; }

  // ---------- window state ----------
  function isOpen(w) { return !w.hidden || w.dataset.state === 'min'; }

  function place(w) {
    if (w.dataset.placed) return;
    w.dataset.placed = '1';
    var dw = desktop.clientWidth, dh = desktop.clientHeight;
    var width = Math.min(w.offsetWidth || 600, dw - 16), height = Math.min(w.offsetHeight || 400, dh - 16);
    var left = w.dataset.center ? (dw - width) / 2 : Math.min(120 + cascade * 26, dw - width - 8);
    var top = w.dataset.center ? Math.max(8, (dh - height) / 3) : Math.min(14 + cascade * 26, dh - height - 8);
    if (!w.dataset.center) cascade = (cascade + 1) % 6;
    w.style.left = Math.max(8, left) + 'px';
    w.style.top = Math.max(8, top) + 'px';
  }

  function open(id) {
    var w = typeof id === 'string' ? byId(id) : id;
    if (!w) return;
    w.hidden = false;
    if (w.dataset.state === 'min') w.dataset.state = w.dataset.wasMax ? 'max' : 'normal';
    if (!w.dataset.state) w.dataset.state = 'normal';
    if (small.matches) w.dataset.state = 'max';
    place(w);
    focus(w);
    closeStart();
    renderTasks();
  }
  function focus(w) {
    if (active && active !== w) active.classList.remove('active');
    active = w;
    w.classList.add('active');
    w.style.zIndex = ++z;
    renderTasks();
  }
  function minimize(w) {
    w.dataset.wasMax = w.dataset.state === 'max' ? '1' : '';
    w.dataset.state = 'min';
    w.hidden = true;
    w.classList.remove('active');
    if (active === w) active = topmost();
    if (active) active.classList.add('active');
    renderTasks();
  }
  function toggleMax(w) {
    if (small.matches) return;
    w.dataset.state = w.dataset.state === 'max' ? 'normal' : 'max';
    focus(w);
    updateMaxButton(w);
  }
  function close(w) {
    w.hidden = true;
    w.dataset.state = '';
    w.classList.remove('active');
    if (active === w) { active = topmost(); if (active) active.classList.add('active'); }
    renderTasks();
  }
  function topmost() {
    var best = null;
    wins().forEach(function (w) { if (!w.hidden && (!best || +w.style.zIndex > +best.style.zIndex)) best = w; });
    return best;
  }
  function updateMaxButton(w) {
    var b = w.querySelector('[data-win="max"]');
    if (!b) return;
    var max = w.dataset.state === 'max';
    b.innerHTML = max ? '<span class="g-restore"></span>' : '<span class="g-max"></span>';
    b.setAttribute('aria-label', max ? 'Restore' : 'Maximize');
  }

  // ---------- dragging ----------
  function drag(w, e) {
    if (w.dataset.state === 'max' || small.matches || e.button !== 0) return;
    var startX = e.clientX, startY = e.clientY, left = w.offsetLeft, top = w.offsetTop;
    var maxL = desktop.clientWidth - 60, maxT = desktop.clientHeight - 24;
    function move(ev) {
      w.style.left = Math.min(maxL, Math.max(-w.offsetWidth + 80, left + ev.clientX - startX)) + 'px';
      w.style.top = Math.min(maxT, Math.max(0, top + ev.clientY - startY)) + 'px';
    }
    function up() { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); }
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.body.classList.add('dragging');
    e.preventDefault();
  }

  // ---------- taskbar ----------
  function renderTasks() {
    if (!taskList) return;
    taskList.innerHTML = '';
    wins().filter(isOpen).forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn task' + (w === active && !w.hidden ? ' pressed' : '');
      b.innerHTML = '<img src="' + icon(w.dataset.icon) + '" alt="" width="16" height="16"><span></span>';
      b.querySelector('span').textContent = w.dataset.title;
      b.title = w.dataset.title;
      b.addEventListener('click', function () {
        if (w.hidden) open(w);
        else if (w === active) minimize(w);
        else focus(w);
      });
      taskList.appendChild(b);
    });
  }

  // ---------- Start menu ----------
  function toggleStart() {
    var show = startMenu.hidden;
    startMenu.hidden = !show;
    startBtn.classList.toggle('pressed', show);
    if (show) { startMenu.style.zIndex = ++z + 1000; var first = startMenu.querySelector('button'); if (first) first.focus(); }
  }
  function closeStart() { if (startMenu && !startMenu.hidden) { startMenu.hidden = true; startBtn.classList.remove('pressed'); } }

  // ---------- wallpaper: sky with soft clouds ----------
  function paintWallpaper() {
    var c = document.createElement('canvas'), W = 1600, H = 1000;
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#3f7fd6'); sky.addColorStop(0.55, '#79aae6'); sky.addColorStop(1, '#b9d4f2');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var k = 0; k < 26; k++) {
      var cx = rnd() * W, cy = rnd() * H * 0.95, spread = 90 + rnd() * 220, puffs = 14 + (rnd() * 20 | 0);
      for (var p = 0; p < puffs; p++) {
        var x = cx + (rnd() - 0.5) * spread * 2, y = cy + (rnd() - 0.5) * spread * 0.55, r = 30 + rnd() * spread * 0.55;
        var grad = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,' + (0.5 + rnd() * 0.35) + ')');
        grad.addColorStop(0.6, 'rgba(244,248,255,0.28)');
        grad.addColorStop(1, 'rgba(230,240,255,0)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    }
    try { desktop.style.backgroundImage = 'url(' + c.toDataURL('image/jpeg', 0.86) + ')'; } catch (e) { /* keep the CSS colour */ }
  }

  function clock() {
    var c = document.getElementById('clock');
    function tick() {
      var d = new Date(), h = d.getHours(), m = d.getMinutes();
      c.textContent = ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'AM' : 'PM');
      c.title = d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }
    tick(); setInterval(tick, 10000);
  }

  // ---------- wiring ----------
  function init() {
    desktop = document.getElementById('desktop');
    taskList = document.getElementById('tasks');
    startBtn = document.getElementById('start');
    startMenu = document.getElementById('start-menu');
    document.querySelectorAll('img[data-icon]').forEach(function (img) { img.src = icon(img.getAttribute('data-icon')); });

    wins().forEach(function (w) {
      var bar = w.querySelector('.title-bar');
      w.addEventListener('pointerdown', function () { if (w !== active) focus(w); });
      bar.addEventListener('pointerdown', function (e) { if (!e.target.closest('button')) drag(w, e); });
      bar.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) toggleMax(w); });
      w.querySelectorAll('[data-win]').forEach(function (b) {
        b.addEventListener('click', function () {
          var act = b.getAttribute('data-win');
          if (act === 'min') minimize(w); else if (act === 'max') toggleMax(w); else close(w);
        });
      });
      updateMaxButton(w);
    });

    // desktop icons: click selects, double-click (or Enter, or a tap on touch screens) opens
    var coarse = window.matchMedia('(pointer: coarse)');
    document.querySelectorAll('.desk-icon').forEach(function (ic) {
      ic.addEventListener('click', function (e) {
        e.preventDefault();
        document.querySelectorAll('.desk-icon.selected').forEach(function (x) { x.classList.remove('selected'); });
        ic.classList.add('selected');
        if (coarse.matches || small.matches) open(ic.dataset.open);
      });
      ic.addEventListener('dblclick', function (e) { e.preventDefault(); open(ic.dataset.open); });
      ic.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); open(ic.dataset.open); } });
    });
    desktop.addEventListener('pointerdown', function (e) {
      if (e.target === desktop || e.target.classList.contains('desk-icons')) {
        document.querySelectorAll('.desk-icon.selected').forEach(function (x) { x.classList.remove('selected'); });
      }
    });

    // any link or button that names a window opens it
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-open]:not(.desk-icon), a[href^="#"]');
      if (!a) return;
      var id = a.dataset.open || a.getAttribute('href').slice(1);
      if (byId(id)) { e.preventDefault(); open(id); }
    });

    startBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleStart(); });
    document.addEventListener('pointerdown', function (e) {
      if (!startMenu.hidden && !e.target.closest('#start-menu') && !e.target.closest('#start')) closeStart();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeStart(); });
    document.getElementById('show-desktop').addEventListener('click', function () {
      wins().forEach(function (w) { if (!w.hidden) minimize(w); });
    });

    small.addEventListener('change', function () {
      wins().forEach(function (w) { if (!w.hidden && small.matches) w.dataset.state = 'max'; updateMaxButton(w); });
    });

    paintWallpaper();
    clock();
    var start = location.hash.slice(1);
    open('welcome');
    if (start && byId(start) && start !== 'welcome') open(start);
  }

  return { init: init, open: open, close: close, minimize: minimize, icon: icon };
})();
