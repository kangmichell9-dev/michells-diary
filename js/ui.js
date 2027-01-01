// 화면 조각을 만드는 도구. 글은 항상 textContent로 넣어 안전하다
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue; // 빈 값은 건너뛴다
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}

// 입력 중에는 잠깐 모았다가 저장하고, 칸을 벗어나거나 화면을 바꾸면 바로 저장한다
const waiting = new Map();
export function later(id, fn) { clearTimeout(waiting.get(id)?.timer); waiting.set(id, { fn, timer: setTimeout(() => run(id), 400) }); }
function run(id) { const w = waiting.get(id); if (!w) return; clearTimeout(w.timer); waiting.delete(id); w.fn(); }
export const flush = () => [...waiting.keys()].forEach(run);

let timer;
export function toast(text, action, fn) {
  const t = document.getElementById('toast');
  t.replaceChildren(h('span', null, text), action ? h('button', { onclick: () => { t.className = ''; fn(); } }, action) : '');
  t.className = 'show'; clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, action ? 7000 : 3500);
}

export function dialog(title, ...body) {
  const back = document.activeElement?.dataset?.fid;
  const d = h('dialog', { 'aria-label': title }, h('h2', null, title), ...body);
  d.addEventListener('close', () => { d.remove(); if (back) document.querySelector(`[data-fid="${CSS.escape(back)}"]`)?.focus(); });
  document.body.append(d); d.showModal();
  return d;
}
export function ask(title, text, yes) {
  return new Promise((ok) => {
    const d = dialog(title, h('p', null, text), h('div', { class: 'row end' },
      h('button', { class: 'quiet', onclick: () => d.close() }, '취소'),
      h('button', { class: 'danger', onclick: () => { ok(true); d.close(); } }, yes)));
    d.addEventListener('close', () => ok(false));
  });
}
