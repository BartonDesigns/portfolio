// SPDX-License-Identifier: MIT
const commands = [
  ['open', 'Open project', 'project file load', 'Ctrl/⌘ O'],
  ['save', 'Save project', 'project file download', 'Ctrl/⌘ S'],
  ['import', 'Import media', 'file image svg clip add', ''],
  ['undo', 'Undo edit', 'history back', 'Ctrl/⌘ Z'],
  ['redo', 'Redo edit', 'history forward', 'Ctrl/⌘ Shift Z'],
  ['export', 'Export media', 'render image svg video download', ''],
  ['pencil', 'Pencil tool', 'draw sketch ink freehand', 'N'],
  ['photo', 'Switch to Photo', 'mode image raster', ''],
  ['vector', 'Switch to Vector', 'mode illustration svg', ''],
  ['board', 'Switch to Idea Board', 'mode canvas reference', ''],
  ['video', 'Switch to Video', 'mode timeline film', ''],
];

export function findCommands(query, extra = []) {
  const words = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return commands.concat(extra)
    .filter(([id, label, keywords, shortcut]) => words.every(word => `${id} ${label} ${keywords} ${shortcut}`.toLowerCase().includes(word)))
    .map(([id, label, , shortcut]) => ({ id, label, shortcut }));
}

export function mountCommands({root, trigger, mode, canOpen, editControl, modeControl, projectControl, extraCommands = () => [], extraAction = () => null}) {
  if (!root || !trigger) return;
  const input = root.querySelector('input');
  const list = root.querySelector('ul');
  const empty = root.querySelector('[data-empty]');
  let previous = null, closingToAction = false;
  const getTarget = id => ['open','save','import'].includes(id) ? projectControl(id)
    : ['photo','vector','video','board'].includes(id) ? modeControl(id) : editControl(id);
  const available = target => target && !target.disabled && !target.closest('[hidden]');

  function run(id) {
    const action = extraAction(id);
    const target = action ? null : getTarget(id);
    if ((!action && !available(target)) || !canOpen()) return;
    closingToAction = true;
    root.close();
    if (['photo','vector','video','board'].includes(id)) target.focus();
    else if (previous?.isConnected) previous.focus();
    if (action) action();
    else target.click();
  }
  function render() {
    const results = findCommands(input.value, extraCommands().filter(([id]) => extraAction(id)))
      .filter(({id}) => id !== mode() && (extraAction(id) || available(getTarget(id))));
    list.replaceChildren(...results.map(({id,label,shortcut}) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const name = document.createElement('span');
      name.textContent = label;
      button.append(name);
      if (shortcut) {
        const key = document.createElement('kbd');
        key.textContent = shortcut;
        button.append(key);
      }
      button.addEventListener('click', () => run(id));
      item.append(button);
      return item;
    }));
    empty.hidden = results.length !== 0;
  }
  function open() {
    if (root.open || !canOpen()) return;
    previous = document.activeElement;
    closingToAction = false;
    input.value = '';
    render();
    const hint = root.querySelector('.je-command-hint');
    if (hint) hint.textContent = mode() === 'photo'
      ? '↑ ↓ browse · Enter run · Esc close. Some shortcuts are reserved by your browser. Use this menu instead.'
      : '↑ ↓ to browse · Enter to run · Esc to close';
    root.showModal();
    input.focus();
  }
  trigger.addEventListener('click', open);
  root.querySelector('[data-close]').addEventListener('click', () => root.close());
  root.addEventListener('close', () => {
    if (!closingToAction && previous?.isConnected) previous.focus();
  });
  input.addEventListener('input', render);
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && event.target === input && input.value) {
      event.preventDefault();
      input.value = '';
      render();
      return;
    }
    if (event.key === 'Enter' && event.target === input && !event.isComposing) {
      event.preventDefault();
      list.querySelector('button')?.click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const buttons = [...list.querySelectorAll('button')];
    if (!buttons.length) return;
    event.preventDefault();
    const i = buttons.indexOf(document.activeElement);
    (event.key === 'ArrowDown' ? buttons[i + 1] ?? input
      : (i < 0 ? buttons.at(-1) : buttons[i - 1] ?? input)).focus();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || (event.ctrlKey && event.metaKey) || (!event.ctrlKey && !event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (!root.open && (event.target?.isContentEditable ||
      event.target?.closest?.('input,textarea,select,[contenteditable],[role="textbox"],[role="combobox"],dialog[open]'))) return;
    if (key === 'k' && !event.shiftKey) {
      if (!root.open && !canOpen()) return;
      event.preventDefault();
      if (root.open) root.close();
      else open();
      return;
    }
    if (root.open || !canOpen() || (key !== 'z' && (key !== 'y' || event.shiftKey))) return;
    // Keep native undo inside inputs and don't repeat a mode's own shortcut.
    if (event.target?.closest?.('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
    const edit = editControl(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    if (!available(edit)) return;
    event.preventDefault();
    edit.click();
  });
}
