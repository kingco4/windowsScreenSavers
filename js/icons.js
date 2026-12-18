/* Small pixel-art icons (32x32 SVG) for the desktop, title bars and taskbar. */
window.StudioIcons = (function () {
  function svg(body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">' + body + '</svg>';
  }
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
    // a monitor with the three screensavers' colours as a little test pattern
    studio: monitor(
      '<rect x="6" y="7" width="6" height="13" fill="#1fd655"/><rect x="13" y="7" width="6" height="13" fill="#ff2020"/>' +
      '<rect x="20" y="7" width="6" height="13" fill="#e0b000"/><rect x="6" y="7" width="20" height="2" fill="#fff" opacity=".35"/>')
  };
})();
