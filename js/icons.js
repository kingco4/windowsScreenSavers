/* Small pixel-art icons (32x32 SVG) for the desktop, title bars and taskbar. */
window.StudioIcons = (function () {
  function svg(body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">' + body + '</svg>';
  }
  function R(list) { return list.map(function (r) { return '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" fill="' + r[4] + '"/>'; }).join(''); }
  // a beige CRT monitor with something on its screen
  function monitor(screen) {
    return svg(
      '<rect x="2" y="3" width="28" height="21" fill="#c0c0c0"/>' +
      '<rect x="2" y="3" width="28" height="1" fill="#fff"/><rect x="2" y="3" width="1" height="21" fill="#fff"/>' +
      '<rect x="29" y="3" width="1" height="21" fill="#000"/><rect x="2" y="23" width="28" height="1" fill="#000"/>' +
      '<rect x="5" y="6" width="22" height="15" fill="#000"/>' + screen +
      '<rect x="11" y="24" width="10" height="3" fill="#808080"/><rect x="7" y="27" width="18" height="3" fill="#c0c0c0"/>' +
      '<rect x="7" y="29" width="18" height="1" fill="#000"/>');
  }
  var rain = '';
  [[6, 0, 9], [9, 4, 6], [12, 1, 11], [15, 6, 5], [18, 2, 8], [21, 5, 7], [24, 0, 10]].forEach(function (c) {
    var y = 6 + c[1];
    rain += '<rect x="' + c[0] + '" y="' + y + '" width="2" height="' + c[2] + '" fill="#1fd655"/>' +
      '<rect x="' + c[0] + '" y="' + (y + c[2]) + '" width="2" height="2" fill="#d8ffe0"/>';
  });
  var ribbon = '<path d="M6 18 C10 6 14 6 16 13 S22 20 26 8" fill="none" stroke="#ff2020" stroke-width="1.5" shape-rendering="auto"/>' +
    '<path d="M6 16 C10 5 14 5 16 11 S22 18 26 7" fill="none" stroke="#a01010" stroke-width="1" shape-rendering="auto"/>' +
    '<path d="M6 20 C10 8 14 8 16 15 S22 22 26 10" fill="none" stroke="#a01010" stroke-width="1" shape-rendering="auto"/>';
  var pipes = '<rect x="7" y="8" width="3" height="11" fill="#e0b000"/><rect x="7" y="8" width="14" height="3" fill="#e0b000"/>' +
    '<rect x="18" y="8" width="3" height="8" fill="#e0b000"/><rect x="18" y="14" width="7" height="3" fill="#e0b000"/>' +
    '<rect x="12" y="13" width="3" height="7" fill="#20a0a0"/><rect x="12" y="17" width="8" height="3" fill="#20a0a0"/>' +
    '<rect x="8" y="9" width="1" height="9" fill="#fff6c0"/>';
  return {
    matrix: monitor(rain),
    ribbon: monitor(ribbon),
    pipes: monitor(pipes),
    install: svg(
      '<rect x="6" y="2" width="20" height="28" fill="#fff"/><rect x="6" y="2" width="20" height="1" fill="#000"/>' +
      '<rect x="6" y="2" width="1" height="28" fill="#000"/><rect x="25" y="2" width="1" height="28" fill="#000"/><rect x="6" y="29" width="20" height="1" fill="#000"/>' +
      '<rect x="6" y="2" width="20" height="4" fill="#000080"/>' +
      '<rect x="9" y="9" width="14" height="1" fill="#000"/><rect x="9" y="12" width="12" height="1" fill="#000"/>' +
      '<rect x="9" y="15" width="14" height="1" fill="#000"/><rect x="9" y="18" width="9" height="1" fill="#000"/>' +
      '<rect x="9" y="21" width="13" height="1" fill="#000"/><rect x="9" y="24" width="7" height="1" fill="#000"/>'),
    computer: svg(R([
      [9, 2, 20, 16, '#c0c0c0'], [9, 2, 20, 1, '#fff'], [9, 2, 1, 16, '#fff'], [28, 2, 1, 16, '#000'], [9, 17, 20, 1, '#000'],
      [12, 5, 14, 10, '#000'], [13, 6, 12, 8, '#008080'], [14, 7, 5, 1, '#fff'],
      [15, 18, 8, 2, '#808080'], [3, 20, 26, 8, '#c0c0c0'], [3, 20, 26, 1, '#fff'], [3, 27, 26, 1, '#000'], [28, 20, 1, 8, '#000'],
      [6, 23, 10, 2, '#000'], [22, 23, 3, 2, '#20c040'], [1, 6, 6, 13, '#c0c0c0'], [1, 6, 6, 1, '#fff'], [6, 6, 1, 13, '#000'], [2, 9, 4, 1, '#000'], [2, 12, 4, 1, '#000']])),
    recycle: svg(R([
      [7, 6, 18, 2, '#e0e0e0'], [7, 6, 18, 1, '#fff'], [13, 4, 6, 2, '#c0c0c0'], [8, 8, 16, 22, '#d8d8d8'], [8, 8, 1, 22, '#fff'], [23, 8, 1, 22, '#808080'],
      [8, 29, 16, 1, '#606060'], [11, 10, 1, 17, '#a0a0a0'], [15, 10, 1, 17, '#a0a0a0'], [19, 10, 1, 17, '#a0a0a0'],
      [12, 14, 3, 3, '#2a9a3a'], [16, 18, 3, 3, '#2a9a3a'], [13, 21, 3, 3, '#2a9a3a']])),
    recycleEmpty: svg(R([
      [7, 6, 18, 2, '#e0e0e0'], [7, 6, 18, 1, '#fff'], [13, 4, 6, 2, '#c0c0c0'], [8, 8, 16, 22, '#d8d8d8'], [8, 8, 1, 22, '#fff'], [23, 8, 1, 22, '#808080'],
      [8, 29, 16, 1, '#606060'], [11, 10, 1, 17, '#a0a0a0'], [15, 10, 1, 17, '#a0a0a0'], [19, 10, 1, 17, '#a0a0a0']])),
    folder: svg(R([
      [2, 7, 11, 3, '#f8d860'], [2, 9, 28, 19, '#f8d860'], [2, 9, 28, 1, '#fff6c0'], [2, 9, 1, 19, '#fff6c0'],
      [29, 9, 1, 19, '#a08020'], [2, 27, 28, 1, '#806010'], [4, 12, 24, 1, '#e8c040']])),
    help: svg(R([
      [6, 3, 20, 26, '#2040c0'], [6, 3, 20, 1, '#6080ff'], [6, 3, 2, 26, '#102080'], [8, 26, 18, 3, '#fff'], [25, 3, 1, 26, '#102080'],
      [13, 8, 7, 2, '#ffe040'], [18, 10, 2, 4, '#ffe040'], [15, 14, 4, 2, '#ffe040'], [15, 16, 2, 3, '#ffe040'], [15, 21, 2, 2, '#ffe040'], [12, 10, 2, 2, '#ffe040']])),
    shutdown: svg(R([
      [4, 6, 24, 18, '#c0c0c0'], [4, 6, 24, 1, '#fff'], [27, 6, 1, 18, '#000'], [4, 23, 24, 1, '#000'],
      [7, 9, 18, 12, '#000'], [15, 10, 2, 6, '#ff4040'], [11, 12, 2, 6, '#ff4040'], [19, 12, 2, 6, '#ff4040'], [12, 18, 8, 2, '#ff4040'],
      [12, 24, 8, 3, '#808080'], [8, 27, 16, 2, '#c0c0c0']])),
    speaker: svg(R([[6, 12, 6, 8, '#c0c0c0'], [12, 8, 3, 16, '#c0c0c0'], [15, 5, 3, 22, '#c0c0c0'], [6, 12, 6, 1, '#fff'], [6, 19, 12, 1, '#000'],
      [21, 10, 2, 2, '#000'], [23, 12, 2, 8, '#000'], [21, 20, 2, 2, '#000'], [26, 8, 2, 16, '#000']])),
    desktopIcon: svg(R([[3, 5, 26, 18, '#008080'], [3, 5, 26, 1, '#fff'], [28, 5, 1, 18, '#000'], [3, 22, 26, 1, '#000'],
      [6, 8, 4, 4, '#ffe040'], [6, 14, 4, 4, '#ffffff'], [13, 25, 6, 3, '#808080'], [9, 28, 14, 2, '#c0c0c0'], [15, 9, 11, 3, '#000080']])),
    // a monitor with the three screensavers' colours as a little test pattern
    studio: monitor(
      '<rect x="6" y="7" width="6" height="13" fill="#1fd655"/><rect x="13" y="7" width="6" height="13" fill="#ff2020"/>' +
      '<rect x="20" y="7" width="6" height="13" fill="#e0b000"/><rect x="6" y="7" width="20" height="2" fill="#fff" opacity=".35"/>')
  };
})();
