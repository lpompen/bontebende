// Offline opslag. Nieuwe modules hier toevoegen; js/main.js registreert deze worker.
const CACHE = 'bontebende-1.2.0';
const FILES = [
  './', './index.html', './style.css', './manifest.webmanifest',
  ...['config', 'versie', 'spelkern', 'minigame', 'net', 'bouw', 'figuren', 'feest', 'bot', 'rad', 'verloop', 'invoer', 'scherm', 'synth', 'audio', 'ui', 'main'].map(n => `./js/${n}.js`),
  ...['index', 'duwplateau', 'muntenvangen', 'balkspringen', 'sprintrace', 'ballon', 'wegvallendetegels', 'kleurvlak', 'bomdoorgeven', 'kistkiezen', 'hengelen', 'uilenwacht', 'kroonjacht', 'verfstrijd', 'krukkendans', 'tikkertje', 'verfballen', 'schietkraam', 'schapendrijven', 'rollendetonnen', 'vloedgolf', 'sjoelbaan'].map(n => `./js/minigames/${n}.js`),
  './js/vendor/three.module.js', './js/vendor/LICENSE.txt',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
));
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting' || event.data?.type === 'skipWaiting') self.skipWaiting();
});
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('bontebende-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(event.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate') {
        const shell = await cache.match('./index.html'); if (shell) return shell;
      }
      throw error;
    }
  }));
});
