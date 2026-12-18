/* Screensaver Studio — turns a screensaver + settings into downloadable files:
 *  - a standalone offline .html page
 *  - a Windows .scr (the prebuilt host in js/scr-stub.js with the page appended), zipped with install notes */
window.Packager = (function () {
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function titleFor(saver, cfg) {
    var n = String(cfg.name || '').trim();
    return saver.title + (n ? ' - ' + n : '');
  }

  // The page works on its own; opened as "...html#screensaver" (by the .scr host) it hides its hint and cursor.
  function html(saver, cfg, opts) {
    var json = JSON.stringify(cfg).replace(/</g, '\\u003c');
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(titleFor(saver, cfg)) + '</title>\n' +
      '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}' +
      'canvas{display:block;width:100vw;height:100vh}body.idle,body.saver{cursor:none}' +
      '#hint{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);font:13px Tahoma,Arial,sans-serif;color:#000;' +
      'background:#ffffe1;border:1px solid #000;padding:6px 10px;transition:opacity .8s;pointer-events:none}' +
      '#hint.gone,body.saver #hint{opacity:0}</style>\n</head>\n<body>\n<canvas id="screen"></canvas>\n' +
      '<div id="hint">Double-click or press F to go full screen</div>\n<script>\n' +
      '/* ' + saver.title + ', made with Screensaver Studio. Settings: */\n' +
      (opts && opts.screensaver ? 'var SAVER_MODE = true;\n' : '') +
      'var CONFIG = ' + json + ';\n' +
      'var run = ' + saver.run.toString() + ';\n' +
      'run(document.getElementById("screen"), CONFIG);\n' +
      '(function(){var hint=document.getElementById("hint"),t;' +
      'if(location.hash==="#screensaver"||window.SAVER_MODE){document.body.className="saver";return;}' +
      'function fs(){var d=document;if(d.fullscreenElement){d.exitFullscreen();}else if(d.documentElement.requestFullscreen){d.documentElement.requestFullscreen().catch(function(){});}}' +
      'document.addEventListener("dblclick",fs);document.addEventListener("keydown",function(e){if(e.key==="f"||e.key==="F")fs();});' +
      'function wake(){document.body.classList.remove("idle");clearTimeout(t);t=setTimeout(function(){document.body.classList.add("idle");},2000);}' +
      'document.addEventListener("mousemove",wake);wake();setTimeout(function(){hint.classList.add("gone");},4000);})();\n' +
      '</script>\n</body>\n</html>\n';
  }

  function utf8(s) { return new TextEncoder().encode(s); }
  function b64(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function u32(view, at, v) { view.setUint32(at, v >>> 0, true); }
  function u16(view, at, v) { view.setUint16(at, v & 0xffff, true); }

  // host exe + [html][title][u32 htmlLen][u32 titleLen]["SSSTUDIO"]
  function scr(saver, cfg) {
    if (!window.SCR_STUB_B64) throw new Error('Windows screensaver host is missing');
    var stub = b64(window.SCR_STUB_B64), page = utf8(html(saver, cfg)), title = utf8(titleFor(saver, cfg));
    var out = new Uint8Array(stub.length + page.length + title.length + 16);
    out.set(stub, 0);
    out.set(page, stub.length);
    out.set(title, stub.length + page.length);
    var tail = stub.length + page.length + title.length, v = new DataView(out.buffer);
    u32(v, tail, page.length);
    u32(v, tail + 4, title.length);
    out.set(utf8('SSSTUDIO'), tail + 8);
    return out;
  }

  // ---------- minimal ZIP writer (stored, no compression) ----------
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(d) { var c = 0xffffffff; for (var i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zip(files) {
    var now = new Date();
    var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = utf8(f.name), crc = crc32(f.data);
      var h = new Uint8Array(30 + name.length), v = new DataView(h.buffer);
      u32(v, 0, 0x04034b50); u16(v, 4, 20); u16(v, 6, 0x0800); u16(v, 8, 0); u16(v, 10, time); u16(v, 12, date);
      u32(v, 14, crc); u32(v, 18, f.data.length); u32(v, 22, f.data.length); u16(v, 26, name.length); u16(v, 28, 0);
      h.set(name, 30);
      var c = new Uint8Array(46 + name.length), w = new DataView(c.buffer);
      u32(w, 0, 0x02014b50); u16(w, 4, 0x0314); u16(w, 6, 20); u16(w, 8, 0x0800); u16(w, 10, 0); u16(w, 12, time); u16(w, 14, date);
      u32(w, 16, crc); u32(w, 20, f.data.length); u32(w, 24, f.data.length); u16(w, 28, name.length);
      // made by Unix (3) so the executable bit survives unzipping on a Mac
      u16(w, 30, 0); u16(w, 32, 0); u16(w, 34, 0); u16(w, 36, 0); u32(w, 38, ((f.mode || 0x81a4) << 16) >>> 0); u32(w, 42, offset);
      c.set(name, 46);
      parts.push(h, f.data); central.push(c);
      offset += h.length + f.data.length;
    });
    var cdSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array(22), e = new DataView(end.buffer);
    u32(e, 0, 0x06054b50); u16(e, 8, files.length); u16(e, 10, files.length); u32(e, 12, cdSize); u32(e, 16, offset);
    var all = parts.concat(central, [end]), total = all.reduce(function (s, p) { return s + p.length; }, 0);
    var out = new Uint8Array(total), at = 0;
    all.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  function fileSafe(s) { return String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim() || 'Screensaver'; }

  function installText(scrName) {
    return [
      'SCREENSAVER STUDIO - HOW TO INSTALL',
      '===================================',
      '',
      'Your screensaver: ' + scrName,
      '',
      '1. Before extracting, right-click this .zip file, choose Properties,',
      '   tick "Unblock" at the bottom (if it is there) and click OK.',
      '   This stops Windows asking about the file every time it runs.',
      '',
      '2. Extract the zip and move "' + scrName + '" to a folder you will keep,',
      '   for example Documents\\Screensavers. (Windows remembers where it is,',
      '   so do not delete or move it after installing.)',
      '',
      '3. Right-click "' + scrName + '" and choose "Install".',
      '   Screen Saver Settings opens with it selected. Choose how many',
      '   minutes to wait, then click OK. Click "Preview" to try it now.',
      '',
      'Notes',
      '-----',
      '- Works on Windows 10 and 11. It plays your animation full screen',
      '  using Microsoft Edge, which comes with Windows.',
      '- Move the mouse or press any key to stop it.',
      '- The file is not code-signed, so Windows SmartScreen may warn you the',
      '  first time. Choose "More info" and then "Run anyway".',
      '- To change the name, colours or shapes, customise it again on the',
      '  Screensaver Studio website and download a new copy.',
      ''
    ].join('\r\n');
  }

  function windowsZip(saver, cfg) {
    var scrName = fileSafe(titleFor(saver, cfg)) + '.scr';
    return {
      filename: fileSafe(titleFor(saver, cfg)) + ' (Windows screensaver).zip',
      data: zip([
        { name: scrName, data: scr(saver, cfg) },
        { name: 'How to install.txt', data: utf8(installText(scrName)) }
      ])
    };
  }

  // ---------- macOS .saver bundle ----------
  function xmlEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function randomHex(n) {
    var a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; });
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function infoPlist(title, id) {
    var keys = [
      ['CFBundleDevelopmentRegion', 'en'], ['CFBundleExecutable', 'ScreensaverStudio'],
      ['CFBundleIdentifier', 'com.screensaverstudio.saver.' + id], ['CFBundleInfoDictionaryVersion', '6.0'],
      ['CFBundleName', title], ['CFBundleDisplayName', title], ['CFBundlePackageType', 'BNDL'],
      ['CFBundleShortVersionString', '1.0'], ['CFBundleVersion', '1'], ['LSMinimumSystemVersion', '11.0'],
      ['NSPrincipalClass', 'ScreensaverStudio_' + id]
    ];
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
      '<plist version="1.0">\n<dict>\n' +
      keys.map(function (k) { return '\t<key>' + k[0] + '</key>\n\t<string>' + xmlEsc(k[1]) + '</string>\n'; }).join('') +
      '\t<key>CFBundleSupportedPlatforms</key>\n\t<array><string>MacOSX</string></array>\n' +
      '</dict>\n</plist>\n';
  }
  function macInstallText(saverName) {
    return [
      'SCREENSAVER STUDIO - HOW TO INSTALL ON A MAC',
      '============================================',
      '',
      'Your screensaver: ' + saverName,
      '',
      'This screensaver is not from the App Store and is not notarized by',
      'Apple, so macOS blocks it the first time. The quickest fix:',
      '',
      '1. Open Terminal (Applications > Utilities) and paste this, then',
      '   press Return (change the folder if you unzipped it elsewhere):',
      '',
      '   xattr -dr com.apple.quarantine ~/Downloads/"' + saverName + '"',
      '',
      '2. Double-click "' + saverName + '". Choose "Install for this user only".',
      '',
      '3. In System Settings > Screen Saver, pick it from the "Other" section.',
      '',
      'Prefer not to use Terminal? Double-click the .saver, click Done when',
      'macOS refuses it, then go to System Settings > Privacy & Security,',
      'scroll down and click "Open Anyway" next to its name.',
      '',
      'Notes',
      '-----',
      '- Needs macOS 11 (Big Sur) or newer; works on Intel and Apple Silicon.',
      '- To remove it, right-click it in Screen Saver settings and choose Delete.',
      '- To change the name, colours or shapes, customise it again on the',
      '  Screensaver Studio website and download a new copy.',
      ''
    ].join('\n');
  }
  function macZip(saver, cfg) {
    if (!window.SAVER_STUB_B64) throw new Error('Mac screensaver host is missing');
    if (!window.MacSign) throw new Error('Mac signing code is missing');
    var title = fileSafe(titleFor(saver, cfg)), dir = title + '.saver/Contents/', id = randomHex(8);
    var plist = utf8(infoPlist(title, id));
    var page = utf8(html(saver, cfg, { screensaver: true }));
    var exe = b64(window.SAVER_STUB_B64);
    // ad-hoc sign the whole bundle (like `codesign -s -`), sealing Info.plist and the page
    var codeResources = window.MacSign.signBundle(exe, 'com.screensaverstudio.saver.' + id, plist, { 'Resources/screensaver.html': page });
    return {
      filename: title + ' (Mac screensaver).zip',
      data: zip([
        { name: dir + 'Info.plist', data: plist },
        { name: dir + 'MacOS/ScreensaverStudio', data: exe, mode: 0x81ed },
        { name: dir + 'Resources/screensaver.html', data: page },
        { name: dir + '_CodeSignature/CodeResources', data: codeResources },
        { name: 'How to install (Mac).txt', data: utf8(macInstallText(title + '.saver')) }
      ])
    };
  }

  function htmlFile(saver, cfg) {
    return { filename: fileSafe(titleFor(saver, cfg)) + '.html', data: html(saver, cfg) };
  }

  return { html: html, scr: scr, zip: zip, crc32: crc32, windowsZip: windowsZip, macZip: macZip, htmlFile: htmlFile };
})();
