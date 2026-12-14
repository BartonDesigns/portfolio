// SPDX-License-Identifier: MIT
// Photo-only shortcuts, routed through the same controls as touch and mouse.
// The unmodified alternatives are useful where a browser reserves Ctrl/Cmd.
export const photoCommands = [
  ['brush', 'Brush tool', 'paint draw pen', 'B'],
  ['sample', 'Sample canvas color', 'eyedropper visible brush', 'I'],
  ['eraser', 'Eraser tool', 'paint erase', 'E'],
  ['move', 'Move layer', 'transform position', 'V'],
  ['pan', 'Hand tool', 'pan zoom', 'H'],
  ['crop', 'Crop canvas', 'trim', 'C'],
  ['newPaint', 'New paint layer', 'add blank brush', 'Shift N'],
  ['duplicate', 'Duplicate layer', 'copy', 'Ctrl/⌘ J'],
  ['group', 'Group layers', 'folder', 'Ctrl/⌘ G'],
  ['ungroup', 'Ungroup layers', 'folder', 'Ctrl/⌘ Shift G'],
  ['mask', 'Add or edit layer mask', 'hide reveal paint', 'Shift M'],
  ['clip', 'Toggle clipping to base', 'clip below layer', 'Shift C'],
  ['alphaLock', 'Lock or unlock transparency', 'lock alpha pixels', '/'],
  ['mergeDown', 'Merge down', 'layers pixels', 'Ctrl/⌘ E'],
  ['stamp', 'Merge visible copy', 'combine layers preserve originals', ''],
  ['rasterize', 'Rasterize layer', 'convert to paintable pixels', ''],
  ['autoSelect', 'Auto-select layer', 'pick visible pixel move canvas', 'Shift V'],
  ['up', 'Bring layer forward', 'up arrange', 'Ctrl/⌘ ]'],
  ['down', 'Send layer backward', 'down arrange', 'Ctrl/⌘ ['],
  ['zoomIn', 'Zoom in', 'magnify', '+'],
  ['zoomOut', 'Zoom out', 'reduce', '−'],
  ['zoom', 'Fit canvas', 'zoom reset', '0'],
  ['smaller', 'Decrease brush size', 'diameter paint', '['],
  ['larger', 'Increase brush size', 'diameter paint', ']'],
  ['softer', 'Soften brush edge', 'hardness paint', 'Shift ['],
  ['harder', 'Harden brush edge', 'hardness paint', 'Shift ]'],
  ['flowLow', 'Brush flow 10%', 'pigment paint', 'Shift 1'],
  ['flowFull', 'Brush flow 100%', 'pigment paint', 'Shift 0']
];

const layerActions = new Set(['group','ungroup','duplicate','up','down','mask','clip','alphaLock','mergeDown','rasterize','stamp']);
const repeated = new Set(['smaller','larger','softer','harder','up','down','zoomIn','zoomOut']);
const button = (panel, id) => panel.querySelector('[data-b="' + id + '"]');
const editing = 'input,textarea,select,[contenteditable],[role="textbox"],[role="combobox"],dialog[open]';
export const typing = event => event.isComposing || event.keyCode === 229 ||
  event.target?.isContentEditable || !!event.target?.closest?.(editing);

export function photoKey(event) {
  if (event.defaultPrevented || typing(event) || event.altKey || (event.ctrlKey && event.metaKey)) return;
  const key = event.key.toLowerCase();
  const bracket = event.code === 'BracketLeft' || key === '[' || key === '{' ? -1 :
    event.code === 'BracketRight' || key === ']' || key === '}' ? 1 : 0;
  if (event.metaKey || event.ctrlKey) {
    if (key === 'g') return event.shiftKey ? 'ungroup' : 'group';
    if (event.shiftKey) return;
    if (bracket) return bracket > 0 ? 'up' : 'down';
    if (key === 'e') return 'mergeDown';
    if (key === 'j') return 'duplicate';
    return;
  }
  if (bracket) return event.shiftKey ? (bracket > 0 ? 'harder' : 'softer') :
    (bracket > 0 ? 'larger' : 'smaller');
  if (key === '?') return 'help';
  if (key === '+') return 'zoomIn';
  if (event.shiftKey) {
    if (key === 'n') return 'newPaint';
    if (key === 'v') return 'autoSelect';
    if (key === 'c') return 'clip';
    if (key === 'm') return 'mask';
    if (/^Digit[0-9]$/.test(event.code)) return 'flow' + (Number(event.code.at(-1)) || 10);
    return;
  }
  switch (key) {
    case 'i': return 'sample';
    case '/': return 'alphaLock';
    case 'h': return 'pan';
    case 'c': return 'crop';
    case 'v': return 'move';
    case 'b': return 'brush';
    case 'e': return 'eraser';
    case '0': return 'zoom';
    case '=': return 'zoomIn';
    case '-': return 'zoomOut';
  }
}

function brushControl(panel, id) {
  const amount = id === 'harder' || id === 'larger' ? 1 : -1;
  const name = id.startsWith('flow') ? 'flow' : id === 'smaller' || id === 'larger' ? 'size' : 'hardness';
  const input = panel.querySelector('[data-brush="' + name + '"]');
  const custom = panel.querySelector('input.jp-custom-edge');
  if (!input || (name === 'hardness' && !custom)) return null;
  return () => {
    if (name === 'hardness' && !custom.checked) {
      custom.checked = true;
      custom.dispatchEvent(new Event('change', {bubbles:true}));
    }
    const next = name === 'hardness' ? Number(input.value) + amount * 25 :
      name === 'size' ? Math.round(Number(input.value) * (amount > 0 ? 1.25 : .8) + amount) :
      id === 'flowLow' ? 10 : id === 'flowFull' ? 100 : Number(id.slice(4)) * 10;
    input.value = String(Math.min(Number(input.max), Math.max(Number(input.min), next)));
    input.dispatchEvent(new Event('input', {bubbles:true}));
  };
}

// Resolve again for every activation. A project open replaces the whole panel.
export function photoAction(panel, id) {
  const brush = button(panel, 'brush');
  if (!brush || brush.disabled) return;
  const isInk = id === 'brush' || id === 'eraser';
  if (['larger','smaller','harder','softer'].includes(id) || id.startsWith('flow')) {
    if (brush.getAttribute('aria-pressed') !== 'true') return;
    return brushControl(panel, id);
  }
  const target = button(panel, id);
  if (!target || target.disabled) return;
  if (id === 'sample' && target.hidden) return;
  if (isInk) return () => {
    brush.click();
    const eraser = button(panel, 'eraser');
    if ((id === 'eraser') !== (eraser.getAttribute('aria-pressed') === 'true')) eraser.click();
  };
  return () => {
    if (layerActions.has(id) && target.closest('[hidden]')) panel.querySelector('[data-tab="0"]')?.click();
    if (id === 'newPaint') brush.click();
    if (id === 'pan' && target.getAttribute('aria-pressed') === 'true') return;
    target.click();
  };
}

export function photoKeydown(event, panel, ready, help) {
  if (event.defaultPrevented || typing(event) || event.altKey || event.ctrlKey && event.metaKey) return;
  if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
      !event.target?.closest?.('button,a,summary') && panel.querySelector('.jp-cropping')?.hidden === false) {
    event.preventDefault();
    if (!event.repeat) button(panel, 'commit')?.click();
    return;
  }
  if (!ready) return;
  const id = photoKey(event);
  if (!id) return;
  const action = id === 'help' ? help : photoAction(panel, id);
  // Avoid accidental back/forward navigation at the ends of the layer stack.
  if (!action && !(['up','down'].includes(id) && button(panel,id))) return;
  event.preventDefault();
  if (action && (!event.repeat || repeated.has(id))) action();
}

export function labelPhotoKeys(panel) {
  for (const [id,label,,shortcut] of photoCommands) {
    const target = button(panel, id);
    if (!target || !shortcut) continue;
    target.title = label + ' (' + shortcut + ')';
    const combo = shortcut.replaceAll(' ', '+');
    target.setAttribute('aria-keyshortcuts', combo.includes('Ctrl/⌘')
      ? combo.replace('Ctrl/⌘', 'Control') + ' ' + combo.replace('Ctrl/⌘', 'Meta')
      : combo.replace('−', '-').replace(/^\+$/, 'Shift+='));
  }
  for (const [id, hint] of [['opacity','1–9 or 0 (100%)'], ['size','[ / ]'], ['hardness','Shift + [ / ]'], ['flow','Shift + 1–9 or 0 (100%)']]) {
    const input = panel.querySelector('[data-brush="' + id + '"]');
    if (input) input.title = hint;
  }
}
