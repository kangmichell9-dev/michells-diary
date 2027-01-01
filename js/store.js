// 기기 안 저장소(IndexedDB). 메모리에 올려 두고 바뀐 것만 바로 기록한다
import { merge } from './merge.js';
const DB = 'diary2027';
let db;
const recs = {};
const listeners = new Set();
const channel = 'BroadcastChannel' in self ? new BroadcastChannel(DB) : null;

function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('recs'); r.result.createObjectStore('meta'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
function all(store) {
  return new Promise((ok, no) => {
    const out = {}; const r = db.transaction(store).objectStore(store).openCursor();
    r.onsuccess = () => { const c = r.result; if (!c) return ok(out); out[c.key] = c.value; c.continue(); };
    r.onerror = () => no(r.error);
  });
}
function write(store, entries) {
  return new Promise((ok, no) => {
    const tx = db.transaction(store, 'readwrite');
    for (const [k, v] of entries) tx.objectStore(store).put(v, k);
    tx.commit?.(); // 적자마자 앱을 닫아도 저장이 끝나도록 바로 확정한다
    tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const fail = (e) => { console.error(e); self.dispatchEvent(new CustomEvent('save-failed')); };

export const meta = {};
export async function init() {
  db = await open();
  Object.assign(recs, await all('recs'));
  Object.assign(meta, await all('meta'));
  if (!meta.device) await setMeta('device', crypto.randomUUID());
  channel?.addEventListener('message', (e) => { Object.assign(recs, e.data); emit('other', Object.keys(e.data)); });
  navigator.storage?.persist?.();
}
export function setMeta(k, v) { meta[k] = v; return write('meta', [[k, v]]).catch(fail); }

export const has = (k) => k in recs; // 지운 기록도 있는 것으로 친다
export const get = (k) => recs[k]?.v ?? null;
export function put(k, v) {
  const old = recs[k];
  recs[k] = { v, t: Math.max(Date.now(), (old?.t || 0) + 1), b: old?.b || 0 };
  channel?.postMessage({ [k]: recs[k] });
  const p = write('recs', [[k, recs[k]]]).catch(fail);
  emit('local', [k]);
  return p;
}
export const patch = (k, part) => put(k, { ...(get(k) || {}), ...part });
export const remove = (k) => put(k, null);
export function list(prefix) {
  const p = prefix + ':';
  return Object.entries(recs).filter(([k, r]) => k.startsWith(p) && r.v).map(([k, r]) => ({ key: k, id: k.slice(p.length), ...r.v }));
}
export const on = (fn) => { listeners.add(fn); };
function emit(from, keys) { for (const f of listeners) f(from, keys); }

export const snapshot = () => Object.fromEntries(Object.entries(recs).map(([k, r]) => [k, { v: r.v, t: r.t }]));
export async function absorb(remote) {
  const ch = merge(recs, remote);
  const keys = Object.keys(ch);
  if (!keys.length) return keys;
  const shown = keys.filter((k) => JSON.stringify(ch[k].v) !== JSON.stringify(recs[k]?.v));
  Object.assign(recs, ch);
  await write('recs', Object.entries(ch));
  channel?.postMessage(ch);
  if (shown.length) emit('remote', shown);
  return shown;
}
// 드라이브에 올린 시각 그대로면 '맞춤 완료'로 표시
export async function markSynced(sent) {
  const done = [];
  for (const [k, r] of Object.entries(sent)) if (recs[k]?.t === r.t && recs[k].b !== r.t) { recs[k].b = r.t; done.push([k, recs[k]]); }
  if (done.length) await write('recs', done);
}
export const pending = () => Object.values(recs).some((r) => r.t !== (r.b || 0));
