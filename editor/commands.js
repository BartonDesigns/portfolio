// SPDX-License-Identifier: MIT
const commands = [
  ['open', 'Open project', 'project file load', 'Ctrl/⌘ O'],
  ['save', 'Save project', 'project file download', 'Ctrl/⌘ S'],
  ['import', 'Import media', 'file image svg clip add', ''],
  ['undo', 'Undo edit', 'history back', 'Ctrl/⌘ Z'],
  ['redo', 'Redo edit', 'history forward', 'Ctrl/⌘ Shift Z'],
  ['export', 'Export media', 'render image svg video download', ''],
  ['pencil', 'Pencil tool', 'draw sketch ink freehand', 'P'],
  ['photo', 'Switch to Photo', 'mode image raster', ''],
  ['vector', 'Switch to Vector', 'mode illustration svg', ''],
  ['video', 'Switch to Video', 'mode timeline film', ''],
];

export function findCommands(query) {
  const words = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return commands
    .filter(([id, label, keywords]) => words.every(word => `${id} ${label} ${keywords}`.toLowerCase().includes(word)))
    .map(([id, label, , shortcut]) => ({ id, label, shortcut }));
}

export function mountCommands({root, trigger, mode, canOpen, editControl, modeControl, projectControl}) {
  if (!root || !trigger) return;
  const input = root.querySelector('input');
  const list = root.querySelector('ul');
  const empty = root.querySelector('[data-empty]');
  let previous = null, closingToAction = false;
  const getTarget = id => ['open','save','import'].includes(id) ? projectControl(id)
    : ['photo','vector','video'].includes(id) ? modeControl(id) : editControl(id);
  const available = target => target && !target.disabled && !target.closest('[hidden]');

  function run(id) {
    const target = getTarget(id);
    if (!available(target) || !canOpen()) return;
    closingToAction = true;
    root.close();
    if (['photo','vector','video'].includes(id)) target.focus();
    else if (previous?.isConnected) previous.focus();
    target.click();
  }
  function render() {
    const results = findCommands(input.value)
      .filter(({id}) => id !== mode() && available(getTarget(id)));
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
    if (event.defaultPrevented || event.isComposing || event.altKey || (!event.ctrlKey && !event.metaKey)) return;
    const key = event.key.toLowerCase();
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
