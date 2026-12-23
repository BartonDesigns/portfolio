// SPDX-License-Identifier: MIT
// The static host only holds authenticated ciphertext. This page has no
// password endpoint or client-side password comparison.
const encoder = new TextEncoder();
const bytes = text => Uint8Array.from(atob(text.trim()), c => c.charCodeAt(0));
async function unlock(password, envelope, name) {
  const salt = envelope.slice(0, 16);
  const secret = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {name:'PBKDF2', hash:'SHA-256', iterations:600000, salt}, secret,
    {name:'AES-GCM', length:256}, false, ['encrypt', 'decrypt']
  );
  const params = (iv, kind) => ({name:'AES-GCM', iv, additionalData:encoder.encode(name+'/'+kind+'/1')});
  const open = async ({iv, data}, kind) => {
    const plain = await crypto.subtle.decrypt(params(iv, kind), key, data);
    return JSON.parse(new TextDecoder().decode(plain));
  };
  const starter = await open({iv:envelope.slice(16, 28), data:envelope.slice(28)}, 'starter');
  return {
    starter: () => structuredClone(starter),
    async seal(project) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(params(iv, 'draft'), key, encoder.encode(JSON.stringify(project)));
      return {iv, data};
    },
    read: entry => open(entry, 'draft'),
    // Client reviews only contain the visible sheet. Their authenticated
    // context is distinct from both the embedded starter and private drafts.
    async sealReview(review) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = await crypto.subtle.encrypt(params(iv, 'review'), key, encoder.encode(JSON.stringify(review)));
      const bytes = new Uint8Array(iv.length + body.byteLength);
      bytes.set(iv); bytes.set(new Uint8Array(body), iv.length);
      return bytes;
    },
    readReview(bytes) {
      const payload = new Uint8Array(bytes);
      if (payload.length < 29 || payload.length > 12 * 1024 * 1024) throw Error('Invalid review file.');
      return open({iv:payload.subarray(0,12),data:payload.subarray(12)}, 'review');
    }
  };
}
export function unlockPage(name) {
  const form = document.getElementById('je-gate');
  const field = form.querySelector('input'), submit = form.querySelector('button');
  const status = form.querySelector('[role=status]');
  window.addEventListener('pageshow', event => {
    if (event.persisted) { document.body.hidden = true; location.reload(); }
  });
  return new Promise(resolve => {
    if (!window.crypto?.subtle) {
      status.textContent = 'Open this page over HTTPS in a current browser.';
      return;
    }
    const envelope = bytes(document.getElementById('je-starter').textContent);
    submit.disabled = false;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = field.disabled = true;
      status.textContent = 'Unlocking…';
      const pass = field.value; field.value = '';
      try {
        const vault = await unlock(pass, envelope, name);
        form.remove(); document.body.removeAttribute('data-locked');
        resolve(vault);
      } catch {
        status.textContent = 'Could not unlock this project. Check the password and try again.';
        submit.disabled = field.disabled = false; field.focus();
      }
    };
  });
}
