// 구글 로그인, 캘린더, 드라이브(앱 전용 공간)
import { CLIENT_ID } from './config.js';
import * as store from './store.js';
import { newest } from './merge.js';
import { normalize, toBody, span } from './events.js';
import { addMonth } from './dates.js';

const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/drive.appdata'];
const CAL = 'https://www.googleapis.com/calendar/v3';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const e = encodeURIComponent;

export const clientId = () => store.meta.clientId || CLIENT_ID;
export const linked = () => !!store.meta.linked;
let tok = null;
try { tok = JSON.parse(sessionStorage.getItem('tok')); } catch { /* 없음 */ }
export const ready = () => !!tok && tok.until > Date.now();

const subs = new Set();
export const state = { busy: false, error: '', last: 0 };
export const onState = (f) => subs.add(f);
const tell = (x) => { Object.assign(state, x); subs.forEach((f) => f()); };

let gis;
export function prepare() {
  gis ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => { gis = null; s.remove(); no(new Error('구글 로그인 화면을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.')); };
    document.head.append(s);
  });
  return gis;
}
export async function connect() {
  if (!clientId()) throw new Error('먼저 설정에서 구글 연결용 ID를 넣어 주세요.');
  await prepare();
  const r = await new Promise((ok, no) => {
    google.accounts.oauth2.initTokenClient({
      client_id: clientId(), scope: SCOPES.join(' '), callback: ok,
      error_callback: (x) => no(new Error(x.type === 'popup_failed_to_open' ? '로그인 창이 막혔어요. 이 사이트의 팝업을 허용해 주세요.' : '로그인 창이 닫혀서 연결하지 못했어요.')),
    }).requestAccessToken({ prompt: linked() ? '' : 'consent' });
  });
  if (r.error) throw new Error(`구글이 연결을 거절했어요 (${r.error}).`);
  if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...SCOPES)) throw new Error('캘린더와 드라이브 항목을 모두 체크해야 연결할 수 있어요.');
  tok = { value: r.access_token, until: Date.now() + (Number(r.expires_in) - 60) * 1000 };
  sessionStorage.setItem('tok', JSON.stringify(tok));
  await store.setMeta('linked', true);
  tell({ error: '' });
}
export async function disconnect() {
  if (ready() && self.google?.accounts) google.accounts.oauth2.revoke(tok.value);
  tok = null; sessionStorage.removeItem('tok');
  cals = null; months = {};
  await store.setMeta('linked', false); await store.setMeta('months', {});
  tell({ error: '' });
}
async function api(url, opt = {}) {
  if (!ready()) throw new Error('구글 연결이 끊겼어요. 다시 연결해 주세요.');
  let r;
  try { r = await fetch(url, { ...opt, headers: { Authorization: `Bearer ${tok.value}`, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } }); } catch { throw new Error('인터넷에 연결되지 않았어요.'); }
  if (r.status === 401) { tok = null; sessionStorage.removeItem('tok'); tell({}); throw new Error('구글 연결이 끊겼어요. 다시 연결해 주세요.'); }
  if (!r.ok) {
    const m = await r.json().then((j) => j.error?.message, () => '');
    const x = new Error(r.status === 404 || r.status === 410 ? '이미 지워졌거나 찾을 수 없는 항목이에요.' : `구글에서 오류가 왔어요 (${r.status}${m ? `: ${m}` : ''}).`);
    x.status = r.status; throw x;
  }
  return r.status === 204 ? null : r.text().then((t) => (t ? JSON.parse(t) : null));
}

/* 캘린더 */
let cals = null, months = null;
const loading = {};
const saved = () => (months ||= store.meta.months || {});
async function calendars() {
  if (!cals) {
    const out = []; let page = '';
    do {
      const r = await api(`${CAL}/users/me/calendarList?maxResults=250${page && `&pageToken=${e(page)}`}`);
      out.push(...(r.items || [])); page = r.nextPageToken || '';
    } while (page);
    cals = out.filter((c) => c.selected || c.primary).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, canEdit: ['owner', 'writer'].includes(c.accessRole) }));
  }
  return cals;
}
const monthsOf = (a, b) => { const r = []; for (let m = a.slice(0, 7) + '-01'; m <= b; m = addMonth(m, 1)) r.push(m.slice(0, 7)); return r; };
async function loadMonth(m) {
  const min = new Date(`${m}-01T00:00`).toISOString(), max = new Date(`${addMonth(`${m}-01`, 1)}T00:00`).toISOString();
  const res = await Promise.allSettled((await calendars()).map(async (c) => {
    const out = []; let page = '';
    do {
      const r = await api(`${CAL}/calendars/${e(c.id)}/events?singleEvents=true&orderBy=startTime&maxResults=2500&timeMin=${e(min)}&timeMax=${e(max)}${page && `&pageToken=${e(page)}`}`);
      out.push(...r.items.filter((x) => x.status !== 'cancelled' && x.start).map((x) => normalize(x, c))); page = r.nextPageToken || '';
    } while (page);
    return out;
  }));
  const bad = res.filter((r) => r.status === 'rejected');
  if (bad.length === res.length && bad.length) throw bad[0].reason;
  saved()[m] = { at: Date.now(), items: res.flatMap((r) => r.value || []) };
  await store.setMeta('months', saved());
  if (bad.length) throw new Error(`캘린더 ${bad.length}개의 일정을 읽지 못했어요.`);
}
export async function loadEvents(a, b, force) {
  if (!linked() || !ready() || !navigator.onLine) return false;
  const need = monthsOf(a, b).filter((m) => force || Date.now() - (saved()[m]?.at || 0) > 12e4);
  if (!need.length) return false;
  try { await Promise.all(need.map((m) => (loading[m] ||= loadMonth(m).finally(() => { delete loading[m]; })))); tell({ error: '' }); } catch (x) { tell({ error: x.message }); }
  return true;
}
export function events(a, b) {
  const seen = new Map();
  for (const m of monthsOf(a, b)) for (const x of saved()[m]?.items || []) { const [s, f] = span(x); if (s <= b && f >= a) seen.set(x.cal + x.id, x); }
  return [...seen.values()];
}
export async function saveEvent(old, f) {
  const body = JSON.stringify(toBody(f, zone()));
  if (old) await api(`${CAL}/calendars/${e(old.cal)}/events/${e(old.id)}`, { method: 'PATCH', body });
  else await api(`${CAL}/calendars/primary/events`, { method: 'POST', body });
  stale();
}
export async function deleteEvent(x) {
  await api(`${CAL}/calendars/${e(x.cal)}/events/${e(x.id)}`, { method: 'DELETE' });
  stale();
}
const stale = () => { for (const m of Object.values(saved())) m.at = 0; };

/* 드라이브: 기기마다 파일 하나, 서로 읽기만 하고 덮어쓰지 않는다 */
const cache = {};
let running = null, again = false;
export let beforeMerge = () => {};
export const setBeforeMerge = (f) => { beforeMerge = f; };
export function sync() {
  if (!linked() || !ready() || !navigator.onLine) return Promise.resolve();
  if (running) { again = true; return running; }
  tell({ busy: true });
  running = syncOnce().then(() => tell({ busy: false, error: '', last: Date.now() }), (x) => tell({ busy: false, error: x.message }))
    .finally(() => { running = null; if (again) { again = false; sync(); } });
  return running;
}
async function syncOnce() {
  const mine = `device-${store.meta.device}.json`;
  const files = []; let page = '';
  do {
    const r = await api(`${DRIVE}?spaces=appDataFolder&pageSize=100&fields=${e('nextPageToken,files(id,name,modifiedTime)')}${page && `&pageToken=${e(page)}`}`);
    files.push(...r.files); page = r.nextPageToken || '';
  } while (page);
  await Promise.all(files.filter((f) => f.name.startsWith('device-')).map(async (f) => {
    if (cache[f.id]?.time === f.modifiedTime) return;
    cache[f.id] = { time: f.modifiedTime, data: (await api(`${DRIVE}/${f.id}?alt=media`)) || {} };
  }));
  beforeMerge();
  await store.absorb(newest(Object.values(cache).map((c) => c.data)));
  if (!store.pending()) return;
  const sent = store.snapshot();
  let id = files.find((f) => f.name === mine)?.id;
  if (!id) id = (await api(DRIVE, { method: 'POST', body: JSON.stringify({ name: mine, parents: ['appDataFolder'] }) })).id;
  await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', body: JSON.stringify(sent) });
  await store.markSynced(sent);
}
