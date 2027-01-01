import { h, dialog, ask, toast } from './ui.js';
import * as store from './store.js';
import * as g from './google.js';
import { check } from './events.js';
import { iso, valid, today } from './dates.js';
import { safeUrl } from './repeat.js';
import { supported } from './mini.js';

export const guard = (fn) => async (...a) => { try { await fn(...a); } catch (x) { toast(x.message || String(x)); } };
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function eventDialog(date, old, hour, done) {
  if (!g.linked()) return settings(done);
  if (!old && !g.ready()) return toast('일정을 추가하려면 구글을 다시 연결해 주세요.', '다시 연결', guard(async () => { await g.connect(); done(true); }));
  const s = old && !old.allDay ? new Date(old.start) : null, f = old && !old.allDay ? new Date(old.end) : null;
  const h0 = Math.min(hour ?? 9, 23), p = (n) => String(n).padStart(2, '0');
  const v = old ? {
    title: old.title, allDay: old.allDay, loc: old.loc, memo: old.memo,
    d1: old.allDay ? old.start : iso(s), d2: old.allDay ? spanEnd(old) : iso(f), t1: s ? hm(s) : '09:00', t2: f ? hm(f) : '10:00',
  } : { title: '', allDay: false, loc: '', memo: '', d1: date, d2: date, t1: `${p(h0)}:00`, t2: h0 === 23 ? '23:59' : `${p(h0 + 1)}:00` };
  const ro = old && !old.canEdit;
  const inp = (k, type, label) => { const i = h('input', { type, value: v[k], disabled: ro, 'aria-label': label }); i.addEventListener('input', () => { v[k] = i.value; }); return i; };
  const title = inp('title', 'text', '제목');
  const t1 = inp('t1', 'time', '시작 시각'), t2 = inp('t2', 'time', '끝 시각'), d1 = inp('d1', 'date', '시작 날짜'), d2 = inp('d2', 'date', '끝 날짜');
  let prev = v.d1;
  d1.addEventListener('change', () => { if (v.d2 === prev || v.d2 < v.d1) { v.d2 = v.d1; d2.value = v.d1; } prev = v.d1; });
  const all = h('input', { type: 'checkbox', checked: v.allDay, disabled: ro, onchange: () => { v.allDay = all.checked; t1.hidden = t2.hidden = v.allDay; } });
  t1.hidden = t2.hidden = v.allDay;
  const memo = h('textarea', { rows: 3, disabled: ro, oninput: () => { v.memo = memo.value; } }); memo.value = v.memo;
  const err = h('p', { class: 'err', role: 'alert' });
  const busy = async (btn, fn) => { btn.disabled = true; err.textContent = ''; try { await fn(); d.close(); done(true); } catch (x) { err.textContent = x.message; btn.disabled = false; } };
  const form = h('form', { onsubmit: (ev) => {
    ev.preventDefault(); err.textContent = check(v); if (err.textContent) return;
    busy(save, async () => { await g.saveEvent(old, v); toast('구글 캘린더에 저장했어요.'); });
  } },
  h('label', null, '제목', title), h('label', { class: 'inline' }, all, '하루 종일'),
  h('div', { class: 'when' }, h('span', null, '시작'), d1, t1, h('span', null, '끝'), d2, t2),
  h('label', null, '장소', inp('loc', 'text', '장소')), h('label', null, '메모', memo),
  old && h('p', { class: 'hint' }, `캘린더: ${old.calName}${ro ? '. 보기만 할 수 있는 일정이에요.' : old.repeat ? '. 반복 일정이라 이 날짜만 바뀝니다.' : ''}`), err,
  h('div', { class: 'row end' },
    old && !ro && h('button', { type: 'button', class: 'danger left', onclick: async (ev) => {
      const b = ev.currentTarget;
      if (await ask('일정 삭제', `'${old.title}' 일정을 구글 캘린더에서 삭제할까요?${old.repeat ? ' 반복 일정 중 이 날짜만 삭제됩니다.' : ''}`, '삭제')) busy(b, async () => { await g.deleteEvent(old); toast('일정을 삭제했어요.'); });
    } }, '삭제'),
    h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, ro ? '닫기' : '취소'),
    !ro && h('button', { class: 'main', id: 'save-event' }, '저장')));
  const save = form.querySelector('#save-event');
  const d = dialog(old ? '일정' : '새 일정', form);
  if (!old) title.focus();
}
function spanEnd(o) { const d = new Date(`${o.end}T00:00`); d.setDate(d.getDate() - 1); const s = iso(d); return s < o.start ? o.start : s; }

export function ddayDialog(old, done) {
  const t = h('input', { type: 'text', value: old?.title || '', maxlength: 30 }), dt = h('input', { type: 'date', value: old?.date || '' });
  const err = h('p', { class: 'err', role: 'alert' });
  const d = dialog(old ? 'D-day 고치기' : 'D-day 추가', h('form', { onsubmit: (e) => {
    e.preventDefault();
    if (!t.value.trim() || !valid(dt.value)) { err.textContent = '이름과 날짜를 모두 적어 주세요.'; return; }
    store.put(old?.key || `dday:${crypto.randomUUID()}`, { title: t.value.trim(), date: dt.value }); d.close(); done();
  } }, h('label', null, '이름', t), h('label', null, '날짜', dt), err, h('div', { class: 'row end' },
    old && h('button', { type: 'button', class: 'danger left', onclick: () => { const { title, date } = old; store.remove(old.key); d.close(); done(); toast('D-day를 지웠어요.', '되돌리기', () => { store.put(old.key, { title, date }); done(); }); } }, '지우기'),
    h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, '취소'), h('button', { class: 'main' }, '저장'))));
}

export function linkDialog(old, date, done) {
  const t = h('input', { type: 'text', value: old?.title || '', maxlength: 30 }), u = h('input', { type: 'text', inputmode: 'url', value: old?.url || '', placeholder: 'https://', autocapitalize: 'off', spellcheck: 'false' });
  const every = h('input', { type: 'checkbox', checked: !!old?.every }), err = h('p', { class: 'err', role: 'alert' });
  const d = dialog(old ? '링크 고치기' : '링크 추가', h('form', { onsubmit: (e) => {
    e.preventDefault(); const url = safeUrl(u.value);
    if (!t.value.trim()) { err.textContent = '이름을 적어 주세요.'; return; }
    if (u.value.trim() && !url) { err.textContent = '주소를 확인해 주세요. 예: https://example.com'; return; }
    store.put(old?.key || `link:${crypto.randomUUID()}`, { title: t.value.trim(), url, every: every.checked, date: old?.date || date, order: old?.order || Date.now() }); d.close(); done();
  } }, h('label', null, '이름', t), h('label', null, '주소 (없으면 메모처럼 쓰세요)', u), h('label', { class: 'inline' }, every, '모든 날에 보이기'), err, h('div', { class: 'row end' },
    old && h('button', { type: 'button', class: 'danger left', onclick: () => { const { key, id, ...v } = old; store.remove(key); d.close(); done(); toast('링크를 지웠어요.', '되돌리기', () => { store.put(key, v); done(); }); } }, '지우기'),
    h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, '취소'), h('button', { class: 'main' }, '저장'))));
}

export const install = { prompt: null };
export function settings(done) {
  const id = h('input', { type: 'text', value: g.clientId(), placeholder: '….apps.googleusercontent.com', autocomplete: 'off', spellcheck: 'false' });
  const err = h('p', { class: 'err', role: 'alert' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    try {
      const j = JSON.parse(await file.files[0].text());
      if (j.app !== 'diary2027' || typeof j.recs !== 'object' || !j.recs) throw 0;
      const n = (await store.absorb(j.recs)).length; d.close(); done(); toast(n ? `기록 ${n}개를 가져왔어요.` : '이미 모두 들어 있는 기록이에요.');
    } catch { err.textContent = '이 앱에서 만든 백업 파일이 아니에요.'; }
  } });
  const d = dialog('설정',
    h('section', null, h('h3', null, '구글 연결'),
      h('p', { class: 'hint' }, g.linked() ? (g.ready() ? '연결되어 있어요. 캘린더와 기록을 맞추고 있습니다.' : '로그인 시간이 끝났어요. 다시 연결하면 이어서 맞춥니다.') : '연결하면 구글 캘린더가 보이고, PC와 휴대폰의 기록이 같아집니다.'),
      h('label', null, '구글 연결용 ID', id),
      h('div', { class: 'row' },
        h('button', { class: 'main', onclick: async () => {
          err.textContent = '';
          const v = id.value.trim();
          if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { err.textContent = '연결용 ID는 .apps.googleusercontent.com 으로 끝나야 해요. 설치 안내서의 3단계를 봐 주세요.'; return; }
          try { if (v !== g.clientId()) await store.setMeta('clientId', v); await g.connect(); d.close(); done(true); toast('구글에 연결했어요.'); } catch (x) { err.textContent = x.message; }
        } }, g.linked() ? '다시 연결' : '구글 연결'),
        g.linked() && h('button', { class: 'quiet', onclick: async () => { await g.disconnect(); d.close(); done(); toast('연결을 끊었어요. 이 기기의 기록은 그대로 있어요.'); } }, '연결 끊기'))),
    h('section', null, h('h3', null, '백업'),
      h('div', { class: 'row' },
        h('button', { class: 'quiet', onclick: () => {
          const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'diary2027', saved: new Date().toISOString(), recs: store.snapshot() })], { type: 'application/json' }));
          h('a', { href: u, download: `2027다이어리-백업-${today()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 1e4);
        } }, '파일로 저장'),
        h('button', { class: 'quiet', onclick: () => file.click() }, '백업 가져오기'), file)),
    supported() && h('section', null, h('h3', null, '메뉴만 띄우기'), h('p', { class: 'hint' }, '메뉴만 있는 작은 창을 다른 프로그램 위에 띄웁니다. 큰 창은 닫지 말고 최소화해 두세요.'),
      h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !store.meta.miniOff, onchange: (e) => { store.setMeta('miniOff', !e.target.checked); done(); } }), '위쪽에 메뉴만 단추 보이기')),
    !matchMedia('(display-mode: standalone)').matches && h('section', null, h('h3', null, '이 기기에 설치'),
      install.prompt ? h('button', { class: 'quiet', onclick: async () => { install.prompt.prompt(); await install.prompt.userChoice; install.prompt = null; d.close(); } }, '앱으로 설치')
        : h('p', { class: 'hint' }, '브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 눌러 주세요.')),
    err, h('div', { class: 'row end' }, h('button', { class: 'quiet', onclick: () => d.close() }, '닫기')));
  if (g.clientId()) g.prepare().catch(() => {});
}
