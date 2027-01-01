import { h, later } from './ui.js';
import { markOf, MARK_NAME } from './marks.js';
import { todoList, todosOn, rowsOn, dailyOn, dots, highlight, markButton, score, wire as wireTodo } from './todo.js';
import { safeUrl } from './repeat.js';
import * as deco from './decor.js';
import * as store from './store.js';
import * as g from './google.js';
import { onDay, layout } from './events.js';
import { PLAN, reading, fullName } from './bible.js';
import { WD, parse, today, add, diff, dow, weekStart, addMonth, monthGrid } from './dates.js';
import { eventDialog, ddayDialog, linkDialog, settings, guard } from './dialogs.js';

let go, draw, refresh; // app.js 가 연결
export const wire = (x) => { ({ go, draw, refresh } = x); deco.wire(draw); wireTodo(draw); };
const md = (d) => { const x = parse(d); return `${x.getMonth() + 1}월 ${x.getDate()}일`; };
const wd = (d) => `${WD[dow(d)]}요일`;
const dayClass = (d, evs) => (dow(d) === 0 || evs?.some((e) => e.holiday) ? ' red' : dow(d) === 6 ? ' blue' : '');
const time = (s) => { const d = new Date(s); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

function navs(view, date, step) {
  const move = (n) => () => go(view, step(n));
  const pick = h('input', { type: 'date', value: date, 'aria-label': '날짜 고르기', 'data-fid': 'pick', onchange: (e) => e.target.value && go(view, e.target.value) });
  return h('div', { class: 'nav' }, h('button', { class: 'quiet sq', 'aria-label': '이전', 'data-fid': 'prev', onclick: move(-1) }, '‹'),
      h('button', { class: 'quiet', 'data-fid': 'today', onclick: () => go(view, today()) }, '오늘'),
      h('button', { class: 'quiet sq', 'aria-label': '다음', 'data-fid': 'next', onclick: move(1) }, '›'), pick);
}
const head = (view, date, title, sub, step) => h('header', { class: 'head' }, h('div', { class: 'title' }, h('h1', null, h('span', null, title)), sub && h('p', null, sub)), navs(view, date, step));

// 일간이 아닌 탭의 종이 한 장. 메모지와 스티커를 어디에나 붙일 수 있다
const sheet = (view, d, ...kids) => [h('div', { class: 'sheet', 'data-zone': 'p' }, ...kids, deco.decorations(deco.pageKey(view, d), 'p'))];

/* 성경 체크 */
function bibleTick(d) {
  const done = !!store.get(`bible:${d}`)?.done;
  return h('input', { type: 'checkbox', class: 'tick', checked: done, 'aria-label': `${md(d)} 성경읽기 완료`, 'data-fid': `bible-${d}`, onchange: (e) => { store.put(`bible:${d}`, { done: e.target.checked }); draw(); } });
}
/* 일정 */
const openEvent = (d, e, hour) => eventDialog(d, e, hour, refresh);
const chip = (d, e) => h('button', { class: `chip${e.allDay ? ' all' : ''}`, style: { '--c': e.color || '#1f3f63' }, 'data-fid': `ev-${e.id}-${d}`, title: e.title, onclick: () => openEvent(d, e) }, !e.allDay && h('time', null, time(e.start)), e.title);
function connectNote() {
  if (!g.linked()) return h('div', { class: 'note' }, h('p', null, '구글 캘린더를 연결하면 일정이 여기에 나타나요.'), h('button', { class: 'quiet', onclick: () => settings(refresh) }, '구글 연결'));
  if (!g.ready()) return h('div', { class: 'note' }, h('p', null, '마지막으로 받아 둔 일정이에요.'), h('button', { class: 'quiet', onclick: guard(async () => { await g.connect(); refresh(true); }) }, '다시 연결'));
  return '';
}
const PX = 44;
function timetable(d, evs) {
  const day = onDay(evs, d), blocks = layout(day, d);
  const paint = deco.painted(d), pen = deco.tool.now, mark0 = paint.search(/[0-5]/);
  const start = store.get('prefs:time')?.start ?? 6;
  const first = Math.min(start, mark0 < 0 ? start : Math.floor(mark0 / 6), ...blocks.map((b) => Math.floor(b.from / 60)));
  const hours = Array.from({ length: 24 - first }, (_, i) => first + i);
  const now = new Date();
  const box = h('div', { class: `hours${pen == null ? '' : ' painting'}`, style: { height: `${hours.length * PX}px` } },
      hours.map((x) => h('button', { class: 'hour', tabindex: pen == null ? -1 : 0, 'data-fid': `hour-${x}`, style: { height: `${PX}px` }, 'aria-label': pen == null ? `${x}시에 일정 추가` : `${x}시 한 시간 칠하기`,
        onclick: (e) => { if (pen == null) openEvent(d, null, x); else if (!e.detail) deco.paintHour(d, x); } }, h('span', null, x),
      h('span', { class: 'cells' }, Array.from({ length: 6 }, (_, k) => { const c = paint[x * 6 + k]; return h('i', { 'data-s': x * 6 + k, style: c !== '.' && { background: deco.penColor(c) } }); })))),
      blocks.map((b) => h('button', { class: 'block', 'data-fid': `ev-${b.e.id}`, onclick: () => openEvent(d, b.e),
        style: { '--c': b.e.color || '#1f3f63', top: `${((b.from - first * 60) / 60) * PX}px`, height: `${((b.to - b.from) / 60) * PX - 2}px`, '--i': b.col, '--n': b.cols } },
      h('b', null, b.e.title), h('span', null, `${time(b.e.start)}–${time(b.e.end)}${b.e.loc ? `  ${b.e.loc}` : ''}`))),
      d === today() && now.getHours() >= first ? h('i', { class: 'now', style: { top: `${((now.getHours() - first) + now.getMinutes() / 60) * PX}px` } }) : '');
  deco.paintable(box, d, first, PX, 40);
  return h('section', { class: 'time', 'data-zone': 'r' }, deco.label('TIMETABLE', '시간표', h('select', { 'aria-label': '시간표 시작 시각', 'data-fid': 'start', onchange: (e) => { store.put('prefs:time', { start: Number(e.target.value) }); draw(); } }, Array.from({ length: 13 }, (_, i) => h('option', { value: i, selected: i === start }, `${i}시부터`))), g.linked() && h('button', { class: 'mini show', 'data-fid': 'add-event', onclick: () => openEvent(d) }, '일정 추가')),
    connectNote(), h('div', { class: 'alldays' }, day.filter((e) => e.allDay).map((e) => chip(d, e))),
    deco.summary(d), box, deco.decorations(d, 'r'));
}

function ddays(d) {
  const xs = store.list('dday').filter((x) => x.date >= d).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 3);
  return h('div', { class: 'ddays' }, xs.map((x) => h('button', { onclick: () => ddayDialog(x, draw) }, x.title, h('b', null, x.date === d ? 'D-day' : `D-${diff(x.date, d)}`))),
    h('button', { class: 'add', onclick: () => ddayDialog(null, draw) }, 'D-day 추가'));
}
function links(d) {
  const xs = store.list('link').filter((x) => x.every || x.date === d).sort((a, b) => a.order - b.order);
  return h('section', { class: 'links' }, deco.label('LINKS', '링크'), h('div', { class: 'cards' }, xs.map((x) => {
    const u = safeUrl(x.url);
    return h('div', { class: 'card' }, u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, x.title) : h('button', { onclick: () => linkDialog(x, d, draw) }, x.title),
      u && h('button', { class: 'pencil', 'aria-label': `${x.title} 고치기`, onclick: () => linkDialog(x, d, draw) }, '고치기'));
  }), h('button', { class: 'card plus', 'data-fid': 'add-link', onclick: () => linkDialog(null, d, draw) }, '+ 링크')));
}
function comment(d) {
  const k = `page:${d}`, t = h('input', { type: 'text', maxlength: 60, placeholder: '오늘의 한마디', 'aria-label': '오늘의 한마디', value: store.get(k)?.comment || '', 'data-key': k, 'data-field': 'comment', 'data-fid': 'comment', oninput: () => later(k, () => store.patch(k, { comment: t.value })) });
  return t;
}
const EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export function day(d) {
  const evs = g.events(d, d), [n, all] = score(d);
  return [h('div', { class: 'dayspread' },
    h('div', { class: 'leaf', 'data-zone': 'l' },
      h('div', { class: 'top' },
        h('section', { class: 'b-date' }, deco.label('DATE', '날짜'), h('h1', { 'aria-label': `${md(d)} ${wd(d)}` }, h('span', null, d.replaceAll('-', ' '), h('b', null, EN[dow(d)])))),
        h('section', { class: 'b-dday' }, deco.label('D-DAY', '디데이'), ddays(d)),
        h('section', { class: 'b-comment' }, deco.label('COMMENT', '한마디'), comment(d)),
        h('section', { class: 'b-done' }, deco.label('DONE', '완료한 일'), h('p', { class: 'score', 'aria-label': `${all}개 중 ${n}개 완료` }, `${n}/${all}`))),
      todoList(d), links(d), h('section', { class: 'memo' }, deco.label('MEMO', '메모'), area(`memo:${d}`, 'text', '메모', 3, '')), deco.decorations(d, 'l')),
    h('div', { class: 'leaf right' }, h('div', { class: 'top2' }, h('section', { class: 'b-total' }, deco.label('TOTAL TIME', '칠한 시간 합계'), deco.total(d))), timetable(d, evs)), navs('day', d, (k) => add(d, k)))];
}

export function month(d) {
  const grid = monthGrid(d), m = d.slice(0, 7), evs = g.events(grid[0], grid.at(-1)), all = store.list('todo'), colors = dots();
  return sheet('month', d, head('month', d, `${parse(d).getMonth() + 1}월`, `${d.slice(0, 4)}년`, (n) => addMonth(d, n)), connectNote(),
    h('div', { class: 'month' }, WD.map((w, i) => h('div', { class: `wd${i === 0 ? ' red' : i === 6 ? ' blue' : ''}` }, w)),
      grid.map((x) => {
        const es = onDay(evs, x), daily = x <= today() ? dailyOn(x, all, colors) : []; // 앞날은 비워 둔다
        return deco.paintBox(h('div', { class: `cell${x.slice(0, 7) !== m ? ' out' : ''}${x === today() ? ' today' : ''}` },
          h('button', { class: `num${dayClass(x, es)}`, 'data-fid': `cell-${x}`, 'aria-label': `${md(x)} 열기`, onclick: () => go('day', x) }, h('span', null, Number(x.slice(8)))),
          es.slice(0, 3).map((e) => chip(x, e)), es.length > 3 && h('button', { class: 'more', onclick: () => go('day', x) }, `${es.length - 3}개 더`),
          daily.length ? h('button', { class: 'daily', 'aria-label': `${md(x)} 매일 항목: ${daily.map((t) => `${t.name} ${t.mark ? MARK_NAME[t.mark] : '아직'}`).join(', ')}`, onclick: () => go('day', x) },
            daily.map((t) => h('span', { class: `dy d-${t.mark || 'none'}`, style: { '--c': t.color } }, h('b', null, t.name), h('i')))) : ''), `month:${x}`);
      })));
}

export function week(d) {
  const s = weekStart(d), days = Array.from({ length: 7 }, (_, i) => add(s, i)), evs = g.events(s, days[6]);
  return sheet('week', d, head('week', d, `${md(s)}부터 ${md(days[6])}`, null, (n) => add(d, 7 * n)), connectNote(),
    h('div', { class: 'week' }, days.map((x) => {
      const es = onDay(evs, x), ts = todosOn(x); // 순서는 일간표와 같다
      return h('section', { class: x === today() ? 'today' : '' },
        h('button', { class: `dayname${dayClass(x, es)}`, 'data-fid': `w-${x}`, 'aria-label': `${md(x)} 열기`, onclick: () => go('day', x) }, h('span', null, WD[dow(x)]), h('b', null, Number(x.slice(8)))),
        h('div', { class: 'wbody' }, es.map((e) => chip(x, e)),
          h('ul', null, rowsOn(x).map((t) => t.word ? h('li', { class: 'word' }, h('label', { class: 'wb' }, bibleTick(x), h('span', null, '성경읽기'))) : h('li', { class: `m-${markOf(t) || 'none'}${t.strike ? ' strike' : ''}` }, markButton(t), deco.pressable(h('span', { class: deco.penColor(t.hl) ? 'pen-on' : '', style: { '--h': deco.penColor(t.hl) || 'none' } }, t.text), `whl-${t.id}`, () => highlight(t))))),
          !es.length && !ts.length && h('button', { class: 'more', onclick: () => go('day', x) }, '할 일 적기')));
    })), h('div', { class: 'weekmemo' }, area(`memo:w${s}`, 'text', '이번 주 메모', 1, '')));
}

export function bible(d) {
  const y = Object.keys(PLAN), done = (x) => !!store.get(`bible:${x}`)?.done, m = d.slice(0, 7), t = today();
  const n = y.filter(done).length, late = y.filter((x) => x < t && !done(x)), list = y.filter((x) => x.startsWith(m));
  const shown = PLAN[d] ? d : null;
  const status = [`365일 중 ${n}일 읽음`, late.length ? h('button', { class: 'mini show', onclick: () => go('bible', late[0]) }, `밀린 ${late.length}일 중 첫날 보기`) : ''];
  return sheet('bible', d, head('bible', d, '성경읽기', '온누리 공동체 성경읽기표 1독', (k) => addMonth(d, k)),
    h('div', { class: 'spread bibles' },
      h('div', null,
        shown && h('section', { class: 'bible big' }, h('h2', null, d === t ? '오늘 읽을 말씀' : `${md(d)} 말씀`), h('label', { class: 'refs' }, bibleTick(d), h('span', null, reading(d).map((x) => h('b', null, fullName(x)))))),
        h('section', null, h('h2', null, '올해 진도'), h('p', { class: 'row' }, status),
          h('div', { class: 'year' }, Array.from({ length: 12 }, (_, i) => {
            const k = `2027-${String(i + 1).padStart(2, '0')}`, ds = y.filter((x) => x.startsWith(k)), c = ds.filter(done).length;
            return h('button', { 'aria-pressed': String(k === m), 'data-fid': `ym-${k}`, onclick: () => go('bible', t.startsWith(k) ? t : `${k}-01`) }, h('span', null, `${i + 1}월`), h('i', { style: { '--p': `${(c / ds.length) * 100}%` } }), h('small', null, `${c}/${ds.length}`));
          })))),
      h('section', { class: 'plan' }, h('h2', null, `${Number(m.slice(5))}월 읽기표`),
        list.length ? h('ol', null, list.map((x) => deco.paintBox(h('li', { class: `${x === t ? 'today ' : ''}${done(x) ? 'done ' : ''}${dow(x) === 6 ? 'sat' : ''}` },
          h('label', null, h('span', { class: `dd${dow(x) === 0 ? ' red' : ''}` }, h('b', null, Number(x.slice(8))), WD[dow(x)]), h('span', { class: 'rr' }, reading(x).join(', '), dow(x) === 6 && h('em', null, '주일공동체')), bibleTick(x))), `bible:${x}`)))
          : h('p', { class: 'hint' }, '읽기표는 2027년에만 있어요.'))));
}

/* 글쓰기 */
function area(key, field, label, rows, ph, paint) {
  const t = h('textarea', { rows, placeholder: ph, 'data-key': key, 'data-field': field, 'data-fid': `${key}-${field}`, class: 'write', style: { '--rows': rows }, oninput: () => later(`${key}.${field}`, () => store.patch(key, { [field]: t.value })) });
  t.value = store.get(key)?.[field] || '';
  const name = h('span', null, label);
  return h('label', { class: 'field' }, paint ? deco.paintWord(name, `${key}:${field}`) : name, t);
}
function entries(view, d, kind, text) {
  const m = d.slice(0, 7);
  const xs = store.list(kind).filter((x) => x.id.startsWith(m) && text(x)).sort((a, b) => (a.id < b.id ? 1 : -1));
  return h('aside', null, h('h2', null, `${Number(m.slice(5))}월의 기록`), xs.length
    ? h('ul', { class: 'entries' }, xs.map((x) => h('li', null, h('button', { 'aria-current': x.id === d ? 'date' : null, onclick: () => go(view, x.id) }, h('b', null, `${Number(x.id.slice(8))}일`), h('span', null, text(x))))))
    : h('p', { class: 'hint' }, '아직 이 달에 쓴 글이 없어요.'));
}
export function qt(d) {
  const k = `qt:${d}`, r = reading(d);
  const fill = () => { const have = (store.get(k)?.passage || '').trim(), ref = r.map(fullName).join(', '); if (!have.includes(ref)) store.patch(k, { passage: have ? `${have}\n${ref}` : ref }); draw(); };
  return sheet('qt', d, head('qt', d, 'QT', `${md(d)} ${wd(d)}`, (n) => add(d, n)),
    h('div', { class: 'spread wide' }, h('div', { class: 'paper' }, area(k, 'passage', '본문', 2, '예: 시편 1편 1-6절', true),
      r.length && h('button', { class: 'mini show', 'data-fid': 'fill', onclick: fill }, '오늘 읽기 범위 넣기'.replace('오늘', d === today() ? '오늘' : '이날')),
      area(k, 'meditate', '묵상', 6, '마음에 남은 말씀과 그 이유', true), area(k, 'apply', '적용', 4, '오늘 실천할 한 가지', true), area(k, 'pray', '기도', 4, '', true)),
    entries('qt', d, 'qt', (x) => x.passage || x.meditate || x.apply || x.pray)));
}
const WEATHER = ['맑음', '구름', '흐림', '비', '눈'], MOOD = ['기쁨', '감사', '평온', '지침', '슬픔'];
export function diary(d) {
  const k = `diary:${d}`, v = store.get(k) || {};
  const pick = (f, label, xs) => h('div', { class: 'pick', role: 'group', 'aria-label': label }, deco.paintWord(h('span', null, label), `${k}:${f}`), xs.map((x) => h('button', { 'aria-pressed': String(v[f] === x), 'data-fid': `${f}-${x}`, onclick: () => { store.patch(k, { [f]: v[f] === x ? '' : x }); draw(); } }, x)));
  const t = h('input', { type: 'text', class: 'write name', placeholder: '제목', 'aria-label': '제목', value: v.title || '', 'data-key': k, 'data-field': 'title', 'data-fid': `${k}-title`, oninput: () => later(`${k}.title`, () => store.patch(k, { title: t.value })) });
  return sheet('diary', d, head('diary', d, md(d), wd(d), (n) => add(d, n)),
    h('div', { class: 'spread wide' }, h('div', { class: 'paper' }, h('div', { class: 'picks' }, pick('weather', '날씨', WEATHER), pick('mood', '기분', MOOD)), t, area(k, 'text', '일기', 14, '오늘 있었던 일', true)),
      entries('diary', d, 'diary', (x) => x.title || x.text || [x.weather, x.mood].filter(Boolean).join(', '))));
}
