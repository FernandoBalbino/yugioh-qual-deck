// Entrega as imagens guardadas no aparelho. O GitHub Pages só deixa o navegador guardar por 10 minutos; aqui elas ficam até o nome do cache mudar (baixar.js).
// O resto (página, scripts, listas) passa direto pela rede: uma publicação nova aparece na hora.
const CACHE = new URL(location).searchParams.get('c');
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(all => Promise.all(all.filter(n => n.startsWith('qualdeck-') && n !== CACHE).map(n => caches.delete(n)))) // só os deste site: o endereço é dividido com outros projetos
  .then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !/\.(webp|jpg)$/.test(u.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(u.href);
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.status === 200) e.waitUntil(cache.put(u.href, r.clone()).catch(() => {})); // disco cheio: segue sem guardar
    return r;
  })());
});
