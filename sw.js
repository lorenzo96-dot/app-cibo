const CACHE = 'app-cibo-static-v52';
const FILE = ['./', './index.html', './style.css', './app.js', './motore.js', './voto.js', './nutrienti.js', './nutriscore.js', './categoria_auto.js', './guida.js', './guida_ui.js', './miaspesa.js', './miaspesa_ui.js', './data/fodmap.json', './data/miaspesa.json', './completa.js', './alternative.js', './ricerca.js', './ricerca_ai.js', './negozi.js', './idoneita.js', './registro.js', './scansione.js', './archivio.js',
  './archivio_dati.js', './ocr.js', './immagine_ocr.js', './testo_ocr.js', './foto.js', './foto_ui.js', './offline.js', './miniatura.js', './regole_fodmap.json', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', evento => {
  evento.waitUntil(caches.keys().then(nomi => Promise.all(nomi.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', evento => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const vendor = url.href.startsWith(new URL('./vendor/', self.registration.scope).href);
  if (!vendor && !FILE.some(f => new URL(f, self.registration.scope).href === url.href)) return;
  evento.respondWith(vendor
    ? caches.match(evento.request).then(cached => cached || fetch(evento.request).then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(evento.request, copia)); }
        return r;
      }))
    : fetch(evento.request, { cache: 'no-cache' }).then(r => { // controlla sempre il server: niente app.js vecchio con index.html nuovo (cache HTTP di GitHub Pages)
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(evento.request, copia)); }
        return r;
      }).catch(() => caches.match(evento.request)));
});
