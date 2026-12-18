# Screensaver Studio

A static website for remixing three classic-style screensavers and downloading them to keep.

| Screensaver | What you can change |
|---|---|
| **Name Rain** | Digital rain where the streams spell your name. Choose the character set (name only, or mixed with katakana, binary or letters), colours, character size, speed, density and trail length. Optionally the rain "reveals" your name in big letters in the middle of the screen. |
| **Name Ribbon** | A red wireframe ribbon of trailing curves that sweeps through 3D space and now and then folds into your name. Change the colour style (single, gradient or rainbow), number of lines, line spacing, number of bends, bend speed, curl, 3D tumble and line thickness. |
| **Shape Pipes** | 3D pipes growing through a grid, built from a circle, square, triangle, star or heart cross-section (or a mix). Build them as one continuous extruded tube or as a twisting chain of 3D shapes. Also change elbows, colours, pipe count, speed, thickness, straightness and camera orbit. |

The site is a late-1990s desktop: a sky-and-clouds wallpaper, a grid of desktop icons (double-click to open), draggable windows with working minimize, maximize/restore and close buttons, a taskbar with quick-launch icons, task buttons and a clock, and a Start menu. Each screensaver opens as a "Properties" window with a live preview inside a monitor. Each has three downloads:

- **Download for Windows (.scr)**: a zip containing a real Windows screensaver plus `How to install.txt`. The user right-clicks the `.scr` and chooses **Install**.
- **Download for Mac (.saver)**: a zip containing a real macOS screensaver bundle plus `How to install (Mac).txt`.
- **Download .html**: a single self-contained page that plays offline in any browser.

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

## How the Mac screensaver works

`saver-host/host.c` is the bundle executable: a universal (arm64 + x86_64), ad-hoc-signed Mach-O bundle. It is written in plain C against the Objective-C runtime, so it builds on Linux with clang and lld without the macOS SDK. The `.tbd` files in `saver-host/stubs` list the few runtime symbols it links against. One binary serves every download. The website builds the bundle around it:

```
Name.saver/Contents/Info.plist                   unique NSPrincipalClass and bundle id
Name.saver/Contents/MacOS/ScreensaverStudio      the prebuilt binary (mode 755)
Name.saver/Contents/Resources/screensaver.html   the customised page
```

The website ad-hoc signs every downloaded bundle in the browser (`js/macsign.js`), as `codesign --sign -` would. It writes `_CodeSignature/CodeResources`, which seals the page, and puts a SHA-256 CodeDirectory (page hashes, plus Info.plist, requirements and resources slots) into a 16 KB slot that `saver-host/reserve_sig.py` leaves in each slice at build time. The output matches what `rcodesign sign` produces for the same bundle.

When macOS loads the bundle, a constructor registers a `ScreenSaverView` subclass named after the bundle's `NSPrincipalClass`. The view shows the page in a `WKWebView`. Because the class names are unique, several downloads can be installed side by side. The bundle is not notarized, so users clear the quarantine flag once (the included notes explain how). Rebuild with:

```bash
saver-host/build.sh
```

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
js/desktop.js         window manager, taskbar, Start menu, wallpaper
js/extras.js          Recycle Bin and Shut Down dialog
js/macsign.js         ad-hoc code signing for the Mac bundle (SHA-1/SHA-256, CodeDirectory)
js/packager.js        builds the .html page, the .scr and the zip
js/icons.js           pixel-art icons
js/scr-stub.js        generated: the Windows host as base64
js/saver-stub.js      generated: the Mac host as base64
scr-host/             Windows host source, icon and build script
saver-host/           Mac host source, linker stubs and build script
bin/                  prebuilt Windows and Mac hosts
js/savers/matrix.js   Name Rain
js/savers/ribbon.js   Name Ribbon (includes a small single-stroke font)
js/savers/pipes.js    Shape Pipes (self-contained WebGL2 renderer)
```

Each saver exports `{ defaults, schema, run(canvas, config) }`. `run` must not reference anything outside itself, because the download serialises it with `Function.prototype.toString()`.
