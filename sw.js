// Hält das Programm offline bereit. Zählerdaten laufen nicht hierüber. Die Fassung setzt paket.sh bei jedem Build.
const FASSUNG = 'meterizer-20270101_1301';
const PROGRAMM = ['./', 'stil.css', 'handy.css', 'app.js', 'ansichten.js', 'diagramm.js', 'rechnen.js', 'kosten.js', 'symbole.js', 'uebersichten.js', 'grund.js', 'pruefen.js', 'dropbox.js', 'tresor.js', 'speicher.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-hell-180.png', 'icon-hell-192.png', 'icon-hell-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(PROGRAMM.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('meterizer-') && n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(FASSUNG).then(async c => await c.match(e.request.mode === 'navigate' ? './' : e.request) ?? fetch(e.request)));
});
