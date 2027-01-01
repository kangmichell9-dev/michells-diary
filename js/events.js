// 구글 일정 변환 (화면·네트워크와 무관한 계산만)
import { iso, add } from './dates.js';

export function normalize(e, cal) {
  const allDay = !!e.start?.date;
  return {
    id: e.id, cal: cal.id, calName: cal.name, color: cal.color, canEdit: cal.canEdit && !e.locked && (!e.eventType || e.eventType === 'default'),
    holiday: cal.id.includes('#holiday'), title: e.summary || '(제목 없음)', loc: e.location || '', memo: e.description || '',
    allDay, start: allDay ? e.start.date : e.start.dateTime, end: allDay ? e.end.date : e.end.dateTime, repeat: !!e.recurringEventId,
  };
}
// 일정이 걸치는 첫날과 마지막 날 (구글의 종일 일정 끝 날짜는 '다음 날'로 온다)
export function span(e) {
  if (e.allDay) { const last = add(e.end, -1); return [e.start, last < e.start ? e.start : last]; }
  const s = new Date(e.start), f = new Date(e.end);
  return [iso(s), iso(f > s ? new Date(f - 1) : s)];
}
export const onDay = (events, d) => events.filter((e) => { const [a, b] = span(e); return a <= d && d <= b; })
  .sort((a, b) => (b.allDay - a.allDay) || (new Date(a.start) - new Date(b.start)));

// 입력창 값 → 구글 형식
export function toBody(f, zone) {
  const b = { summary: f.title.trim(), location: f.loc, description: f.memo };
  if (f.allDay) {
    b.start = { date: f.d1, dateTime: null, timeZone: null };
    b.end = { date: add(f.d2, 1), dateTime: null, timeZone: null };
  } else {
    b.start = { dateTime: new Date(`${f.d1}T${f.t1}`).toISOString(), timeZone: zone, date: null };
    b.end = { dateTime: new Date(`${f.d2}T${f.t2}`).toISOString(), timeZone: zone, date: null };
  }
  return b;
}
export function check(f) {
  if (!f.title.trim()) return '일정 제목을 적어 주세요.';
  if (!f.d1 || !f.d2 || (!f.allDay && (!f.t1 || !f.t2))) return '날짜와 시간을 모두 골라 주세요.';
  const a = f.allDay ? f.d1 : `${f.d1}T${f.t1}`, b = f.allDay ? f.d2 : `${f.d2}T${f.t2}`;
  if (f.allDay ? b < a : b <= a) return '끝나는 때가 시작보다 늦어야 해요.';
  return '';
}
// 겹치는 일정을 나란히 놓을 자리 계산: 분 단위 [{e, from, to, col, cols}]
export function layout(events, d) {
  const t0 = new Date(`${d}T00:00`).getTime(), DAY = 1440;
  const xs = events.filter((e) => !e.allDay).map((e) => {
    const from = Math.max(0, (new Date(e.start) - t0) / 6e4), to = Math.min(DAY, (new Date(e.end) - t0) / 6e4);
    return { e, from, to: Math.max(to, Math.min(DAY, from + 30)) };
  }).sort((a, b) => a.from - b.from || b.to - a.to);
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map((x) => x.col + 1)); group.forEach((x) => { x.cols = n; }); group = []; };
  for (const x of xs) {
    if (x.from >= end) { close(); end = -1; }
    let c = 0; while (group.some((g) => g.col === c && g.to > x.from)) c++;
    x.col = c; group.push(x); end = Math.max(end, x.to);
  }
  close();
  return xs;
}
