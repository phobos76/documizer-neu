// Hält das Programm offline bereit. Zählerdaten laufen nicht hierüber. Die Fassung setzt paket.sh bei jedem Build.
const FASSUNG = 'meterizer-20270101_1945';
const LESEN = 'meterizer-lesen-1';                  // Texterkennung, rund 28 MB, siehe lesen.js. Bleibt über neue Fassungen hinweg liegen.
const PROGRAMM = ['./', 'stil.css', 'handy.css', 'app.js', 'ansichten.js', 'diagramm.js', 'rechnen.js', 'kosten.js', 'symbole.js', 'uebersichten.js', 'fristen.js', 'analyse.js', 'grund.js', 'pruefen.js', 'dropbox.js', 'tresor.js', 'speicher.js', 'aufnahme.js', 'lesen.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-hell-180.png', 'icon-hell-192.png', 'icon-hell-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(PROGRAMM.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('meterizer-') && n !== FASSUNG && n !== LESEN).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(FASSUNG).then(async c => await c.match(e.request.mode === 'navigate' ? './' : e.request) ?? await caches.match(e.request) ?? fetch(e.request)));
});
