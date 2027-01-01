// 날짜는 모두 'YYYY-MM-DD' 글자로 다룬다
export const WD = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
export const dow = (s) => parse(s).getDay();
export const weekStart = (s) => add(s, -dow(s));
export const addMonth = (s, n) => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
export const monthGrid = (s) => {
  const first = s.slice(0, 7) + '-01';
  const start = weekStart(first);
  const len = diff(addMonth(first, 1), start);
  return Array.from({ length: Math.ceil(len / 7) * 7 }, (_, i) => add(start, i));
};
export const valid = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '') && !isNaN(parse(s)) && iso(parse(s)) === s;
