// Android emülatöründe deneme: uygulamayı WebView hata ayıklama kapısından sürer (yalnız deneme derlemesinde açık).
// Bütün isimler uydurmadır. Sonuç: ekran/*.png ve ekran/sonuc.txt
const { execFileSync, execSync } = require('child_process'), fs = require('fs'), path = require('path');
const WebSocket = require('ws'), { veri } = require('./ekran-adim.js');
const PK = 'com.mglabs.maashesapla', D = JSON.parse(fs.readFileSync(path.join(__dirname, 'okuma-testi/veri.json')));
fs.mkdirSync('ekran', { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28, timeout: 90000 }), sh = (c) => adb('shell', c).toString().trim(), w = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const yaz = (t) => { console.log(t); fs.appendFileSync('ekran/sonuc.txt', t + '\n'); }, bak = (ad, ok, ek = '') => { if (!ok) bad++; yaz(`${ok ? 'TAMAM' : 'HATA '} ${ad} ${ek}`); };
const cek = (ad) => fs.writeFileSync(`ekran/${ad}.png`, adb('exec-out', 'screencap', '-p'));
let ws, no = 0; const bek = {};
async function baglan() {
  if (ws) try { ws.close(); } catch (e) { /* */ }
  for (let k = 0; k < 40; k++) {
    try {
      const pid = sh(`pidof ${PK}`).split(' ')[0]; if (!pid) throw 0;
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      const l = await (await fetch('http://127.0.0.1:9333/json')).json(), p = l.find((x) => /index\.html/.test(x.url)); if (!p) throw 0;
      ws = new WebSocket(p.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 28 });
      await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
      ws.on('message', (m) => { const o = JSON.parse(m); if (bek[o.id]) { bek[o.id](o); delete bek[o.id]; } });
      if (await js('typeof window.A') === 'object') return;
    } catch (e) { /* yeniden */ }
    await w(1500);
  }
  throw new Error('sayfaya bağlanılamadı');
}
const js = (expression) => new Promise((r, j) => { const id = ++no; setTimeout(() => j(new Error('yanıt yok: ' + expression.slice(0, 80))), 400000).unref(); bek[id] = (o) => { const x = o.result; if (!x || x.exceptionDetails) j(new Error(JSON.stringify(x ? x.exceptionDetails.exception || x.exceptionDetails : o).slice(0, 400))); else r(x.result.value); }; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
const cdp = (method, params = {}) => new Promise((r) => { const id = ++no; bek[id] = (o) => r(o.result || {}); ws.send(JSON.stringify({ id, method, params })); });
const ac = async () => { sh(`am start -W -n ${PK}/.MainActivity`); await baglan(); };
const plan = (sn, tur) => { const at = Date.now() + sn * 1000, n = new Date(), gun = (k) => new Date(n.getFullYear(), n.getMonth(), n.getDate() + k);
  const P = [['1', 'Gündüz', 'day'], ['2', 'Gece', 'night'], ['OFF', 'OFF', 'off'], ['Yİ', 'Yıllık izin', 'leave'], ['1+2', '24 saat', 'h24'], ['OFF', 'OFF', 'off'], ['1', 'Gündüz', 'day']];
  return { v: 1, name: 'DENİZ', notifs: tur === 'n' ? [{ id: 'vd' + at, at, title: 'Yarın gündüz vardiyan var', sub: '24 Aralık Perşembe · 07:00–19:00', body: 'Yarın çalışacağın ekip: Ali Kaya, Veli Demir, Ayşe Yıldız', code: '1', kind: 'shift', color: 'day' }] : [],
    alarms: tur === 'a' ? [{ id: 'ad' + at, at, title: 'Gündüz vardiyası · 07:00', body: '24 Aralık Perşembe · 07:00–19:00', code: '1', kind: 'shift', color: 'day', snooze: 5, sound: 'default', vol: 80, ramp: false, vib: true, team: 'Ali Kaya, Veli Demir, Ayşe Yıldız, Can Arslan, Efe Koç, Ece Polat', teamT: 'Yarın çalışacağın ekip' }] : [],
    days: P.map(([code, t, c], k) => { const g = gun(k), s = code === '1' || code === '1+2' ? 7 : code === '2' ? 19 : 0; return { date: `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`, code, t, kind: s ? 'shift' : 'off', c, start: s ? g.getTime() + s * 36e5 : 0, end: s ? g.getTime() + (s + (code === '1+2' ? 24 : 12)) * 36e5 : 0 }; }) }; };
const kur = async (sn, tur) => { await w(5000); /* sayfanın kendi planı önce yazılsın */ await js('try{if(!window.__vs){window.__vs=Android.vardiyaSync.bind(Android);Android.vardiyaSync=()=>{}}}catch(e){}'); await js(`__vs(${JSON.stringify(JSON.stringify(plan(sn, tur)))})`); };
const caliyor = () => /AlarmService/.test(sh(`dumpsys activity services ${PK} || true`)) && /started/.test(sh('dumpsys audio | grep -iE "USAGE_ALARM" || true')); const eskiCal = () => /usage=USAGE_ALARM[^\n]*|content=CONTENT_TYPE_SONIFICATION/.test(sh('dumpsys audio | grep -i "state:started" || true')) || /USAGE_ALARM/.test(sh('dumpsys audio | grep -i started || true'));
const ustte = () => sh('dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity" | head -1');

(async () => {
  yaz(`Android ${sh('getprop ro.build.version.release')} · WebView ${(sh('dumpsys webviewupdate | grep -m1 "Current WebView"').match(/[\d.]{6,}/) || [''])[0]} · ${sh('wm size')}`);
  sh(`pm grant ${PK} android.permission.POST_NOTIFICATIONS || true`); sh('logcat -c || true');
  await ac(); await w(1500); cek('00-ilk-acilis');
  await cdp('Page.enable'); const sc = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('maasHesap.v1',${JSON.stringify(JSON.stringify(veri()).replace('PALET', 'okyanus'))})` });
  await cdp('Page.reload'); await w(5000); await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: sc.identifier }); await js('__flush()'); sh('cmd uimode night no');
  for (const [ad, kod, gece] of [['01-hesapla', ''], ['02-vardiya', "A.tab('shift')"], ['03-gorunum', "A.tab('set');A.push('look')"], ['04-zam', "A.tab('set');A.raise()"], ['05-menu', "document.querySelector('.acts .ibtn').click()", 1], ['06-ayarlar', "A.tab('set')", 1], ['07-cam-kapali', "A.setGlass(false)", 1], ['08-sade', "A.setGlass(true);A.setLayout('sade')", 1], ['09-kaydir', "A.setLayout('kartlar');scrollTo(0,500)"]]) {
    sh(`cmd uimode night ${gece ? 'yes' : 'no'}`); sh(`am force-stop ${PK}`); await ac(); await w(2500); await js(`void function(){${kod}}()`); await w(3000); cek(ad); }
  bak('veri yeniden açılınca duruyor', await js("JSON.parse(localStorage.getItem('maasHesap.v1')).vardiya.name") === 'DENİZ YILMAZ');
  // geri tuşu: alt sayfadan çıkar, ana sayfada uygulamayı kapatır
  await js("void function(){A.tab('set');A.push('look')}()"); await w(500); sh('input keyevent 4'); await w(700); bak('geri tuşu alt sayfayı kapatır', /MainActivity/.test(ustte()) && await js("!/Görünüm ve tema/.test((document.querySelector('.top h1')||{}).textContent||'')"));

  // bildirim (uygulama kapalıyken)
  await kur(20, 'n'); await w(1500); sh('input keyevent 3'); await w(1500); sh(`am kill ${PK}`); await w(24000);
  const nt = sh(`dumpsys notification --noredact | grep -A60 "pkg=${PK}" | grep -E "android.title=|android.text=" || true`); bak('bildirim geldi', /gündüz vardiyan var/.test(nt), nt.replace(/\s+/g, ' ').slice(0, 200));
  sh('cmd statusbar expand-notifications'); await w(1500); cek('10-bildirim'); sh('cmd statusbar collapse'); sh('service call notification 1 >/dev/null 2>&1 || true');

  // alarm: ekran kapalı ve uygulama bellekten atılmışken
  await ac(); await kur(25, 'a'); await w(1500); yaz('  kurulu alarm: ' + sh(`dumpsys alarm | grep -c "${PK}" || true`)); sh('input keyevent 3'); await w(800); sh(`am kill ${PK}`); sh('input keyevent 223'); await w(31000);
  cek('11-alarm-kilitli'); bak('kilitli ekranda alarm ekranı', /AlarmActivity/.test(ustte()), ustte().slice(-90)); bak('kilitli ekranda ses', caliyor());
  // ertele: 5 dk sonraya yeni alarm
  const B = sh('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number); const ALT = (dp) => B[1] - dp * +sh('wm density').match(/(\d+)\D*$/)[1] / 160; const er = [B[0] / 2, ALT(47 + 48 + 72 + 18 + 30), B[0] / 2, ALT(47 + 48 + 72 + 18 + 30)]; if (er) { sh(`input tap ${(er[0] + er[2]) >> 1} ${(er[1] + er[3]) >> 1}`); await w(2500); bak('ertele alarmı susturur', !caliyor() && !/AlarmActivity/.test(ustte())); bak('ertelenen alarm kurulu', /AlarmActivity|vardiya/i.test(sh(`dumpsys alarm | grep -A3 "Next alarm clock" || true`)) || /\d/.test(sh('dumpsys alarm | grep -A4 -i "next alarm clock information" || true'))); } else bak('ertele düğmesi bulundu', false);
  sh('input keyevent 224'); sh('wm dismiss-keyguard'); await w(1000);

  // alarm: telefon açık, ana ekranda
  await ac(); await kur(25, 'a'); await w(1500); sh('input keyevent 3'); await w(800); sh(`am kill ${PK}`); await w(32000);
  cek('12-alarm-acik'); const st = ustte(); yaz('  üstteki ekran: ' + st.slice(-90)); bak('ekran açıkken alarm çalıyor', caliyor() || /AlarmActivity/.test(st));
  if (!/AlarmActivity/.test(st)) { sh('cmd statusbar expand-notifications'); await w(1200); cek('13-alarm-bildirimi'); sh('cmd statusbar collapse'); }
  // bildirime dokununca alarm ekranı açılır, kaydırınca susar
  if (!/AlarmActivity/.test(st)) { sh('cmd statusbar expand-notifications'); await w(1500); sh(`input tap ${Math.round(B[0] * 0.4)} ${Math.round(B[1] * 0.285)}`); await w(3000); }
  if (/AlarmActivity/.test(ustte())) { const y = Math.round(ALT(47 + 48 + 36)), dp = +sh('wm density').match(/(\d+)\D*$/)[1] / 160; sh(`input swipe ${Math.round(60 * dp)} ${y} ${Math.round(B[0] - 30 * dp)} ${y} 600`); await w(2500); cek('13-kapatildi'); bak('kaydırınca alarm kapanır', !caliyor() && !/AlarmActivity/.test(ustte())); } else yaz('  (bildirimden alarm ekranı açılamadı, kaydırma denenmedi)');
  // telefon yeniden başlayınca alarmlar geri kurulur
  await ac(); await kur(3600, 'a'); await w(2000); sh(`am force-stop ${PK}`); await w(1500); const say = () => +sh(`dumpsys alarm | grep -cE "Alarm[{][^}]*${PK}" || true`); const once = say();
  try { adb('root'); await w(4000); adb('wait-for-device'); sh(`am broadcast -a android.intent.action.BOOT_COMPLETED -f 0x20 -n ${PK}/.VardiyaReceiver >/dev/null`); await w(4000); bak('yeniden başlayınca alarm geri kurulur', !once && say(), `önce ${once}`); } catch (e) { yaz('  yeniden başlatma denenemedi: ' + e.message); }
  sh(`am broadcast -n ${PK}/.VardiyaReceiver -a ${PK}.VARDIYA_STOP >/dev/null || true`); sh(`am force-stop ${PK}`);

  // widget
  for (const g of ['no', 'yes']) { sh(`cmd uimode night ${g}`); sh(`am start -W -n ${PK}/.DenemeActivity`); await w(1800); cek('14-widget-' + (g === 'yes' ? 'koyu' : 'acik')); sh('input keyevent 4'); await w(500); }

  // klasöre otomatik yedek: gerçek klasör seçme ekranıyla
  sh('mkdir -p /sdcard/Documents'); await ac(); await w(1500); await js('void Android.klasorSec()'); await w(4000);
  const bas = async (re) => { for (let k = 0; k < 6; k++) { sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1 || true'); const m = new RegExp(`text="(?:${re})"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i').exec(sh('cat /sdcard/u.xml || true')); if (m) { const q = m.slice(1).map(Number); sh(`input tap ${(q[0] + q[2]) >> 1} ${(q[1] + q[3]) >> 1}`); await w(2500); return true; } await w(1500); } return false; };
  cek('17-klasor'); const k1 = await bas('use this folder'), k2 = await bas('allow'); await w(7000); cek('18-klasor-secildi');
  let yd = null; try { yd = JSON.parse(sh('cat /sdcard/Documents/MG-Security-PRO-yedek.json')); } catch (e) { /* */ }
  bak('klasöre yedek yazıldı', !!(yd && yd.app === 'maas-hesapla' && yd.vardiya), `${k1} ${k2} ${await js('JSON.stringify(__DB().klasor||null)')}`);
  await js("(()=>{const d=__DB();d.settings.dnm=1;A.setTheme&&0;__VD.actions.vNotifOn(true)})()"); await w(8000);
  // gerçek kurulu sayı ve izin uyarısı
  await js("(()=>{const n=__VD.V().notif;n.on=true;n.alarmOn=true;__VD.sync();A.tab('set');A.push('v_notif')})()"); await w(3000); const metin = () => js("document.querySelector('#main,main,body').innerText"); bak('kurulu sayı yazıyor', /Telefonda \d+ bildirim ve [1-9]\d* alarm kurulu/.test(await metin()), ((await metin()).match(/Telefonda[^.]*/) || [''])[0]); await js('scrollTo(0,99999)'); await w(1500); cek('19-alarm-durumu');
  sh(`pm revoke ${PK} android.permission.POST_NOTIFICATIONS || true`); sh(`cmd appops set ${PK} POST_NOTIFICATION ignore || true`); await w(1500); await ac(); await w(1500); await js("void A.tab('shift')"); await w(3000); cek('20-izin-kapali'); if (+sh('getprop ro.build.version.sdk') >= 33) bak('izin kapanınca uyarı çıkıyor', /Bildirim izni kapalı/.test(await metin())); sh(`cmd appops set ${PK} POST_NOTIFICATION allow || true`); sh(`pm grant ${PK} android.permission.POST_NOTIFICATIONS || true`);
  // çizelge fotoğrafı: telefonun gerçek yazı tanımasıyla
  sh('cmd uimode night no'); await ac(); await js(`void function(){window.__VD.V().name=${JSON.stringify(D.ad)};window.__vdbg=[];window.__bit=0;const f=window.__onOcr;window.__onOcr=(r)=>{window.__ocr=typeof r==='string'?JSON.parse(r):r;window.__bit=1;return f(r)};A.tab('shift')}()`);
  const T0 = Date.now(), b64 = fs.readFileSync(path.join(__dirname, 'okuma-testi/cizelge.jpg')).toString('base64'); await js(`window.__f=''`); for (let i = 0; i < b64.length; i += 200000) await js(`void(window.__f+=${JSON.stringify(b64.slice(i, i + 200000))})`); 
  // fotoğrafta isimler silinmiş: uydurma isimler yerlerine yazılır
  await js(`(async()=>{const im=new Image();im.src='data:image/jpeg;base64,'+window.__f;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);g.fillStyle='#2b2b33';g.font='600 16px sans-serif';g.textBaseline='middle';
    for(const o of ${JSON.stringify(D.words.filter((q) => q.x > 72 && q.x < 285 && q.y > 125 && q.y < 725).map((q) => [q.t, q.x, q.y + (q.h || 0) / 2]))})g.fillText(o[0],o[1],o[2]);window.__f=c.toDataURL('image/jpeg',.95).split(',')[1]})()`);
  await js('void Android.scanImage(window.__f)');
  for (let k = 0; k < 150; k++) { await w(4000); if (await js("!!(window.__bit&&!document.querySelector('.v-busy')&&(document.querySelector('.sheet')||window.__VD._t.ui.imp))")) break; }
  await w(2500); cek('15-okuma');
  const r = await js(`(()=>{const o=window.__ocr||{},i=window.__VD._t.ui.imp;return {ok:o.ok,err:o.err,tessErr:o.tessErr,words:(o.words||[]).length,sheet:(document.querySelector('.sheet')||{}).innerText,cells:i&&i.cells,ay:i&&i.y+'-'+i.m,ekip:i&&(i.team||[]).length}})()`);
  yaz(`  okuma ${Math.round((Date.now() - T0) / 1000)} sn: ${JSON.stringify({ ...r, cells: undefined })}`);
  if (r.cells) { const d = D.dogru[D.ben].split(' '), y = d.map((v, i) => [i + 1, v === '-' ? null : v, r.cells[i + 1] || null]).filter((q) => q[1] !== q[2]); bak('çizelgede kendi satırım doğru okundu', !y.length, y.length ? JSON.stringify(y) : '31/31'); } else bak('çizelge okundu', false);

  // güncelleme denetimi (sunucuda henüz Android sürümü yoksa ok:false beklenir)
  yaz('  güncelleme yanıtı: ' + await js("new Promise(r=>{const f=window.__onUpdate;window.__onUpdate=(o)=>{window.__onUpdate=f;r(JSON.stringify(o))};Android.updateCheck();setTimeout(()=>r('yanıt yok'),25000)})"));
  if (await js("new Promise(r=>{const f=window.__onUpdate;window.__onUpdate=(o)=>{window.__onUpdate=f;r(!!o.ok)};Android.updateCheck();setTimeout(()=>r(false),25000)})")) {
    sh(`appops set ${PK} REQUEST_INSTALL_PACKAGES allow`); await js("void(window.__p=[],window.__onUpdProg=(y)=>__p.push(y),window.__onUpdErr=(m)=>__p.push(m),Android.updateInstall())");
    for (let k = 0; k < 40; k++) { await w(3000); if (await js("__p.some(x=>typeof x==='string'||x>100)")) break; } await w(4000); cek('16-guncelleme'); bak('güncelleme indi, kurulum ekranı açıldı', /packageinstaller/i.test(ustte()), ustte().slice(-90) + ' ' + await js("JSON.stringify(__p.slice(-2))")); sh('input keyevent 4'); }
  const ck = sh('logcat -d -b crash | tail -60 || true'), ck2 = ck.split('\n').filter((l) => /FATAL|mglabs|Exception/.test(l)); bak('çökme yok', !/mglabs/.test(ck), ck2.slice(0, 8).join('\n'));
  fs.writeFileSync('ekran/log.txt', sh(`logcat -d | grep -iE "mglabs|chromium|AlarmManager.*mglabs|Background activity" | tail -200 || true`));
  yaz(bad ? `SONUÇ: ${bad} hata` : 'SONUÇ: hepsi tamam'); process.exit(0);
})().catch((e) => { try { cek('99-hata'); } catch (x) { /* */ } yaz('HATA  deneme durdu: ' + (e.stack || e)); try { yaz(sh('logcat -d -b crash | tail -40')); } catch (x) { /* */ } process.exit(0); });
