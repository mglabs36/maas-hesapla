// Uygulamanın sayfasını (index.html) üretir:
//  - Hesap motoru, rapor ve PDF: kaynak/Maas_Hesapla.js içindeki CORE (değiştirilmeden)
//  - Arayüz: app/web/ui.js + app/web/style.css (Material 3)
// Kullanım: node tools/make.js kaynak/Maas_Hesapla.js app/src/main/assets/index.html
const fs = require('fs');
const path = require('path');

const [srcPath, outPath, ...flags] = process.argv.slice(2);
const PWA = flags.includes('--pwa');
const VERSION = (flags.find((f) => f.startsWith('--version=')) || '').slice(10);
if (!srcPath || !outPath) throw new Error('Kullanım: node tools/make.js <kaynak.js> <cikis.html>');
const root = path.join(__dirname, '..');

const full = fs.readFileSync(srcPath, 'utf8');
const start = full.indexOf('const ROLES');
const end = full.indexOf('// ---------------- 3) EKRAN');
if (start < 0 || end < 0) throw new Error('Kaynak dosyada beklenen bölümler bulunamadı.');
const { CORE, DEFAULTS, ROLES } = new Function(full.slice(start, end) + '\nreturn { CORE, DEFAULTS, ROLES };')();

const uiSrc = fs.readFileSync(path.join(root, 'app/web/ui.js'), 'utf8');
const WEBAPP = new Function(uiSrc + '\nreturn WEBAPP;')();
const CSS = fs.readFileSync(path.join(root, 'app/web/style.css'), 'utf8');
// Vardiyalarım: çizelge okuyucu ve vardiya takvimi (hesap motorundan ayrı)
const CIZELGE = new Function(fs.readFileSync(path.join(root, 'app/web/cizelge.js'), 'utf8') + '\nreturn CIZELGE;')();
const VARDIYA = new Function(fs.readFileSync(path.join(root, 'app/web/vardiya.js'), 'utf8') + '\nreturn VARDIYA;')();

// Hesap motorunun çalıştığını derleme sırasında doğrula (bilinen örnek: 30 gün, 21 vardiya)
const core = CORE(DEFAULTS);
const check = core.calculate({ days: 30, shifts: 21, izin: 0, ucretsiz: 0, bayram: 0, ekfm: 0 }, { ...DEFAULTS });
if (Math.abs(check.fm - 41.5) > 1e-9) throw new Error('Hesap motoru doğrulaması başarısız: ' + check.fm);

// PDF raporlarının başlığındaki logo (JPEG)
const logoPath = path.join(root, 'app/web/logo_pdf.jpg');
const logoJs = fs.existsSync(logoPath) ? `window.__PDF_LOGO = { w: 220, h: 220, b64: '${fs.readFileSync(logoPath).toString('base64')}' };` : '';

const script = `
${logoJs}
${VERSION ? `window.__APP_VERSION = ${JSON.stringify(VERSION)};` : ''}
(function () {
  var KEY = 'maasHesap.v1';
  var db0 = { settings: {}, history: [], nextId: 1 };
  try { var x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && typeof x === 'object') db0 = x; } catch (e) {}
  // Android: kayıt ayrıca dosyaya yazılır (WebView kendi kaydını birkaç saniye geç yazar; o arada uygulama kapanırsa son değişiklik kaybolurdu)
  var KV = window.Android && typeof window.Android.kvSave === 'function' ? window.Android : null;
  if (KV) try {
    var f0 = JSON.parse(KV.kvLoad() || 'null');
    if (f0 && f0.db && typeof f0.db === 'object' && f0.ts > (+localStorage.getItem(KEY + '.ts') || 0)) { db0 = f0.db; localStorage.setItem(KEY, JSON.stringify(f0.db)); localStorage.setItem(KEY + '.ts', String(f0.ts)); }
  } catch (e) {}
  var __core = (${CORE.toString()})(${JSON.stringify(DEFAULTS)});
  window.__CIZELGE = (${CIZELGE.toString()})();
  window.__VARDIYA = ${VARDIYA.toString()};
  (${WEBAPP.toString()})(__core, { db: db0, place: 'Bu telefon (uygulama hafızası). Düzenli yedek almanı öneririm.' }, ${JSON.stringify(ROLES)});
  var NATIVE = window.Android;
  function dl(name, blob) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  function handle(m) {
    if (m.t === 'save') {
      if (KV) try { var ts = Date.now(); KV.kvSave(JSON.stringify({ ts: ts, db: m.db })); localStorage.setItem(KEY + '.ts', String(ts)); } catch (e) {}
      try { localStorage.setItem(KEY, JSON.stringify(m.db)); } catch (e) { alert('Kaydedilemedi: ' + e.message); }
    } else if (m.t === 'pdf') {
      if (NATIVE) { NATIVE.sharePdf(m.name, m.b64); return; }
      var b = atob(m.b64); var u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      dl(m.name + '.pdf', new Blob([u], { type: 'application/pdf' }));
    } else if (m.t === 'share') {
      if (NATIVE) { NATIVE.shareText(m.text); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(m.text).then(function () { alert('Metin panoya kopyalandı.'); }, function () { dl('Maas_Hesap.txt', new Blob([m.text], { type: 'text/plain' })); });
      else dl('Maas_Hesap.txt', new Blob([m.text], { type: 'text/plain' }));
    }
  }
  function flush() { JSON.parse(window.__take()).forEach(handle); }
  window.__flush = flush;
  setInterval(flush, 200);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
})();
`;

// Android'in eski WebView sürümleri (Chrome 80 öncesi) ?? işlecini tanımaz ve sayfa hiç açılmaz; aynı anlama gelen eski yazımı kullanılır
const pageScript = /[\\/]assets[\\/]/.test(outPath) ? script.replace(/([\w.]+(?:\[[^\[\]]+\])?) \?\? ('[^']*'|\d+)/g, '($1 == null ? $2 : $1)') : script;
if (pageScript !== script) { if (/[^?]\?\?[^?]/.test(pageScript)) throw new Error('?? işleci kaldı'); new Function(pageScript); }

const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#2f4a70" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#131518" media="(prefers-color-scheme: dark)">
${PWA ? `<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="MG Security PRO">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="format-detection" content="telephone=no">` : ''}
<title>MG Security PRO</title><style>${CSS}</style></head>
<body><div class="sbar"></div><main id="main"></main>
<script>${pageScript}</script>
${PWA ? `<script>if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });</script>` : ''}
</body></html>`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html);
console.log('Yazıldı:', outPath, html.length, 'bayt');
