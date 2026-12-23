# Josh Studio

Josh Studio is a free, MIT-licensed browser editor for photos, vector artwork and video. No subscription, sign-in, server-side media processing, or third-party font or script is needed.

## Start editing

1. Pick **Photo**, **Vector**, **Video** or **Idea Board**.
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
- Project v1 uses `{ format: 'josh-studio', version: 1, active, modes: { photo, vector, video, board } }`. Fields inside each mode go through that mode’s validation.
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

Photo supports 8-bit RGBA and individual layer masks. Vector handles a subset
of SVG. There is no PSD or AI interchange, CMYK proofing, vector clipping mask
or third-party plug-in support.

### Recovering a collection

On a protected collection page, unlock in the same browser profile and on the same site where you edited. When a collection combines previous releases, it reads their local drafts and saves the combined project separately. The recovery notice distinguishes a restored local draft from the included designs. The footer offers downloads for each earlier draft found on this device. The direction menu selects artwork on the combined sheet and opens alternate studies separately. Choose All directions to return to the sheet. Each linked Idea Board card references its editable folder. Use Save to take a copy of the combined project before changing devices or clearing browser data.

### Protected project history and client review

Protected collections journal completed edits in the original IndexedDB database, encrypted with the unlocked project key. File → Version history previews the saved content of all four tabs. Older releases can be downloaded intact, and appear as integrated sheets for restoration. Automatic retention covers 30 recent changes plus up to 12 older versions spaced at least two minutes apart. The last 20 pre-replacement safety copies and named versions are kept separately. A stale tab or a storage error cannot commit a replacement without its safety copy. Browser data can still be cleared or evicted. Keep a separate downloaded backup.

Publishing requires a private link on the editing device. The encrypted review contains only the visible overview and its fonts. It includes all concept folders even while a study is soloed. Hide individual layers to exclude them. The review page uses the same password as the project. Share → Pause updates stops automatic publishing, and Publish now sends a new review manually. The public editor and downloadable source contain no publishing credential.

### Vector artboards

Use **Shift + O** to move and resize artboards or draw a new board in empty space. Shift constrains the drag. Alt/Option-drag duplicates a board. Clear **Move artwork** to leave the art in place. The plus control adds a blank artboard. The three-dot menu includes duplicate, rename, fit, reorder and delete. Use Ctrl/⌘ 0 for the active board and Ctrl/⌘ Shift 0 for all boards. Right-click a selection to move it between artboards.

Each board owns its folders, layer order and local view. Editable projects support up to 64 artboards and 1,500 layers in total. Existing single-board files retain their original structure until board settings change. Multi-board projects put the stacks in vector.artboards and share embedded fonts. Board, folder and layer IDs keep linked previews stable. SVG and PNG export the active board. File can also export all boards in a ZIP. Where a Viewpoint slider is available, the project keeps each path's offset editable and exports preserve its current position.

### Menus, fonts and folders

F10 focuses the top menus. Help → Keyboard shortcuts lists the bindings for the active workspace. In Vector use A for editable anchors, V for objects and Q for a lasso. Shift-click toggles a selection. Shift-drag a marquee to extend it. R rotates, S scales, E gives free transform and Shift E removes whole objects. The clipboard for object cut, copy and paste stays in the open project. Browser shortcuts can take priority over the page.

In Vector, right-click artwork or a layer to transform, arrange, align or recolor it. Right-click a selected object to keep the whole selection. Press **A** and right-click an anchor to edit points. Right-click a folder icon for **Solo**, **Duplicate folder** or **Link folder to Idea Board**. After copying artwork, right-click an empty spot on the artboard and choose **Paste here**.

With the artboard focused, press **Shift + F10** to open the context menu for your selection. Navigate with the arrow keys, press **Enter** to choose and **Esc** to go back or close the menu.

Choose Type → Choose font, or search for “font” in Commands. Select text or use T and set a font before placing it. The directory ships with the editor. The optional Google Fonts loader requests a style from fonts.googleapis.com and font binaries from fonts.gstatic.com. It matches Unicode ranges locally and does not put artwork text in requests. Exact-name lookup can reach new regular faces between catalog updates. For the directory snapshot and refresh command see google-fonts.NOTICE.txt. Local TTF, OTF, WOFF and WOFF2 uploads stay on the device. WOFF2 uses the filename to infer name and style. Each font may be up to 32 MiB. Embedded font data, including base64 overhead, has a 96 MiB workspace budget.

Project v1 has optional vector.folders and vector.fonts arrays. A layer's folder holds its folder ID. Save retains embedded fonts for all text layers, including hidden ones. Export flattens the visible stack and includes only its font resources. SVG uses data-only font rules generated by the editor. Those rules round-trip in Studio. Other SVG software may ignore embedded fonts. System font appearance depends on what is installed. Adding characters outside saved Google subsets can require a connection. Confirm you have embedding rights before sharing source files or SVGs.

Group a selection with Ctrl/⌘ G. Rename, lock or hide the folder in Layers. Solo hides other folders, leaving top-level layers alone. Ctrl/⌘ Shift G ungroups. F7 opens Layers. Press Z for click zoom, H for Hand or Space to pan temporarily. Use Ctrl/⌘ 0 to fit and F to toggle focus mode.

### Colors and gradients

Choose one of 50 palettes from the swatch strip. G sets up a vector gradient or creates a Photo gradient layer. Use a linear or radial ramp with two to 32 color stops, presets, a palette, drag handles and numeric controls. Vector supports separate fill and stroke ramps. The page API accepts `gradient` on supported Photo layers and Vector shapes, plus `strokeGradient` on Vector shapes. Each ramp has a type, angle in degrees, x and y percentages, scale from 10 to 300 and stops containing `at` (0 to 100) and a six-digit hex color. Studio SVG uses a restricted local gradient format that Studio can reopen. Radial fills follow the bounding box in Vector and a circular radius in Photo.

### Idea Board

The fourth tab is `board`. Choose Add items or send the current selection with the chain icon, Window menu or Ctrl/⌘ Shift B. Use the chain on a Vector folder to link all its contents. The broken chain freezes a preview. The solid chain reconnects a snapshot. Video cards show the midpoint of a trimmed clip. Links resolve by persistent source IDs whenever the board opens. If a source disappears the last preview stays available. Projects allow up to 96 cards and 64 MiB of encoded previews. Older v1 projects open with an empty board.

The standard editor keeps edits in memory until the project is saved. A dedicated password-protected workspace embeds encrypted starter data and stores an encrypted local draft in IndexedDB. Use HTTPS to unlock these pages. The downloadable project and exported artwork are unencrypted. The source ZIP contains only the general editor and its tests.

### Drawing in Vector

Use **Pen** (P) to place points. Drag as you place one to set a tangent.
Tap the first anchor to close, choose **Finish path** or press Enter to finish
open, and use Escape to cancel. Use **Pencil** (N) for a freehand path.
**Direct Selection** (A) lets you reposition anchors and handles, enter coordinates,
switch between corners and smooth points, split a segment or remove an anchor.
Hold Alt to break linked handles. Node editing supports up to 800 explicit
segments. Paths with unsupported commands such as arcs remain object-editable.
Fill and stroke have separate paint and opacity. Shift X swaps them. Choose
a cap, join, miter limit, dash pattern and offset. SVG preserves these settings.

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


### Line feel

Choose **Brushes** in Photo or **Pencil** in Vector. The line preview changes
with the controls. Each setting applies to your next gesture. Natural is the
default when you open the workspace.

- **Smooth** steadies wobbles for ink contours. Pencil makes cubic curves.
- **Natural** keeps small turns and applies light stabilization.
- **Rugged** adds irregular bends along the path. Photo also breaks up
  paint coverage at the edges. Pencil makes editable angular segments.

Set Smoothing and Roughness separately from 0 to 100. Set both to zero
to follow your hand directly. Grain controls paper texture independently.
Photo applies the same controls to masks and erasing. For mouse or finger
tapers, enable **Taper mouse and touch lines** in Pen dynamics.

The stabilizer uses distance along the gesture in screen pixels. It keeps
the start and lift fixed. Studio captures the settings at pointer down.
Photo stores the resulting geometry, pressure and texture seed. The paint
API accepts optional `roughness` from 0 to 100 for edge texture on supplied
points. Vector stores ordinary path geometry. Saved projects need no
pointer data from the original device.

### Raster painting and masks

Choose **+ Paint** in Layers and **Brush** (B) to paint onto a transparent
layer, or **Rasterize** to work directly on an image. Open
`?mode=photo&tool=brush` to start with Brushes. **New canvas** makes a
transparent document up to 4096 × 4096. Save your work before replacing it.

- Use Move (V) and **Auto-select** (Shift V) to select a layer from visible
  pixels. Ctrl or Command temporarily flips that preference. Create folders
  from adjacent layers using the range selector. Folders pass blending through.
- Try Soft round at low Flow. Repeated passes build to Brush opacity in
  one gesture. Lift to build further. Wet mix carries color from the active
  layer. **Sample** (I) or Alt-click picks the visible preview color instead.
  Use 1–9 or 0 for 10–100% opacity, Shift with those digits for flow, [ and ]
  for diameter, and Shift with the brackets for hardness. E erases on the
  active paint layer. Escape cancels the current gesture.
- **Add mask** (Shift M) creates a white layer mask. Hold Alt when clicking to
  start with black. Choose Hide or Reveal, or press X to switch. The eraser
  restores the mask's initial fill. View mask shows coverage. Use Done masking
  to return. Tap a mask thumbnail to edit it and Shift-click to bypass it.
  Adjust density and feather (0–64 document pixels) independently. Masks
  follow layer transforms and work on images, paint and adjustment layers.
- **Clip below** (Shift C) uses the base layer's transparency for the
  clipped layers above it in the same folder. **Lock alpha** (/) preserves
  the selected paint layer's transparency when recoloring it.
- **Rasterize** commits the selected source to lossless pixels while keeping
  its mask and adjustments. **Merge down** (Ctrl/Command E) bakes a compatible
  pair. **Merge visible copy** makes a paintable copy and hides the originals,
  preserving partial transparency. Undo restores the previous stack.
- Studio retains compact brush instructions for native project replay and
  can consolidate older paint into PNG pixels. Editing targets layers and
  masks. Export at document width for the full-resolution composite.

**Pen dynamics** separates diameter and pigment response, with three pressure
curves and a pen-lift taper. Pressure requires pen events from a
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
  {preset:'moss', color:'#9bb182', size:184, opacity:80, flow:35, mix:20, mode:'normal', grain:92, seed:9,
   points:[[300,500,.15],[700,630,1],[1260,540,.05]]}
]});
```

Each call is one undo step. Use `round`, `charcoal`, `bristle`, `moss`, `ember`, `mist`,
`ink` or `erase`. Each point is [x, y, optional pressure 0–1] in the untransformed
paint layer. Optional fields: color #RRGGBB, size 1–512, flow 1–100, grain
0–100, sizePressure and flowPressure 0–100, optional hardness 0–100, integer seed 1–2147483647.
The API accepts calibrated samples; the live pen tool applies its response
curve, stabilizer and lift before saving them. No network access is needed.
Use `opacity` and `mix` from 0 to 100. Brush `mode` supports `normal`,
`multiply`, `screen`, `overlay`, `darken`, `lighten`, `soft-light`,
`color-dodge`, `color-burn` and `difference`. Include opacity on new calls.
Earlier presets with no new blend fields use the legacy renderer for fidelity.

```js
studio.layerAction('revealAll');
studio.paintMask({strokes:[{
  preset:'round', color:'#000000', size:128, opacity:80, flow:50,
  points:[[360,470],[820,640]]
}]});
```

Other actions include `hideAll`, `maskToggle`, `maskRemove`, `maskInvert`,
`alphaLock`, `clip`, `rasterize`, `mergeDown` and `stamp`. These calls affect
the selected Photo layer. Masks take grayscale coverage. Black hides and
white reveals.

The limits are 512 gestures per call, 8,192 samples per gesture and 4,096
pending gestures per source or mask. Paint layers can automatically checkpoint
to PNG. Up to 24 layers share a 36 MP source budget, excluding the transparent
base. A 240,000-point cap and a work budget bound replay. Wide brushes consume
that budget faster. A large document may require merging or rasterizing earlier.

Run the tests with `node --test qa/*.test.mjs` and `python3 qa/release-check.py`.
The optional `@napi-rs/canvas` package enables the native pixel tests.
