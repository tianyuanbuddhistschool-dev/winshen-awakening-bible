/* 我創造的覺醒聖經 —— 服務工作檔：只儲存不刪除，啟用時唔清除任何快取 */
const CACHE = 'awakening-bible-v3';
const SHELL = ['./', './index.html', './styles.css', './app.js', './manifest.json',
  './xy/masters.json', './xy/techniques.json', './xy/curriculum.json',
  './xy/parapsychology.json', './xy/self_hypnosis.json', './xy/practices.json',
  './xy/content_all.json', './xy/preload_manifest.json',
  './xy/audio/喚醒_正常.mp3', './xy/audio/喚醒_中斷.mp3',
  './xy/audio/呼吸節拍_四四六.mp3', './xy/audio/呼吸節拍_四七八.mp3', './xy/audio/呼吸節拍_四六八.mp3'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isHtml = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  const isJson = url.pathname.endsWith('.json');
  if (isHtml || isJson || url.pathname.endsWith('sw.js')) {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return r;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
