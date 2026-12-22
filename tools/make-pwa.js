// iPhone / web (PWA) sürümünü üretir: node tools/make-pwa.js <çıkış klasörü> [sürüm]
// Çıkış: index.html, manifest.webmanifest, sw.js, logo.png, fonts/, icons/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'build-pwa'));
const version = process.argv[3] || 'web';
fs.mkdirSync(out, { recursive: true });

execFileSync('node', [path.join(__dirname, 'make.js'), path.join(root, 'kaynak/Maas_Hesapla.js'), path.join(out, 'index.html'), '--pwa', `--version=${version}`], { stdio: 'inherit' });

const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
copy(path.join(root, 'app/src/main/assets/logo.png'), path.join(out, 'logo.png'));
for (const f of fs.readdirSync(path.join(root, 'app/src/main/assets/fonts'))) copy(path.join(root, 'app/src/main/assets/fonts', f), path.join(out, 'fonts', f));
// OpenCV (tablo çizgileri için; ilk çizelge okumada indirilir ve önbelleğe girer)
if (fs.existsSync(path.join(root, 'app/src/main/assets/opencv.js'))) copy(path.join(root, 'app/src/main/assets/opencv.js'), path.join(out, 'opencv.js'));
for (const f of fs.readdirSync(path.join(root, 'app/web/pwa/icons'))) copy(path.join(root, 'app/web/pwa/icons', f), path.join(out, 'icons', f));

const manifest = {
  name: 'MG Security PRO — Güvenlik Personeli Maaş ve Vardiya Yönetimi',
  short_name: 'MG Security PRO',
  description: 'Vardiyalı çalışanlar için fazla mesai, bayram, ek mesai ve kesintileri hesaba katan tahmini net maaş hesaplayıcı.',
  lang: 'tr',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#eceef1',
  theme_color: '#2f4a70',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Önbelleğe alınacak dosyalar ve içerik özeti (her yeni sürümde önbellek yenilenir)
const files = [];
const walk = (d, rel = '') => { for (const f of fs.readdirSync(d)) { if (f.startsWith('.')) continue; const p = path.join(d, f), r = rel ? `${rel}/${f}` : f; if (fs.statSync(p).isDirectory()) walk(p, r); else if (!/^(sw\.js|README\.md|\.nojekyll|opencv\.js)$/.test(r)) files.push(r); } };
walk(out);
const hash = crypto.createHash('sha256');
for (const f of files.sort()) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const ver = hash.digest('hex').slice(0, 12);
fs.writeFileSync(path.join(out, 'sw.js'), `// Güvenlik Maaş Hesaplama — çevrimdışı önbellek (otomatik üretildi)
const CACHE = 'maas-${ver}';
const FILES = ${JSON.stringify(['./', ...files], null, 2)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match('./'))));
});
`);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`PWA hazır: ${out} (${files.length} dosya, önbellek ${ver})`);
