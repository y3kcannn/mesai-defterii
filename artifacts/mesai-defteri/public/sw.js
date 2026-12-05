// '__APP_VERSION__' derlemede (scripts/build.mjs) değiştirilir: her yayında sw.js baytları değişir, tarayıcı yenisini kurar.
// Derleme SHELL'in JS/CSS girdilerini index.html'deki ?v=<sürüm>'lü adreslerle değiştirir.
const CACHE = 'mesai-defteri-shell-__APP_VERSION__';
const BASE = new URL('./', location).pathname; // Netlify kökü veya GitHub Pages alt klasörü
const SHELL = ['', 'css/tema.css', 'css/app.css', 'js/supa.js', 'js/supabase-config.js', 'js/hesaplama.js', 'js/sync.js', 'js/app.js', 'js/lib/alpine.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon-maskable-512.png', 'icons/favicon-32.png'];
const on = (e, f) => addEventListener(e, f);

// cache:'no-cache' = koşullu istek (ETag/304): yeni dosya gelir, sayfanın az önce indirdiği tekrar tam inmez.
// Tek tek eklenir (addAll ya hep ya hiç): biri inemezse diğerleri yine çevrimdışı kabukta kalır.
on('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => Promise.allSettled(SHELL.map(f => c.add(new Request(BASE + f, { cache: 'no-cache' })))))
  .catch(() => {}).then(() => skipWaiting())));

on('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('mesai-defteri-') && k != CACHE).map(k => caches.delete(k))))
  .then(() => clients.claim())));

on('fetch', e => {
  const req = e.request, url = new URL(req.url), nav = req.mode == 'navigate', key = nav ? url.pathname : req; // her sayfa (/, /tablo/) kendi kopyası
  if (req.method != 'GET' || url.origin != location.origin || url.pathname.startsWith(BASE + 'api/')) return;
  // version.json hep ağdan
  if (url.pathname == BASE + 'version.json') return e.respondWith(fetch(req, { cache: 'no-store' }));
  // Sürümlü dosya (?v=): içerik o sürüm için sabit → önbellekte varsa ağa gidilmez
  const cached = !nav && url.searchParams.has('v') && caches.match(req);
  e.respondWith((cached || Promise.resolve()).then(c => c || networkFirst(e, req, url, nav, key)));
});

// Ağ öncelikli, HTTP yeniden doğrulamalı. Ağ 5 sn'de yanıt vermezse tam eşleşen önbellek kopyası sunulur
// (iOS'ta zayıf bağlantıda beyaz ekranda kalmasın); ağ yanıtı arka planda önbelleği yine günceller.
function networkFirst(e, req, url, nav, key) {
  const net = fetch(nav ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' })).then(r => {
    // /tablo → /tablo/ gibi yönlendirmeler: gezinme yönlendirilmiş yanıtı kabul etmez, tarayıcıya yeniden yönlendir
    if (nav && r.redirected) return Response.redirect(r.url, 302);
    if (r.ok && r.type == 'basic') { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {})); }
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  return new Promise(resolve => {
    let done;
    const finish = r => r && !done && resolve(done = r);
    // Yavaş ağ: yalnız tam eşleşme (farklı sürümden dosya karışmasın); yoksa ağı beklemeye devam
    const slow = setTimeout(() => caches.match(key).then(finish, () => {}), 5e3);
    // Çevrimdışı: tam eşleşme, sorgusuz eşleşme, gezinmede uygulama kabuğu
    net.then(r => { clearTimeout(slow); finish(r); }, async () => {
      clearTimeout(slow);
      try { finish(await caches.match(key) || await caches.match(key, { ignoreSearch: true }) || nav && await caches.match(BASE) || Response.error()); }
      catch { finish(Response.error()); }
    });
  });
}
