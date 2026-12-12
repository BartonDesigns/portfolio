# Josh Studio

Josh Studio is a free, MIT-licensed browser editor for photos, vector artwork and video. No subscription, sign-in, server-side media processing, or third-party font or script is needed.

## Start editing

1. Pick **Photo**, **Vector**, or **Video**.
2. Choose **Import** or drop onto the workspace. Use the active mode's tools and export menu to make an output copy.
3. Choose **Save** to keep an editable Josh Studio project. **Open** brings it back, including its media and separate mode states. An exported image, SVG or video is not a replacement for the editable project.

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
- `apply(patch)` edits the active mode: photo uses numeric adjustments (for example, exposure and saturation); vector supports an object index plus editable attributes; video adjusts the selected clip’s in/out points, speed or volume. Explicitly switch modes before making edits. Check capability and error responses in the open browser.
- In browsers that support WebMCP, page-local tools can inspect status, switch mode, and apply an edit. They do not receive project or media bytes.

## Run locally or self-host

Extract `source.zip`, then serve the extracted folder with any static web server. For example, run `python3 -m http.server 8000` in that directory and open `http://localhost:8000/`. Use HTTP(S), not `file://`, so the browser can load ES modules. Hosting the files under a directory such as `/editor/` works without a bundler or backend.

Copyright © 2026 Josh Barton. See [LICENSE](./LICENSE).
