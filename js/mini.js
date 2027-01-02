// 메뉴만 띄우기: 다른 프로그램 위에 떠 있는 작은 창 (PC의 Chrome, Edge)
import { h, toast } from './ui.js';
import * as store from './store.js';

export const supported = () => 'documentPictureInPicture' in window && matchMedia('(min-width: 900px)').matches;
export const shown = () => supported() && !store.meta.miniOff;
let win = null, last = null;

export function paint(tabs, view, go) {
  last = [tabs, view, go]; if (!win) return;
  const had = win.document.activeElement?.dataset?.tab;
  win.document.body.replaceChildren(h('h1', null, "Michell's Day by Day"), h('nav', { 'aria-label': '다이어리 메뉴' }, tabs.map(([v, t]) =>
    h('button', { 'data-tab': v, 'aria-current': v === view ? 'page' : null, onclick: () => { window.focus(); go(v); } }, t))));
  if (had) win.document.querySelector(`[data-tab="${had}"]`)?.focus();
}
export async function open() {
  if (win) { win.close(); return; }
  try { win = await window.documentPictureInPicture.requestWindow({ width: 210, height: 380 }); } catch (e) { console.warn(e); return toast('작은 창을 띄우지 못했어요. 한 번 더 눌러 주세요.'); }
  win.document.documentElement.lang = 'ko'; win.document.title = "Michell's Day by Day"; win.document.body.className = 'mini-win';
  win.document.head.append(h('link', { rel: 'stylesheet', href: new URL('style.css', location.href).href }));
  win.addEventListener('pagehide', () => { win = null; });
  paint(...last);
}
