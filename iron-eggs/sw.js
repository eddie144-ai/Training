// Offline copy of Iron & Eggs 2027. Bump VERSION whenever a file below changes, including the shared gym-fuel/ ones.
// Network first, so an update shows on the next online open; the cache is only used when offline.
const VERSION = 'ironeggs-v2.12';
const OLD = '../gym-fuel/';
const FILES = ['./', './index.html', './style.css', './manifest.json',
  ...['app', 'backgrounds', 'backup', 'balance', 'blocks', 'burn', 'chains', 'charts', 'custom', 'dairy', 'day', 'drive', 'garmin', 'importer', 'names', 'next', 'ocr', 'packet', 'plan', 'recipes', 'reset', 'store', 'talk', 'training', 'ui', 'util', 'videos', 'view-balance', 'view-body', 'view-browse', 'view-burn', 'view-custom', 'view-day', 'view-food', 'view-garmin', 'view-more', 'view-names', 'view-pick', 'view-plan', 'view-recipes', 'view-today', 'view-train', 'view-videos', 'view-week', 'week', 'workouts'].map((f) => `./js/${f}.js`),
  ...['data.js', 'session.js', 'cut.js', 'library.js', 'meals.js', 'photos.js', 'scan.js', 'foodai.js', 'exercises.json', 'icons/logo.jpg', 'icons/logo-mark.png', 'icons/icon-192.png'].map((f) => OLD + f)];
const VENDOR = 'ironeggs-vendor';
// The background photos: kept once and reused between versions, so a changed photo needs a new file name.
const PHOTOS = [`${OLD}bg.jpg`, ...Array.from({ length: 11 }, (_, i) => `./photos/${i + 1}.jpg`)], PHOTO = /\/(gym-fuel\/bg|iron-eggs\/photos\/\d+)\.jpg$/;
const keepPhotos = () => caches.open(VENDOR).then((c) => Promise.all(PHOTOS.map((p) => c.match(p).then((hit) => hit || c.add(p))))).catch(() => { /* each is kept when it's first shown */ });
// The barcode and Garmin screen readers: fixed versions, kept after the first download. They're asked for by address,
// as a script tag's own request gives an answer that can't be checked, and so was never kept.
const SCANNER = /^https:\/\/(cdn|fastly)\.jsdelivr\.net\/npm\/(barcode-detector|zxing-wasm|tesseract\.js|tesseract\.js-core|@tesseract\.js-data\/eng)@/;
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(keepPhotos).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ironeggs-v') && k !== VERSION && k !== VENDOR).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (PHOTO.test(req.url) || SCANNER.test(req.url) || FONTS.test(req.url)) {
    e.respondWith(caches.open(VENDOR).then((c) => c.match(req).then((hit) => hit || fetch(SCANNER.test(req.url) ? req.url : req).then((res) => { if (res.ok) c.put(req.url, res.clone()); return res; }))));
    return;
  }
  // Google sign-in, Drive, Open Food Facts and the photo AI always go straight to the network.
  if (new URL(req.url).origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(key, copy)); }
    return res;
  }).catch(() => caches.open(VERSION).then((c) => c.match(key)).then((hit) => hit || Response.error())));
});
