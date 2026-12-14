// SPDX-License-Identifier: MIT
import { photo } from './photo.js?v=studio-20261214-layer-paint';
import { labelPhotoKeys, photoAction, photoCommands, photoKeydown, typing } from './photo-keys.js?v=studio-20261214-layer-paint';
import { vector } from './vector.js?v=studio-20261214-layer-paint';
import { video } from './video.js?v=studio-20261214-layer-paint';
import { mountCommands } from './commands.js?v=studio-20261214-layer-paint';

const VERSION = 1;
const FORMAT = 'josh-studio';
const MAX_BYTES = 410 * 1024 * 1024; // Includes base64 overhead for the source media.
const modules = [photo, vector, video];
const modes = modules.map(mod => mod.id);
const accept = {
  photo: '.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.heic,.heif',
  vector: '.svg,image/svg+xml',
  video: '.mp4,.webm,.mov,.m4v,.mkv,.ogv'
};
const byId = id => document.getElementById(id);
const workspace = byId('je-workspace');
const tabs = [...document.querySelectorAll('.je-tabs [role=tab]')];
const openInput = byId('je-project-file');
const importInput = byId('je-media-files');
const dialog = byId('je-confirm');
const alertBox = byId('je-alert');
const drop = byId('je-drop');
let live = new Map();
let active = 'photo';
let busy = false;

function status(message) {
  const el = byId('je-status');
  el.title = el.textContent = String(message).slice(0, 300);
}
function report(error) {
  const message = (error?.message || 'The operation failed. Try a different file.').slice(0, 260);
  alertBox.querySelector('span').textContent = message;
  alertBox.hidden = false;
  status(message);
}
function guard(condition, message) {
  if (!condition) throw new Error(message);
}
function validMode(id) {
  guard(modes.includes(id), 'Choose Photo, Vector or Video.');
}
function download(blob, filename) {
  guard(blob instanceof Blob && blob.size, 'There is nothing to download.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = String(filename).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
  document.body.append(a);
  try { a.click(); }
  finally { a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
}

// A second set of panels can be mounted offscreen while a project is validated.
// Their status messages and download controls stay disconnected until commit.
function dispose(panels) {
  for (const { editor, root } of panels.values()) {
    try { editor?.destroy(); } catch { /* Always release the remaining panels. */ }
    root.remove();
  }
  panels.clear();
}
function stage() {
  const panels = new Map();
  try {
    for (const mod of modules) {
      const root = document.createElement('section');
      root.className = 'je-panel';
      root.dataset.staged = '';
      root.inert = true;
      root.setAttribute('role', 'tabpanel');
      root.setAttribute('aria-labelledby', 'tab-' + mod.id);
      workspace.append(root);
      const entry = { root, mod };
      panels.set(mod.id, entry);
      entry.editor = mod.mount(root, {
        status(message) {
          if (panels === live && active === mod.id) status(message);
        },
        download(blob, name) {
          if (panels === live) return download(blob, name);
        }
      });
      if (mod.id === 'photo') labelPhotoKeys(root);
    }
    return panels;
  } catch (err) {
    dispose(panels);
    throw err;
  }
}
function show(id) {
  active = id;
  for (const [key, { root }] of live) {
    root.id = 'panel-' + key;
    root.hidden = key !== id;
    root.inert = key !== id;
    delete root.dataset.staged;
  }
  for (const tab of tabs) {
    const selected = tab.dataset.mode === id;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  importInput.accept = accept[id];
  importInput.multiple = id === 'video';
  const { mod } = live.get(id);
  byId('je-import').title = 'Import ' + mod.label + ': ' + mod.formats;
  status(mod.formats);
}
function select(id) {
  validMode(id);
  if (active !== id) {
    live.get(active).editor.suspend?.();
    show(id);
  }
}
function ready() {
  guard(!busy && !dialog.open, 'Finish the current operation first.');
}
async function run(message, action) {
  ready();
  busy = true;
  alertBox.hidden = true;
  workspace.inert = true;
  workspace.setAttribute('aria-busy', 'true');
  const bar = document.querySelector('.je-bar');
  bar.inert = true;
  status(message);
  try { return await action(); }
  catch (error) { status('Operation not completed.'); throw error; }
  finally {
    workspace.inert = false;
    bar.inert = false;
    workspace.removeAttribute('aria-busy');
    busy = false;
  }
}

function record(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}
// Same-origin preview frames have different JS constructors. Use native
// getters to verify File and Blob brands across those realms.
function hasBrand(value, type, key) {
  try {
    Object.getOwnPropertyDescriptor(type.prototype, key).get.call(value);
    return true;
  } catch { return false; }
}
function validateTree(value, depth = 0) {
  guard(depth <= 24, 'The project is too deeply nested.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') { guard(Number.isFinite(value), 'Invalid number.'); return; }
  guard(typeof value === 'object', 'Expected JSON data.');
  const proto = Object.getPrototypeOf(value);
  const plain = Array.isArray(value) || proto === null ||
    (Object.getPrototypeOf(proto) === null && Object.prototype.toString.call(value) === '[object Object]');
  guard(plain, 'Only plain JSON data is supported.');
  for (const key of Object.keys(value)) {
    guard(!['__proto__', 'constructor', 'prototype'].includes(key), 'Unsupported project property.');
    validateTree(value[key], depth + 1);
  }
}
async function parseProject(input) {
  let data = input;
  if (hasBrand(input, Blob, 'size')) {
    guard(input.size <= MAX_BYTES, 'Project files must be 410 MiB or smaller.');
    try { data = JSON.parse(await input.text()); }
    catch { throw new Error('This is not a readable Josh Studio project file.'); }
  }
  guard(record(data) && data.format === FORMAT && data.version === VERSION,
    'Open a version 1 Josh Studio project (.josh.json). Use Import for individual files.');
  validMode(data.active);
  guard(record(data.modes) && Object.keys(data.modes).length === modes.length &&
    modes.every(id => record(data.modes[id]) && data.modes[id].version === 1),
    'This project must contain photo, vector and video data.');
  validateTree(data);
  return data;
}
async function restore(data) {
  live.get(active).editor.suspend?.();
  const next = stage();
  try {
    for (const id of modes) await next.get(id).editor.load(data.modes[id]);
  } catch (error) {
    dispose(next);
    throw error;
  }
  const previous = live;
  live = next;
  dispose(previous);
  show(data.active);
  status('Project opened.');
}
async function snapshot() {
  const data = { format: FORMAT, version: VERSION, active, modes: {} };
  for (const [id, { editor }] of live) data.modes[id] = await editor.save();
  return data;
}
function confirmReplacement() {
  return new Promise(resolve => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'replace'), { once: true });
    dialog.showModal();
  });
}
function openProject(input, ask = false) {
  return run('Checking project…', async () => {
    const data = await parseProject(input);
    if (ask && !await confirmReplacement()) { status('Kept the current project.'); return; }
    status('Opening project…');
    await restore(data);
  });
}
function saveProject() {
  return run('Preparing project…', async () => {
    const project = await snapshot();
    status('Project snapshot ready.');
    return project;
  });
}
function downloadProject() {
  return run('Preparing project…', async () => {
    const file = new Blob([JSON.stringify(await snapshot())], { type: 'application/json' });
    guard(file.size <= MAX_BYTES, 'This project exceeds 410 MiB. Reduce the source media before saving.');
    download(file, 'Josh Studio.josh.json');
    status('Project download started.');
  });
}
function importFiles(files, id = active) {
  return run('Importing…', async () => {
    const list = Array.from(files);
    guard(list.length && list.every(file => hasBrand(file, File, 'name')), 'Choose files to import.');
    select(id);
    await live.get(id).editor.importFiles(list);
    status('Imported ' + list.length + (list.length === 1 ? ' file.' : ' files.'));
  });
}

// Only the active mode can be edited. Each module validates its own values.
const fields = {
  photo: ['exposure', 'contrast', 'highlights', 'shadows', 'warmth', 'tint', 'saturation', 'vibrance', 'vignette', 'crop', 'turn', 'flip', 'opacity', 'blend', 'x', 'y', 'scale', 'angle', 'visible', 'index', 'filter', 'strength'],
  vector: ['index', 'attrs', 'text'],
  video: ['in', 'out', 'speed', 'volume', 'motion']
};
function apply(patch) {
  ready();
  guard(record(patch) && Object.keys(patch).length &&
    Object.keys(patch).every(k => fields[active].includes(k)), 'Invalid adjustment for this mode.');
  validateTree(patch);
  const editor = live.get(active).editor;
  guard(typeof editor.apply === 'function', 'Adjustments unavailable in this mode.');
  editor.apply(patch);
  status('Adjustment applied.');
}
// Drawings add validated paths to the active artboard. No URL, file, media
// bytes, existing layer content, or arbitrary code are exposed by this API.
function draw(payload) {
  ready();
  guard(active === 'vector', 'Switch to Vector to draw.');
  guard(record(payload) && Object.keys(payload).length === 1 &&
    Array.isArray(payload.layers) && payload.layers.length > 0 &&
    payload.layers.length <= 1500, 'Provide between 1 and 1,500 drawing paths.');
  validateTree(payload);
  const editor = live.get('vector').editor;
  guard(typeof editor.draw === 'function', 'Drawing is unavailable in this build.');
  const result = editor.draw(payload);
  status('Added ' + result.added + (result.added === 1 ? ' drawing path.' : ' drawing paths.'));
  return result;
}
function paint(payload) {
  ready();
  guard(active === 'photo', 'Switch to Photo to paint.');
  validateTree(payload);
  const result = live.get('photo').editor.paint(payload);
  status('Paint applied to layer.');
  return result;
}
function layerAction(action) {
  ready();
  guard(active === 'photo' && typeof action === 'string', 'Choose a Photo layer action.');
  const result = live.get('photo').editor.layerOp(action);
  status('Layer updated.');
  return result;
}
function paintMask(payload) {
  ready();
  guard(active === 'photo' && record(payload) && Object.keys(payload).length===1 &&
    Array.isArray(payload.strokes), 'Provide brush gestures for an active Photo layer mask.');
  validateTree(payload);
  const result = live.get('photo').editor.appendMask(payload.strokes);
  status('Layer mask updated.');
  return result;
}
function newCanvas(options) {
  ready();
  guard(active === 'photo', 'Switch to Photo for a new canvas.');
  validateTree(options);
  return live.get('photo').editor.newCanvas(options);
}
function metadata() {
  return { version: VERSION, active, busy: busy || dialog.open, modes: [...modes] };
}
function switchMode(id) { ready(); select(id); return metadata(); }

// Public same-page API. Project objects contain source media and are never
// returned by the model-facing tools. No network endpoint or storage is used.
function exposeAPI() {
  window.JoshEditor = Object.freeze({
    version: VERSION, status: metadata, switchMode, apply, draw, paint, paintMask, layerAction, newCanvas,
    importFiles: files => importFiles(files),
    saveProject, downloadProject, openProject: data => openProject(data)
  });
  const context = document.modelContext || navigator.modelContext;
  if (typeof context?.registerTool !== 'function') return;
  const mode = { type: 'string', enum: [...modes] };
  function register(name, description, properties, perform, readOnly = false) {
    try {
      context.registerTool({
        name, description,
        inputSchema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
        annotations: { readOnlyHint: readOnly },
        async execute(args) {
          try {
            const result = perform(args);
            return { content: [{ type: 'text', text: JSON.stringify(result ?? metadata()) }] };
          } catch {
            return { isError: true, content: [{ type: 'text', text: 'Check the active mode and tool input.' }] };
          }
        }
      });
    } catch { /* The editor does not rely on experimental tool support. */ }
  }
  register('josh_studio_status', 'Get editor mode, version and availability only.', {}, () => {}, true);
  register('josh_studio_switch', 'Switch the visible Josh Studio editor without clearing work.', { mode },
    args => switchMode(args.mode));
  register('josh_studio_apply',
    'Adjust the current selection only. Photo: exposure (-3 to 3), contrast, highlights, shadows, warmth, tint, saturation, vibrance or vignette (-100 to 100), turn (0 to 3), flip (boolean), crop [x,y,width,height]. Vector: attrs object, optional layer index (bottom=0) or text. Video: selected clip in/out seconds, speed or volume (0 to 1).',
    { mode, patch: { type: 'object', minProperties: 1 } }, args => {
      guard(args.mode === active, 'Switch mode first.');
      apply(args.patch);
    });
  register('josh_studio_draw',
    'Add editable SVG paths as one undoable Vector edit. Switch to Vector first. Use artboard coordinates, plain fills and strokes, and path commands M L H V C S Q T Z (lowercase supported). No external resources.',
    { layers: { type: 'array', minItems: 1, maxItems: 1500, items: {
      type: 'object', required: ['type','attrs'], additionalProperties: false,
      properties: { type: { type: 'string', enum: ['path'] }, name: { type:'string', maxLength:100 },
        attrs: { type:'object', required:['d'], additionalProperties:false, properties:{
          d:{type:'string', maxLength:200000}, fill:{type:'string'}, stroke:{type:'string'},
          'stroke-width':{type:'number',minimum:0}, opacity:{type:'number',minimum:0,maximum:1},
          'fill-opacity':{type:'number',minimum:0,maximum:1}, 'stroke-opacity':{type:'number',minimum:0,maximum:1},
          'fill-rule':{type:'string',enum:['nonzero','evenodd']},
          'stroke-miterlimit':{type:'number',minimum:1},
          'stroke-dasharray':{type:'string',maxLength:1024},
          'stroke-dashoffset':{type:'number'},
          'stroke-linecap':{type:'string',enum:['butt','round','square']},
          'stroke-linejoin':{type:'string',enum:['round','bevel','miter']},
        }},
      },
    }} }, draw);
}

// UI actions share the same guarded implementation as the public API.
function ui(action) {
  alertBox.hidden = true;
  try { Promise.resolve(action()).catch(report); } catch (error) { report(error); }
}
function choose(input) { ready(); input.value = ''; input.click(); }
for (const tab of tabs) {
  tab.onclick = () => ui(() => switchMode(tab.dataset.mode));
  tab.onkeydown = event => {
    const i = tabs.indexOf(tab);
    const keys = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const target = tabs[keys[event.key]];
    target.click();
    byId('tab-' + active).focus();
  };
}
byId('je-alert').querySelector('button').onclick = () => { alertBox.hidden = true; };
byId('je-cancel').onclick = () => dialog.close('cancel');
byId('je-replace').onclick = () => dialog.close('replace');
byId('je-import').onclick = () => ui(() => choose(importInput));
byId('je-open').onclick = () => ui(() => choose(openInput));
byId('je-save').onclick = () => ui(downloadProject);
importInput.onchange = () => {
  if (importInput.files.length) ui(() => importFiles(importInput.files));
};
openInput.onchange = () => {
  if (openInput.files.length) ui(() => openProject(openInput.files[0], true));
};
const photoReady = () => live.get('photo')?.editor.shortcutsReady?.() ?? true;
const photoIds = new Set(photoCommands.map(([id]) => id));
byId('je-commands').title = 'Search commands and shortcuts (Ctrl or ⌘ K, or ? in Photo)';
document.addEventListener('keydown', event => {
  if (busy || event.defaultPrevented || typing(event) || dialog.open || byId('je-command-dialog').open) return;
  if (active === 'photo' && live.has('photo')) {
    photoKeydown(event, live.get('photo').root, photoReady(), () => byId('je-commands').click());
    if (event.defaultPrevented || !photoReady()) return;
  }
  if (event.key === 'Escape') { alertBox.hidden = true; drop.hidden = true; }
  if (!!event.ctrlKey === !!event.metaKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
  const key = event.key.toLowerCase();
  if (key !== 's' && key !== 'o') return;
  event.preventDefault();
  if (!busy) byId(key === 's' ? 'je-save' : 'je-open').click();
});

function fileKind(file) {
  const ext = '.' + file.name.toLowerCase().split('.').pop();
  if (ext === '.json') return 'project';
  return modes.find(id => accept[id].split(',').includes(ext)) || active;
}
window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  if (busy) return;
  drop.textContent = 'Drop media or a Josh Studio project';
  drop.hidden = false;
});
window.addEventListener('dragleave', event => {
  if (!event.relatedTarget) drop.hidden = true;
});
window.addEventListener('drop', event => {
  drop.hidden = true;
  const files = Array.from(event.dataTransfer.files);
  if (!files.length) return;
  event.preventDefault();
  if (busy) return;
  ui(() => {
    const kind = fileKind(files[0]);
    guard(files.every(file => fileKind(file) === kind), 'Drop one type of media at a time.');
    if (kind !== 'project') return importFiles(files, kind);
    guard(files.length === 1, 'Open one project at a time.');
    return openProject(files[0], true);
  });
});

try {
  live = stage();
  const startMode = new URLSearchParams(location.search).get('mode');
  show(modes.includes(startMode) ? startMode : 'photo');
  if (active === 'photo' && new URLSearchParams(location.search).get('tool') === 'brush')
    live.get('photo').root.querySelector('[data-b="brush"]').click();
  byId('je-start').remove();
  exposeAPI();
} catch (error) {
  byId('je-start').textContent = 'Could not open Josh Studio. Reload the page to try again.';
  report(error);
}

// Use the same buttons and validation paths as pointer users, not parallel editing logic.
mountCommands({
  root: byId('je-command-dialog'), trigger: byId('je-commands'),
  mode: () => active,
  canOpen: () => live.size === modes.length && !busy && !dialog.open && (active !== 'photo' || photoReady()),
  extraCommands: () => active === 'photo' ? photoCommands : [],
  extraAction: id => active === 'photo' && photoIds.has(id) && photoReady()
    ? photoAction(live.get('photo').root, id) : null,
  editControl(action) {
    if (photoIds.has(action)) return null;
    const panel = live.get(active)?.root;
    if (action === 'pencil')
      return active === 'vector' ? panel?.querySelector('button[data-tool="Pencil"]') : null;
    const attr = active === 'photo' ? 'data-b' : active === 'vector' ? 'data-c' : null;
    const button = panel?.querySelector(attr
      ? `button[${attr}="${active === 'vector' && action === 'export' ? 'svg' : action}"]`
      : `button[data-${action}]`);
    if (active === 'photo' && action === 'export' && (!button || button.closest('[hidden]')))
      return panel?.querySelector('button[data-b="exportTab"]');
    return button;
  },
  modeControl(id) { return byId('tab-' + id); },
  projectControl(id) { return byId('je-' + id); },
});
