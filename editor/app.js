// SPDX-License-Identifier: MIT
import { photo } from './photo.js?v=studio-fonts-1';
import { labelPhotoKeys, photoAction, photoCommands, photoKeydown, typing } from './photo-keys.js?v=studio-fluid-1';
import { vector } from './vector.js?v=studio-collection-1';
import { artboardZip } from './artboard-zip.js?v=studio-context-1';
import { mountArtboards } from './artboards.js?v=studio-context-1';
import { mountViewpoint } from './viewpoint.js?v=studio-context-1';
import { mountFonts } from './font-picker.js?v=studio-fonts-1';
import { mountFolders } from './folders.js?v=studio-fonts-1';
import { mountRamp } from './ramps.js?v=studio-fonts-1';
import { palettes, mountPalettes } from './palettes.js?v=studio-fonts-1';
import { mountMenu } from './menu.js?v=studio-context-1';
import { video } from './video.js?v=studio-fonts-1';
import { board } from './board.js?v=studio-fonts-1';
import { mountCommands } from './commands.js?v=studio-fonts-1';

const VERSION = 1;
const FORMAT = 'josh-studio';
const MAX_BYTES = 410 * 1024 * 1024; // Includes base64 overhead for the source media.
const modules = [photo, vector, video, board];
const projectPage = document.documentElement.dataset.project;
const supplement = document.documentElement.dataset.supplement;
const collection = supplement ? await import('./collection.js?v=studio-collection-1') : null;
let changed = () => {};
let workspaceName = projectPage;
const modes = modules.map(mod => mod.id);
const accept = {
  photo: '.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.heic,.heif',
  vector: '.svg,image/svg+xml,.ttf,.otf,.woff,.woff2',
  video: '.mp4,.webm,.mov,.m4v,.mkv,.ogv',
  board: ''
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

const vault = projectPage ? await (await import('./unlock.js?v=studio-fonts-1')).unlockPage(projectPage) : null;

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
  guard(modes.includes(id), 'Choose Photo, Vector, Video or Idea Board.');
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
        mountFonts, mountFolders, mountPalettes, mountViewpoint, mountArtboards, artboardZip, projectPage,
        mountDirectionPicker: collection?.mountDirectionPicker,
        pin: id => ui(() => pin(true, [id])),
        boardList: mode => panels.get(mode).editor.boardList(),
        boardPreview: (mode, id) => panels.get(mode).editor.boardPreview(id),
        boardSelect(mode, id) {
          if (panels !== live) return;
          ready(); select(mode); live.get(mode).editor.boardSelect(id);
        },
        mountRamp: (host, options) => mountRamp(host, { ...options, palettes }),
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
  importInput.multiple = id === 'video' || id === 'vector';
  const { mod } = live.get(id);
  byId('je-import').title = 'Import ' + mod.label + ': ' + mod.formats;
  byId('je-pin').hidden = id === 'board';
  if (id === 'board') byId('je-import').title = 'Add items from Photo, Vector or Video';
  status(mod.formats);
  live.get(id).editor.resume?.();
}
function select(id) {
  validMode(id);
  if (active !== id) {
    changed();
    live.get(active).editor.suspend?.();
    show(id);
  }
}
async function pin(linked = true, ids) {
  ready();
  const mode = active;
  const target = live.get('board').editor;
  if (mode === 'board') return target.choose();
  const rows = live.get(mode).editor.boardList();
  ids ??= rows.filter(row => row.selected).map(row => row.id);
  select('board');
  if (!ids.length) return target.choose();
  return target.add(mode, ids, linked);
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
  // v1 projects created before Idea Board remain readable.
  if (record(data.modes) && !Object.hasOwn(data.modes, 'board') && data.active !== 'board')
    data = {...data, modes: {...data.modes, board: {version: 1}}};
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
  workspaceName = projectPage || (typeof data.workspace==='string' && data.workspace.length<=100 ? data.workspace : undefined);
  dispose(previous);
  show(data.active);
  status('Project opened.');
  changed();
}
async function snapshot() {
  const data = { format: FORMAT, version: VERSION, active, modes: {} };
  if (workspaceName) data.workspace = workspaceName;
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
    if (projectPage) guard(data.workspace === projectPage,
      'Open other projects in the main editor. This page keeps a separate '+projectPage+' draft.');
    if (ask && !await confirmReplacement()) { status('Kept the current project.'); return; }
    status('Opening project…');
    // A downloaded, single-stack draft from the original release can be opened
    // directly on its project page without dropping the other two artboards.
    let project = data;
    if (collection && !data.modes.vector.artboards && data.modes.vector.folders?.length) {
      const current = await snapshot();
      const first = vault.starter().modes.vector.artboards[0];
      const additions = current.modes.vector.artboards?.filter(b => b.id !== first.id);
      if (additions?.length) {
        current.modes.vector.artboards = additions;
        const ids = new Set(additions.flatMap(b => ['artboard-'+b.id, ...b.layers.map(l => l.boardId),
          ...(b.folders||[]).map(f => 'group-'+f.id)]));
        current.modes.board.cards = (current.modes.board.cards||[]).filter(c => c.mode === 'vector' && ids.has(c.id));
      }
      project = collection.assembleCollection(vault.starter(), data, additions?.length ? current : null);
    }
    await restore(project);
    if (byId('je-recovery')) byId('je-recovery').hidden = true;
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
    download(file, (projectPage || 'Josh Studio') + '.josh.json');
    status('Project download started.');
  });
}
function importFiles(files, id = active) {
  return run('Importing…', async () => {
    const list = Array.from(files);
    guard(list.length && list.every(file => hasBrand(file, File, 'name')), 'Choose files to import.');
    select(id);
    guard(id !== 'board', 'Use Add items to bring sources onto the board.');
    await live.get(id).editor.importFiles(list);
    changed();
    status('Imported ' + list.length + (list.length === 1 ? ' file.' : ' files.'));
  });
}

// Only the active mode can be edited. Each module validates its own values.
const fields = {
  photo: ['exposure', 'contrast', 'highlights', 'shadows', 'warmth', 'tint', 'saturation', 'vibrance', 'vignette', 'crop', 'turn', 'flip', 'opacity', 'blend', 'x', 'y', 'scale', 'angle', 'visible', 'index', 'filter', 'strength', 'gradient'],
  vector: ['index', 'attrs', 'text', 'gradient', 'strokeGradient'],
  board: [],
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
  changed(); status('Adjustment applied.');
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
  changed(); status('Added ' + result.added + (result.added === 1 ? ' drawing path.' : ' drawing paths.'));
  return result;
}
function paint(payload) {
  ready();
  guard(active === 'photo', 'Switch to Photo to paint.');
  validateTree(payload);
  const result = live.get('photo').editor.paint(payload);
  changed(); status('Paint applied to layer.');
  return result;
}
function layerAction(action) {
  ready();
  guard(active === 'photo' && typeof action === 'string', 'Choose a Photo layer action.');
  const result = live.get('photo').editor.layerOp(action);
  changed(); status('Layer updated.');
  return result;
}
function paintMask(payload) {
  ready();
  guard(active === 'photo' && record(payload) && Object.keys(payload).length===1 &&
    Array.isArray(payload.strokes), 'Provide brush gestures for an active Photo layer mask.');
  validateTree(payload);
  const result = live.get('photo').editor.appendMask(payload.strokes);
  changed(); status('Layer mask updated.');
  return result;
}
function newCanvas(options) {
  ready();
  guard(active === 'photo', 'Switch to Photo for a new canvas.');
  validateTree(options);
  const result = live.get('photo').editor.newCanvas(options);
  changed(); return result;
}
function metadata() {
  return { version: VERSION, active, busy: busy || dialog.open, modes: [...modes] };
}
function switchMode(id) { ready(); select(id); return metadata(); }

// Public same-page API. Project objects contain source media and are never
// returned by the model-facing tools. Dedicated project pages store drafts locally.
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
byId('je-pin').onclick = () => ui(() => pin());
byId('je-import').onclick = () => ui(() => active === 'board' ? live.get('board').editor.choose() : choose(importInput));
byId('je-open').onclick = () => ui(() => choose(openInput));
byId('je-save').onclick = () => ui(downloadProject);
importInput.onchange = () => {
  if (importInput.files.length) ui(() => importFiles(importInput.files));
};
openInput.onchange = () => {
  if (openInput.files.length) ui(() => openProject(openInput.files[0], true));
};
const photoReady = () => live.get('photo')?.editor.shortcutsReady?.() ?? true;
const fontCommand = ['fonts', 'Choose font in Vector', 'text type typography Google Fonts import custom free', ''];
const photoIds = new Set(photoCommands.map(([id]) => id));
byId('je-commands').title = 'Search commands and shortcuts (Ctrl or ⌘ K, or ? in Photo)';
document.addEventListener('keydown', event => {
  if (busy || event.defaultPrevented || event.target.closest?.('.je-fonts') || typing(event) || dialog.open || byId('je-command-dialog').open) return;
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
  drop.textContent = 'Drop media, fonts or a Josh Studio project';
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

function recoveryNotice(text) {
  const bar = byId('je-recovery');
  if (!bar) return;
  bar.querySelector('span').textContent = text;
  bar.hidden = false;
  byId('je-dismiss-recovery').onclick = () => { bar.hidden = true; };
  const id = document.documentElement.dataset.resumeFolder;
  const button = byId('je-resume');
  button.hidden = !live.get('vector').editor.boardList().some(r => r.id === 'group-'+id);
  button.onclick = () => ui(() => {
    ready();
    select('vector');
    live.get('vector').editor.showDirection(id);
    bar.hidden = true;
  });
}

async function openWorkspace() {
  const { draftStore, trackDraft } = await import('./drafts.js?v=studio-collection-1');
  const indicator = document.querySelector('.je-local span');
  const starter = vault.starter;
  const key = document.documentElement.dataset.draftKey || projectPage;
  let store, original, recent, notice, warning, readFailed = false;
  try { store = await draftStore(key, vault); }
  catch { warning = 'Could not read local storage. Save a copy before leaving.'; }

  // Both prior slots remain read-only, including after Reset and after future
  // saves. Never use a fallback as an autosave if a draft could not be read.
  async function archive(id, control, suffix) {
    if (!store || !id || id === key) return null;
    try {
      if (!await store.has(id)) return null;
      const button = byId(control);
      if (button) {
        button.hidden = false;
        button.onclick = () => ui(async () => {
          const data = await store.previous(id);
          download(new Blob([JSON.stringify(data)], {type:'application/json'}), projectPage+suffix+'.josh.json');
        });
      }
      if (!store.project) return await parseProject(await store.previous(id));
    } catch {
      if (!store.project) readFailed = true;
    }
    return null;
  }
  if (collection) {
    original = await archive(projectPage, 'je-previous-draft', '-previous');
    recent = await archive(supplement, 'je-wordmarks-draft', '-wordmarks');
  }
  try {
    let data = store?.project;
    if (!data && collection) {
      data = collection.assembleCollection(starter(), original, recent);
      if (original || recent?.modes.vector.folders?.length) {
        notice = 'Restored your earlier draft from this browser. Your original backup is unchanged.';
      } else if (store) {
        notice = 'Loaded the original designs. No earlier 12-design draft was found in this browser.';
      }
    }
    await restore(await parseProject(data || starter()));
  } catch (err) {
    if (!store?.project && !original && !recent) throw err;
    readFailed = true;
    notice = '';
    // Preserve access to a large or highly customized original even if it
    // cannot be combined within the normal layer and media limits.
    try { await restore(await parseProject(original || recent || starter())); }
    catch { await restore(await parseProject(starter())); }
  }
  if (readFailed) {
    warning = 'A saved draft could not be restored in full. Autosave is paused to protect your copies. Download a backup before editing.';
    store = null;
  }
  if (store) {
    changed = trackDraft({store, snapshot, ready: () => !busy && !dialog.open, indicator, report});
    if (!store.project && (original || recent)) changed();
  } else {
    indicator.textContent = 'Save a copy';
    report(Error(warning));
  }
  if (notice && !warning) recoveryNotice(notice);
  byId('je-lock').onclick = () => ui(async () => {
    ready();
    if (store) {
      try { await changed.flush(); }
      catch (err) {
        if (!confirm('The latest changes could not be saved locally. Lock and lose those changes?')) return;
      }
    }
    else if (!confirm('Local storage is unavailable. Locking will close this copy. Continue?')) return;
    document.body.hidden = true;
    location.reload();
  });
  byId('je-reset-workspace').onclick = () => ui(() => openProject(starter(), true));
  status(warning || projectPage + ' · Solo a folder in Layers or select another artboard.');
}
try {
  live = stage();
  const startMode = new URLSearchParams(location.search).get('mode');
  if (projectPage) await run('Opening '+projectPage+'…', openWorkspace);
  else show(modes.includes(startMode) ? startMode : 'photo');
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
  extraCommands: () => [
    ...(active === 'photo' ? photoCommands : []), fontCommand,
    ...(active !== 'board' ? [['pin','Link selection to Idea Board','source','Ctrl/⌘ Shift B'],
      ['freeze','Copy snapshot to Idea Board','unlinked','']] : [])
  ],
  extraAction(id) {
    if (id === 'pin' || id === 'freeze') return () => ui(() => pin(id==='pin'));
    if (id === 'fonts') return () => ui(() => {
      select('vector');
      live.get('vector').editor.chooseFont();
    });
    return active === 'photo' && photoIds.has(id) && photoReady()
      ? photoAction(live.get('photo').root, id) : null;
  },
  editControl(action) {
    if (photoIds.has(action)) return null;
    const panel = live.get(active)?.root;
    if (active === 'board') return panel?.querySelector('[data-board="'+(action==='export'?'png':action)+'"]');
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

if (live.size) mountMenu({pin, active: () => active, editor: () => live.get(active)?.editor, run: ui, report});
