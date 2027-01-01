import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN, BOOKS, fullName } from '../js/bible.js';
import { newest, merge } from '../js/merge.js';
import { monthGrid, weekStart, add, diff, addMonth, valid } from '../js/dates.js';

const chapters = (d) => PLAN[d].flatMap((r) => {
  const [b, c] = r.split(' '); const [a, z = a] = c.split('-').map(Number);
  return Array.from({ length: z - a + 1 }, (_, i) => [b, a + i]);
});
const NT0 = Object.keys(BOOKS).indexOf('마');

test('읽기표: 2027년 365일이 모두 있다', () => {
  let d = '2027-01-01'; for (let i = 0; i < 365; i++, d = add(d, 1)) assert.ok(PLAN[d]?.length, d);
  assert.equal(Object.keys(PLAN).length, 365);
});
test('읽기표: 구약은 빠짐·겹침 없이 순서대로 한 번', () => {
  const want = Object.entries(BOOKS).slice(0, NT0).filter(([b]) => b !== '시').flatMap(([b, [, n]]) => Array.from({ length: n }, (_, i) => `${b}${i + 1}`));
  const got = Object.keys(PLAN).flatMap(chapters).filter(([b]) => b !== '시' && Object.keys(BOOKS).indexOf(b) < NT0).map((x) => x.join(''));
  assert.deepEqual(got, want);
});
test('읽기표: 신약은 한 번 마친 뒤 마태복음부터 다시 로마서까지', () => {
  const nt = Object.entries(BOOKS).slice(NT0).flatMap(([b, [, n]]) => Array.from({ length: n }, (_, i) => `${b}${i + 1}`));
  const got = Object.keys(PLAN).flatMap(chapters).filter(([b]) => Object.keys(BOOKS).indexOf(b) >= NT0).map((x) => x.join(''));
  assert.deepEqual(got, [...nt, ...nt.slice(0, nt.indexOf('롬16') + 1)]);
});
test('읽기표: 시편은 날마다 한 편씩 이어진다', () => {
  const got = Object.keys(PLAN).flatMap(chapters).filter(([b]) => b === '시').map(([, n]) => n);
  assert.equal(got.length, 365); got.forEach((n, i) => assert.equal(n, (i % 150) + 1));
});
test('성경 이름', () => { assert.equal(fullName('왕상 9-10'), '열왕기상 9-10장'); assert.equal(fullName('시 119'), '시편 119편'); });

test('날짜 계산', () => {
  assert.equal(weekStart('2027-01-01'), '2026-12-27'); assert.equal(add('2027-02-28', 1), '2027-03-01');
  assert.equal(diff('2027-12-25', '2027-01-01'), 358); assert.equal(addMonth('2027-01-31', 1), '2027-02-01');
  assert.equal(monthGrid('2027-02-10').length, 35); assert.equal(monthGrid('2027-01-10').length, 42);
  assert.ok(!valid('2027-02-30'));
});

test('합치기: 다른 기기의 새 기록을 가져온다', () => {
  assert.deepEqual(merge({}, { 'todo:a': { v: { text: 'x' }, t: 5 } }), { 'todo:a': { v: { text: 'x' }, t: 5, b: 5 } });
});
test('합치기: 이 기기에서만 고친 기록은 그대로', () => {
  assert.deepEqual(merge({ 'todo:a': { v: 2, t: 9, b: 5 } }, { 'todo:a': { v: 1, t: 5 } }), {});
});
test('합치기: 오래된 기록이 새 기록을 되돌리지 않는다', () => {
  assert.deepEqual(merge({ 'todo:a': { v: null, t: 9, b: 9 } }, { 'todo:a': { v: 1, t: 5 } }), {});
});
test('합치기: 양쪽에서 고친 일기는 둘 다 남는다', () => {
  const r = merge({ 'diary:d': { v: { text: '집에서', mood: '' }, t: 9, b: 5 } }, { 'diary:d': { v: { text: '밖에서', mood: '기쁨' }, t: 8 } }, 20)['diary:d'];
  assert.match(r.v.text, /집에서[\s\S]*밖에서/); assert.equal(r.v.mood, '기쁨'); assert.equal(r.t, 20); assert.equal(r.b, 8);
  // 합친 결과를 상대 기기가 받으면 같은 내용이 된다
  assert.equal(merge({ 'diary:d': { v: { text: '밖에서' }, t: 8, b: 8 } }, { 'diary:d': r })['diary:d'].v.text, r.v.text);
});
test('합치기: 한쪽이 지운 글을 다른 쪽이 고쳤으면 글을 남긴다', () => {
  assert.equal(merge({ 'diary:d': { v: { text: '새 글' }, t: 7, b: 5 } }, { 'diary:d': { v: null, t: 9 } }, 20)['diary:d'].v.text, '새 글');
});
test('합치기: 여러 기기 파일 중 가장 최근 것', () => {
  assert.equal(newest([{ a: { v: 1, t: 1 } }, { a: { v: 2, t: 3 } }, { a: { v: 3, t: 2 } }, null]).a.v, 2);
});

const { normalize, span, toBody, check, layout, onDay } = await import('../js/events.js');
const cal = { id: 'me', name: '나', color: '#123', canEdit: true };
test('일정: 종일 일정의 끝 날짜', () => {
  const e = normalize({ id: '1', summary: 'a', start: { date: '2027-01-30' }, end: { date: '2027-02-02' } }, cal);
  assert.deepEqual(span(e), ['2027-01-30', '2027-02-01']);
  assert.equal(onDay([e], '2027-02-01').length, 1); assert.equal(onDay([e], '2027-02-02').length, 0);
  const b = toBody({ title: 'a', allDay: true, d1: '2027-01-30', d2: '2027-02-01', loc: '', memo: '' }, 'Asia/Seoul');
  assert.equal(b.end.date, '2027-02-02');
});
test('일정: 자정에 끝나면 다음 날에 나오지 않는다', () => {
  const e = { allDay: false, start: '2027-01-01T22:00', end: '2027-01-02T00:00' };
  assert.deepEqual(span(e), ['2027-01-01', '2027-01-01']);
});
test('일정: 입력 검사', () => {
  const f = { title: 'a', allDay: false, d1: '2027-01-01', t1: '10:00', d2: '2027-01-01', t2: '09:00' };
  assert.ok(check(f)); assert.equal(check({ ...f, t2: '11:00' }), ''); assert.ok(check({ ...f, title: ' ' }));
});
test('일정: 겹치면 나란히, 안 겹치면 전체 폭', () => {
  const ev = (a, b) => ({ allDay: false, start: `2027-01-01T${a}`, end: `2027-01-01T${b}` });
  const r = layout([ev('09:00', '11:00'), ev('10:00', '12:00'), ev('13:00', '14:00')], '2027-01-01');
  assert.deepEqual(r.map((x) => [x.col, x.cols]), [[0, 2], [1, 2], [0, 1]]);
});

const M = await import('../js/marks.js');
const fs = await import('node:fs');
test('표시: 누를 때마다 ○ △ × → 빈칸, 첫 버전 기록도 읽는다', () => {
  let m = ''; const seen = []; for (let i = 0; i < 5; i++) { m = M.nextMark(m); seen.push(m); }
  assert.deepEqual(seen, ['o', 'tri', 'x', 'to', '']); assert.equal(M.markOf({ done: true }), 'o'); assert.equal(M.markOf({ done: true, mark: 'x' }), 'x');
});
test('형광펜: 칠하기, 거꾸로 끌기, 지우기, 합계', () => {
  let d = M.joinHours({}); assert.equal(d.length, 144);
  d = M.fill(d, 59, 54, 2); assert.equal(M.hourOf(d, 9), '222222'); d = M.fill(d, 57, 62, 0);
  assert.equal(M.minutes(d), 90); assert.equal(M.minutes(d, 2), 30); d = M.fill(d, 0, 143, 'erase'); assert.equal(M.minutes(d), 0);
  assert.equal(M.clock(320), '5시간 20분'); assert.equal(M.clock(60), '1시간'); assert.equal(M.clock(10), '10분');
});
test('메모지: 두 기기에서 고친 글을 모두 남긴다', () => {
  const r = merge({ 'note:a': { v: { text: '가', x: 0 }, t: 9, b: 5 } }, { 'note:a': { v: { text: '나', x: 0.4 }, t: 8 } }, 20)['note:a'].v;
  assert.match(r.text, /가[\s\S]*나/);
});
test('오프라인 목록에 모든 js 파일이 들어 있다', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of fs.readdirSync(new URL('../js/', import.meta.url))) assert.ok(sw.includes(`'${f.replace('.js', '')}'`), f);
});

const R = await import('../js/repeat.js');
test('반복: 매일, 매주, 매달 말일, 매년, 끝나는 날', () => {
  const r = (freq, start, end) => ({ freq, start, end });
  assert.ok(!R.occurs(r('day', '2027-01-01'), '2027-01-01')); assert.ok(R.occurs(r('day', '2027-01-01'), '2027-01-02')); assert.ok(!R.occurs(r('day', '2027-01-05'), '2027-01-02'));
  assert.ok(R.occurs(r('week', '2027-01-01'), '2027-01-08')); assert.ok(!R.occurs(r('week', '2027-01-01'), '2027-01-09'));
  assert.ok(R.occurs(r('month', '2027-01-31'), '2027-02-28')); assert.ok(R.occurs(r('month', '2027-01-31'), '2027-03-31')); assert.ok(!R.occurs(r('month', '2027-01-31'), '2027-03-28'));
  assert.ok(R.occurs(r('year', '2027-05-08'), '2028-05-08')); assert.ok(!R.occurs(r('year', '2027-05-08'), '2027-06-08'));
  assert.ok(R.occurs(r('day', '2027-01-01', '2027-01-03'), '2027-01-03')); assert.ok(!R.occurs(r('day', '2027-01-01', '2027-01-03'), '2027-01-04'));
});
test('순서 바꾸기: 사이값과 좁은 틈', () => {
  assert.equal(R.between([10, 20], 1), 15); assert.ok(R.between([10, 20], 0) < 10); assert.ok(R.between([10, 20], 2) > 20); assert.equal(R.between([10, 10], 1), null);
});
test('링크 주소: 웹 주소만 연다', () => {
  assert.equal(R.safeUrl('example.com/a'), 'https://example.com/a'); assert.equal(R.safeUrl('http://a.kr'), 'http://a.kr/');
  for (const x of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/a', '안녕', '']) assert.equal(R.safeUrl(x), '', x);
});

test('월간표 점 색깔: 고른 색을 지키고 나머지는 겹치지 않게', async () => {
  const { dotMap, DOTS } = await import('../js/marks.js');
  assert.deepEqual([...dotMap([['말씀', null], ['QT', 0], ['운동', undefined]])].sort(), [['QT', 0], ['말씀', 1], ['운동', 2]].sort());
  const many = dotMap(Array.from({ length: 12 }, (_, i) => [`일${i}`, null]));
  assert.equal(many.size, 12); assert.ok([...many.values()].every((i) => DOTS[i]));
});
