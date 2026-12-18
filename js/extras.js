/* Screensaver Studio: small desktop extras (Recycle Bin, Shut Down dialog). */
(function () {
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function () {
    // Recycle Bin: emptying it really empties it, and the desktop icon changes
    document.getElementById('empty-bin').addEventListener('click', function () {
      document.querySelectorAll('#recycle-list .row:not(.head)').forEach(function (r) { r.remove(); });
      document.getElementById('recycle-count').textContent = '0 object(s)';
      document.getElementById('recycle-icon').src = window.Desktop.icon('recycleEmpty');
      this.disabled = true;
    });

    // Shut Down: start a random screensaver full screen, or restart the desktop
    var dlg = document.getElementById('shutdown');
    dlg.querySelector('[data-cancel]').addEventListener('click', function () { window.Desktop.close(dlg); });
    document.getElementById('sd-ok').addEventListener('click', function () {
      var choice = dlg.querySelector('input[name=sd]:checked').value;
      window.Desktop.close(dlg);
      if (choice === 'restart') { location.hash = ''; location.reload(); return; }
      var ids = ['matrix', 'ribbon', 'pipes'], id = ids[(Math.random() * ids.length) | 0];
      window.Desktop.open(id);
      if (window.StudioPreview && window.StudioPreview[id]) window.StudioPreview[id]();
    });
  });
})();
