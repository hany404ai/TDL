/* Service Worker - تخزين كامل للعمل بدون إنترنت */
const VERSION = 'v1';                       // غيّر الرقم عند تحديث الملفات ليصل التحديث للمستخدمين
const CACHE = 'todo-pwa-' + VERSION;
const SORTABLE_CDN = 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js';
const LOCAL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(LOCAL_FILES);
    // مكتبة السحب من الـ CDN (طلب no-cors ينتج استجابة opaque يمكن تخزينها)
    try {
      const res = await fetch(new Request(SORTABLE_CDN, { mode: 'no-cors' }));
      await cache.put(SORTABLE_CDN, res);
    } catch (e) { /* سيُخزَّن عند أول تحميل ناجح لاحقاً */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('todo-pwa-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isSortable = req.url === SORTABLE_CDN;
  if (!sameOrigin && !isSortable) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });

    // تحديث في الخلفية (stale-while-revalidate)
    const network = fetch(isSortable ? new Request(SORTABLE_CDN, { mode: 'no-cors' }) : req)
      .then((res) => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(isSortable ? SORTABLE_CDN : req, res.clone());
        return res;
      })
      .catch(() => null);

    if (cached) { event.waitUntil(network); return cached; }

    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    return new Response('غير متصل', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
