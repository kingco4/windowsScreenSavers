# Screensaver Studio

A static website for remixing three classic-style screensavers and downloading them to keep.

| Screensaver | What you can change |
|---|---|
| **Name Rain** | Digital rain where the streams spell your name. Choose the character set (name only, or mixed with katakana, binary or letters), colours, character size, speed, density and trail length. Optionally the rain "reveals" your name in big letters in the middle of the screen. |
| **Name Ribbon** | A red wireframe ribbon of trailing curves that sweeps through 3D space and now and then folds into your name. Change the colour style (single, gradient or rainbow), number of lines, line spacing, number of bends, bend speed, curl, 3D tumble and line thickness. |
| **Shape Pipes** | 3D pipes growing through a grid, built from a circle, square, triangle, star or heart cross-section (or a mix). Build them as one continuous extruded tube or as a twisting chain of 3D shapes. Also change elbows, colours, pipe count, speed, thickness, straightness and camera orbit. |

The site is styled like a 1990s desktop: a teal background, grey bevelled "Properties" windows with a live preview inside a monitor, and a taskbar. Each window has two downloads:

- **Download for Windows (.scr)**: a zip containing a real Windows screensaver plus `How to install.txt`. The user right-clicks the `.scr` and chooses **Install**.
- **Download .html**: a single self-contained page that plays offline in any browser. It works on a Mac with WebViewScreenSaver.

## How the Windows screensaver works

`scr-host/host.c` is a small Win32 program (about 30 KB, using only standard Windows DLLs). The website appends the customised HTML page and a title to a copy of it:

```
[host exe][html bytes][title UTF-8][u32 htmlLen][u32 titleLen]["SSSTUDIO"]
```

Windows starts it with:

- `/s`: the host writes the page to `%LOCALAPPDATA%\ScreensaverStudio`, opens it in Microsoft Edge kiosk mode (falling back to Chrome) inside a job object, and blacks out the other monitors. It closes everything on a key press, a click or real mouse movement.
- `/p <hwnd>`: draws a small title card in the Screen Saver Settings preview.
- `/c` or no argument: shows an About box explaining that settings are changed on the website.

The prebuilt host is committed as `bin/screensaver-host.scr`, and as base64 in `js/scr-stub.js` so the site works from `file://`. To rebuild it you need mingw-w64 and Python with Pillow:

```bash
scr-host/build.sh
```

The host is not code-signed, so SmartScreen may warn users the first time.

## Run locally

No build step is needed. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## Project layout

```
index.html            desktop, windows, install notes, taskbar
css/style.css         retro desktop styles
js/app.js             Properties windows, controls, live previews, saving files
js/packager.js        builds the .html page, the .scr and the zip
js/icons.js           pixel-art icons
js/scr-stub.js        generated: the Windows host as base64
scr-host/             Windows host source, icon and build script
bin/                  prebuilt Windows host
js/savers/matrix.js   Name Rain
js/savers/ribbon.js   Name Ribbon (includes a small single-stroke font)
js/savers/pipes.js    Shape Pipes (self-contained WebGL2 renderer)
```

Each saver exports `{ defaults, schema, run(canvas, config) }`. `run` must not reference anything outside itself, because the download serialises it with `Function.prototype.toString()`.
