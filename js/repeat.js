// 반복 할 일: 규칙 하나를 적어 두면 해당하는 날마다 나타난다 (규칙을 만든 날은 원래 할 일이 그대로 있으므로 뺀다)
import { diff, dow, parse } from './dates.js';
export const FREQ = { day: '매일', week: '매주', month: '매달', year: '매년' };
const last = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();

export function occurs(r, d) {
  if (!r || d <= r.start || (r.end && d > r.end)) return false;
  if (r.freq === 'day') return diff(d, r.start) > 0;
  if (r.freq === 'week') return dow(d) === dow(r.start);
  const a = parse(r.start), b = parse(d);
  const sameDay = b.getDate() === Math.min(a.getDate(), last(b)); // 31일이 없는 달은 마지막 날
  if (r.freq === 'month') return sameDay;
  return r.freq === 'year' && a.getMonth() === b.getMonth() && sameDay;
}
// i 번째 자리에 넣을 때의 순서값. 사이가 너무 좁으면 null (전체를 다시 매긴다)
export function between(orders, i) {
  const a = orders[i - 1], b = orders[i];
  if (a == null && b == null) return Date.now();
  if (a == null) return b - 1000;
  if (b == null) return a + 1000;
  return b - a < 0.01 ? null : (a + b) / 2;
}
export function safeUrl(s) {
  const t = (s || '').trim(); if (!t) return '';
  try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) && !/^[\w.-]+:\d/.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; }
}
