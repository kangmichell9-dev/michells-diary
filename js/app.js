import { h, flush, toast } from './ui.js';
import * as store from './store.js';
import * as g from './google.js';
import * as views from './views.js';
import { tool, holding, palette } from './decor.js';
import { settings, install, guard } from './dialogs.js';
import * as mini from './mini.js';
import { today, valid, weekStart, add, monthGrid } from './dates.js';

const TABS = [['day', '일간'], ['week', '주간'], ['month', '월간'], ['qt', 'QT'], ['bible', '성경읽기'], ['diary', '다이어리']];
const page = document.getElementById('page'), nav = document.getElementById('tabs'), status = document.getElementById('status'), deco = document.getElementById('deco'), miniBtn = document.getElementById('mini');
let cur = { view: 'day', date: today() }, lastToday = today(), dirty = false;

function fromHash() {
  const [v, d] = location.hash.slice(1).split('/');
  return { view: TABS.some(([t]) => t === v) ? v : 'day', date: valid(d) ? d : today() };
}
function go(view, date = cur.date) {
  flush(); const hash = `#${view}/${date}`;
  if (location.hash === hash) show(); else location.hash = hash;
}
function show() { flush(); cur = fromHash(); tool.now = null; draw(); scrollTo(0, 0); load(); }

const grow = (t) => { if (CSS.supports('field-sizing', 'content')) return; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
function draw() {
  dirty = false; flush();
  const a = document.activeElement, fid = page.contains(a) || deco.contains(a) ? a.dataset.fid : null, top = scrollY;
  document.body.dataset.view = cur.view;
  page.replaceChildren(...views[cur.view](cur.date).filter(Boolean));
  page.querySelectorAll('textarea').forEach(grow);
  deco.replaceChildren(...palette(cur.view === 'day' ? cur.date : null));
  if (fid) document.querySelector(`[data-fid="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  scrollTo(0, top);
  nav.replaceChildren(...TABS.map(([v, t]) => h('button', { 'data-tab': v, 'aria-current': v === cur.view ? 'page' : null, onclick: () => go(v, v === 'day' ? today() : cur.date) }, t)));
  mini.paint(TABS, cur.view, (v) => go(v, v === 'day' ? today() : cur.date));
  miniBtn.hidden = !mini.shown();
  paintStatus();
}
const typing = () => { const a = document.activeElement; return page.contains(a) && (a.matches('textarea') || a.matches('input[type=text]')); };
const softDraw = () => { if (typing() || holding()) dirty = true; else draw(); };
page.addEventListener('focusout', () => setTimeout(() => { flush(); if (dirty && !typing()) draw(); }, 150));
page.addEventListener('input', (e) => { if (e.target.matches('textarea')) grow(e.target); });

function range() {
  const d = cur.date;
  if (cur.view === 'month') { const m = monthGrid(d); return [m[0], m.at(-1)]; }
  if (cur.view === 'week') { const s = weekStart(d); return [s, add(s, 6)]; }
  return cur.view === 'day' ? [d, d] : null;
}
async function load(force) { const r = range(); if (r && await g.loadEvents(...r, force)) softDraw(); }
function refresh(force) { draw(); load(force); g.sync(); }
views.wire({ go, draw, refresh });

function paintStatus() {
  const [text, cls] = !navigator.onLine ? ['오프라인, 기기에 저장 중', ''] : !g.linked() ? ['', '']
    : !g.ready() ? ['구글 다시 연결', 'warn'] : g.state.error ? ['맞추지 못함', 'warn'] : g.state.busy ? ['맞추는 중', ''] : ['구글과 맞춤', ''];
  status.hidden = !text; status.textContent = text; status.className = `status ${cls}`;
}
status.onclick = guard(async () => {
  if (!navigator.onLine) return toast('인터넷에 연결되면 자동으로 맞춥니다.');
  if (!g.ready()) await g.connect(); else if (g.state.error) toast(g.state.error);
  refresh(true);
});
document.getElementById('gear').onclick = () => { flush(); settings(refresh); };
miniBtn.onclick = mini.open;
matchMedia('(min-width: 900px)').addEventListener('change', () => { miniBtn.hidden = !mini.shown(); });
g.onState(paintStatus);
g.setBeforeMerge(flush);

let timer;
store.on((from, keys) => {
  if (from === 'local') { clearTimeout(timer); timer = setTimeout(g.sync, 4000); return; }
  // 쓰는 중에는 화면을 다시 그리지 않으므로, 합쳐진 글을 열린 칸마다 바로 넣어 준다 (옛 글로 덮어쓰기 방지)
  for (const el of page.querySelectorAll('[data-key]')) {
    if (!keys.includes(el.dataset.key)) continue;
    const v = store.get(el.dataset.key)?.[el.dataset.field] || '';
    if (v === el.value) continue;
    const at = el === document.activeElement ? el.selectionStart : null;
    el.value = v; if (el.matches('textarea')) grow(el);
    if (at !== null) el.setSelectionRange(at, at);
  }
  softDraw();
});
function wake() {
  const t = today();
  if (t !== lastToday) { const wasToday = cur.view === 'day' && cur.date === lastToday; lastToday = t; if (wasToday) return go('day', t); softDraw(); }
  load(); g.sync();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); g.sync(); } else wake(); });
addEventListener('pagehide', flush);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && tool.now != null && !document.querySelector('dialog')) { tool.now = null; draw(); } });
addEventListener('online', () => { paintStatus(); wake(); });
addEventListener('offline', paintStatus);
addEventListener('hashchange', show);
addEventListener('save-failed', () => toast('기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.'));
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.prompt = e; });
setInterval(() => { if (!document.hidden) { wake(); paintStatus(); } }, 120000);

try {
  await store.init();
  cur = fromHash(); draw(); load(); g.sync();
  if (g.clientId() && navigator.onLine) g.prepare().catch(() => {});
} catch (x) {
  console.error(x);
  page.replaceChildren(h('p', { class: 'err' }, '기기 저장소를 열지 못했어요. 비공개(시크릿) 창이라면 일반 창에서 열어 주세요.'));
}

if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((r) => {
    if (!r) return;
    const offer = (w) => w && had && toast('새 버전이 준비됐어요.', '새로고침', () => { flush(); w.postMessage('update'); });
    offer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  }).catch(console.error);
  if (had) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
}
