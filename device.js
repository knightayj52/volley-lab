'use strict';
// Separate the three browser settings from account sessions and analysis records.
// The key and encrypted record share an origin. This does not isolate sibling sites.
const deviceSettings = (() => {
  const fields = ['clientId', 'apiKey', 'projectNumber'];
  const select = value => Object.fromEntries(fields.map(k => [k, value?.[k]]));
  const valid = value => fields.every(k => typeof value?.[k] === 'string') &&
    /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(value.clientId) &&
    /^AIza[\w-]{28,50}$/.test(value.apiKey) && /^\d{5,20}$/.test(value.projectNumber) &&
    value.clientId.split('-')[0] === value.projectNumber;

  function transfer(mode, operation) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('volley-lab:settings', 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore('preferences');
      request.onerror = () => reject(request.error);
      request.onblocked = () => { blocked = true; reject(new Error('blocked')); };
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (blocked) return;
          const tx = db.transaction('preferences', mode);
          const op = operation(tx.objectStore('preferences'));
          tx.oncomplete = () => resolve(op.result);
          tx.onabort = () => reject(tx.error);
        } catch (err) { reject(err); }
        finally { db.close(); }
      };
    });
  }
  async function save(value) {
    const settings = select(value);
    if (!valid(settings)) throw new Error('invalid settings');
    const key = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = new TextEncoder().encode(JSON.stringify(settings));
    const data = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, bytes);
    await transfer('readwrite', store => store.put({key, iv, data}, 'google'));
  }
  async function read() {
    const row = await transfer('readonly', store => store.get('google'));
    if (!row) return null;
    const bytes = await crypto.subtle.decrypt({name:'AES-GCM', iv:row.iv}, row.key, row.data);
    const settings = select(JSON.parse(new TextDecoder().decode(bytes)));
    if (!valid(settings)) throw new Error('invalid settings');
    return settings;
  }
  const clear = () => transfer('readwrite', store => store.delete('google'));
  return {fields, valid, read, save, clear, select};
})();
