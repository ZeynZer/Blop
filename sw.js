// Blop — hors-ligne : l'application marche sans réseau après la première visite (réseau d'abord, cache en secours).
// Pour publier une mise à jour : changer VERSION.
const VERSION = 'blop-v5';
const CORE = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/core.js', 'js/math.js', 'js/face.js', 'js/api.js', 'js/config.js', 'js/studio.js', 'js/llm.js', 'js/md.js', 'js/llm-worker.js', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Page « isolée » (COOP/COEP) : le cerveau complet peut alors calculer sur plusieurs cœurs quand il n'a pas de WebGPU.
const isolate = (res) => { if (!res || res.status === 0) return res; const h = new Headers(res.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h }); };
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const nav = e.request.mode === 'navigate';
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return res; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
    .then((res) => (nav ? isolate(res) : res)));
});
