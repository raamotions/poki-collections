// Naikkan versi setiap kali file aplikasi diubah
const CACHE = 'poki-hpp-v37';
const FILES = ['./', 'index.html', 'style.css', 'script.js', 'auth.js', 'sinkron.js', 'toko.js', 'profil.js', 'karyawan.js', 'surat.js', 'riwayat.js', 'aktif.js', 'firebase-config.js', ...['app', 'auth', 'firestore'].map(n => `https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`), 'vendor/html5-qrcode.min.js', 'vendor/qrcode.js', 'vendor/JsBarcode.min.js', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('poki-hpp-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Ambil dari internet dulu; kalau offline pakai cache
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !(e.request.url.startsWith(self.location.origin) || e.request.url.startsWith('https://www.gstatic.com/firebasejs/'))) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});