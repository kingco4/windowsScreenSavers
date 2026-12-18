/* Screensaver Studio: ad-hoc code signing for a macOS bundle, in the browser.
 *
 * Produces what `codesign --sign - <bundle>` would: a sealed _CodeSignature/CodeResources
 * plus, in every slice of the universal executable, a signature SuperBlob with a SHA-256
 * CodeDirectory (page hashes, Info.plist, requirements and resources special slots), an
 * empty requirement set and an empty CMS wrapper. The executable must already have a
 * zero-filled LC_CODE_SIGNATURE area big enough (saver-host/reserve_sig.py does that).
 */
(function (root) {
  // ---------- SHA-1 / SHA-256 (synchronous, Uint8Array in -> Uint8Array out) ----------
  var K256 = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

  function pad(msg) {
    var len = msg.length, total = ((len + 9 + 63) >> 6) << 6;
    var b = new Uint8Array(total);
    b.set(msg); b[len] = 0x80;
    var bits = len * 8, v = new DataView(b.buffer);
    v.setUint32(total - 8, Math.floor(bits / 0x100000000));
    v.setUint32(total - 4, bits >>> 0);
    return v;
  }
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256(msg) {
    var v = pad(msg), h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    var w = new Uint32Array(64);
    for (var off = 0; off < v.byteLength; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = v.getUint32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    return words(h);
  }

  function sha1(msg) {
    var v = pad(msg), h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]);
    var w = new Uint32Array(80);
    for (var off = 0; off < v.byteLength; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = v.getUint32(off + i * 4);
      for (i = 16; i < 80; i++) { var x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
      for (i = 0; i < 80; i++) {
        var f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        var t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
        e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e;
    }
    return words(h);
  }
  function words(h) {
    var out = new Uint8Array(h.length * 4), v = new DataView(out.buffer);
    for (var i = 0; i < h.length; i++) v.setUint32(i * 4, h[i]);
    return out;
  }

  // ---------- helpers ----------
  function utf8(s) { return new TextEncoder().encode(s); }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---------- _CodeSignature/CodeResources ----------
  // resources: { "Resources/screensaver.html": Uint8Array, ... } (paths relative to Contents/)
  function codeResources(resources) {
    var names = Object.keys(resources).sort();
    var files = names.map(function (n) {
      return '\t\t<key>' + xmlEsc(n) + '</key>\n\t\t<data>\n\t\t' + b64(sha1(resources[n])) + '\n\t\t</data>\n';
    }).join('');
    var files2 = names.map(function (n) {
      return '\t\t<key>' + xmlEsc(n) + '</key>\n\t\t<dict>\n' +
        '\t\t\t<key>hash2</key>\n\t\t\t<data>\n\t\t\t' + b64(sha256(resources[n])) + '\n\t\t\t</data>\n\t\t</dict>\n';
    }).join('');
    function rule(k, v) { return '\t\t<key>' + xmlEsc(k) + '</key>\n' + v; }
    var T = '\t\t<true/>\n';
    function d(opts) {
      return '\t\t<dict>\n' + opts.map(function (o) {
        return '\t\t\t<key>' + o[0] + '</key>\n\t\t\t' + (o[1] === true ? '<true/>' : '<real>' + o[1] + '</real>') + '\n';
      }).join('') + '\t\t</dict>\n';
    }
    var rules = rule('^Resources/', T) +
      rule('^Resources/.*\\.lproj/', d([['optional', true], ['weight', 1000]])) +
      rule('^Resources/.*\\.lproj/locversion.plist$', d([['omit', true], ['weight', 1100]])) +
      rule('^Resources/Base\\.lproj/', d([['weight', 1010]])) +
      rule('^version.plist$', T);
    var rules2 = rule('.*\\.dSYM($|/)', d([['weight', 11]])) +
      rule('^(.*/)?\\.DS_Store$', d([['omit', true], ['weight', 2000]])) +
      rule('^(Frameworks|SharedFrameworks|PlugIns|Plug-ins|XPCServices|Helpers|MacOS|Library/(Automator|Spotlight|LoginItems))/', d([['nested', true], ['weight', 10]])) +
      rule('^.*', T) +
      rule('^Info\\.plist$', d([['omit', true], ['weight', 20]])) +
      rule('^PkgInfo$', d([['omit', true], ['weight', 20]])) +
      rule('^Resources/', d([['weight', 20]])) +
      rule('^Resources/.*\\.lproj/', d([['optional', true], ['weight', 1000]])) +
      rule('^Resources/.*\\.lproj/locversion.plist$', d([['omit', true], ['weight', 1100]])) +
      rule('^Resources/Base\\.lproj/', d([['weight', 1010]])) +
      rule('^[^/]+$', d([['nested', true], ['weight', 10]])) +
      rule('^embedded\\.provisionprofile$', d([['weight', 20]])) +
      rule('^version\\.plist$', d([['weight', 20]]));
    return utf8('<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
      '<plist version="1.0">\n<dict>\n' +
      '\t<key>files</key>\n\t<dict>\n' + files + '\t</dict>\n' +
      '\t<key>files2</key>\n\t<dict>\n' + files2 + '\t</dict>\n' +
      '\t<key>rules</key>\n\t<dict>\n' + rules + '\t</dict>\n' +
      '\t<key>rules2</key>\n\t<dict>\n' + rules2 + '\t</dict>\n' +
      '</dict>\n</plist>\n');
  }

  // ---------- Mach-O signature ----------
  var EMPTY_REQUIREMENTS = new Uint8Array([0xfa, 0xde, 0x0c, 0x01, 0, 0, 0, 12, 0, 0, 0, 0]);
  var EMPTY_CMS = new Uint8Array([0xfa, 0xde, 0x0b, 0x01, 0, 0, 0, 8]);

  function signSlice(bin, start, ident, infoHash, resourcesHash) {
    var v = new DataView(bin.buffer, bin.byteOffset + start);
    if (v.getUint32(0, true) !== 0xfeedfacf) throw new Error('not a 64-bit Mach-O slice');
    var ncmds = v.getUint32(16, true), off = 32, sigOff = -1, sigSize = 0, textOff = 0, textSize = 0;
    for (var i = 0; i < ncmds; i++) {
      var cmd = v.getUint32(off, true), size = v.getUint32(off + 4, true);
      if (cmd === 0x1d) { sigOff = v.getUint32(off + 8, true); sigSize = v.getUint32(off + 12, true); }
      if (cmd === 0x19) {
        var name = String.fromCharCode.apply(null, bin.subarray(start + off + 8, start + off + 24)).replace(/\0+$/, '');
        if (name === '__TEXT') { textOff = Number(v.getBigUint64(off + 40, true)); textSize = Number(v.getBigUint64(off + 48, true)); }
      }
      off += size;
    }
    if (sigOff < 0) throw new Error('slice has no code signature area');

    var PAGE = 4096, nCode = Math.ceil(sigOff / PAGE), nSpecial = 3, HDR = 88;
    var identBytes = utf8(ident), identLen = identBytes.length + 1;
    var hashOffset = HDR + identLen + nSpecial * 32;
    var cdLen = hashOffset + nCode * 32;
    var cd = new Uint8Array(cdLen), c = new DataView(cd.buffer);
    c.setUint32(0, 0xfade0c02); c.setUint32(4, cdLen); c.setUint32(8, 0x20400);
    c.setUint32(12, 0x2 /* adhoc */); c.setUint32(16, hashOffset); c.setUint32(20, HDR);
    c.setUint32(24, nSpecial); c.setUint32(28, nCode); c.setUint32(32, sigOff);
    cd[36] = 32; cd[37] = 2 /* SHA-256 */; cd[38] = 0; cd[39] = 12 /* 4096 */;
    // 40 spare2, 44 scatter, 48 team, 52 spare3, 56 codeLimit64: all zero
    c.setBigUint64(64, BigInt(textOff)); c.setBigUint64(72, BigInt(textSize)); c.setBigUint64(80, 0n);
    cd.set(identBytes, HDR);
    // special slots live just before hashOffset: slot -n at hashOffset - n*32
    cd.set(resourcesHash, hashOffset - 3 * 32);          // -3 CodeResources
    cd.set(sha256(EMPTY_REQUIREMENTS), hashOffset - 2 * 32); // -2 requirements
    cd.set(infoHash, hashOffset - 1 * 32);               // -1 Info.plist
    for (var p = 0; p < nCode; p++) {
      var page = bin.subarray(start + p * PAGE, start + Math.min((p + 1) * PAGE, sigOff));
      cd.set(sha256(page), hashOffset + p * 32);
    }

    var blobs = [[0, cd], [2, EMPTY_REQUIREMENTS], [0x10000, EMPTY_CMS]];
    var headLen = 12 + blobs.length * 8, total = headLen;
    blobs.forEach(function (b) { total += b[1].length; });
    if (total > sigSize) throw new Error('signature area too small (' + total + ' > ' + sigSize + ')');
    var sb = new Uint8Array(sigSize), s = new DataView(sb.buffer), at = headLen;
    s.setUint32(0, 0xfade0cc0); s.setUint32(4, total); s.setUint32(8, blobs.length);
    blobs.forEach(function (b, k) { s.setUint32(12 + k * 8, b[0]); s.setUint32(16 + k * 8, at); sb.set(b[1], at); at += b[1].length; });
    bin.set(sb, start + sigOff);
  }

  // Signs `executable` (a universal or thin Mach-O, modified in place) for a bundle.
  // Returns the bytes of _CodeSignature/CodeResources to put in the bundle.
  function signBundle(executable, ident, infoPlist, resources) {
    var cr = codeResources(resources);
    var infoHash = sha256(infoPlist), crHash = sha256(cr);
    var v = new DataView(executable.buffer, executable.byteOffset);
    if (v.getUint32(0) === 0xcafebabe) {
      for (var i = 0, n = v.getUint32(4); i < n; i++) signSlice(executable, v.getUint32(8 + i * 20 + 8), ident, infoHash, crHash);
    } else signSlice(executable, 0, ident, infoHash, crHash);
    return cr;
  }

  var api = { sha1: sha1, sha256: sha256, signBundle: signBundle, codeResources: codeResources };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MacSign = api;
})(typeof window !== 'undefined' ? window : this);
