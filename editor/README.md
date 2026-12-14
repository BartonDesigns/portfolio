# Josh Studio

Josh Studio is a free, MIT-licensed browser editor for photos, vector artwork and video. No subscription, sign-in, server-side media processing, or third-party font or script is needed.

## Start editing

1. Pick **Photo**, **Vector**, or **Video**.
2. Choose **Import** or drop onto the workspace. Use the active mode's tools and export menu to make an output copy.
3. Choose **Save** to keep an editable Josh Studio project. **Open project** brings it back, including its media and separate mode states. An exported image, SVG or video is not a replacement for the editable project.

Edits live in the current tab until saved. The native project file embeds your media; share it only if you intend to share the source assets too. Save a copy before refreshing, closing the tab or opening another project.

## Formats and scope

- **Photo:** common browser-decoded still formats, including JPG, PNG and WebP. Output: PNG, JPEG or WebP where supported. Animated formats are treated as a still image.
- **Vector:** editable SVG with a safe subset of elements and attributes. Unsupported SVG constructs are rejected rather than executing embedded code or fetching remote assets. Output: SVG or PNG.
- **Video:** common containers such as MP4 and WebM if the browser can decode their streams. Output: MP4 or WebM, depending on the browser's encoder. Encoding happens in real time; keep this tab visible while exporting and use short clips on memory-limited devices.
- Native Josh Studio project files are versioned JSON. PSD, AI and proprietary video timelines are not supported. Camera RAW, high-bit-depth color-managed workflows and universal video conversion are not part of this release.

## Assistant and automation access

The open page exposes a versioned `window.JoshEditor` JavaScript API. An assistant using a browser can also operate the same visible controls, using only the files you provide. This is not an account-wide integration or remote upload endpoint.

The editor API is for use in the open tab:

```js
const studio = window.JoshEditor;
await studio.switchMode('photo');
await studio.apply({exposure: 0.3, saturation: 8});
const project = await studio.saveProject();
await studio.openProject(project);
```

- `version` is the API version; `status()` reports the active mode and whether the app is busy.
- `importFiles(files)` accepts browser `File` objects in the active mode. `downloadProject()` asks the browser to save the project.
- Project v1 uses `{ format: 'josh-studio', version: 1, active, modes: { photo, vector, video } }`. Fields inside each mode go through that mode’s validation.
- `apply(patch)` edits the active mode: photo accepts tone and filter adjustments on a layer (zero-based index, bottom first), visibility, 0–100 opacity and raster transforms; vector supports an object index plus editable attributes; video adjusts the selected clip’s in/out points, speed, volume or motion. Explicitly switch modes before making edits. Check capability and error responses in the open browser.
- In browsers that support WebMCP, page-local tools can inspect status, switch mode, and apply an edit. They do not receive project or media bytes.

## Run locally or self-host

Extract `source.zip`, then serve the extracted folder with any static web server. For example, run `python3 -m http.server 8000` in that directory and open `http://localhost:8000/`. Use HTTP(S), not `file://`, so the browser can load ES modules. Hosting the files under a directory such as `/editor/` works without a bundler or backend.

Copyright © 2026 Josh Barton. See [LICENSE](./LICENSE).

### Motion and compatibility

`video` motion uses an array of keys `{time, zoom, x, y, opacity}` in ascending source seconds. Zoom is 1–4, x/y are ±1 output frame dimension, opacity is 0–1. A clip can hold up to 256 keys. Preview and export share the interpolation. The editing timeline's 30 fps grid is independent of the footage's original FPS.

Older v1 projects still open. New layer and motion properties need this release or a later one to display correctly. Keep the original saved copy if you may need to return to an older release.

### Workspace commands

Open **Commands** (search icon or **Ctrl/⌘ K**) to switch modes or find Open, Save,
Import, Undo, Redo and Export. The list only shows actions that are available for
the current workspace. Use arrow keys to browse and Enter to run an action.

## What counts as an editing feature

An editing control is ready when it changes the workspace directly, supports undo
where applicable, survives project save/reopen, and feeds the final media exporter.
The editor runs locally; project portability does not require an account or sending
originals to a server.

The highest-value next workflows are masks and selective raster edits; vector
Boolean paths and typography controls; and multitrack video/audio with a reusable
vector title layer. Native PSD, AI and Premiere/After Effects project interchange,
third-party plug-ins, and studio-grade color management are separate projects.

### Drawing in Vector

Choose **Pencil** (P), then drag on the artboard. Switch to **Nodes** to edit the
stroke's smooth curve. Pencil draws vector strokes rather than raster paint.
A finger, a stylus, or a mouse can all draw. For pressure-sensitive raster strokes, switch to Photo → Brushes.

A same-page assistant can append an undoable batch of editable paths:

```js
const studio = window.JoshEditor;
await studio.switchMode('vector');
studio.draw({ layers: [
  { type: 'path', name: 'Ink', attrs: {
    d: 'M20 20 Q80 150 140 30', fill: 'none', stroke: '#142f47', 'stroke-width': 4
  }}
] });
```

The coordinates are in the current artboard. This appends paths without clearing
the canvas. Supported browser-native WebMCP can expose the same action as
`josh_studio_draw`; browser/agent support varies. The drawing action returns
counts, not project or media bytes, and it has no upload or remote URL input.


### Non-destructive folders and strokes in Photo

In **Layers**, create a folder to organize adjacent layers. Expand or collapse
the folder to tidy the stack. Pick the range from **This layer** on touch, or
Shift-click another layer on a keyboard-equipped device, then select **Group**.
A folder is organizational, not a new composite:
grouping does not change blending, order, source resolution, or the exported
picture. Use its visibility control to audition a whole set of layers, or
ungroup to return to the flat list.

Select a paint layer and choose **Select a stroke**. On phones, the artwork gets the room: tap a mark directly, zoom in for precision and drag to pan when zoomed. Choose **Edit stroke** after picking, or **Browse all strokes** to select by number.
Browse or pick a mark on the canvas, then edit its tip, color, size, flow or
grain, reorder it, or hide it. Undo works on these changes. Studio retains each mark’s coordinates, pressure and brush settings instead of
baking them into the photo. Groups do not create Photoshop Smart Objects, and
paint strokes are not SVG paths. The Photo canvas and exported image are
still raster. Save a native project to keep the original editable recipes.

### Hollow Forge brushes in Photo

Open `?mode=photo&tool=brush` or press **B**. Paint on an imported photo, or
choose **New canvas** for a transparent surface up to 4096 × 4096. The first
stroke adds a paint layer if you have not selected a visible one. Use **E** to
erase paint, not the photo underneath. The eraser guide marks your path until
release. Use **[** and **]** for diameter; **Esc** discards a pending stroke.
Save before replacing a photo. New canvas is undoable; opening another photo
or project starts fresh history.

**Pen dynamics** separates diameter and pigment response, with three pressure
curves, stabilization and a pen-lift taper. Pressure requires pen events from a
compatible device and browser. Fingers and mice do not simulate pressure.
Choose **Custom brush edge** to set hardness from a soft center-to-edge falloff
to a crisp, antialiased tip. Turn it off for the preset's original edge.
Hardness is stored with each new stroke; previous project marks render as before.
For layered painting, start with **4:5 portrait · Layers** (2048 × 2560) or
**Sketch** (1280 × 1600). A 4K canvas permits fewer independent full-size sources.
Texture is seeded at original pixel coordinates across three scales. The
preview is downsampled; export PNG at the document width to inspect native
detail. The layer supports normal Photo transforms, filters and blending.
Paint is 8-bit RGBA, not an imported ABR preset. Version 1 projects with
`blank-v1` and `paint-v1` sources require this build or newer.

```js
const studio = window.JoshEditor;
studio.switchMode('photo');
// Optional; replaces the photo workspace with a blank, undoable document.
studio.newCanvas({width:4096, height:4096});
studio.paint({newLayer:true, name:'Patina', strokes:[
  {preset:'moss', color:'#9bb182', size:184, flow:85, grain:92, seed:9,
   points:[[300,500,.15],[700,630,1],[1260,540,.05]]}
]});
```

Each call is one undo step. Use `charcoal`, `bristle`, `moss`, `ember`, `mist`,
`ink` or `erase`. Each point is [x, y, optional pressure 0–1] in the untransformed
paint layer. Optional fields: color #RRGGBB, size 1–512, flow 1–100, grain
0–100, sizePressure and flowPressure 0–100, optional hardness 0–100, integer seed 1–2147483647.
The API accepts calibrated samples; the live pen tool applies its response
curve, stabilizer and lift before saving them. No network access is needed.
Up to 512 strokes per call, 8192 samples per stroke and 4096 strokes per paint
source. A 36 MP document-wide image/paint budget (transparent base excluded),
240,000-point limit and bounded pixel-work budget protect project replay.
Wide and dense marks use that budget faster. History stores stroke data rather
than full bitmaps. Larger canvases need more local memory.
