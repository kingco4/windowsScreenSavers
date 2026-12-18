# Screensaver Studio

A static website for remixing three classic-style screensavers and downloading them to keep.

| Screensaver | What you can change |
|---|---|
| **Name Rain** | Digital rain where the streams spell your name. Choose the character set (name only, or mixed with katakana, binary or letters), colours, character size, speed, density and trail length. Optionally the rain "reveals" your name in big letters in the middle of the screen. |
| **Name Ribbon** | A red wireframe ribbon of trailing curves that sweeps through 3D space and now and then folds into your name. Change the colour style (single, gradient or rainbow), number of lines, line spacing, number of bends, bend speed, curl, 3D tumble and line thickness. |
| **Shape Pipes** | 3D pipes growing through a grid, built from a circle, square, triangle, star or heart cross-section (or a mix). Build them as one continuous extruded tube or as a twisting chain of 3D shapes. Also change elbows, colours, pipe count, speed, thickness, straightness and camera orbit. |

Every preview is live. **Download my screensaver** saves a single self-contained `.html` file with your settings baked in. It works offline with no libraries. The pipes use a small built-in WebGL2 renderer.

## Run locally

No build step is needed. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## Project layout

```
index.html            page shell + install instructions
css/style.css         styles
js/app.js             controls, live previews, standalone download builder
js/savers/matrix.js   Name Rain
js/savers/ribbon.js   Name Ribbon (includes a small single-stroke font)
js/savers/pipes.js    Shape Pipes (self-contained WebGL2 renderer)
```

Each saver exports `{ defaults, schema, run(canvas, config) }`. `run` must not reference anything outside itself, because the download serialises it with `Function.prototype.toString()`.
