// 앱 파일을 기기에 담아 오프라인에서도 열리게 한다. 파일을 고치면 VERSION 을 올린다.
const VERSION = 'diary-11';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'ui', 'views', 'dialogs', 'store', 'merge', 'dates', 'bible', 'plan', 'events', 'google', 'config', 'marks', 'decor', 'repeat', 'todo', 'mini'].map((f) => `js/${f}.js`),
  ...['korean-400', 'korean-700', 'latin-400', 'latin-700'].map((f) => `fonts/gaegu-${f}-normal.woff2`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('diary-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
