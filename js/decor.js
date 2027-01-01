// 형광펜 도구, 시간표 칠하기, 메모지, 스티커
import { h, later, dialog, toast } from './ui.js';
import * as store from './store.js';
import { weekStart } from './dates.js';
import { PENS, STICKERS, stickerSrc, joinHours, fill, hourOf, minutes, clock } from './marks.js';

let redraw = () => {}; export const wire = (f) => { redraw = f; };
export const tool = { now: null }; // null | 0-5 | 'erase'
let hold = false; export const holding = () => hold; // 끌고 있는 동안에는 화면을 다시 그리지 않는다
const names = () => store.get('pens:names') || {};
export const penName = (i) => names()[i] || PENS[i][0];
export const penColor = (i) => PENS[i]?.[1];

export const setHold = (x) => { hold = x; };
export const label = (en, ko, ...side) => h('div', { class: 'lab' }, h('h2', { 'aria-label': ko }, en), h('i'), ...side);

/* 꾸미기 탭: PC는 색인표 아래에 펼쳐지고, 휴대폰은 오른쪽 아래 단추로 연다 */
let open = false;
const small = matchMedia('(max-width: 899px)');
// 탭마다 붙이고 칠하는 단위. 일간은 날짜 그대로 써서 예전에 붙인 것이 그대로 보인다
const HINT = { day: '할 일이나 시간표를 칠해 보세요.', week: '칠할 할 일을 누르세요.', month: '칠할 날짜 칸을 누르세요.', bible: '칠할 날짜 줄을 누르세요.', qt: '본문, 묵상 같은 칸 제목을 누르세요.', diary: '날씨, 일기 같은 칸 제목을 누르세요.' };
export const pageKey = (view, d) => (view === 'day' ? d : `${view}:${view === 'week' ? weekStart(d) : view === 'month' || view === 'bible' ? d.slice(0, 7) : d}`);
export function palette(view, d) {
  const date = pageKey(view, d);
  const now = tool.now, used = now != null, label = now === 'erase' ? '지우개' : used ? penName(now) : '';
  const pick = (v) => () => { tool.now = tool.now === v ? null : v; if (small.matches) open = false; redraw(); if (tool.now != null && view !== 'day') toast(HINT[view]); };
  const act = (f) => () => { if (small.matches) open = false; redraw(); f(); };
  const tile = (v, text, cls, color) => h('button', { class: cls, style: color && { '--h': color }, 'aria-pressed': String(now === v), 'data-fid': `tool-${v}`, 'aria-label': v === 'erase' ? text : `${text} 형광펜`, onclick: pick(v) }, h('i'), h('span', null, text));
  return [open && h('div', { class: 'tools', id: 'tools', role: 'toolbar', 'aria-label': '꾸미기 도구', 'aria-orientation': 'vertical' }, PENS.map(([, c], i) => tile(i, penName(i), 'pen', c)), tile('erase', '지우개', 'eraser'),
    h('button', { 'data-fid': 'put-sticker', onclick: act(() => stickerDialog(date)) }, h('img', { src: stickerSrc('star'), alt: '' }), h('span', null, '스티커')),
    h('button', { 'data-fid': 'put-note', onclick: act(() => addNote(date)) }, h('i', { class: 'mini-note' }), h('span', null, '메모지')),
    h('button', { class: 'names', 'data-fid': 'pen-names', onclick: act(penDialog) }, h('span', null, '색 이름'))),
  used && !open ? h('button', { class: 'open using', 'data-fid': 'deco', style: { '--h': now === 'erase' ? '#fff' : penColor(now) }, 'aria-label': `${label} 내려놓기`, onclick: () => { tool.now = null; redraw(); } }, h('b', null, label), '내려놓기')
    : h('button', { class: 'open', 'data-fid': 'deco', 'aria-expanded': String(open), onclick: () => { open = !open; if (!open) tool.now = null; redraw(); } }, open ? '닫기' : '꾸미기')].filter(Boolean);
}
export function penDialog() {
  const xs = PENS.map(([n, c], i) => h('input', { type: 'text', maxlength: 6, value: penName(i), 'aria-label': `${n} 색 이름`, style: { 'border-left': `14px solid ${c}` } }));
  const d = dialog('형광펜 이름', h('form', { onsubmit: (e) => { e.preventDefault(); store.put('pens:names', Object.fromEntries(xs.map((x, i) => [i, x.value.trim() || PENS[i][0]]))); d.close(); redraw(); } },
    h('div', { class: 'pennames' }, xs), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, '취소'), h('button', { class: 'main' }, '저장'))));
}

/* 일간이 아닌 탭에서 칠하기: 날짜 칸, 읽기표 줄, 칸 제목 */
export function pressable(el, fid, fn) { // 형광펜을 든 동안에만 누를 수 있는 글자
  if (tool.now == null) return el;
  el.classList.add('can-paint'); el.dataset.fid = fid; el.tabIndex = 0; el.setAttribute('role', 'button');
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
  return el;
}
function stroke(k) { const c = store.get(`hl:${k}`)?.c ?? null, n = tool.now === 'erase' || tool.now === c ? null : tool.now; if (n !== c) store.put(`hl:${k}`, { c: n }); redraw(); }
function tint(el, k, cls) { const c = penColor(store.get(`hl:${k}`)?.c); if (c) { el.classList.add(cls); el.style.setProperty('--h', c); } return el; }
export const paintWord = (el, k) => pressable(tint(el, k, 'pen-on'), `hl-${k}`, () => stroke(k));
export function paintBox(el, k) { // 안에 있는 단추보다 먼저 받는다
  tint(el, k, 'tint'); if (tool.now == null) return el;
  el.classList.add('can-paint'); el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); stroke(k); }, true); return el;
}

/* 시간표 칠하기 */
export const painted = (d) => joinHours(Object.fromEntries(store.list(`paint:${d}`).map((x) => [Number(x.id), x.c])));
function savePaint(d, old, now) { for (let i = 0; i < 24; i++) if (hourOf(old, i) !== hourOf(now, i)) store.put(`paint:${d}:${String(i).padStart(2, '0')}`, { c: hourOf(now, i) }); }
export function paintHour(d, hour) { const p = painted(d); savePaint(d, p, fill(p, hour * 6, hour * 6 + 5, tool.now)); redraw(); }
export function paintable(box, d, first, px, left) {
  if (tool.now == null) return;
  const old = painted(d), cells = [...box.querySelectorAll('[data-s]')]; let from = null, now = old;
  const at = (e) => { const r = box.getBoundingClientRect(); const c = (v, n) => Math.max(0, Math.min(n, Math.floor(v)));
    return (first + c((e.clientY - r.top) / px, 23 - first)) * 6 + c(((e.clientX - r.left - left) / (r.width - left)) * 6, 5); };
  const show = (s) => cells.forEach((el) => { const c = s[el.dataset.s]; el.style.background = c === '.' ? '' : penColor(c); });
  box.addEventListener('pointerdown', (e) => { if (e.button) return; hold = true; box.setPointerCapture(e.pointerId); from = at(e); now = fill(old, from, from, tool.now); show(now); });
  box.addEventListener('pointermove', (e) => { if (from == null) return; now = fill(old, from, at(e), tool.now); show(now); });
  const end = (ok) => () => { if (from == null) return; from = null; hold = false; if (ok) savePaint(d, old, now); redraw(); };
  box.addEventListener('pointerup', end(true)); box.addEventListener('pointercancel', end(false));
}
export function summary(d) {
  const p = painted(d); if (!minutes(p)) return '';
  return h('div', { class: 'sums' }, PENS.map(([, c], i) => minutes(p, i) ? h('span', { style: { '--h': c } }, penName(i), ' ', h('b', null, clock(minutes(p, i)))) : ''));
}
export function total(d) { return h('p', { class: 'total' }, clock(minutes(painted(d)))); }

/* 메모지와 스티커: 영역(l 할 일 쪽, r 시간표 쪽, p 다른 탭의 종이 전체) 안의 가로 비율 x, 세로 픽셀 y */
// 첫 꾸미기 버전에서는 왼쪽 영역이 할 일부터 시작했다. 그때 붙인 것은 새 머리 부분만큼 내려서 보여 준다
const OLD_TOP = 190;
const spot = (v, w) => ({ left: `min(${v.x * 100}%, calc(100% - ${w}px))`, top: `min(${v.y + (v.pg || v.zone !== 'l' ? 0 : OLD_TOP)}px, calc(100% - ${w}px))` });
const inside = (b, x, y) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
const lim = (v, max, min = 0) => Math.max(min, Math.min(v, Math.max(min, max)));
function settle(el, key, r, more) { // 놓은 자리를 종이 기준으로 적는다
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const z = [...document.querySelectorAll('[data-zone]')].find((q) => inside(q.getBoundingClientRect(), cx, cy)) || el.closest('[data-zone]'), b = z.getBoundingClientRect();
  store.patch(key, { pg: 2, zone: z.dataset.zone, x: lim(r.left - b.left, b.width - r.width) / b.width, y: Math.round(lim(r.top - b.top, b.height - r.height)), ...more }); redraw();
}
function movable(el, grip, drop) {
  let s = null, moved = false;
  grip.addEventListener('pointerdown', (e) => { if (e.button) return; s = [e.clientX, e.clientY]; moved = false; hold = true; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => { if (!s) return; const x = e.clientX - s[0], y = e.clientY - s[1]; if (Math.hypot(x, y) > 4) moved = true; if (moved) { el.style.translate = `${x}px ${y}px`; el.classList.add('moving'); } });
  grip.addEventListener('pointerup', () => { if (!s) return; s = null; hold = false; grip.focus({ preventScroll: true }); if (moved) drop(el.getBoundingClientRect()); });
  grip.addEventListener('pointercancel', () => { s = null; hold = false; redraw(); });
  grip.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (!m) return; e.preventDefault(); const r = el.getBoundingClientRect(); drop(new DOMRect(r.x + m[0], r.y + m[1], r.width, r.height)); });
}
function takeOff(xs, text) { const back = xs.map(({ key, id, ...v }) => [key, v]); back.forEach(([k]) => store.remove(k)); redraw(); toast(text, '되돌리기', () => { back.forEach(([k, v]) => store.put(k, v)); redraw(); }); }
const SIZES = [40, 60, 88], PAPER = ['#fff0a8', '#ffd9e0', '#d6efd2', '#d5e6fa'], NOTE = 156;
const mine = (kind, d) => store.list(kind).filter((x) => x.date === d);
function stickerDialog(date) {
  const d = dialog('스티커 고르기', h('div', { class: 'stickers' }, Object.entries(STICKERS).map(([k, [n]]) => h('button', { 'aria-label': n, title: n, onclick: () => {
    const c = mine('sticker', date).length % 5; store.put(`sticker:${crypto.randomUUID()}`, { date, kind: k, pg: 2, ...(date.includes(':') ? { zone: 'p', y: 90 } : { zone: 'l', y: 20 }), x: 0.62 - c * 0.13, size: 1 }); d.close(); redraw(); toast('붙였어요. 끌어서 옮기고, 누르면 크기를 바꿀 수 있어요.');
  } }, h('img', { src: stickerSrc(k), alt: '' })))), h('div', { class: 'row end' }, h('button', { class: 'quiet', onclick: () => d.close() }, '닫기')));
}
function addNote(date) {
  const c = mine('note', date).length, id = crypto.randomUUID();
  store.put(`note:${id}`, { date, pg: 2, zone: date.includes(':') ? 'p' : 'l', x: 0.5 - (c % 4) * 0.08, y: (date.includes(':') ? 150 : 330) + (c % 4) * 26, color: c % PAPER.length, text: '' }); redraw();
  document.querySelector(`[data-fid="note-${id}"]`)?.focus();
}
// 메모지에 붙인 스티커는 on 에 메모지 번호를, ox·oy 에 메모지 안의 자리를 적는다
const noteUnder = (el) => { const r = el.getBoundingClientRect(); return [...document.querySelectorAll('.postit')].filter((p) => inside(p.getBoundingClientRect(), r.left + r.width / 2, r.top + r.height / 2)).at(-1); };
const onNote = (r, p) => { const b = p.getBoundingClientRect(); return { ox: Math.round(lim(r.left - b.left, b.width - r.width / 2, -r.width / 2)), oy: Math.round(lim(r.top - b.top, b.height - r.height / 2, -r.height / 2)) }; };
function sticker(x, stuck) {
  const w = SIZES[x.size] || 60, name = STICKERS[x.kind][0];
  const grip = h('button', { class: 'face', 'aria-label': `${name} 스티커, 화살표 키로 옮기기`, 'data-fid': `stk-${x.id}` }, h('img', { src: stickerSrc(x.kind), alt: '', draggable: 'false' }));
  const size = (n) => h('button', { disabled: !SIZES[x.size + n], 'data-fid': `size${n}-${x.id}`, 'aria-label': n > 0 ? '크게' : '작게', onclick: () => { store.patch(x.key, { size: x.size + n }); redraw(); } }, n > 0 ? '+' : '−');
  const join = h('button', { 'data-fid': `on-${x.id}`, 'aria-label': stuck ? '메모지에서 떼기' : '메모지에 붙이기', onclick: () => {
    const r = el.getBoundingClientRect(); if (stuck) return settle(el, x.key, r, { on: null });
    const p = noteUnder(el); if (p) { store.patch(x.key, { on: p.dataset.note, ...onNote(r, p) }); redraw(); }
  } }, stuck ? '떼기' : '붙이기');
  const ctl = h('div', { class: 'ctl' }, size(-1), size(1), join, h('button', { 'aria-label': `${name} 스티커 지우기`, onclick: () => takeOff([x], '스티커를 지웠어요.') }, '지우기'));
  const el = h('div', { class: `stk${stuck ? ' stuck' : ''}`, style: { width: `${w}px`, ...(stuck ? { left: `${x.ox}px`, top: `${x.oy}px` } : spot(x, w)) } }, grip, ctl);
  el.addEventListener('focusin', () => { // 메모지 위에 있을 때만 붙이기를 보이고, 단추가 화면 밖으로 나가지 않게 한다
    join.hidden = !stuck && !noteUnder(el); ctl.style.marginLeft = '0'; const r = ctl.getBoundingClientRect();
    ctl.style.marginLeft = `${Math.min(0, document.documentElement.clientWidth - 6 - r.right) + Math.max(0, 6 - r.left)}px`;
  });
  movable(el, grip, stuck ? (r) => { store.patch(x.key, onNote(r, el.parentElement)); redraw(); } : (r) => settle(el, x.key, r)); return el;
}
function note(x, stuck) {
  const t = h('textarea', { rows: 4, placeholder: '메모', 'aria-label': '메모지', 'data-key': x.key, 'data-field': 'text', 'data-fid': `note-${x.id}`, oninput: () => later(x.key, () => store.patch(x.key, { text: t.value })) });
  t.value = x.text || '';
  const grip = h('button', { class: 'grip', 'aria-label': '메모지 옮기기, 화살표 키 사용 가능', 'data-fid': `grip-${x.id}` }, h('i'));
  const el = h('div', { class: 'postit', 'data-note': x.id, style: { '--paper-c': PAPER[x.color] || PAPER[0], ...spot(x, NOTE) } }, h('div', { class: 'ptop' }, grip,
    h('button', { class: 'dot', 'aria-label': '메모지 색 바꾸기', 'data-fid': `color-${x.id}`, style: { background: PAPER[(x.color + 1) % PAPER.length] }, onclick: () => { store.patch(x.key, { color: (x.color + 1) % PAPER.length }); redraw(); } }),
    h('button', { 'aria-label': '메모지 지우기', onclick: () => { later(x.key, () => store.patch(x.key, { text: t.value })); redraw(); takeOff([{ ...x, text: t.value }, ...stuck], stuck.length ? '메모지와 붙인 스티커를 지웠어요.' : '메모지를 지웠어요.'); } }, '×')), t, stuck.map((s) => sticker(s, true)));
  movable(el, grip, (r) => settle(el, x.key, r)); return el;
}
export function decorations(d, zone) {
  const ns = mine('note', d), ss = mine('sticker', d).filter((x) => STICKERS[x.kind]), held = (x) => x.on && ns.some((n) => n.id === x.on);
  return [...ns.filter((x) => x.zone === zone).map((n) => note(n, ss.filter((x) => x.on === n.id))), ...ss.filter((x) => x.zone === zone && !held(x)).map((x) => sticker(x, false))];
}
