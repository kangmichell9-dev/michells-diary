// 기록 하나 = { v: 내용(null이면 지움), t: 고친 시각, b: 마지막으로 맞춘 시각 }
const TEXT = { diary: ['title', 'text'], qt: ['passage', 'meditate', 'apply', 'pray'], memo: ['text'], note: ['text'], page: ['comment'] };

// 여러 기기 파일에서 기록마다 가장 최근 것을 고른다
export function newest(files) {
  const out = {};
  for (const f of files) {
    for (const [k, r] of Object.entries(f || {})) {
      if (!r || typeof r.t !== 'number') continue;
      if (!out[k] || r.t > out[k].t) out[k] = { v: r.v, t: r.t };
    }
  }
  return out;
}

function joinText(key, a, b) { // a: 이 기기, b: 다른 기기
  const fields = TEXT[key.split(':')[0]];
  if (!fields || !a || !b) return null;
  const v = { ...a, ...Object.fromEntries(Object.entries(b).filter(([, x]) => x !== '' && x != null)) };
  for (const f of fields) {
    const x = a[f] || '', y = b[f] || '';
    if (x === y || !y || x.includes(y)) v[f] = x;
    else if (!x || y.includes(x)) v[f] = y;
    else v[f] = f === 'title' || f === 'passage' || f === 'comment' ? `${x} / ${y}` : `${x}\n\n[다른 기기에서 쓴 글]\n${y}`;
  }
  return v;
}

// 이 기기 기록과 다른 기기 기록을 합쳐, 바뀐 것만 돌려준다
export function merge(local, remote, now = Date.now()) {
  const changes = {};
  for (const [k, r] of Object.entries(remote)) {
    const l = local[k];
    if (!l) { changes[k] = { v: r.v, t: r.t, b: r.t }; continue; }
    const base = l.b || 0;
    const edited = l.t !== base;
    if (r.t === l.t) { if (edited) changes[k] = { ...l, b: l.t }; continue; }
    if (!edited) { if (r.t > l.t) changes[k] = { v: r.v, t: r.t, b: r.t }; continue; }
    if (r.t <= base) continue; // 이 기기에서만 고침
    const joined = joinText(k, l.v, r.v);
    if (joined) changes[k] = { v: joined, t: Math.max(now, l.t + 1, r.t + 1), b: r.t };
    else if (TEXT[k.split(':')[0]] && (l.v || r.v)) { // 한쪽은 지우고 한쪽은 고친 글: 글을 남긴다
      changes[k] = { v: l.v || r.v, t: Math.max(now, l.t + 1, r.t + 1), b: r.t };
    } else if (r.t > l.t) changes[k] = { v: r.v, t: r.t, b: r.t };
    else changes[k] = { ...l, b: r.t };
  }
  return changes;
}
