// 할 일 목록과 동작
import { h, later, flush, toast, dialog } from './ui.js';
import * as store from './store.js';
import * as deco from './decor.js';
import { PENS, DOTS, dotMap, markOf, nextMark, markSrc, MARK_NAME } from './marks.js';
import { FREQ, occurs, between } from './repeat.js';
import { reading } from './bible.js';
import { today, add, parse, valid } from './dates.js';

let draw = () => {}; export const wire = (f) => { draw = f; };
const md = (d) => { const x = parse(d); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
const plain = ({ key, id, ...v }) => v;
const now = (t) => ({ ...plain(t), ...(store.get(t.key) || {}) });
const edit = (t, part) => (t.word ? store.put(`ord:${t.date}`, part) : store.put(t.key, { ...now(t), ...part }));
const rule = (t) => (t.rep ? store.get(`rep:${t.rep}`) : null);
export const catOf = (t) => { const c = t.cat ?? t.hl; return c == null || c < 0 ? null : c; };

// 반복 할 일은 손대기 전까지 저장하지 않고 보여 주기만 한다. 지운 날은 지운 기록이 남아 다시 나타나지 않는다
export function todosOn(d, all = store.list('todo')) {
  const xs = all.filter((t) => t.date === d);
  for (const r of store.list('rep')) {
    const id = `r-${r.id}-${d}`, key = `todo:${id}`;
    if (occurs(r, d) && !store.has(key)) xs.push({ key, id, date: d, text: r.text, cat: r.cat ?? null, hl: r.hl ?? null, mark: '', done: false, order: r.order, rep: r.id });
  }
  return xs.sort((a, b) => a.order - b.order || (a.key < b.key ? -1 : 1));
}
// 성경읽기 줄도 할 일과 함께 줄을 선다. 자리를 정하지 않은 날은 맨 아래. 체크 기록과 섞이지 않게 자리는 ord: 에 따로 적는다
export function rowsOn(d, all) {
  const xs = todosOn(d, all);
  if (reading(d).length) xs.push({ key: `bible:${d}`, id: `bible-${d}`, word: true, date: d, text: '오늘의 성경읽기', order: store.get(`ord:${d}`)?.order ?? Infinity });
  return xs.sort((a, b) => (a.order === b.order ? 0 : a.order - b.order));
}

/* 월간표에 점으로 보이는 매일 항목: 성경읽기와 매일 반복 할 일 */
const BIBLE = '\n말씀'; // 할 일 이름과 겹치지 않는 열쇠
const dailyRules = () => store.list('rep').filter((r) => r.freq === 'day').sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.order - b.order));
export const dots = () => dotMap([[BIBLE, store.get('prefs:dot')?.bible], ...dailyRules().map((r) => [r.text, r.dot])]);
export function dailyOn(d, all, colors = dots()) {
  return rowsOn(d, all).filter((t) => (t.word || rule(t)?.freq === 'day') && !t.strike).map((t) => {
    const name = t.word ? BIBLE : rule(t).text;
    return { name: name.trim(), mark: t.word ? (bibleDone(d) ? 'o' : '') : markOf(t), color: DOTS[colors.get(name)][1] };
  });
}
function dotDialog(t) {
  const name = t.word ? BIBLE : rule(t).text, now = dots();
  const pick = (c) => () => { // 다른 항목의 자동 색이 밀려 바뀌지 않도록 지금 색을 함께 적어 둔다
    d.close(); now.set(name, c); store.put('prefs:dot', { bible: now.get(BIBLE) });
    for (const r of dailyRules()) if (r.dot !== now.get(r.text)) store.patch(r.key, { dot: now.get(r.text) });
    draw(); toast(`'${name.trim()}'의 월간표 색깔: ${DOTS[c][0]}`);
  };
  const d = dialog('월간표 색깔', h('div', { class: 'menu cats dotpick' }, DOTS.map(([n, c], i) => h('button', { 'aria-pressed': String(now.get(name) === i), onclick: pick(i) }, h('i', { style: { background: c } }), n)), h('button', { onclick: () => d.close() }, '닫기')));
}
function pin(d) { // 성경읽기의 지금 자리를 숫자로 굳힌다
  if (reading(d).length && !store.get(`ord:${d}`)) store.put(`ord:${d}`, { order: (todosOn(d).at(-1)?.order ?? Date.now() - 1) + 1 });
}
function end(d) { pin(d); return Math.max(Date.now(), (rowsOn(d).at(-1)?.order ?? 0) + 1); } // 맨 아래에 넣을 순서값
const put = (key, v) => () => { store.put(key, v); draw(); };
function change(t, part, text) { flush(); const old = now(t); edit(t, part); draw(); if (text) toast(text, '되돌리기', put(t.key, old)); }

/* 표시: 누를 때마다 ○ △ × → 빈칸. → 는 다음 날에 같은 할 일을 새로 적는다 */
export function markButton(t) {
  const m = markOf(t);
  return h('button', { class: 'mark', 'aria-label': `${t.text}: ${MARK_NAME[m]}. 눌러서 바꾸기`, title: MARK_NAME[m], 'data-fid': `mark-${t.id}`, onclick: () => {
    flush(); const cur = markOf(now(t)), next = nextMark(cur);
    if (next === 'to') return carry([t], add(t.date, 1));
    const n = now(t).next, c = n && store.get(n);
    if (cur === 'to' && c && !markOf(c) && c.text === now(t).text) store.remove(n);
    edit(t, { mark: next, done: next === 'o', next: null }); draw();
  } }, m && h('img', { src: markSrc(m), alt: '' }));
}
export function carry(ts, to, text = `${md(to)}에 새로 적었어요.`) {
  flush(); const o = end(to);
  const back = ts.map((t, i) => {
    const old = now(t); let next = null;
    if (!occurs(rule(t), to)) { // 그날에도 반복되는 일이면 두 번 적지 않는다
      next = `todo:${crypto.randomUUID()}`;
      store.put(next, { date: to, text: old.text, cat: old.cat ?? null, hl: old.hl ?? null, mark: '', done: false, order: o + i });
    }
    edit(t, { mark: 'to', done: false, next });
    return [t.key, next, old];
  });
  draw();
  toast(text, '되돌리기', () => { back.forEach(([k, n, v]) => { if (n) store.remove(n); store.put(k, v); }); draw(); });
}
function moveTo(t, d) {
  flush(); const old = now(t), key = t.id.startsWith('r-') ? `todo:${crypto.randomUUID()}` : t.key;
  if (key !== t.key) store.remove(t.key);
  store.put(key, { ...old, date: d, order: end(d), rep: key === t.key ? old.rep ?? null : null }); draw();
  toast(`${md(d)}로 옮겼어요.`, '되돌리기', () => { if (key !== t.key) store.remove(key); store.put(t.key, old); draw(); });
}
function place(t, i) { // 자기를 뺀 목록의 i 번째 자리로
  flush(); pin(t.date); const xs = rowsOn(t.date).filter((x) => x.key !== t.key), o = between(xs.map((x) => x.order), i);
  if (o != null) edit(t, { order: o });
  else { xs.splice(i, 0, t); const base = Date.now() - xs.length * 1000; xs.forEach((x, n) => edit(x, { order: base + n * 1000 })); }
  draw();
}
function remove(t) {
  flush(); const old = now(t);
  const one = () => { store.remove(t.key); draw(); toast('할 일을 지웠어요.', '되돌리기', put(t.key, old)); };
  if (!rule(t)) return one();
  const d = dialog('반복 할 일 지우기', h('p', null, `'${old.text}'`), h('div', { class: 'menu' },
    h('button', { onclick: () => { d.close(); one(); } }, '이 날만 지우기'),
    h('button', { class: 'red', onclick: () => { d.close(); stop(t); store.remove(t.key); draw(); toast('이날부터 반복을 지웠어요.'); } }, '이날부터 모두 지우기'),
    h('button', { onclick: () => d.close() }, '취소')));
}

/* 반복 */
function stop(t) {
  const k = `rep:${t.rep}`, r = store.get(k); if (!r) return;
  if (r.start >= t.date) store.remove(k); else store.patch(k, { end: t.date });
  for (const x of store.list('todo')) if (x.id.startsWith(`r-${t.rep}-`) && x.date > t.date && !markOf(x)) store.remove(x.key);
}
function repeatDialog(t) {
  const r = rule(t); let freq = r?.freq || 'week';
  const end = h('input', { type: 'date', value: r?.end || '', min: add(t.date, 1) }), err = h('p', { class: 'err', role: 'alert' });
  const bs = Object.entries(FREQ).map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(k === freq), onclick: (e) => { freq = k; bs.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, n));
  const d = dialog('반복 할 일', h('form', { onsubmit: (e) => {
    e.preventDefault();
    if (end.value && (!valid(end.value) || end.value <= t.date)) { err.textContent = '끝나는 날은 이 날보다 뒤여야 해요.'; return; }
    flush(); const v = now(t), id = crypto.randomUUID(); stop({ ...t, rep: v.rep });
    store.put(`rep:${id}`, { text: v.text, cat: v.cat ?? null, hl: v.hl ?? null, freq, start: t.date, end: end.value || null, order: v.order, dot: r?.dot ?? null });
    if (freq === 'day') store.patch(`rep:${id}`, { dot: dots().get(v.text) });
    edit(t, { rep: id }); d.close(); draw(); toast(`${FREQ[freq]} 반복합니다.`);
  } }, h('p', { class: 'hint' }, `${md(t.date)}부터 지금 적힌 글과 분류로 반복합니다.`), h('div', { class: 'seg', role: 'group', 'aria-label': '반복 주기' }, bs),
  h('label', null, '끝나는 날 (없으면 비워 두세요)', end), err, h('div', { class: 'row end' },
    r && h('button', { type: 'button', class: 'danger left', onclick: () => { flush(); stop(t); edit(t, { rep: null }); d.close(); draw(); toast('반복을 끝냈어요.'); } }, '반복 끝내기'),
    h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, '취소'), h('button', { class: 'main' }, '저장'))));
}

/* 메뉴 */
function moveDialog(t) {
  const x = h('input', { type: 'date', value: add(t.date, 1), 'aria-label': '옮길 날짜' });
  const d = dialog('다른 날로 옮기기', h('form', { onsubmit: (e) => { e.preventDefault(); if (!valid(x.value)) return; d.close(); if (x.value !== t.date) moveTo(t, x.value); } },
    h('label', null, '옮길 날짜', x), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, '취소'), h('button', { class: 'main' }, '옮기기'))));
}
function menu(t, i, n) {
  if (t.word) {
    const d = dialog(t.text, h('div', { class: 'menu' }, i > 0 && h('button', { onclick: () => { d.close(); place(t, i - 1); } }, '위로'), i < n - 1 && h('button', { onclick: () => { d.close(); place(t, i + 1); } }, '아래로'), h('button', { onclick: () => { d.close(); dotDialog(t); } }, '월간표 색깔'), h('button', { onclick: () => d.close() }, '닫기')));
    return;
  }
  const go = (fn) => () => { d.close(); fn(); }, strike = !!now(t).strike;
  const d = dialog(now(t).text || '할 일', h('div', { class: 'menu' },
    !markOf(now(t)) && h('button', { onclick: go(() => carry([t], add(t.date, 1))) }, t.date === today() ? '내일로 미루기' : '다음 날로 미루기'),
    h('button', { onclick: go(() => moveDialog(t)) }, '다른 날로 옮기기'),
    h('button', { onclick: go(() => repeatDialog(t)) }, rule(t) ? `반복 고치기 (${FREQ[rule(t).freq]})` : '반복하기'),
    rule(t)?.freq === 'day' && h('button', { onclick: go(() => dotDialog(t)) }, '월간표 색깔'),
    h('button', { onclick: go(() => change(t, { strike: !strike })) }, strike ? '취소선 지우기' : '취소선 긋기'),
    i > 0 && h('button', { onclick: go(() => place(t, i - 1)) }, '위로'), i < n - 1 && h('button', { onclick: go(() => place(t, i + 1)) }, '아래로'),
    h('button', { class: 'red', onclick: go(() => remove(t)) }, '지우기'), h('button', { onclick: () => d.close() }, '닫기')));
}
function catDialog(t) {
  const set = (c) => () => {
    d.close(); flush(); edit(t, { cat: c });
    if (c >= 0) { const xs = rowsOn(t.date).filter((x) => x.key !== t.key), i = xs.findLastIndex((x) => catOf(x) === c); if (i >= 0) return place(t, i + 1); }
    draw();
  };
  const d = dialog('분류 고르기', h('div', { class: 'menu cats' }, PENS.map(([, c], i) => h('button', { 'aria-pressed': String(catOf(now(t)) === i), onclick: set(i) }, h('i', { style: { background: c } }), deco.penName(i))),
    h('button', { onclick: set(-1) }, '분류 없음'), h('button', { onclick: () => { d.close(); deco.penDialog(); } }, '이름 바꾸기'), h('button', { onclick: () => d.close() }, '닫기')));
}
function sortable(btn, li, t) { // ≡ 손잡이를 끌면 순서가 바뀐다
  let y = null, moved = false;
  btn.addEventListener('pointerdown', (e) => { if (e.button) return; y = e.clientY; moved = false; deco.setHold(true); btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', (e) => { if (y == null) return; if (Math.abs(e.clientY - y) > 6) moved = true; if (moved) { li.classList.add('lift'); li.style.translate = `0 ${e.clientY - y}px`; } });
  btn.addEventListener('pointerup', (e) => {
    if (y == null) return; y = null; deco.setHold(false); if (!moved) return;
    const rest = [...li.parentElement.querySelectorAll('[data-todo]')].filter((x) => x !== li);
    const i = rest.findIndex((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    place(t, i < 0 ? rest.length : i);
  });
  btn.addEventListener('pointercancel', () => { y = null; moved = false; deco.setHold(false); draw(); });
  btn.addEventListener('click', (e) => { if (moved) { e.stopImmediatePropagation(); moved = false; } });
}

export function highlight(t) { const pen = deco.tool.now; if (pen != null) change(t, { hl: pen === 'erase' || pen === t.hl ? null : pen, cat: t.cat ?? (pen === 'erase' ? catOf(t) : null) }); }

/* 목록 */
const bibleDone = (d) => !!store.get(`bible:${d}`)?.done;
export function score(d) {
  const ts = todosOn(d).filter((t) => !t.strike), b = reading(d).length ? 1 : 0;
  return [ts.filter((t) => markOf(t) === 'o').length + (b && bibleDone(d) ? 1 : 0), ts.length + b];
}
export function todoList(date) {
  const ts = rowsOn(date), pen = deco.tool.now;
  const late = date === today() ? store.list('todo').filter((t) => !markOf(t) && !t.strike && t.date < date) : [];
  const handle = (t, i, li) => {
    const b = h('button', { class: 'dots', 'aria-label': `${t.text} 메뉴, 끌면 순서 바꾸기`, title: '끌면 순서 바꾸기, 누르면 메뉴', 'data-fid': `more-${t.id}`, onkeydown: (e) => {
      const k = e.altKey && { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (k && ts[i + k]) { e.preventDefault(); place(t, i + k); }
    } }, '≡');
    sortable(b, li, t); b.addEventListener('click', () => menu(t, i, ts.length)); return b;
  };
  const word = (t, i) => {
    const done = bibleDone(date), li = h('li', { class: 'word', 'data-todo': t.id }, h('span', { class: 'cat' }, '말씀'), h('span', { class: 'what' }, t.text));
    li.append(handle(t, i, li), h('button', { class: 'mark', role: 'checkbox', 'aria-checked': String(done), 'aria-label': '오늘의 성경읽기 완료', 'data-fid': `bible-${date}`, onclick: () => { flush(); store.put(`bible:${date}`, { done: !done }); draw(); } }, done && h('img', { src: markSrc('o'), alt: '' })));
    return li;
  };
  const row = (t, i) => {
    if (t.word) return word(t, i);
    const color = deco.penColor(t.hl), m = markOf(t), c = catOf(t), same = i > 0 && c != null && catOf(ts[i - 1]) === c, name = c == null ? '' : deco.penName(c);
    const swipe = () => highlight(t);
    const text = h('textarea', { rows: 1, 'aria-label': pen == null ? '할 일' : `${t.text}, 눌러서 형광펜 칠하기`, readonly: pen != null, onclick: swipe, 'data-fid': `text-${t.id}`, 'data-key': t.key, 'data-field': 'text',
      oninput: () => later(t.key, () => edit(t, { text: text.value })),
      onkeydown: (e) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (pen == null) text.blur(); else swipe(); }
        if (e.altKey && e.key === 'ArrowUp' && i) { e.preventDefault(); place(t, i - 1); }
        if (e.altKey && e.key === 'ArrowDown' && i < ts.length - 1) { e.preventDefault(); place(t, i + 1); }
      } });
    text.value = t.text;
    const li = h('li', { 'data-todo': t.id, class: `m-${m || 'none'}${color ? ' hl' : ''}${t.strike ? ' strike' : ''}`, style: color && { '--h': color } },
      h('button', { class: 'cat', 'aria-label': `분류: ${name || '없음'}`, 'data-fid': `cat-${t.id}`, onclick: () => catDialog(t) }, same ? '' : name),
      h('div', { class: 'what' }, text, rule(t) && h('small', { class: 'rep' }, FREQ[rule(t).freq])));
    li.append(handle(t, i, li), markButton(t));
    return li;
  };
  const box = h('input', { type: 'text', placeholder: '할 일 적기', 'aria-label': '새 할 일', 'data-fid': 'new-todo', enterkeyhint: 'done' });
  const addOne = (e) => {
    e.preventDefault(); const text = box.value.trim(); if (!text) return;
    box.value = ''; store.put(`todo:${crypto.randomUUID()}`, { date, text, mark: '', done: false, order: end(date) }); draw();
  };
  return h('section', { class: 'todos' }, deco.label('TASKS', '할 일'),
    late.length ? h('div', { class: 'late' }, h('span', null, `지난 할 일 ${late.length}개가 남아 있어요.`), h('button', { class: 'mini show', onclick: () => carry(late, date, `${late.length}개를 오늘로 가져왔어요.`) }, '오늘로 가져오기')) : '',
    h('ul', { class: 'lines' }, ts.map(row),
      h('li', { class: 'new' }, h('span', { class: 'cat' }), h('form', { onsubmit: addOne }, box, h('button', { class: 'mini show' }, '추가'))),
      Array.from({ length: Math.max(0, 11 - ts.length) }, () => h('li', { class: 'blank', 'aria-hidden': 'true', onclick: () => box.focus() }, h('span', { class: 'cat' }), h('i', { class: 'mark' })))));
}
