// Service worker minimo para tornar o app instalavel (PWA)
// Estrategia: network-first para navegacao, cache-first para assets estaticos
const CACHE = 'kora-v19';
const ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/logo.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // nunca intercepta chamadas de API nem recursos de outras origens
  // (ex.: challenges.cloudflare.com do Turnstile) — o fetch dentro do SW
  // obedece a CSP com que o worker foi instalado e pode bloquear terceiros.
  // /metricas.html e /metricas.js tambem ficam de fora: sao servidos
  // cache-first e arquivos sem hash no nome ficariam presos em versao
  // antiga para sempre (ja aconteceu — painel servia JS velho sem o tema)
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/metricas.html' ||
    url.pathname === '/metricas.js' ||
    url.origin !== self.location.origin
  )
    return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
    return;
  }
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copia));
          return res;
        }),
    ),
  );
});
