// 형광펜 도구, 시간표 칠하기, 메모지, 스티커
import { h, later, dialog, toast } from './ui.js';
import * as store from './store.js';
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
export function palette(date) {
  if (!date) return [];
  const now = tool.now, used = now != null, label = now === 'erase' ? '지우개' : used ? penName(now) : '';
  const pick = (v) => () => { tool.now = tool.now === v ? null : v; if (small.matches) open = false; redraw(); };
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

/* 메모지와 스티커: 영역(l 할 일 쪽, r 시간표 쪽) 안의 가로 비율 x, 세로 픽셀 y */
// 첫 꾸미기 버전에서는 왼쪽 영역이 할 일부터 시작했다. 그때 붙인 것은 새 머리 부분만큼 내려서 보여 준다
const OLD_TOP = 190;
const spot = (v, w) => ({ left: `min(${v.x * 100}%, calc(100% - ${w}px))`, top: `min(${v.y + (v.pg || v.zone !== 'l' ? 0 : OLD_TOP)}px, calc(100% - ${w}px))` });
function movable(el, grip, key) {
  let s = null, moved = false;
  const drop = (r) => {
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, cur = el.parentElement;
    const z = [...document.querySelectorAll('[data-zone]')].find((q) => { const b = q.getBoundingClientRect(); return cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom; }) || cur;
    const b = z.getBoundingClientRect(), lim = (v, max) => Math.max(0, Math.min(v, Math.max(0, max)));
    store.patch(key, { pg: 2, zone: z.dataset.zone, x: lim(r.left - b.left, b.width - r.width) / b.width, y: Math.round(lim(r.top - b.top, b.height - r.height)) }); redraw();
  };
  grip.addEventListener('pointerdown', (e) => { if (e.button) return; s = [e.clientX, e.clientY]; moved = false; hold = true; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => { if (!s) return; const x = e.clientX - s[0], y = e.clientY - s[1]; if (Math.hypot(x, y) > 4) moved = true; if (moved) { el.style.translate = `${x}px ${y}px`; el.classList.add('moving'); } });
  grip.addEventListener('pointerup', () => { if (!s) return; s = null; hold = false; grip.focus({ preventScroll: true }); if (moved) drop(el.getBoundingClientRect()); });
  grip.addEventListener('pointercancel', () => { s = null; hold = false; redraw(); });
  grip.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (!m) return; e.preventDefault(); const r = el.getBoundingClientRect(); drop(new DOMRect(r.x + m[0], r.y + m[1], r.width, r.height)); });
}
function takeOff(x, what) { const { key, id, ...v } = x; store.remove(key); redraw(); toast(`${what} 떼었어요.`, '되돌리기', () => { store.put(key, v); redraw(); }); }
const SIZES = [40, 60, 88], PAPER = ['#fff0a8', '#ffd9e0', '#d6efd2', '#d5e6fa'], NOTE = 156;
const mine = (kind, d) => store.list(kind).filter((x) => x.date === d);
function stickerDialog(date) {
  const d = dialog('스티커 고르기', h('div', { class: 'stickers' }, Object.entries(STICKERS).map(([k, [n]]) => h('button', { 'aria-label': n, title: n, onclick: () => {
    const c = mine('sticker', date).length % 5; store.put(`sticker:${crypto.randomUUID()}`, { date, kind: k, pg: 2, zone: 'l', x: 0.62 - c * 0.13, y: 20, size: 1 }); d.close(); redraw(); toast('붙였어요. 끌어서 옮기고, 누르면 크기를 바꿀 수 있어요.');
  } }, h('img', { src: stickerSrc(k), alt: '' })))), h('div', { class: 'row end' }, h('button', { class: 'quiet', onclick: () => d.close() }, '닫기')));
}
function addNote(date) {
  const c = mine('note', date).length, id = crypto.randomUUID();
  store.put(`note:${id}`, { date, pg: 2, zone: 'l', x: 0.5 - (c % 4) * 0.08, y: 330 + (c % 4) * 26, color: c % PAPER.length, text: '' }); redraw();
  document.querySelector(`[data-fid="note-${id}"]`)?.focus();
}
function sticker(x) {
  const w = SIZES[x.size] || 60, name = STICKERS[x.kind][0];
  const grip = h('button', { class: 'face', 'aria-label': `${name} 스티커, 화살표 키로 옮기기`, 'data-fid': `stk-${x.id}` }, h('img', { src: stickerSrc(x.kind), alt: '', draggable: 'false' }));
  const size = (n) => h('button', { disabled: !SIZES[x.size + n], 'data-fid': `size${n}-${x.id}`, 'aria-label': n > 0 ? '크게' : '작게', onclick: () => { store.patch(x.key, { size: x.size + n }); redraw(); } }, n > 0 ? '+' : '−');
  const el = h('div', { class: 'stk', style: { width: `${w}px`, ...spot(x, w) } }, grip, h('div', { class: 'ctl' }, size(-1), size(1), h('button', { 'aria-label': `${name} 스티커 떼기`, onclick: () => takeOff(x, '스티커를') }, '떼기')));
  movable(el, grip, x.key); return el;
}
function note(x) {
  const t = h('textarea', { rows: 4, placeholder: '메모', 'aria-label': '메모지', 'data-key': x.key, 'data-field': 'text', 'data-fid': `note-${x.id}`, oninput: () => later(x.key, () => store.patch(x.key, { text: t.value })) });
  t.value = x.text || '';
  const grip = h('button', { class: 'grip', 'aria-label': '메모지 옮기기, 화살표 키 사용 가능', 'data-fid': `grip-${x.id}` }, h('i'));
  const el = h('div', { class: 'postit', style: { '--paper-c': PAPER[x.color] || PAPER[0], ...spot(x, NOTE) } }, h('div', { class: 'ptop' }, grip,
    h('button', { class: 'dot', 'aria-label': '메모지 색 바꾸기', 'data-fid': `color-${x.id}`, style: { background: PAPER[(x.color + 1) % PAPER.length] }, onclick: () => { store.patch(x.key, { color: (x.color + 1) % PAPER.length }); redraw(); } }),
    h('button', { 'aria-label': '메모지 떼기', onclick: () => { later(x.key, () => store.patch(x.key, { text: t.value })); redraw(); takeOff({ ...x, text: t.value }, '메모지를'); } }, '×')), t);
  movable(el, grip, x.key); return el;
}
export const decorations = (d, zone) => [...mine('note', d).filter((x) => x.zone === zone).map(note), ...mine('sticker', d).filter((x) => x.zone === zone && STICKERS[x.kind]).map(sticker)];
