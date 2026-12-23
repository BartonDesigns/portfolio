// SPDX-License-Identifier: MIT
// Only pages with an embedded project opt into local draft storage. The
// document ID and the last stored revision protect other projects and tabs.
export async function draftStore(key, vault) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('josh-studio-workspaces', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('drafts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = req.onblocked = () => reject(Error('Local draft storage is unavailable.'));
  });
  const read = (id=key) => new Promise((resolve, reject) => {
    const req = db.transaction('drafts').objectStore('drafts').get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const draft = await read();
  let revision = draft?.revision || 0;
  async function write(data) {
    const sealed = await vault.seal(data);
    return new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite');
      const store = tx.objectStore('drafts');
      const req = store.get(key);
      tx.oncomplete = () => { revision++; resolve(); };
      tx.onabort = () => reject(Error('Could not update your local draft. Save a project file before closing.'));
      req.onsuccess = () => {
        if ((req.result?.revision || 0) !== revision) {
          reject(Error('Another tab saved a newer draft. Download your copy before reloading.'));
          tx.abort(); return;
        }
        store.put({sealed, revision: revision + 1}, key);
      };
    });
  }
  // Read-only access lets a new collection incorporate or download an
  // earlier draft without changing that source's revision or ciphertext.
  return {
    project: draft ? await vault.read(draft.sealed) : null, write,
    has: id => new Promise((resolve,reject) => {
      const req = db.transaction('drafts').objectStore('drafts').count(id);
      req.onsuccess = () => resolve(!!req.result);
      req.onerror = () => reject(req.error);
    }),
    previous: async id => vault.read((await read(id)).sealed)
  };
}

export function trackDraft({store, snapshot, ready, indicator, report}) {
  let timer, dirty = false, saving = false, failed = false, prior;
  const label = message => { indicator.textContent = message; indicator.title = message; };
  // A steady stream of edits should not postpone the first save indefinitely.
  // Commit pointer and keyboard edits promptly, coalescing events from a click.
  let due = 0;
  const defer = (delay = 350) => {
    const next = performance.now() + delay;
    if (timer && next >= due) return;
    due = next;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; flush(); }, delay);
  };
  async function flush() {
    if (!dirty || failed || saving) return;
    if (!ready()) { defer(); return; }
    dirty = false; saving = true;
    try {
      const data = await snapshot();
      const serialized = JSON.stringify(data);
      if (serialized !== prior) await store.write(data);
      prior = serialized;
      if (!dirty) label('Saved locally');
    } catch (err) {
      if (err.message?.startsWith('Finish ') || !ready()) {
        // A pen path, crop or mask can span several interactions.
        label('Finish edit to save');
      } else {
        failed = true; label('Save a copy'); report(err);
      }
    } finally {
      saving = false;
      if (dirty && !failed) defer();
    }
  }
  function change(event) {
    if (failed) return;
    dirty = true; label('Saving locally…'); defer(event?.type === 'input' ? 350 : 80);
  }
  for (const event of ['input','change','click','pointerup','keyup','drop'])
    document.addEventListener(event, change, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);
  label(store.project ? 'Draft restored' : 'Local autosave');
  change.flush = async () => {
    clearTimeout(timer); timer = null;
    while (saving) await new Promise(resolve => setTimeout(resolve, 25));
    await flush();
    if (failed || dirty || indicator.textContent === 'Finish edit to save')
      throw Error('Finish your current edit and save a copy before locking.');
  };
  return change;
}
