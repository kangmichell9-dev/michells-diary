// 표시(○△×→), 형광펜, 스티커의 자료와 계산
export const MARKS = ['', 'o', 'tri', 'x', 'to'];
export const MARK_NAME = { '': '표시 없음', o: '완료', tri: '조금 함', x: '못 함', to: '다음 날로 넘김' };
// 첫 버전에서 적은 할 일은 done 만 있다
export const markOf = (t) => t.mark ?? (t.done ? 'o' : '');
export const nextMark = (m) => MARKS[(MARKS.indexOf(m) + 1) % MARKS.length];

export const PENS = [['집중', '#9fe0d0'], ['수업', '#fbc49d'], ['회의', '#b4d3f6'], ['소통', '#f8e08a'], ['공부', '#d5c3f2'], ['개인', '#f7b8cc']];

// 월간표의 매일 항목 점 색깔
export const DOTS = [['초록', '#3f9a63'], ['파랑', '#3d7cc9'], ['주황', '#e07b2e'], ['보라', '#8a5cc4'], ['분홍', '#d9548f'], ['청록', '#1f9aa0'], ['노랑', '#d9a400'], ['갈색', '#8d6748']];
// [이름, 고른 색 번호 또는 null] 목록 → 이름마다 색 번호. 고르지 않은 것에는 안 쓴 색을 차례로 준다
export function dotMap(items) {
  const out = new Map(items.filter(([, c]) => DOTS[c])), all = DOTS.map((_, i) => i);
  for (const [k] of items) if (!out.has(k)) { const used = new Set(out.values()); out.set(k, all.find((i) => !used.has(i)) ?? out.size % DOTS.length); }
  return out;
}

// 하루 = 10분 칸 144개. 칸마다 형광펜 번호(0-5) 또는 '.'
export const SLOTS = 144;
export const joinHours = (byHour) => Array.from({ length: 24 }, (_, i) => (/^[.0-5]{6}$/.test(byHour[i]) ? byHour[i] : '......')).join('');
export function fill(day, a, b, pen) {
  const [s, e] = a <= b ? [a, b] : [b, a];
  return day.slice(0, s) + (pen === 'erase' ? '.' : String(pen)).repeat(e - s + 1) + day.slice(e + 1);
}
export const hourOf = (day, i) => day.slice(i * 6, i * 6 + 6);
export const minutes = (day, pen) => [...day].filter((c) => (pen == null ? c !== '.' : c === String(pen))).length * 10;
export const clock = (m) => [Math.floor(m / 60) && `${Math.floor(m / 60)}시간`, m % 60 && `${m % 60}분`].filter(Boolean).join(' ') || '0분';

const R = '#d9413c', N = '#1f3f63', Y = '#f6c94a', G = '#5b9a5f', P = '#ee8fa8', W = '#fdfdff';
const line = (c, w = 5) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
export const STICKERS = {
  star: ['별', `<path d="M51 8l12 26 29 4-21 20 6 29-26-14-26 14 5-29L9 38l29-4z" fill="${R}" stroke="${R}" stroke-width="6" stroke-linejoin="round"/>`],
  heart: ['하트', `<path d="M50 88C18 64 8 48 12 31c4-18 27-21 38-3 11-18 34-15 38 3 4 17-6 33-38 57z" fill="${R}"/><path d="M25 42c-1-9 4-13 9-14" ${line('#fff', 5)}/>`],
  check: ['참 잘했어요', `<circle cx="50" cy="50" r="40" ${line(R, 6)}/><path d="M30 51l15 16 27-34" ${line(R, 9)}/>`],
  flower: ['꽃', `<g fill="${P}"><circle cx="50" cy="25" r="17"/><circle cx="74" cy="43" r="17"/><circle cx="65" cy="71" r="17"/><circle cx="35" cy="71" r="17"/><circle cx="26" cy="43" r="17"/></g><circle cx="50" cy="51" r="14" fill="${Y}"/>`],
  coffee: ['커피', `<path d="M72 46h7a11 11 0 010 24h-8" ${line(N, 6)}/><path d="M18 40h56v22a22 22 0 01-22 22H40a22 22 0 01-22-22z" fill="${N}"/><path d="M34 28c-5-7 5-9 0-17M50 28c-5-7 5-9 0-17" ${line('#8a6a52')}/>`],
  book: ['책', `<path d="M50 27C38 17 22 17 9 21v57c13-4 29-4 41 6 12-10 28-10 41-6V21c-13-4-29-4-41 6z" fill="${N}"/><path d="M46 31c-9-6-19-7-29-5v42c10-2 20-1 29 5zM54 31c9-6 19-7 29-5v42c-10-2-20-1-29 5z" fill="${W}"/>`],
  cross: ['십자가', `<path d="M42 9h16v24h23v16H58v42H42V49H19V33h23z" fill="#8a6a52" stroke="#8a6a52" stroke-width="4" stroke-linejoin="round"/>`],
  pray: ['촛불', `<path d="M50 9c13 15 14 22 8 29-4 5-12 5-16 0-6-7-5-14 8-29z" fill="${Y}"/><path d="M50 42v9" ${line(N, 4)}/><rect x="36" y="51" width="28" height="32" rx="3" fill="#ece7f6" stroke="#b9a9d8" stroke-width="3"/><path d="M24 88h52" ${line('#8a6a52', 7)}/>`],
  sun: ['해', `<circle cx="50" cy="50" r="21" fill="${Y}"/><path d="M50 9v9M50 82v9M9 50h9M82 50h9M21 21l6 6M73 73l6 6M79 21l-6 6M27 73l-6 6" ${line('#e9a52f', 7)}/>`],
  rain: ['비', `<path d="M28 60a18 18 0 012-36 24 24 0 0145 5 16 16 0 01-1 31z" fill="#8fb4de"/><path d="M33 71l-4 12M51 71l-4 12M69 71l-4 12" ${line('#2b62a8', 6)}/>`],
  leaf: ['새싹', `<path d="M50 90V48" ${line(G, 7)}/><path d="M50 54C50 32 34 23 11 24c1 22 15 33 39 30zM50 46c0-21 15-31 39-31 0 23-15 34-39 31z" fill="${G}"/>`],
  gift: ['선물', `<rect x="16" y="45" width="68" height="43" rx="3" fill="${P}"/><rect x="11" y="31" width="78" height="17" rx="3" fill="${R}"/><path d="M50 31v57" ${line(W, 9)}/><path d="M50 30C38 5 18 18 50 30 82 18 62 5 50 30z" ${line(R, 5)}/>`],
};
export const stickerSrc = (k) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${STICKERS[k][1]}</svg>`)}`;
const SHAPE = { o: '<circle cx="12" cy="12" r="7.5"/>', tri: '<path d="M12 4.5l8 14.5H4z"/>', x: '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>', to: '<path d="M3.5 12h16M13.5 6l6 6-6 6"/>' };
export const markSrc = (m) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#c9302c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${SHAPE[m]}</svg>`)}`;
