// Hält das Programm selbst offline bereit. Dokumente und Suchindex laufen nicht hierüber.
// Unter einer Adresse mit „-neu“ am Ende mit eigenem Vorrat, sonst räumten sich beide Apps gegenseitig auf
const ART = /-neu\/[^/]*$/i.test(location.pathname) ? 'probe-documizer-' : 'documizer-';
const FASSUNG = ART + '19';
const PROGRAMM = ['./', 'stil.css', 'app.js', 'arbeiter.js', 'suche.js', 'tresor.js', 'dropbox.js', 'speicher.js', 'gesicht.js', 'eingang.js', 'feiertage.js', 'namen.js', 'manifest.webmanifest', 'manifest-neu.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-nacht-180.png', 'icon-nacht-192.png', 'icon-hell-180.png', 'icon-hell-192.png', 'pdf/pdf.js', 'pdf/pdf.worker.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(FASSUNG).then(c => c.addAll(PROGRAMM.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(ART) && n !== FASSUNG).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const suche = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(FASSUNG).then(async c => {
    const da = await c.match(suche);
    if (da) return da;
    const r = await fetch(e.request);
    if (r.ok) c.put(e.request, r.clone());       // Schriften der PDF-Anzeige
    return r;
  }));
});
