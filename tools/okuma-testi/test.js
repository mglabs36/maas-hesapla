// Çizelge okuma testi: kayıtlı Mayıs 2026 okumasını uygulamanın kendi koduyla Chrome'da yeniden çalıştırır ve
// doğru tabloyla karşılaştırır. Hata çıkarsa sürüm yayınlanmaz (.github/workflows/okuma-testi.yml).
// İsimler ve firma adı uydurmadır. Telefonun yazı tanıması değil, onun kayıtlı sonucu kullanılır.
// Kullanım: npm i --no-save puppeteer-core && node tools/okuma-testi/test.js   (CHROME=/yol/chrome)
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
let pp; try { pp = require('puppeteer-core'); } catch (e) { pp = require(process.env.PUPPETEER || 'puppeteer'); }
const root = path.join(__dirname, '../..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'okuma-'));
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'veri.json'), 'utf8'));
const IMG = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, 'cizelge.jpg')).toString('base64');
const CNT = { 1: '6667888866888886676777667666666', 2: '6'.repeat(31), 3: '0001000000000000010111001000000' };
const ORDER = [D.ben, ...D.dogru.map((_, i) => i).filter((i) => i !== D.ben)]; // uygulama önce kullanıcının satırını işler

// wrong: en çok kaç yanlış, silent: bunlardan kaçı işaretsiz olabilir, guess: doğru ama turuncu, me: kullanıcının satırında yanlış
const EK = [[1, 6, 'M.G', 'MG'], [2, 13, 'MG', 'MG'], [5, 6, 'D.İ', 'Dİ'], [5, 7, 'Dİ', 'Dİ'], [16, 6, 'Ö.İ', 'Öİ'], [16, 7, 'Öİ', 'Öİ'], [16, 8, 'Ö.İ', 'Öİ'], [14, 8, 'B.İ', 'Bİ'], [14, 15, 'Bİ', 'Bİ'], [4, 6, 'E.İ', 'Eİ']];
const CASES = [
  { t: 'Olduğu gibi', max: { wrong: 0, silent: 0, guess: 8, me: 0 } },
  { t: 'Günlük toplamlar okunmuş', cnt: 1, max: { wrong: 0, silent: 0, guess: 8, me: 0 } },
  { t: 'Satır toplamları fotoğrafta yok', cnt: 1, noTotals: true, max: { wrong: 2, silent: 2, guess: 22, me: 0 } },
  { t: 'Gün numaraları okunamamış', noDays: true, max: { wrong: 2, silent: 0, guess: 12, me: 0 } },
  ...[22, 33, 44].map((seed) => ({ t: `Bozulmuş okuma (${seed})`, cnt: 0.8, seed, max: { wrong: 12, silent: 2, guess: 40, me: 2 } })),
  // çizelgede seyrek geçen kodlar (noktalı ve noktasız): fotoğrafta o hücrelere yazılır; "tek" yoksa hücre tek başına okunamamış demektir
  // (toplamlar değiştirilmediği için vardiya yerine yazılan kodda bir gün işaretli olarak yanlış çıkabilir)
  ...[true, false].map((tek) => ({ t: `Dİ, Öİ, Eİ, Bİ, MG${tek ? '' : ' (tek hücre okuması yok)'}`, cnt: 1, tek, ek: EK, max: { wrong: tek ? 1 : 2, silent: 0, guess: 20, me: 0 } })),
];

(async () => {
  execFileSync('node', [path.join(root, 'tools/make.js'), path.join(root, 'kaynak/Maas_Hesapla.js'), path.join(dir, 'index.html')]);
  fs.copyFileSync(path.join(root, 'app/src/main/assets/opencv.js'), path.join(dir, 'opencv.js'));
  const br = await pp.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', protocolTimeout: 600000, args: ['--no-sandbox', '--allow-file-access-from-files'] });
  let bad = 0;
  const fail = (m) => { bad++; console.log('  HATA: ' + m); };
  const open = async (init) => {
    const ctx = await br.createBrowserContext(), pg = await ctx.newPage(), errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    if (init) await pg.evaluateOnNewDocument(init);
    await pg.goto('file://' + dir + '/index.html');
    await pg.waitForFunction(() => window.__VD, { timeout: 30000 });
    return { pg, errs, close: () => ctx.close() };
  };

  for (const cs of CASES) {
    const { pg, errs, close } = await open();
    const out = await pg.evaluate(async (D, img, cs, CNT, ORDER) => {
      let seed = cs.seed || 1; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
      const ALL = ['1', '2', '3', 'OFF', 'Yİ', 'BT', 'Mİ'];
      const codes = D.codes.map((v) => { if (!cs.seed) return v; const r = rnd(); return r < 0.25 ? null : r < 0.3 ? ALL[Math.floor(rnd() * ALL.length)] : v; });
      let words = D.words;
      if (cs.ek) {
        const im = new Image(); im.src = img; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
        // hücrelerin yeri: değiştirilmemiş fotoğrafın okunmasından
        window.__vReplay = (ri, d) => D.codes[ri * 31 + d - 1]; window.__VD.V().name = D.ad;
        await window.__VD._t.onOcr({ ok: true, words: D.words, img, w: D.w, h: D.h });
        const yer = {}; window.__vdbg.forEach((c, i) => { yer[ORDER[Math.floor(i / 31)] + '/' + c.d] = window.__VD._t.C.cellBox(c.c.R.r.geo, c.d); });
        words = words.map((w) => ({ ...w }));
        for (const [r, d, t, c] of cs.ek) {
          const q = yer[r + '/' + d], x = q.cx, y = q.cy, b = q.w, pz = g.getImageData(Math.round(x - b * 0.4), Math.round(y - 9), 1, 1).data;
          g.fillStyle = `rgb(${pz[0]},${pz[1]},${pz[2]})`; g.fillRect(x - b * 0.44, y - 11, b * 0.88, 22); g.fillStyle = '#26262c'; g.font = '600 16px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y);
          words = words.filter((w) => !(Math.abs(w.x + w.w / 2 - x) < b * 0.5 && Math.abs(w.y + w.h / 2 - y) < 13)); words.push({ t, x: x - 12, y: y - 8, w: 24, h: 16 });
          codes[ORDER.indexOf(r) * 31 + d - 1] = cs.tek ? c : null;
        }
        img = cv.toDataURL('image/jpeg', 0.95); window.__img = img;
      }
      if (cs.noTotals) words = words.filter((w) => w.x < 1628);
      if (cs.noDays) words = words.filter((w) => !(w.y < 160 && w.x > 420 && /^[^A-Za-zÇĞİÖŞÜçğıöşü]*\d+[^A-Za-z]*$/.test(w.t)));
      if (cs.seed) words = words.filter((w) => !(w.x > 440 && w.x < 1630 && w.y > 125 && w.y < 800) || rnd() >= 0.15);
      window.__vReplay = (ri, d) => codes[ri * 31 + d - 1];
      if (cs.cnt) window.__vReplayCnt = (k, d) => { const r = rnd(); return r < cs.cnt ? +CNT[k][d - 1] + (cs.cnt < 1 && r < 0.03 ? 1 : 0) : null; };
      window.__VD.V().name = D.ad;
      await window.__VD._t.onOcr({ ok: true, words, img, w: D.w, h: D.h });
      return { col: window.__vcol, cells: (window.__vdbg || []).map((c) => [c.d, c.c.R.r.cells[c.d] || null, !!(c.c.R.r.guess && c.c.R.r.guess[c.d])]) };
    }, D, IMG, cs, CNT, ORDER);
    const r = { wrong: 0, silent: 0, guess: 0, me: 0 }, list = [];
    out.cells.forEach(([d, got, g], i) => {
      const row = Math.floor(i / 31), e = (cs.ek || []).find((x) => x[0] === ORDER[row] && x[1] === d), v = e ? e[3] : D.dogru[ORDER[row]].split(' ')[d - 1], want = v === '-' ? null : v;
      if (got !== want) { r.wrong++; if (!g) r.silent++; if (!row) r.me++; list.push(`satır ${ORDER[row] + 1} gün ${d}: ${want} yerine ${got}${g ? ' (işaretli)' : ''}`); } else if (g) r.guess++;
    });
    console.log(`${cs.t}: ${out.cells.length} hücre, yanlış ${r.wrong} (işaretsiz ${r.silent}), doğru ama turuncu ${r.guess}`);
    if (process.env.AYRINTI && cs.ek) list.forEach((x) => console.log('    ' + x));
    if (out.cells.length !== D.dogru.length * 31) fail('satır sayısı değişti');
    for (const k of Object.keys(cs.max)) if (r[k] > cs.max[k]) { fail(`${k} ${r[k]} > ${cs.max[k]}`); list.slice(0, 15).forEach((x) => console.log('    ' + x)); }
    if (cs.cnt && !(out.col && out.col.ex === D.sayimdisi && out.col.use.length === 3)) fail('günlük toplamlar kullanılmadı: ' + JSON.stringify(out.col));
    if (errs.length) fail('sayfa hatası: ' + errs.join(' | '));
    await close();
  }

  // Yedek hatırlatması: her ay kurulur; o ay yedek alındıysa kurulmaz; kapatılınca kurulmaz
  {
    const { pg, errs, close } = await open(() => { window.__calls = []; window.Android = { vardiyaSync: (s) => window.__calls.push(JSON.parse(s)), haptic: () => {}, version: () => 'test', notifPerm: () => {}, shareFile: () => { window.__shared = true; } }; });
    const o = await pg.evaluate(async () => {
      const ids = () => window.__VD.plan().notifs.filter((x) => x.id.startsWith('yedek')).map((x) => new Date(x.at).getMonth());
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const a = ids();
      A.backup(); await wait(400); document.querySelector('.sheet [data-o="1"]').click(); await wait(700);
      const b = ids(), shared = !!window.__shared;
      A.backupRemSet(); await wait(400); document.querySelector('#br_on').checked = false;
      [...document.querySelectorAll('.sheet button')].find((x) => x.textContent.trim() === 'Kaydet').click(); await wait(700);
      return { a, b, shared, c: ids(), month: new Date().getMonth(), synced: window.__calls.length };
    });
    console.log('Yedek hatırlatması:', JSON.stringify(o));
    if (o.a.length < 2 || !o.shared || o.b.includes(o.month) || o.b.length < 2 || o.c.length || !o.synced) fail('yedek hatırlatması beklendiği gibi değil');
    if (errs.length) fail('sayfa hatası: ' + errs.join(' | '));
    await close();
  }
  // OR'lu satır toplamı, dini bayramlar, fotoğraf kalitesi, ay/yıl dökümü
  {
    const { pg, errs, close } = await open();
    const o = await pg.evaluate(async (img) => {
      const { C, photoIssues, statRows } = window.__VD._t;
      const cells = { 1: 'OR', 2: 'OR', 3: '1', 4: '2' }, tt = (g) => ({ g, n: 1, t: g + 1, h: null });
      const blur = await new Promise((res) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.filter = 'blur(5px)'; g.drawImage(im, 0, 0); res(c.toDataURL('image/jpeg', 0.9)); }; im.src = img; });
      const st = statRows([
        { y: 2026, m: 5, r: { cells: { 1: '1', 2: '2', 3: '1+2' }, team: [{ n: 'KEMAL AY', c: { 1: '1', 2: '1', 3: '2' } }, { n: 'VELİ ÇETİN', c: { 1: '2' } }, { n: 'CEM TOK', c: { 1: 'OR', 2: 'OFF', 3: '3' } }] } },
        { y: 2026, m: 6, r: { cells: { 1: '2' }, team: [{ n: 'KEMAL', c: { 1: '2' } }, { n: 'VELI CETİN', c: { 1: '1' } }] } },
      ]).map((p) => [p.me ? 'ben' : p.n, p.g, p.s, Object.keys(p.by).length]);
      return { fits: [C.fits(cells, tt(1)), C.fits(cells, tt(3)), C.fits(cells, tt(2))], dini: [2027, 2040, 2050, 2051].map((y) => C.hasDini(y)), net: (await photoIssues(img)).length, bulanik: (await photoIssues(blur)).length, st };
    }, IMG);
    console.log('Ek kontroller:', JSON.stringify(o));
    if (JSON.stringify(o.fits) !== '[true,true,false]') fail('OR toplam kontrolü');
    if (JSON.stringify(o.dini) !== '[true,true,true,false]') fail('dini bayram yılları');
    if (o.net || !o.bulanik) fail('fotoğraf kalite uyarısı');
    if (JSON.stringify(o.st) !== JSON.stringify([['ben', 2, 3, 2], ['KEMAL AY', 2, 2, 2], ['VELİ ÇETİN', 1, 1, 2], ['CEM TOK', 2, 0, 1]])) fail('gündüz/gece dökümü');
    if (errs.length) fail('sayfa hatası: ' + errs.join(' | '));
    await close();
  }
  // Görevler: amirin nöbeti yalnız amirle değişir, müdür önerilmez ama ekipte görünür; talep alarmı yalnız amirde kurulur
  for (const [rol, uygun, alarm] of [['Vardiya Amiri', ['ALİ KAYA'], 1], ['Özel Güvenlik Personeli', ['ALİ KAYA', 'CAN ARSLAN', 'NAZ TUNA'], 0], ['Güvenlik Müdürü', [], 0]]) {
    const { pg, errs, close } = await open(`(() => { const n = new Date(), k = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'), say = (x) => { const c = {}; for (let d = 1; d <= new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(); d++) c[d] = x; return c; };
      window.Android = { caps: () => '{}', version: () => '1', haptic() {}, vardiyaSync() {} };
      localStorage.setItem('maasHesap.v1', JSON.stringify({ settings: { onboarded: true, lookPicked: true, profile: { set: true, name: 'Deniz Yılmaz', role: '${rol}' } }, history: [], nextId: 1, vardiya: { name: 'DENİZ YILMAZ', notif: { on: false, alarmOn: false },
        talep: [{ id: 'a', n: 'Can Arslan', tur: 'Yıllık izin', bas: (n.getFullYear() + 1) + '-02-15', bit: (n.getFullYear() + 1) + '-02-24', at: (n.getFullYear() + 1) + '-02-01', saat: '10:00', durum: '', olus: n.toISOString() }],
        months: { [k]: { cells: say('1'), team: [{ n: 'ALİ KAYA', c: say('OFF'), role: 'Vardiya Amiri' }, { n: 'CAN ARSLAN', c: say('OFF'), role: '' }, { n: 'NAZ TUNA', c: say('OFF'), role: 'Sabit' }, { n: 'HALE ŞEN', c: say('3'), role: 'Güvenlik Müdürü', boss: true }, { n: 'EFE SAR', c: say('OFF'), role: 'Güvenlik Müdürü', boss: true }] } } } })); })()`);
    const o = await pg.evaluate(async () => { const n = new Date(), k = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0'), w = () => new Promise((r) => setTimeout(r, 400)); A.tab('shift'); await w();
      const ekip = /HALE ŞEN \(Güvenlik Müdürü\)/.test(document.body.innerText), bolum = /Personel işlemleri/.test(document.body.innerText); A.push('v_swap', k); await w();
      return { ekip, bolum, uygun: [...document.querySelectorAll('.v-swl .v-tn b')].map((x) => x.innerText).sort(), alarm: window.__VD.plan().alarms.filter((x) => /^Can Arslan: 15–24 Şubat \d+ yıllık izin talebi$/.test(x.title)).length }; });
    const ok = o.ekip && o.bolum === !!alarm && o.alarm === alarm && JSON.stringify(o.uygun) === JSON.stringify(uygun); console.log(`Görev · ${rol}: ${ok ? 'tamam' : JSON.stringify(o)}`);
    if (!ok) fail('görev kuralları: ' + rol); if (errs.length) fail('sayfa hatası: ' + errs.join(' | ')); await close();
  }
  // Aylar birbirine karışmaz: her ayın hesabı ayrıdır, otomatik aktarma doğru aya yazar
  {
    const kur = (ek) => `(() => {
      const say = (g, i) => { const c = {}; for (let d = 1; d <= 30; d++) c[d] = d <= g ? '1' : d <= g + i ? 'Yİ' : 'OFF'; return c; };
      window.Android = { caps: () => '{}', version: () => '1', haptic() {}, vardiyaSync() {} };
      const o = { settings: { onboarded: true, lookPicked: true, profile: { set: true, name: 'Deniz Yılmaz' } }, history: [], nextId: 1,
        vardiya: { name: 'DENİZ YILMAZ', autoApply: true, months: { '2025-11': { cells: say(24, 0), team: [] }, '2025-12': { cells: say(17, 5), team: [] } } } };
      (${ek})(o); localStorage.setItem('maasHesap.v1', JSON.stringify(o)); })()`;
    const dene = async (ad, ek, f, bekle) => {
      const { pg, errs, close } = await open(kur(ek));
      const o = await pg.evaluate(`(async () => { const w = (n = 60) => new Promise((r) => setTimeout(r, n)); const al = () => { const c = window.__AY(); return [c.month, c.shifts, c.izin, (c.ekList || []).length].join('/'); }; const git = async (m, y = 2025) => { A.setMonth(y, m); await w(); return al(); }; await w(150); return await (${f})(git, al, w); })()`).catch((e) => String(e));
      const ok = JSON.stringify(o) === JSON.stringify(bekle); console.log(`Aylar · ${ad}: ${ok ? 'tamam' : JSON.stringify(o)}`);
      if (!ok) fail(`${ad}: beklenen ${JSON.stringify(bekle)}`); if (errs.length) fail('sayfa hatası: ' + errs.join(' | '));
      await close();
    };
    await dene('iki çizelge, gidip gelme', '(o) => {}', "async (git) => [await git(12), await git(11), await git(12), await git(11)]", ['12/17/5/0', '11/24/0/0', '12/17/5/0', '11/24/0/0']);
    await dene('eski sürümden karışık kalan hesap', "(o) => { o.draft = { label: 'Aralık 2025', year: 2025, month: 12, days: 31, shifts: 24, izin: 0, bayram: 0 }; o.vardiya.autoLast = { '2025-11': { shifts: 24, izin: 0, bayram: 0 }, '2025-12': { shifts: 17, izin: 5, bayram: 0 } }; }", "async (git, al) => [al(), await git(11), await git(12)]", ['12/17/5/0', '11/24/0/0', '12/17/5/0']);
    await dene('elle değiştirilen değer kendi ayında kalır', '(o) => {}', "async (git, al, w) => { await git(12); A.setF('shifts', '19'); await w(); const a = al(); const b = await git(11); const c = await git(12); return [a, b, c]; }", ['12/19/5/0', '11/24/0/0', '12/19/5/0']);
    await dene('ek mesai öteki aya taşınmaz', "(o) => { o.draft = { label: 'Kasım 2025', year: 2025, month: 11, days: 30, shifts: 24, izin: 0, bayram: 0, ekList: [{ n: 'Maç', h: 5 }] }; }", 'async (git, al) => [al(), await git(12), await git(11)]', ['11/24/0/1', '12/17/5/0', '11/24/0/1']);
    await dene('çizelge güncellenince o ay yenilenir', '(o) => {}', "async (git, al, w) => { await git(12); const V = window.__VD.V(); V.months['2025-12'].cells[18] = '1'; const a = await git(11); const b = await git(12); return [a, b]; }", ['11/24/0/0', '12/18/4/0']);
    await dene('çizelgesi olmayan ay boş açılır', '(o) => {}', "async (git) => { await git(11); return [await git(10), await git(11)]; }", ['10/0/0/0', '11/24/0/0']);
    await dene('iki sayfada aynı maaş, çizelgeye dön, geri al', '(o) => {}', `async (git, al, w) => {
      const maas = () => document.querySelector('#h_tot').innerText.replace(/[^0-9,]/g, ''); const vmaas = async (m) => { A.tab('calc'); window.__VD._t.ui.ym = '2025-' + m; A.tab('shift'); await w(150); return document.querySelector('.v-pay b').innerText.replace(/[^0-9,]/g, ''); };
      const out = []; await git(12); out.push(maas() === await vmaas(12)); A.tab('calc'); A.setF('shifts', '19'); await w(); const x = maas(); out.push(!!document.querySelector('.v-ban'), x === await vmaas(12)); A.tab('calc'); A.vBack(2025, 12); await w(); out.push(al(), !document.querySelector('.v-ban'));
      document.querySelector('#snack button').click(); await w(); out.push(al()); return out; }`, [true, true, true, '12/17/5/0', true, '12/19/5/0']);
    const gec = "const g = () => window.__DB().history.map((x) => x.title + '/' + x.input.d.shifts + '/' + x.input.rates.net).sort();";
    await dene('aylar Geçmişe kendiliğinden girer', '(o) => {}', `async (git, al, w) => { ${gec} return g().map((x) => x.replace(/\\/[^/]*$/, '')); }`, ['Aralık 2025/17', 'Kasım 2025/24']);
    await dene('zam biten ayı değiştirmez, silinen ay geri gelmez', '(o) => {}', `async (git, al, w) => { ${gec} await git(11); const m = document.querySelector('#h_tot').innerText, a = g(); const db = window.__DB(); window.__ZAM(99999, '2099-01'); await w(); const ayni = document.querySelector('#h_tot').innerText === m && JSON.stringify(g()) === JSON.stringify(a);
      const id = db.history.find((x) => x.title === 'Kasım 2025').id; A.del(id); A.setMonth(2025, 12); await w(); A.setMonth(2025, 11); await w(); const sil = db.history.length; A.setF('shifts', '20'); await w(); return [ayni, sil, db.history.length]; }`, [true, 1, 2]);
    await dene('zam bir aydan itibaren geçerli', "(o) => { o.history = [{ id: 1, title: 'Ekim 2025', total: 1, created_at: '2025-11-01', input: { d: { label: 'Ekim 2025', year: 2025, month: 10, days: 31, shifts: 22, izin: 1, bayram: 0, ekList: [] }, r: { total: 1 }, rates: { net: 37331, fmRate: 248.86, bayramRate: 165.9, rules: {}, shiftHours: 11, leaveHours: 7.5 } } }]; }", `async (git, al, w) => {
      const n = () => window.__DB().history.map((x) => x.input.d.month + ':' + x.input.rates.net).sort().join(' '), db = window.__DB(), H = () => document.querySelector('#h_tot').innerText;
      await git(9); A.setF('shifts', '10'); await w(); const eylul = H(), ilk = n(); const geri = window.__ZAM(50000, '2025-12'); await w(); const out = [n()]; out.push(H() === eylul); await git(8); A.setF('shifts', '10'); await w(); out.push(n());
      const son = ilk.replace(' 9:', ' 8:37331 9:'); A.undoRates(geri); await w(); out.push(n() === son); window.__ZAM(60000, '2099-01'); await w(); out.push(n() === son, db.settings.net); window.__ZAM(40000); await w(); out.push(n()); return out; }`,
    ['10:37331 11:37331 12:50000 9:37331', true, '10:37331 11:37331 12:50000 8:37331 9:37331', true, true, 37331, '10:40000 11:40000 12:40000 8:40000 9:40000']);
    await dene('gün sayısı aydan bulunur', "(o) => { o.vardiya.months = {}; o.draft = { label: 'Kasım 2025', year: 2025, month: 11, days: 31, shifts: 5 }; }", "async (git) => { const d = () => window.__AY().days; const a = d(); await git(12); return [a, d()]; }", [30, 31]);
    await dene('gelecek ay Geçmişe girmez', "(o) => { const n = new Date(); const y = n.getFullYear() + 1; o.vardiya.months = { [y + '-12']: { cells: { 1: '1', 2: '1' }, team: [] } }; }", "async (git, al, w) => [window.__DB().history.length, Object.keys(window.__DB().drafts).length > 0]", [0, true]);
    // Ekip hangi güne ait: vardiya sürerken, bitince, gece yarısından sonra, izinden önce; bildirimde de aynı
    for (const [ad, an, bek] of [
      ['vardiya sürerken', '2025-12-10T12:00', ['Şu an çalıştığın ekip', 'ALİ KAYA', "19:00'da"]],
      ['vardiya bitince yarın', '2025-12-10T20:03', ['Yarın çalışacağın ekip', 'VELİ DEMİR', "07:00'de"]],
      ['sabah, vardiyadan önce', '2025-12-10T05:00', ['Bugün çalışacağın ekip', 'ALİ KAYA', "07:00'de"]],
      ['gece yarısından sonra', '2025-12-13T02:00', ['Şu an çalıştığın ekip', 'CAN ARSLAN', "07:00'de"]],
      ['boş günlerde', '2025-12-13T09:00', ['16 Aralık Salı günü çalışacağın ekip', 'EFE KOÇ', '']],
    ]) await dene('ekip · ' + ad, `(o) => { const G = Date, fark = new G('${an}').getTime() - G.now(); window.Date = class extends G { constructor(...a) { if (a.length) super(...a); else super(G.now() + fark); } static now() { return G.now() + fark; } };
        const c = {}; for (let d = 1; d <= 31; d++) c[d] = 'OFF'; Object.assign(c, { 10: '1', 11: '1', 12: '2', 16: '1' }); const T = (n, d, k) => { const x = {}; for (let i = 1; i <= 31; i++) x[i] = i === d ? k : 'OFF'; return { n, c: x }; };
        o.vardiya.months = { '2025-12': { cells: c, team: [T('ALİ KAYA', 10, '1'), T('VELİ DEMİR', 11, '1'), T('CAN ARSLAN', 12, '2'), T('EFE KOÇ', 16, '1')] } }; }`,
      `async (git, al, w) => { A.tab('shift'); await w(150); const h = [...document.querySelectorAll('#main .sec-h, #main h2, #main h3')].map((x) => x.innerText).join('|'); const s = document.querySelector('.v-sub').innerText; const bek = ${JSON.stringify(bek)};
        return [document.querySelector('#main').innerText.toLocaleLowerCase('tr-TR').includes(bek[0].toLocaleLowerCase('tr-TR')), document.querySelector('.v-team').innerText.trim() === bek[1], s.includes(bek[2])]; }`, [true, true, true]);
    await dene('bildirimde ekip günü', `(o) => { const G = Date, fark = new G('2025-12-09T09:00').getTime() - G.now(); window.Date = class extends G { constructor(...a) { if (a.length) super(...a); else super(G.now() + fark); } static now() { return G.now() + fark; } };
        o.vardiya.months = { '2025-12': { cells: { 10: '1', 12: '2' }, team: [{ n: 'ALİ KAYA', c: { 10: '1', 12: '2' } }] } }; o.vardiya.notif = { on: true, codes: { 1: { on: true, mode: 'at', at: '20:00', prev: true }, 2: { on: true, mode: 'before', before: 120 } } }; }`,
      "async () => window.__VD._t.plan().notifs.filter((x) => x.id[0] === 'v').map((x) => x.title + ' / ' + x.body)", ['Yarın gündüz vardiyan var / Yarın çalışacağın ekip: ALİ KAYA', 'Bugün gece vardiyan var / Bugün çalışacağın ekip: ALİ KAYA']);
    await dene('kaydedilen ay Geçmişteki haliyle açılır', "(o) => { o.vardiya.months = {}; o.history = [{ id: 1, title: 'Ekim 2025', total: 1, created_at: '2025-11-01', input: { d: { label: 'Ekim 2025', year: 2025, month: 10, days: 31, shifts: 22, izin: 1, bayram: 0, ekList: [] }, r: { total: 1 } } }]; }", 'async (git) => [await git(10), await git(9)]', ['10/22/1/0', '9/0/0/0']);
  }
  await br.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `\nTEST BAŞARISIZ (${bad} hata)` : '\nTest geçti');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
