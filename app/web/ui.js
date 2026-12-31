// =====================================================================
//  GÜVENLİK MAAŞ HESAPLAMA — Android arayüzü
//  Hesap motoru, rapor ve PDF: kaynak/Maas_Hesapla.js içindeki CORE (değişmeden).
//  Geliştirici: MGLabs by Mahsun GÜNEŞ
// =====================================================================
function WEBAPP(core, BOOT, ROLES) {
  const { AYLAR, r2, tl, num, parseNum, daysInMonth, ruleFor, calculate, buildReport, reportText, parseRow, buildYear, PDF, fileSafe, base64, DEFAULTS } = core;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const N = window.Android || null;
  const nat = (fn, ...a) => { try { if (N && typeof N[fn] === 'function') return N[fn](...a); } catch (e) {} return undefined; };
  let VD = null; // Vardiyalarım bölümü (app/web/vardiya.js)
  const haptic = () => { nat('haptic'); };

  // ----- Kaydetme kuyruğu (köprü okur) -----
  const outbox = [];
  function post(m) {
    if (m.t === 'save') for (let i = outbox.length - 1; i >= 0; i--) if (outbox[i].t === 'save') outbox.splice(i, 1);
    outbox.push(m);
  }
  window.__take = () => { const s = JSON.stringify(outbox); outbox.length = 0; return s; };

  // ----- Veri -----
  const db = BOOT.db || {};
  db.settings = db.settings || {};
  db.history = Array.isArray(db.history) ? db.history : [];
  db.nextId = db.nextId || 1;
  // Açılış sırasındaki otomatik kayıtlar (geçişler vb.) kullanıcı değişikliği sayılmaz
  let booting = true;
  let onSave = null; // iCloud yedeği için: son değişiklikten birkaç saniye sonra çalışır
  const persist = () => { if (!booting) { db.updatedAt = Date.now(); if (onSave) onSave(); } post({ t: 'save', db }); };

  function getSettings() {
    const saved = db.settings || {};
    const s = { ...DEFAULTS, ...saved };
    s.rules = { ...DEFAULTS.rules, ...(saved.rules || {}) };
    s.profile = saved.profile || {};
    s.bonusOnLeave = false; // bordrolara göre her zaman kapalı
    for (const dd of [28, 29, 30, 31]) s.rules[dd] = { ...(s.rules[dd] || {}), drop: 0 }; // ay kesintisi kaldırıldı
    return s;
  }
  let st = getSettings();
  // Görev listesi: "güvenlik görevlisi" ile "özel güvenlik personeli" aynı görev; tek adla gösterilir
  ROLES = ['Özel Güvenlik Personeli', 'Vardiya Amiri', 'Güvenlik Müdürü'];
  let onRates = null; // ücret değişince içinde bulunulan ayın Geçmiş kaydı yenilenir
  const saveSettings = () => { db.settings = JSON.parse(JSON.stringify(st)); if (onRates) onRates(); persist(); };
  if (st.profile && /^(Güvenlik Görevlisi|Özel Güvenlik)$/.test(st.profile.role || '')) { st.profile.role = 'Özel Güvenlik Personeli'; try { saveSettings(); } catch (e) { /* yalnız gösterimde düzelir */ } }
  // Ücret geçmişi: maaş ve saat ücretlerindeki her değişiklik geri alınabilsin
  const RK = ['net', 'fmRate', 'bayramRate'];
  const ratesNow = () => ({ net: st.net, fmRate: st.fmRate, bayramRate: st.bayramRate });
  // Ücret dönemleri: her zam bir aydan itibaren geçerlidir, önceki aylar eski ücretle kalır.
  // st.rateHist = [{ from: 'YYYY-AA', net, fmRate, bayramRate }]; st.net vb. her zaman BUGÜN geçerli olan ücrettir.
  const pick3 = (o) => ({ net: o.net, fmRate: o.fmRate, bayramRate: o.bayramRate });
  const ymK = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
  const nowK = () => { const d = new Date(); return ymK(d.getFullYear(), d.getMonth() + 1); };
  const rateAt = (k) => { let r = null; for (const h of st.rateHist || []) if (h.from <= k) r = h; return r; };
  function syncRates() { const r = rateAt(nowK()); if (!r || RK.every((k) => r[k] === st[k])) return false; for (const k of RK) st[k] = r[k]; return true; }
  function logRates(from, to, reason, ym, hist) {
    if (RK.every((k) => from[k] === to[k])) return false;
    st.rateLog = [{ at: new Date().toISOString(), reason, from, to, ym: ym || null, hist }, ...(Array.isArray(st.rateLog) ? st.rateLog : [])].slice(0, 15);
    return true;
  }
  // Tek ücreti değiştir: o ayda geçerli olan öteki ücretler olduğu gibi kalır (ayrı ayrı girilen ücretler birbirini silmez).
  // Sonraki dönemlerde aynı ücret değişmemişse yeni değer onlara da geçer; ayrıca değiştirilmişse o dönem korunur.
  function setRate(k, v, ym) {
    const now = ratesNow(), hist = JSON.parse(JSON.stringify(st.rateHist || [{ from: '0000-00', ...now }]));
    const undo = { hist, history: JSON.stringify(db.history), log: st.rateLog || [] };
    const L = JSON.parse(JSON.stringify(hist)), at = ym || nowK();
    let i = -1; L.forEach((h, j) => { if (h.from <= at) i = j; });
    const base = { ...(L[i] || { from: at, ...now }) };
    if (ym && base.from !== ym) L.splice(++i, 0, { ...base, from: ym });
    for (let j = i; j < L.length && (j === i || L[j][k] === base[k]); j++) L[j][k] = v;
    st.rateHist = L;
    logRates(pick3(base), { ...pick3(base), [k]: v }, `${RNAME[k]} değiştirildi`, ym, hist);
    syncRates(); if (reRate) reRate(L[i].from);
    saveSettings();
    return { ...now, undo };
  }
  // ym: hangi aydan itibaren geçerli. Boşsa şu anki dönemin ücreti düzeltilir (o dönemin bütün ayları değişir).
  function setRates(to, reason, ym) {
    const from = ratesNow(), hist = JSON.parse(JSON.stringify(st.rateHist || [{ from: '0000-00', ...from }]));
    const undo = { hist, history: JSON.stringify(db.history), log: st.rateLog || [] };
    let k0 = ym;
    if (ym) st.rateHist = hist.filter((h) => h.from < ym).concat({ from: ym, ...pick3(to) });
    else { st.rateHist = JSON.parse(JSON.stringify(hist)); const r = rateAt(nowK()); Object.assign(r, pick3(to)); k0 = r.from; }
    logRates(ym ? pick3(hist.filter((h) => h.from <= ym).pop() || from) : from, pick3(to), reason, ym, hist);
    syncRates(); if (reRate) reRate(k0);
    saveSettings();
    return { ...from, undo };
  }
  // Ayarlar'daki ücretler yıl yıl gösterilir: { y, from, r: o yılın son ücreti, once: aynı yıl içinde ondan önceki ücret }
  function ucretYillari() {
    const H = st.rateHist && st.rateHist.length ? st.rateHist : [{ from: '0000-00', ...ratesNow() }], cy = today().y, T = H.filter((h) => h.from > '0000-00');
    const ys = [cy, ...T.map((h) => +h.from.slice(0, 4))]; if (T.length && T[0] !== H[0] && T[0].from.endsWith('-01')) ys.push(+T[0].from.slice(0, 4) - 1);
    const L = []; for (let y = Math.max(Math.min(...ys), cy - 3); y <= Math.max(...ys); y++) {
      const i = H.reduce((a, h, j) => (h.from <= ymK(y, 12) ? j : a), -1); if (i < 0) continue;
      L.push({ y, from: H[i].from, r: H[i], once: H[i].from > ymK(y, 1) ? H[i - 1] : null });
    }
    return L;
  }
  const ucretSec = () => { const L = ucretYillari(); return L.find((x) => x.y === ui.ucretY) || L[L.length - 1]; };
  function ucretKart() {
    const L = ucretYillari(), s = ucretSec(), cy = today().y, r = s.r;
    return secH(`${s.y} ücretleri`, `<em>${s.from > nowK() ? `${ymT(s.from)} ve sonrası` : s.y < cy ? 'önceki yıl' : 'şu an geçerli'}</em>`)
      + (L.length > 1 ? `<div class="seg2 uy">${L.map((x) => `<button class="tap${x === s || x.y === s.y ? ' on' : ''}" onclick="A.ucretYil(${x.y})">${x.y}</button>`).join('')}</div>` : '')
      + `<div class="grid3">${[['wallet', 'blue', 'Net maaş', tl0(r.net) + ' ₺', 'net'], ['schedule', 'purple', 'Fazla mesai', tl(r.fmRate) + ' ₺/sa', 'fmRate'], ['star', 'gold', 'Bayram', tl(r.bayramRate) + ' ₺/sa', 'bayramRate']].map(([i, c, l, v, k]) => `<button class="mini tap" onclick="A.editS('${k}',${s.y})">${tile(i, c)}<span>${l}</span><b>${esc(v)}</b></button>`).join('')}</div>`
      + (s.once ? `<p class="foot">${ymT(s.from)} ve sonrası. Öncesinde net ${tl(s.once.net)} ₺, fazla mesai ${tl(s.once.fmRate)} ₺, bayram ${tl(s.once.bayramRate)} ₺.</p>` : '');
  }
  let reRate = null; // Geçmiş'teki o aydan sonraki kayıtları yeni ücretle hesaplar

  const today = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
  const timeTR = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const dateTR = (iso) => { const d = iso ? new Date(iso) : new Date(); const p = (x) => String(x).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`; };
  const IZ_AD = { 'Yİ': 'Yıllık izin', BT: 'Bayram tatili', 'Öİ': 'Ölüm izni', 'Dİ': 'Doğum izni', 'Eİ': 'Evlilik izni', 'Bİ': 'Babalık izni' };
  const IZ_ESKI = { 'Mİ': 'Mazeret izni' }; // artık seçilemez; eski kayıtlarda adı görünsün
  const izTur = () => (VD ? VD.izinTur() : Object.entries(IZ_AD)); // [[kod, ad]]
  const izSum = (t) => r2(Object.values(t || {}).reduce((a, x) => a + (Number(x) || 0), 0));
  const izAd = (k) => (izTur().find((x) => x[0] === k) || [k, IZ_AD[k] || IZ_ESKI[k] || k])[1];
  // "2 yıllık izin, 1 bayram tatili"; türü bilinmiyorsa "3 izin günü"
  const izText = (d) => (!d.izin ? '' : d.izinT && izSum(d.izinT) === d.izin ? [...new Set([...izTur().map((x) => x[0]), ...Object.keys(d.izinT)])].map((k) => [k, d.izinT[k]]).filter((x) => x[1] > 0).map(([k, v]) => `${num(v)} ${izAd(k).toLocaleLowerCase('tr-TR')}`).join(', ') : `${num(d.izin)} izin günü`);
  const sumEk = (list) => r2((list || []).reduce((a, x) => a + (Number(x && x.h) || 0), 0));
  // Ücretsiz izin ve elle fazla mesai artık yok; eski taslakları yeni biçime çevir
  function normalize(c) {
    c.ucretsiz = 0; c.hasU = false; c.fmManual = null;
    if (!Array.isArray(c.ekList)) c.ekList = c.ekfm > 0 ? [{ n: 'Ek fazla mesai', h: r2(c.ekfm) }] : [];
    c.ekList = c.ekList.filter((x) => x && Number(x.h) > 0).map((x) => ({ n: String(x.n || '').slice(0, 60), h: r2(Number(x.h)) }));
    c.ekfm = sumEk(c.ekList);
    if (!Array.isArray(c.kesList)) c.kesList = [];
    c.kesList = c.kesList.filter((x) => x && Number(x.h) > 0).map((x) => ({ n: String(x.n || '').slice(0, 60), h: r2(Number(x.h)) }));
    c.kesSaat = sumEk(c.kesList);
    // izin türleri (yalnız gösterim; hesap toplam gün sayısıyla yapılır): toplamı tutmuyorsa atılır
    if (c.izinT && izSum(c.izinT) !== (c.izin || 0)) delete c.izinT;
    return c;
  }
  function newCalc() {
    const n = today();
    return { label: `${AYLAR[n.m - 1]} ${n.y}`, year: n.y, month: n.m, days: daysInMonth(n.y, n.m),
      shifts: 0, izin: 0, bayram: 0, ucretsiz: 0, ekfm: 0, ekList: [], kesSaat: 0, kesList: [], actual: null, fmManual: null, hasU: false };
  }
  let calc = normalize(db.draft && db.draft.label ? { ...newCalc(), ...db.draft } : newCalc());
  // Her ayın hesabı ayrı saklanır: ay değişince sayılar öteki aya taşınmaz (db.draft: ekrandaki ay, db.drafts: bütün aylar)
  if (!db.drafts || typeof db.drafts !== 'object' || Array.isArray(db.drafts)) db.drafts = {};
  const mKey = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
  const calcFor0 = (y, m) => ({ ...newCalc(), label: `${AYLAR[m - 1]} ${y}`, year: y, month: m, days: daysInMonth(y, m) });
  const saveDraft = () => {
    db.draft = calc; db.drafts[mKey(calc.year, calc.month)] = calc; putHist(calc);
    const k = Object.keys(db.drafts).sort(); while (k.length > 60) delete db.drafts[k.shift()];
    persist();
  };
  // Ayın hesabını aç: önce yarım kalan hesap, yoksa Geçmiş'e kaydedilmiş hali, o da yoksa boş
  function openMonth(y, m) {
    if (calc.year === y && calc.month === m) return;
    db.drafts[mKey(calc.year, calc.month)] = calc;
    let d = db.drafts[mKey(y, m)];
    if (!d) { const rec = db.history.find((x) => x.title === `${AYLAR[m - 1]} ${y}`), x = rec && parseRow(rec); if (x) d = JSON.parse(JSON.stringify(x.d)); }
    d = d || {}; // aynı nesne korunur: “Geri al” ay değişse de doğru ayı düzeltir
    calc = normalize(Object.assign(d, { ...calcFor0(y, m), ...d, label: `${AYLAR[m - 1]} ${y}`, year: y, month: m, days: daysInMonth(y, m) }));
  }

  // Bitmiş ve Geçmiş'e girmiş ay, o günkü ücretlerle hesaplanır; sonradan gelen zam eski ayı değiştirmez
  const recOf = (y, m) => { const r = db.history.find((x) => x.title === `${AYLAR[m - 1]} ${y}`); return r ? parseRow(r) : null; };
  // O ay için geçerli ücret dönemi
  const stNow = (y, m) => { const r = rateAt(mKey(y, m)); return !r || RK.every((k) => r[k] === st[k]) ? st : { ...st, ...pick3(r) }; };
  function stFor(y, m) {
    const n = today(), x = y * 12 + m < n.y * 12 + n.m ? recOf(y, m) : null;
    if (!x || !x.rates) return stNow(y, m);
    return { ...st, ...x.rates, rules: { ...st.rules, ...(x.rates.rules || {}) } };
  }
  const cst = () => stFor(calc.year, calc.month);
  // Aylar Geçmiş'e kendiliğinden girer. Elle silinen ay, değerleri değişmedikçe geri gelmez (db.histSkip)
  const KEYS = ['label', 'days', 'shifts', 'izin', 'bayram', 'ekfm', 'kesSaat', 'actual'];
  const sig = (d, rt) => JSON.stringify(KEYS.map((k) => (d[k] == null ? null : d[k]))) + JSON.stringify((d.ekList || []).map((x) => [x.n, x.h])) + JSON.stringify((d.kesList || []).map((x) => [x.n, x.h])) + JSON.stringify(rt ? [rt.net, rt.fmRate, rt.bayramRate, icraOf(rt) ? icraOf(rt).ratio : 0, ruleFor({ ...st, ...rt }, d.days), rt.shiftHours || st.shiftHours, rt.leaveHours || st.leaveHours] : []);
  function putHist(d0, now) {
    const n = today();
    if (!d0 || !d0.label || !(d0.shifts || d0.izin) || d0.year * 12 + d0.month > n.y * 12 + n.m) return false;
    const k = mKey(d0.year, d0.month), sk = db.histSkip || (db.histSkip = {});
    if (sk[k]) { if (sk[k] === sig(d0)) return false; delete sk[k]; }
    const s = now ? stNow(d0.year, d0.month) : stFor(d0.year, d0.month);
    const old = db.history.find((x) => x.title === d0.label), ox = old && parseRow(old);
    if (ox && ox.rates && sig(ox.d, ox.rates) === sig(d0, s)) {
      // yalnız izin türü değiştiyse kayıt yenilenmez, türler işlenir
      if (old.input && old.input.d && JSON.stringify(old.input.d.izinT) !== JSON.stringify(d0.izinT)) { if (d0.izinT) old.input.d.izinT = { ...d0.izinT }; else delete old.input.d.izinT; }
      return false;
    }
    const d = normalize(JSON.parse(JSON.stringify(d0))); delete d.auto;
    const T = totals(d, s), r = T.r;
    const rec = { id: old ? old.id : db.nextId++, title: d.label, total: T.final, created_at: new Date().toISOString(),
      input: { d, r: { fm: r.fm, totalFmHours: r.totalFmHours, total: T.final, gross: r.total, icra: T.cut },
        rates: { net: s.net, fmRate: s.fmRate, bayramRate: s.bayramRate, icra: T.k ? { ...T.k } : null, rules: { [d.days]: { ...ruleFor(s, d.days) } }, shiftHours: s.shiftHours, leaveHours: s.leaveHours } } };
    // kendiliğinden kayda geçişte (ilk açılış) değişen eski kayıtlar bir kenarda saklanır
    if (old && !db.autoHist) (db.histOld = db.histOld || []).push(old);
    db.history = db.history.filter((x) => x.title !== d.label).concat(rec);
    if (db.history.length > 120) db.history = listHistory().slice(0, 120);
    return true;
  }
  function allHist() {
    for (const d of [...Object.values(db.drafts), calc]) if (d && d.year && d.month) d.days = daysInMonth(d.year, d.month); // gün sayısı aydan bellidir
    const cur = mKey(calc.year, calc.month);
    for (const k of Object.keys(db.drafts)) if (k !== cur) putHist(db.drafts[k]);
    putHist(calc); db.autoHist = 1;
  }
  reRate = (k0) => { for (const r of [...db.history]) { const x = parseRow(r); if (x && x.d.year && mKey(x.d.year, x.d.month) >= k0) putHist(X0(mKey(x.d.year, x.d.month)) || x.d, true); } };

  const listHistory = () => [...db.history].sort((a, b) => b.id - a.id);
  const getRec = (id) => db.history.find((r) => r.id === id);

  // Kayıt anındaki kurallar kayıtla saklanır; kurallar sonradan değişse de kayıt değişmez
  const ruleSnap = (days) => ({ rules: { [days]: { ...ruleFor(st, days) } }, shiftHours: st.shiftHours, leaveHours: st.leaveHours });
  // İcra kesintisi: tahmini net ödemenin belirli bir oranı
  const icraOf = (rt) => (rt && rt.icra && rt.icra.on && rt.icra.ratio > 0 && rt.icra.ratio < 1) ? rt.icra : null;
  const icraLabel = (k) => k.label || `%${num(r2(k.ratio * 100))}`;
  function totals(d, rt) {
    const r = calculate(d, rt);
    const k = icraOf(rt);
    const cut = k ? r2(r.total * k.ratio) : 0;
    return { r, k, cut, final: r2(r.total - cut) };
  }
  // Rapor: ek mesaileri açıklamalarıyla ayrı satırlarda göster, icra kesintisini düş
  function report(d, rates) {
    const rep = buildReport(d, rates);
    for (const sec of rep.sections) for (const q of sec.rows) if (q[0] === 'Yıllık izin') { const t = d.izinT && izSum(d.izinT) === d.izin ? Object.keys(d.izinT).filter((k) => d.izinT[k] > 0) : []; q[0] = t.length === 1 ? izAd(t[0]) : t.length ? `İzin (${izText(d)})` : 'İzin günü'; }
    rep.notes = rep.notes.map((x) => x.replace('yıllık izin gün sayısını', 'izin gün sayısını'));
    const kl = Array.isArray(d.kesList) ? d.kesList.filter((x) => x && x.h > 0) : [];
    if (kl.length) {
      for (const sec of rep.sections) {
        const i = sec.rows.findIndex((r) => r[0] === 'Saat kesintisi');
        if (i >= 0) sec.rows.splice(i, 1, ...kl.map((x) => [`Kesinti · ${x.n || 'Sebepsiz'}`, `−${num(x.h)} sa`]));
      }
      rep.notes.splice(rep.notes.length - 1, 0, `Saat kesintileri (toplam ${num(sumEk(kl))} sa) sayılan saatten düşülmüştür.`);
    }
    const T = totals(d, rates);
    rep.d = d;
    rep.icra = T.k ? { gross: T.r.total, cut: T.cut, label: icraLabel(T.k) } : null;
    if (T.k) {
      const pay = rep.sections.find((x) => x.title === 'Ödemeler');
      if (pay) pay.rows.push(['Ara toplam (icra öncesi)', `${tl(T.r.total)} TL`], [`İcra kesintisi (${icraLabel(T.k)})`, `−${tl(T.cut)} TL`, true]);
      rep.total = tl(T.final);
      if (d.actual) {
        const diff = Math.round((d.actual - T.final) * 100) / 100;
        const hrs = diff / rates.fmRate;
        rep.compare = { diff, rows: [
          ['Hesaplanan (icra sonrası)', `${tl(T.final)} TL`],
          ['Hesaba yatan', `${tl(d.actual)} TL`],
          ['Fark', `${diff > 0 ? '+' : ''}${tl(diff)} TL`, true],
          ['FM saati karşılığı', `${hrs > 0 ? '+' : ''}${num(hrs)} sa`],
          ['Durum', Math.abs(diff) < 5 ? 'Birebir uyumlu' : diff > 0 ? 'Hesaplanandan fazla yatmış' : 'Hesaplanandan az yatmış'],
        ] };
        rep.notes = rep.notes.filter((x) => !x.startsWith('Fark varsa'));
        if (Math.abs(diff) >= 5) rep.notes.splice(rep.notes.length - 1, 0, 'Fark varsa bordrodaki fazla mesai saatini, izin gün sayısını ve icra kesintisini kontrol et.');
      }
      rep.notes.splice(rep.notes.length - 1, 0, `İcra kesintisi tahminidir: net ödemeden ${icraLabel(T.k)} oranında hesaplanmıştır; kesin tutar bordroda yazar.`);
    }
    const list = Array.isArray(d.ekList) ? d.ekList.filter((x) => x && x.h > 0) : [];
    if (list.length) {
      for (const sec of rep.sections) {
        const i = sec.rows.findIndex((r) => r[0] === 'Ek fazla mesai');
        if (i < 0) continue;
        const pay = sec.title === 'Ödemeler';
        sec.rows.splice(i, 1, ...list.map((x) => [`Ek mesai · ${x.n || 'Açıklamasız'}`,
          pay ? `${num(x.h)} × ${tl(rates.fmRate)} = ${tl(r2(x.h * rates.fmRate))} TL` : `${num(x.h)} sa`]));
      }
    }
    return rep;
  }

  const ui = { tab: 'calc', stacks: { calc: [], shift: [], hist: [], set: [] }, seg: 'month', year: today().y };
  const meta = () => ({
    name: st.profile.name || '', role: st.profile.role || '', date: dateTR(),
    footer: 'MG Security PRO by MGLabs · Kişisel kullanım içindir · Tahmini hesaplamadır, kesin tutar bordroda yazar',
    logo: window.__PDF_LOGO || null,
  });

  // ================= TEMA =================
  // Görünümler (ekran düzeni) ve renk temaları: yalnızca görünüşü değiştirir, hesaba dokunmaz
  const LAYOUTS = [
    { v: 'sade', t: 'Sade', d: 'Düz kartlar, büyük net maaş' },
    { v: 'kartlar', t: 'Kartlar', d: 'Renkli özet kart, kompakt sayaç kartları' },
    { v: 'liste', t: 'Liste', d: 'Sade, düzenli satırlar; ayarlar gibi' },
    { v: 'kadran', t: 'Kadran', d: 'Halka grafik ve yuvarlak sayaçlar' },
    { v: 'bento', t: 'Bento', d: 'Farklı boyutta kutulardan modern ızgara' },
    { v: 'cam', t: 'Cam', d: 'Renkli arka plan üstünde buzlu cam kartlar' },
  ];
  const PALETTES = [
    { v: 'klasik', t: 'Klasik', c: ['#2a62c9', '#0f2c66'] },
    { v: 'okyanus', t: 'Okyanus', c: ['#46699c', '#2a4265'] },
    { v: 'orman', t: 'Orman', c: ['#4d8466', '#2c5440'] },
    { v: 'gece', t: 'Deniz', c: ['#3a8a90', '#23595e'] },
    { v: 'lavanta', t: 'Lavanta', c: ['#7a69b3', '#4c4080'] },
    { v: 'gul', t: 'Gül', c: ['#bf6a80', '#7f4253'] },
    { v: 'gunbatimi', t: 'Gün batımı', c: ['#c27352', '#82452e'] },
    { v: 'kum', t: 'Kum (göz dostu)', c: ['#9c7b4b', '#67502f'] },
    { v: 'grafit', t: 'Grafit', c: ['#5b6470', '#343a43'] },
  ];
  let DARK = false, scrolled = false;
  // Liquid Glass: görünümden bağımsız ayar; destekleyen telefonda kapatılmadıysa açıktır
  const camVar = (() => { try { return !!JSON.parse(nat('caps') || '{}').cam; } catch (e) { return false; } })();
  const glassOn = () => camVar && st.glass !== false;
  const darkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // Android: gece/gündüz değişince uygulama yeniden başlamaz, telefon yeni durumu bildirir
  let nightNat = null;
  window.__night = (on) => { nightNat = !!on; if ((st.theme || 'system') === 'system') { applyTheme(); render(); } };
  const isAndroid = (() => { try { return JSON.parse(nat('caps') || '{}').alarm === 'android'; } catch (e) { return false; } })();
  if (isAndroid) document.documentElement.classList.add('android'); // ağır bulanıklık efektleri kapanır
  function applyTheme() {
    const mode = st.theme || 'system';
    DARK = mode === 'dark' || (mode === 'system' && (nightNat != null ? nightNat : !!(darkMQ && darkMQ.matches)));
    document.documentElement.classList.toggle('dark', DARK);
    document.documentElement.dataset.palette = st.palette === 'ozel' || PALETTES.some((x) => x.v === st.palette) ? st.palette : 'okyanus';
    applyCustom();
    if (st.layout === 'likit') st.layout = 'sade'; // 1.0.54'te cam ayrı bir görünümdü
    document.documentElement.toggleAttribute('data-glass', glassOn());
    document.documentElement.dataset.layout = LAYOUTS.some((x) => x.v === st.layout) ? st.layout : 'kartlar';
    document.documentElement.style.colorScheme = DARK ? 'dark' : 'light';
    // Mesai rengi temanın ana renginden uzak olanlardan seçilir: turkuaz ya da mor
    const m = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(document.documentElement).getPropertyValue('--brand').trim());
    let hue = 215; if (m) { const [r, g, b] = hexRgb(m[0]), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d > 12) hue = ((mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360; }
    const mor = hue > 95 && hue < 205, S = document.documentElement.style;
    S.setProperty('--fmc', mor ? (DARK ? '#c08cf5' : '#8d4fd1') : (DARK ? '#3fd6ae' : '#12a37f')); S.setProperty('--fmh', mor ? '#cfa6ff' : '#5fe6c0');
    syncBars();
  }
  // Kullanıcının seçtiği renkten tema değişkenleri üretilir (açık ve koyu tema için ayrı)
  const hexRgb = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbHex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mixC = (a, b, t) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = (h) => { const [r, g, b] = hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const CUSTOM_VARS = ['--brand', '--brand2', '--brandSoft', '--onBrand', '--hero1', '--hero2', '--hero3', '--heroShadow', '--bar'];
  const validHex = (h) => /^#[0-9a-f]{6}$/i.test(String(h || ''));
  function customVars(c, dark) {
    const base = lum(c) > 0.32 ? mixC(c, '#000000', 0.32) : c; // çok açık renklerde beyaz yazı okunsun
    const [r, g, b] = hexRgb(base);
    if (dark) {
      const br = lum(c) < 0.08 ? mixC(c, '#ffffff', 0.5) : mixC(c, '#ffffff', 0.3);
      return { '--brand': br, '--brand2': mixC(br, '#000000', 0.15), '--brandSoft': mixC(c, '#131518', 0.82), '--onBrand': lum(br) > 0.35 ? '#14181d' : '#ffffff',
        '--hero1': mixC(base, '#131518', 0.35), '--hero2': mixC(base, '#131518', 0.5), '--hero3': mixC(base, '#131518', 0.62), '--heroShadow': '0 10px 26px rgba(0,0,0,.40)', '--bar': '#131518' };
    }
    return { '--brand': base, '--brand2': mixC(base, '#000000', 0.22), '--brandSoft': mixC(c, '#ffffff', 0.86), '--onBrand': '#ffffff',
      '--hero1': base, '--hero2': mixC(base, '#000000', 0.18), '--hero3': mixC(base, '#000000', 0.36), '--heroShadow': `0 10px 26px rgba(${r},${g},${b},.24)`, '--bar': mixC(base, '#000000', 0.36) };
  }
  function applyCustom() {
    const rs = document.documentElement.style;
    CUSTOM_VARS.forEach((v) => rs.removeProperty(v));
    if (st.palette !== 'ozel' || !validHex(st.customColor)) return;
    const vars = customVars(st.customColor, DARK);
    for (const k of Object.keys(vars)) rs.setProperty(k, vars[k]);
  }
  function syncBars() {
    if (onb) { nat('setBars', '#46699c', '#1f3250', false); return; }
    const bg = cssVar('--bg') || (DARK ? '#0a1120' : '#f2f4f9');
    nat('setBars', bg, bg, !DARK);
  }
  if (darkMQ) {
    const onMQ = () => { if ((st.theme || 'system') === 'system') applyTheme(); };
    if (darkMQ.addEventListener) darkMQ.addEventListener('change', onMQ); else if (darkMQ.addListener) darkMQ.addListener(onMQ);
  }

  // ================= SİMGELER =================
  const P = {
    back: 'M15.4 4.6 8 12l7.4 7.4 1.4-1.4L10.8 12l6-6z',
    swap: 'M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
    sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM2 13h2a1 1 0 0 0 0-2H2a1 1 0 0 0 0 2zm18 0h2a1 1 0 0 0 0-2h-2a1 1 0 0 0 0 2zM11 2v2a1 1 0 0 0 2 0V2a1 1 0 0 0-2 0zm0 18v2a1 1 0 0 0 2 0v-2a1 1 0 0 0-2 0zM5.99 4.58a1 1 0 0 0-1.41 1.41l1.06 1.06a1 1 0 0 0 1.41-1.41L5.99 4.58zm12.37 12.37a1 1 0 0 0-1.41 1.41l1.06 1.06a1 1 0 0 0 1.41-1.41l-1.06-1.06zm1.06-10.96a1 1 0 0 0-1.41-1.41l-1.06 1.06a1 1 0 0 0 1.41 1.41l1.06-1.06zM7.05 18.36a1 1 0 0 0-1.41-1.41l-1.06 1.06a1 1 0 0 0 1.41 1.41l1.06-1.06z',
    moon: 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8C12.92 3.04 12.46 3 12 3z',
    cloud: 'M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.99 5.99 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z',
    add: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
    remove: 'M5 11h14v2H5z',
    check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    close: 'M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7l-1.4-1.4L9.2 12 2.9 5.7l1.4-1.4 6.3 6.3 6.3-6.3z',
    del: 'M9 3h6l1 1h4v2H4V4h4l1-1zM6 7h12l-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7zm3.5 3v8h1.5v-8H9.5zm3.5 0v8h1.5v-8H13z',
    edit: 'M4 17.2V20h2.8l8.3-8.3-2.8-2.8L4 17.2zM19.7 7.3a1 1 0 0 0 0-1.4l-1.6-1.6a1 1 0 0 0-1.4 0l-1.3 1.3 2.8 2.8 1.5-1.1z',
    share: 'M18 16c-.8 0-1.5.3-2 .8l-7-4c.1-.3.1-.5.1-.8s0-.5-.1-.8l7-4c.5.5 1.2.8 2 .8a3 3 0 1 0-3-3c0 .3 0 .5.1.8l-7 4A3 3 0 1 0 6 15c.8 0 1.5-.3 2-.8l7.1 4.1c-.1.2-.1.5-.1.7a3 3 0 1 0 3-3z',
    settings: 'M19.4 13c0-.3.1-.7.1-1s0-.7-.1-1l2.1-1.6c.2-.2.2-.4.1-.6l-2-3.5c-.1-.2-.4-.3-.6-.2l-2.5 1a7.3 7.3 0 0 0-1.7-1l-.4-2.6c0-.2-.2-.4-.5-.4h-4c-.2 0-.4.2-.5.4l-.4 2.6c-.6.3-1.2.6-1.7 1l-2.5-1c-.2-.1-.5 0-.6.2l-2 3.5c-.1.2 0 .5.1.6L4.6 11c0 .3-.1.7-.1 1s0 .7.1 1l-2.1 1.6c-.2.2-.2.4-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.2 0 .4-.2.5-.4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.5c.1-.2.1-.5-.1-.6L19.4 13zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
    history: 'M13 3a9 9 0 0 0-9 9H1l3.9 3.9L8.8 12H6a7 7 0 1 1 2.05 4.95l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8H12z',
    calc: 'M7 2h10a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm0 2a1 1 0 0 0-1 1v3h12V5a1 1 0 0 0-1-1H7zm1 7a1.25 1.25 0 1 0 0 2.5A1.25 1.25 0 0 0 8 11zm4 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm4 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm-8 4.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm4 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm4 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z',
    pdf: 'M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5L13 3.5zM7.5 13v5h1.2v-1.6h.8a1.7 1.7 0 0 0 0-3.4h-2zm1.2 1h.8a.7.7 0 0 1 0 1.4h-.8V14zm3.3-1v5h1.6a2.5 2.5 0 0 0 0-5H12zm1.2 1h.4a1.5 1.5 0 0 1 0 3h-.4v-3zm3.3-1v5h1.2v-2h1.6v-1h-1.6v-1h1.8v-1h-3z',
    list: 'M4 6h2v2H4zm4 0h12v2H8zm-4 5h2v2H4zm4 0h12v2H8zm-4 5h2v2H4zm4 0h12v2H8z',
    person: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4 0-8 2-8 5v2h16v-2c0-3-4-5-8-5z',
    work: 'M9 3h6a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v4H2V8a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2zm0 3h6V5H9v1zM2 14h8v2h4v-2h8v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z',
    wallet: 'M5 4h13a2 2 0 0 1 2 2v1H5a1 1 0 0 0 0 2h15a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zm12 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    trend: 'M16 6l2.3 2.3-4.9 4.9-4-4L2 16.6 3.4 18l6-6 4 4 6.3-6.3L22 12V6z',
    schedule: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.2 3.2.8-1.3-4.5-2.7V7z',
    event: 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zM5 9v10h14V9H5zm2 2h4v4H7v-4z',
    beach: 'M13.1 14.5 14.5 13.1 21 19.6 19.6 21zM17.4 8.6l-2.8-2.9A9 9 0 0 0 3.3 7.4a9 9 0 0 1 9.6 2.1l-2.8 2.9 2.8 2.8 4.5-4.6zM4.4 9a10.6 10.6 0 0 0 .1 7.6c.3-2.9 1.6-5.6 3.6-7.6-1.2-.2-2.5-.2-3.7 0zM9.4 7.3c-2.4 1.9-3.9 4.9-4 8.2l2.7-2.7 4-4.1A7 7 0 0 0 9.4 7.3z',
    star: 'M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z',
    bolt: 'M11 21h-1l1-7H7.5c-.9 0-.3-.8-.3-.8C8.5 11 10.4 7.7 13 3h1l-1 7h3.5c.5 0 .7.2.4.8C12.9 17.6 11 21 11 21z',
    help: 'M11 18h2v-2h-2v2zm1-16a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-14a4 4 0 0 0-4 4h2a2 2 0 1 1 4 0c0 2-3 1.8-3 5h2c0-2.3 3-2.5 3-5a4 4 0 0 0-4-4z',
    upload: 'M12 3 6.5 8.5l1.4 1.4L11 6.8V16h2V6.8l3.1 3.1 1.4-1.4L12 3zM5 18h14v2H5z',
    download: 'M11 3v9.2L7.9 9.1 6.5 10.5 12 16l5.5-5.5-1.4-1.4-3.1 3.1V3h-2zM5 18h14v2H5z',
    reset: 'M12 5V2L8 6l4 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
    chevR: 'M9.3 6.7 10.7 5.3 17.4 12l-6.7 6.7-1.4-1.4 5.3-5.3z',
    chevL: 'M14.7 6.7 13.3 5.3 6.6 12l6.7 6.7 1.4-1.4L9.4 12z',
    expand: 'M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z',
    more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    theme: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 16V5a7 7 0 0 1 0 14z',
    tune: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
    sweep: 'M15 16h4v2h-4zm0-8h7v2h-7zm0 4h6v2h-6zM3 18c0 1.1.9 2 2 2h6a2 2 0 0 0 2-2V8H3v10zM14 5h-3l-1-1H6L5 5H2v2h12z',
    chart: 'M4 20h16v2H4zM5 10h3v8H5zm5.5-5h3v13h-3zM16 13h3v5h-3z',
    info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
    bank: 'M12 1 2 6v2h20V6L12 1zM4 10v7h3v-7H4zm6.5 0v7h3v-7h-3zM17 10v7h3v-7h-3zM2 19v3h20v-3H2z',
    save: 'M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm7 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 6v4h9V6H6z',
    shield: 'M12 1 3 5v6c0 5.5 3.8 10.7 9 12 5.2-1.3 9-6.5 9-12V5l-9-4zm-1.5 15.5-4-4 1.4-1.4 2.6 2.6 6.1-6.1 1.4 1.4-7.5 7.5z',
    code: 'M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
    book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v16H6.5a.5.5 0 0 0 0 1H20v3H6.5A2.5 2.5 0 0 1 4 19.5v-15zM8 6v2h8V6H8z',
    bulb: 'M9 21a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1H9v1zm3-19a7 7 0 0 0-4 12.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 2z',
    date: 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zM5 9v10h14V9H5zm2 2h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zm-8 4h2v2H7zm4 0h2v2h-2z',
    minus: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm5 11H7v-2h10v2z',
    gavel: 'M1 21h12v2H1v-2zM5.24 8.07l2.83-2.83 14.14 14.14-2.83 2.83L5.24 8.07zM12.32 1l5.66 5.66-2.83 2.83-5.66-5.66L12.32 1zM3.83 9.48l5.66 5.66-2.83 2.83L1 12.31l2.83-2.83z',
    note: 'M4 4h16v12l-4 4H4V4zm11 14.5V15h3.5L15 18.5zM7 8v2h10V8H7zm0 4v2h7v-2H7z',
    palette: 'M12 3a9 9 0 0 0 0 18c.8 0 1.5-.7 1.5-1.5 0-.4-.2-.7-.4-1-.2-.3-.4-.6-.4-1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
  };
  const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.info}"/></svg>`;

  // ================= BİLEŞENLER =================
  const iconBtn = (icon, act, label, cls = '') => `<button class="ibtn tap ${cls}" aria-label="${esc(label)}" title="${esc(label)}" onclick="${act}">${ic(icon)}</button>`;
  const btn = (text, act, v = 'primary', icon) => `<button class="btn ${v} tap" onclick="${act}">${icon ? ic(icon) : ''}<span>${esc(text)}</span></button>`;
  const topBar = (title, o = {}) => `<header class="top${scrolled ? ' scrolled' : ''}" id="topbar">${o.back ? iconBtn('back', 'A.pop()', 'Geri', 'soft') : ''}<div class="top-t">${o.over ? `<span>${esc(o.over)}</span>` : ''}<h1>${esc(title)}</h1></div><div class="acts">${o.actions || ''}</div></header>`;
  const secH = (t, right = '') => `<div class="sec-h"><span>${esc(t)}</span>${right}</div>`;
  const card = (...rows) => `<div class="card">${rows.filter(Boolean).join('')}</div>`;
  const tile = (icon, color = 'blue') => `<span class="tile ${color}">${ic(icon)}</span>`;
  const chev = `<span class="chev">${ic('chevR')}</span>`;
  const row = (o) => `<div class="row${o.act ? ' tap' : ''}${o.cls ? ' ' + o.cls : ''}"${o.act ? ` onclick="${o.act}"` : ''}>${o.lead || (o.icon ? tile(o.icon, o.color) : '')}<div class="row-t"><b>${esc(o.title)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</div>${o.trail != null ? o.trail : (o.act ? chev : '')}</div>`;
  const kv = (l, v, o = {}) => `<div class="kv${o.bold ? ' b' : ''}"><span class="k">${esc(l)}</span><span class="v${o.cls ? ' ' + o.cls : ''}">${esc(v)}</span></div>`;
  const KEYS_DOWN = `onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}"`;
  const notesCard = (notes) => notes && notes.length ? `<div class="card"><div class="notes">${ic('info')}<div>${notes.map((x) => `<p>${esc(x)}</p>`).join('')}</div></div></div>` : '';
  const splitAmt = (s) => { const i = s.lastIndexOf(','); return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i)]; };
  const amtHtml = (s, id) => { const [a, b] = splitAmt(s); return `<span class="amt-i"${id ? ` id="${id}"` : ''}>${esc(a)}<small>${esc(b)} ₺</small></span>`; };
  // Açılır kapanır kart (durumu yalnızca bu cihazda, hesap verisinden ayrı saklanır)
  let FOLD = {};
  try { FOLD = JSON.parse(localStorage.getItem('maasHesap.ui') || '{}') || {}; } catch (e) { FOLD = {}; }
  const isOpen = (id, def) => (Object.prototype.hasOwnProperty.call(FOLD, id) ? !!FOLD[id] : !!def);
  const fold = (id, o, body, def) => `<section class="fold${isOpen(id, def) ? ' open' : ''}" id="fd_${id}"><button class="fold-h tap" onclick="A.fold('${id}')">${tile(o.icon, o.color)}<span class="fold-t"><b>${esc(o.title)}</b>${o.sub ? `<span>${esc(o.sub)}</span>` : ''}</span>${o.right || ''}<span class="fold-ch">${ic('expand')}</span></button><div class="fold-b">${body}</div></section>`;
  const tl0 = (v) => tl(v).replace(/,\d+$/, '');
  // Net ödemenin dağılımı (yalnızca gösterim; tutarlar hesap motorunun sonucundan okunur)
  // Saat kesintisinin ödemeye etkisi: hesap motoru kesintili ve kesintisiz iki kez çalıştırılır, fark gösterilir (yalnızca gösterim)
  function kesOf(d, rates) {
    const h = r2(Number(d && d.kesSaat) || 0);
    if (!h) return null;
    const loss = r2(calculate({ ...d, kesSaat: 0 }, rates).total - calculate(d, rates).total);
    return { h, tl: Math.max(0, loss) };
  }
  function mixParts(r, cut, kes) {
    const parts = [['base', 'Sabit', Math.max(0, r2(r.total - r.fmPay - r.ekfmPay - r.bayramPay))], ['fm', 'Mesai', r2(r.fmPay + r.ekfmPay)], ['bay', 'Bayram', r.bayramPay]];
    if (kes) parts.push(['kes', `Kesinti ${num(kes.h)} sa`, kes.tl]);
    if (cut) parts.push(['cut', 'İcra', cut]);
    return parts;
  }
  const mixLegend = (r, cut, kes) => mixParts(r, cut, kes).filter((x) => x[2] > 0 || x[0] === 'base' || x[0] === 'kes').map(([c, l, v]) => `<span class="ml-${c}"><i class="${c}"></i>${l}<b>${c === 'cut' || c === 'kes' ? '−' : ''}${tl0(v)}</b></span>`).join('');
  // Net ödemenin dağılımı (tutarlar hesap motorunun sonucundan okunur); kesinti ve icra kırmızı tonla düşülen kısım olarak gösterilir
  function mixBar(r, cut, kes) {
    const parts = mixParts(r, cut, kes);
    const sum = parts.reduce((a, x) => a + x[2], 0) || 1;
    return `<div class="mix">${parts.map(([c, , v]) => (v > 0 ? `<i class="${c}" style="width:${((v / sum) * 100).toFixed(2)}%"></i>` : '')).join('')}</div>`
      + `<div class="mix-l">${mixLegend(r, cut, kes)}</div>`;
  }
  const initials = (n) => String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toLocaleUpperCase('tr-TR')).join('') || '?';

  // ================= ALT PENCERELER (bottom sheet) =================
  let layers = [];
  function sheet(o) {
    return new Promise((resolve) => {
      const sn = $('snack'); if (sn) { sn.classList.remove('show'); document.body.classList.remove('snacked'); }
      const sc = document.createElement('div');
      sc.className = 'scrim';
      const acts = o.actions || [];
      sc.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${o.icon ? `<div class="sh-ic">${tile(o.icon, o.color || 'blue')}</div>` : ''}${o.title ? `<h2>${esc(o.title)}</h2>` : ''}${o.text ? `<p class="sh-p">${esc(o.text)}</p>` : ''}${o.content ? `<div class="sh-c">${o.content}</div>` : ''}${acts.length ? `<div class="sh-a">${acts.map((a, i) => `<button class="btn ${a.primary ? (a.danger ? 'danger' : 'primary') : 'ghost'} tap" data-a="${i}">${esc(a.t)}</button>`).join('')}</div>` : ''}</div>`;
      document.body.appendChild(sc);
      const box = sc.firstChild;
      requestAnimationFrame(() => sc.classList.add('show'));
      let done = false;
      const close = (v) => {
        if (done) return; done = true;
        layers = layers.filter((l) => l !== layer);
        if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur();
        sc.classList.remove('show');
        setTimeout(() => sc.remove(), 280);
        resolve({ v, box });
      };
      const layer = { close: () => close(-1) };
      layers.push(layer);
      const fire = (i) => {
        const a = acts[i];
        if (!a) return close(-1);
        if (a.v !== -1 && o.validate) {
          const err = o.validate(box, a.v);
          if (err) { const e = box.querySelector('.err'); if (e) { e.textContent = err; e.classList.add('on'); } haptic(); return; }
        }
        close(a.v);
      };
      box.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => fire(+b.dataset.a)));
      sc.addEventListener('click', (e) => { if (e.target === sc) close(-1); });
      const primary = acts.findIndex((a) => a.primary);
      box.querySelectorAll('input').forEach((inp, k, all) => inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (k < all.length - 1) all[k + 1].focus(); else if (primary >= 0) fire(primary);
      }));
      // aşağı sürükleyerek kapat
      let y0 = null;
      const grab = box.querySelector('.grab');
      grab.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; box.style.transition = 'none'; }, { passive: true });
      grab.addEventListener('touchmove', (e) => { if (y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); box.style.transform = `translateY(${dy}px)`; }, { passive: true });
      grab.addEventListener('touchend', (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; box.style.transition = ''; box.style.transform = ''; if (dy > 80) close(-1); });
      if (o.init) o.init(box, fire, close);
      const inp = box.querySelector('input:not([type=radio]), textarea');
      if (inp) setTimeout(() => { if (!done) { inp.focus(); try { inp.select(); } catch (e) {} } }, 300);
    });
  }
  const CANCEL = { t: 'Vazgeç', v: -1 };
  async function confirmS(title, text, ok = 'Tamam', danger = false, icon) {
    const r = await sheet({ icon, color: danger ? 'red' : 'blue', title, text, actions: [CANCEL, { t: ok, v: 1, danger, primary: true }] });
    return r.v === 1;
  }
  const alertS = (title, text, icon, color) => sheet({ icon, color, title, text, actions: [{ t: 'Tamam', v: 1, primary: true }] });
  const field = (id, label, value, unit, mode = 'decimal', ph = '') => `<label class="field"><span class="f-l">${esc(label)}</span><span class="inp"><input id="${id}" ${mode === 'text' ? 'autocapitalize="sentences"' : `inputmode="${mode}"`} enterkeyhint="done" autocomplete="off" placeholder="${esc(ph)}" value="${esc(value)}">${unit ? `<em>${esc(unit)}</em>` : ''}</span></label>`;
  async function numberS(o) {
    const r = await sheet({ icon: o.icon, color: o.color, title: o.title, text: o.text, content: field('sh_in', o.label || o.title, o.value, o.unit) + '<div class="err"></div>',
      actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
      validate: (box) => {
        const v = parseNum(box.querySelector('#sh_in').value);
        if (Number.isNaN(v)) return 'Geçerli bir sayı yaz.';
        if (v < o.min || v > o.max) return `${num(o.min)} ile ${num(o.max)} arasında olmalı.`;
        return null;
      } });
    return r.v === 1 ? r2(parseNum(r.box.querySelector('#sh_in').value)) : null;
  }
  async function textS(o) {
    const r = await sheet({ icon: o.icon, color: o.color, title: o.title, text: o.text, content: field('sh_in', o.label, o.value || '', '', 'text', o.ph || '') + '<div class="err"></div>',
      actions: [CANCEL, { t: 'Tamam', v: 1, primary: true }],
      validate: o.validate ? (box) => o.validate(box.querySelector('#sh_in').value.trim()) : null });
    return r.v === 1 ? r.box.querySelector('#sh_in').value.trim() : null;
  }
  async function pickS(o) {
    const r = await sheet({ title: o.title,
      content: `<div class="opts">${o.options.map((x, i) => `<button class="opt tap${x.v === o.value ? ' on' : ''}" data-o="${i}"><span>${esc(x.t)}</span>${ic('check')}</button>`).join('')}</div>`,
      init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => {
        haptic(); box.querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b)); setTimeout(() => close(+b.dataset.o), 160);
      })) });
    return r.v >= 0 ? o.options[r.v].v : undefined;
  }
  async function monthS(y, m) {
    let yy = y; let sel = { y, m };
    const r = await sheet({ title: 'Ay seç',
      content: `<div class="mp"><div class="mp-h">${iconBtn('chevL', '', 'Önceki yıl', 'soft mp-p')}<b id="mp_y"></b>${iconBtn('chevR', '', 'Sonraki yıl', 'soft mp-n')}</div><div class="mp-g" id="mp_g"></div></div>`,
      actions: [CANCEL, { t: 'Seç', v: 1, primary: true }],
      init: (box) => {
        const draw = () => {
          const n = today();
          box.querySelector('#mp_y').textContent = yy;
          box.querySelector('#mp_g').innerHTML = AYLAR.map((a, i) => `<button class="mp-m tap${sel.y === yy && sel.m === i + 1 ? ' on' : ''}${n.y === yy && n.m === i + 1 ? ' now' : ''}" data-m="${i + 1}">${a}</button>`).join('');
        };
        draw();
        box.querySelector('.mp-p').addEventListener('click', () => { yy--; draw(); });
        box.querySelector('.mp-n').addEventListener('click', () => { yy++; draw(); });
        box.querySelector('#mp_g').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; sel = { y: yy, m: +b.dataset.m }; haptic(); draw(); });
      } });
    return r.v === 1 ? sel : null;
  }
  const ITEM = {
    ek: { icon: 'bolt', color: 'purple', add: 'Ek mesai ekle', edit: 'Ek mesaiyi düzenle', text: 'Bu mesainin ne için yapıldığını ve kaç saat sürdüğünü yaz. Açıklama raporlarda ve PDF’te görünür.',
      label: 'Ne mesaisi?', ph: 'Örn. Etkinlik nöbeti, maç, eğitim', need: 'Mesainin ne olduğunu yaz.', quick: ['Etkinlik nöbeti', 'Maç görevi', 'Eğitim', 'Nöbet devri', 'Toplantı'] },
    kes: { icon: 'minus', color: 'red', add: 'Saat kesintisi ekle', edit: 'Kesintiyi düzenle', text: 'Kesilen süreyi saat olarak ve kesinti sebebini yaz. Kesinti sayılan çalışma saatinden düşülür; bu yüzden fazla mesain azalır.',
      label: 'Kesinti sebebi', ph: 'Örn. Geç kalma', need: 'Kesinti sebebini yaz.', quick: ['Geç kalma', 'Erken çıkma', 'Devamsızlık', 'İzinsiz ayrılma', 'Disiplin cezası'] },
  };
  async function ekS(item, kind = 'ek') {
    const isNew = !item;
    const K = ITEM[kind];
    const r = await sheet({ icon: K.icon, color: K.color, title: isNew ? K.add : K.edit,
      text: K.text,
      content: field('ek_n', K.label, item ? item.n : '', '', 'text', K.ph) + field('ek_h', 'Süre', item ? num(item.h) : '', 'saat', 'decimal', '0')
        + `<div class="chips-q">${K.quick.map((t) => `<button class="qchip tap" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="err"></div>`,
      actions: isNew ? [CANCEL, { t: 'Ekle', v: 1, primary: true }] : [{ t: 'Sil', v: 2 }, { t: 'Kaydet', v: 1, primary: true }],
      init: (box) => box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { box.querySelector('#ek_n').value = b.dataset.q; haptic(); box.querySelector('#ek_h').focus(); })),
      validate: (box, v) => {
        if (v !== 1) return null;
        const h = parseNum(box.querySelector('#ek_h').value);
        if (!box.querySelector('#ek_n').value.trim()) return K.need;
        if (Number.isNaN(h) || h <= 0) return 'Süreyi saat olarak yaz (örn. 5 ya da 5,5).';
        if (h > 400) return 'En fazla 400 saat olabilir.';
        return null;
      } });
    if (r.v === 2) return { del: true };
    if (r.v !== 1) return null;
    return { n: r.box.querySelector('#ek_n').value.trim().replace(/[<>]/g, '').slice(0, 60), h: r2(parseNum(r.box.querySelector('#ek_h').value)) };
  }
  function menu(anchor, items) {
    return new Promise((resolve) => {
      const rc = anchor.getBoundingClientRect();
      const sc = document.createElement('div');
      sc.className = 'menu-scrim';
      sc.innerHTML = `<div class="menu" style="top:${Math.round(rc.bottom + 6)}px;right:${Math.max(12, Math.round(window.innerWidth - rc.right))}px">${items.map((it, i) => `<button class="mi tap${it.danger ? ' danger' : ''}" data-i="${i}">${it.icon ? ic(it.icon) : ''}<span>${esc(it.t)}</span></button>`).join('')}</div>`;
      document.body.appendChild(sc);
      requestAnimationFrame(() => sc.classList.add('show'));
      let done = false;
      const close = (i) => { if (done) return; done = true; layers = layers.filter((l) => l !== layer); sc.classList.remove('show'); setTimeout(() => sc.remove(), 180); resolve(i); };
      const layer = { close: () => close(-1) };
      layers.push(layer);
      sc.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); close(b ? +b.dataset.i : -1); });
    });
  }
  let snackTimer;
  function snack(text, action, onAction, icon = 'check') {
    let s = $('snack');
    if (!s) { s = document.createElement('div'); s.id = 'snack'; s.setAttribute('role', 'status'); document.body.appendChild(s); }
    const hide = () => { s.classList.remove('show'); document.body.classList.remove('snacked'); };
    s.innerHTML = `${icon ? ic(icon) : ''}<span>${esc(text)}</span>${action ? `<button class="tap">${esc(action)}</button>` : ''}`;
    if (action) s.querySelector('button').onclick = () => { hide(); onAction(); };
    s.classList.remove('show'); void s.offsetWidth; s.classList.add('show');
    document.body.classList.add('snacked');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(hide, action ? 5000 : 2600);
  }

  // ----- Paylaşma / PDF -----
  // Tarayıcı / iPhone: dosyayı paylaşım menüsüyle gönder ("Dosyalara Kaydet", Drive, WhatsApp…)
  async function webShareFile(name, text) {
    try {
      if (!navigator.canShare || typeof File === 'undefined') return false;
      const f = new File([text], name, { type: 'application/json' });
      if (!navigator.canShare({ files: [f] })) return false;
      await navigator.share({ files: [f], title: name });
      return true;
    } catch (e) { return !!(e && e.name === 'AbortError'); }
  }
  async function shareText(text) {
    if (!N) { try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } }
    post({ t: 'share', text });
  }
  async function sharePdf(bytes, name) {
    if (!N) {
      try {
        if (navigator.canShare && typeof File !== 'undefined') {
          const file = new File([bytes], name + '.pdf', { type: 'application/pdf' });
          if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
        }
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    post({ t: 'pdf', name, b64: base64(bytes) });
    snack('PDF hazırlanıyor…', null, null, 'pdf');
  }

  // ================= HESAPLA =================
  const FIELDS = {
    shifts: { l: 'Çalıştığın gün', sub: 'Çalışma günü', icon: 'work', color: 'blue', step: 1, max: () => calc.days * 2, unit: 'gün', int: true },
    izin: { l: 'İzin günü', sub: 'Türünü seç', icon: 'beach', color: 'green', step: 1, max: () => calc.days, unit: 'gün' },
    bayram: { l: 'Bayram mesaisi', sub: 'Bayram mesaisi gir', icon: 'star', color: 'gold', step: 5.5, max: () => 400, unit: 'saat' },
  };
  // İzin gününe dokununca türü ve gün sayısı seçilen pencere açılır; ötekiler elle yazılır
  const inAttr = (k) => (k === 'izin' ? 'readonly onclick="A.izinS()"' : `onfocus="A.focusIn(this)" oninput="A.live(this)" onchange="A.setF('${k}',this.value)" ${KEYS_DOWN}`);
  const izNot = () => (calc.izin ? `<button class="iz-not tap" onclick="A.izinS()">${ic('beach')}<span>${esc(izText(calc))}</span>${ic('edit')}</button>` : '');
  // Izgara kartı: büyük değer ve − / + düğmeleri
  const stepTile = (k) => {
    const f = FIELDS[k];
    return `<div class="gtile">${tile(f.icon, f.color)}<span class="gt-l">${esc(f.l)}</span><label class="gt-v"><input id="f_${k}" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${num(calc[k] || 0)}" ${inAttr(k)}><em>${f.unit}</em></label><div class="gt-st"><button class="st-b tap" aria-label="Azalt" onclick="A.step('${k}',-1)">${ic('remove')}</button><button class="st-b tap" aria-label="Artır" onclick="A.step('${k}',1)">${ic('add')}</button></div></div>`;
  };
  const stepRow = (k) => {
    const f = FIELDS[k];
    return `<div class="row step">${tile(f.icon, f.color)}<div class="row-t"><b>${esc(f.l)}</b><span>${esc(f.sub)}</span></div><div class="stepper"><button class="st-b tap" aria-label="Azalt" onclick="A.step('${k}',-1)">${ic('remove')}</button><label class="st-v"><input id="f_${k}" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${num(calc[k] || 0)}" ${inAttr(k)}><em>${f.unit}</em></label><button class="st-b tap" aria-label="Artır" onclick="A.step('${k}',1)">${ic('add')}</button></div></div>`;
  };
  // Sıfır olan kutu gösterilmez; Kadran'da fazla mesai zaten saat çubuğunda yazar (noFm)
  function heroStats(T, noFm) {
    const cells = noFm ? [] : [['Fazla mesai', `${num(T.r.totalFmHours)} sa`]];
    if (T.k) cells.push(['İcra kesintisi', `−${tl(T.cut)}`]);
    if (calc.bayram) cells.push(['Bayram', `${num(calc.bayram)} sa`]);
    if (calc.ekfm) cells.push(['Ek mesai', `${num(calc.ekfm)} sa`]);
    if (calc.actual) { const df = r2(calc.actual - T.final); cells.push(['Yatan farkı', `${df > 0 ? '+' : ''}${tl(df)}`]); }
    return cells.slice(0, 4).map(([l, v]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('');
  }
  function refreshHero() {
    const T = totals(calc, cst());
    if ($('h_tot')) $('h_tot').outerHTML = amtHtml(tl(T.final), 'h_tot');
    const vb = document.querySelector('#main .vban'); if (vb && VD) vb.innerHTML = VD.calcBanner(); // elle değişince “çizelgeye dön” hemen çıksın
    if ($('h_stats')) $('h_stats').innerHTML = heroStats(T);
    if ($('h_lk')) $('h_lk').innerHTML = lkHero(T);
    if ($('icra_amt')) $('icra_amt').textContent = T.k ? `−${tl(T.cut)} ₺` : '';
    if ($('h_mix')) $('h_mix').innerHTML = mixBar(T.r, T.cut, kesOf(calc, cst()));
    if ($('h_live')) $('h_live').innerHTML = liveFor(T);
  }
  function ekRows() {
    const items = calc.ekList.map((x, i) => `<div class="row tap" onclick="A.editEk(${i})">${tile('bolt', 'purple')}<div class="row-t"><b>${esc(x.n || 'Açıklamasız')}</b><span>${num(x.h)} saat · ${tl(r2(x.h * cst().fmRate))} TL</span></div><span class="chev">${ic('edit')}</span></div>`);
    items.push(`<button class="row add tap" onclick="A.addEk()"><span class="tile dash">${ic('add')}</span><div class="row-t"><b>Ek mesai ekle</b></div></button>`);
    return items;
  }
  const prevMonth = () => { const n = today(); return n.m === 1 ? { y: n.y - 1, m: 12 } : { y: n.y, m: n.m - 1 }; };
  // Geçmiş ayın kaydı eski ücretlerle duruyorsa bunu söyle; istenirse güncel ücretlerle yeniden hesaplanır
  function ratesNote() {
    const s = cst(), g = stNow(calc.year, calc.month); if (s === g || sig(calc, s) === sig(calc, g)) return '';
    return `<div class="per-warn">${ic('history')}<span>Bu ay, o günkü ücretlerle hesaplanıyor.</span><button class="tap" onclick="A.useNow()">Güncelle</button></div>`;
  }
  let pvw = false; // görünüm önizlemesi çiziliyor
  function periodCard() {
    const n = today();
    return `<section class="period"><div class="per-top"><button class="per-t tap" onclick="A.pickMonth()"><span>Hesaplanan ay</span><b>${esc(calc.label)}${ic('expand')}</b></button><div class="per-nav">${iconBtn('chevL', 'A.shiftMonth(-1)', 'Önceki ay', 'soft2')}${iconBtn('chevR', 'A.shiftMonth(1)', 'Sonraki ay', 'soft2')}</div></div>`
      + `<div class="mstrip" id="mstrip">${AYLAR.map((a, i) => `<button class="tap${calc.month === i + 1 ? ' on' : ''}${n.y === calc.year && n.m === i + 1 ? ' now' : ''}" onclick="A.setMonth(${calc.year},${i + 1})">${a.slice(0, 3)}</button>`).join('')}</div>`
      + ratesNote()
      + (VD ? `<div class="vban">${pvw ? '' : VD.calcBanner()}</div>` : '')
      + `</section>`;
  }
  function calcKartlar() {
    const T = totals(calc, cst());
    const rule = ruleFor(cst(), calc.days);
    const first = (st.profile.name || '').trim().split(/\s+/)[0];
    return calcTop(first)
      + periodCard()
      + `<section class="hero"><div class="hero-top"><span class="pill static">${ic('event')}<span>${esc(calc.label)}</span></span><span class="badge">${calc.days} gün</span></div><div class="hero-cap">${T.k ? 'Eline geçecek · icra sonrası' : 'Tahmini net maaş'}</div><div class="hero-amt">${amtHtml(tl(T.final), 'h_tot')}</div><div id="h_mix">${mixBar(T.r, T.cut, kesOf(calc, cst()))}</div><div class="hero-stats" id="h_stats">${heroStats(T)}</div></section>`
      + secH('Bu ay', `<em>${num(rule.limit)} saatten sonrası mesai</em>`)
      + `<div class="cnt3">${cntTile('shifts')}${cntTile('izin')}${cntTile('bayram')}</div>`
      + extrasHtml(T)
      + secH('Rapor')
      + reportBtns();
  }
  function extrasHtml(T) {
    const ekN = calc.ekList.length, kesN = calc.kesList.length;
    const kesBody = calc.kesList.map((x, i) => `<div class="row tap" onclick="A.editKes(${i})">${tile('minus', 'red')}<div class="row-t"><b>${esc(x.n || 'Sebepsiz')}</b><span>Fazla mesaiden düşülür</span></div><b class="cut">−${num(x.h)} sa</b></div>`).join('')
      + `<button class="row add tap" onclick="A.addKes()"><span class="tile dash red">${ic('add')}</span><div class="row-t"><b class="red">Saat kesintisi ekle</b></div></button>`
      + (T.k ? row({ icon: 'gavel', color: 'red', title: `İcra kesintisi · ${icraLabel(T.k)}`, sub: 'Net ödemeden düşülüyor', act: 'A.editIcra()', trail: `<b class="cut" id="icra_amt">−${tl(T.cut)} ₺</b>` })
        : row({ icon: 'gavel', color: 'gray', title: 'İcra kesintisi', act: 'A.editIcra()', trail: `<span class="val">Ekle</span>` }));
    const kesSub = [kesN ? `${kesN} saat kesintisi` : '', T.k ? `icra ${icraLabel(T.k)}` : ''].filter(Boolean).join(' · ');
    const actDiff = calc.actual ? r2(calc.actual - T.final) : null;
    return `<div id="iz_not">${izNot()}</div><div class="folds">`
      + fold('ek', { icon: 'bolt', color: 'purple', title: 'Ek mesailer', sub: ekN ? `${ekN} kayıt · ${tl(r2(calc.ekfm * cst().fmRate))} TL` : '', right: `<em class="fold-v">${ekN ? num(calc.ekfm) + ' sa' : 'Yok'}</em>` }, ekRows().join(''), ekN > 0)
      + fold('kes', { icon: 'gavel', color: kesN || T.k ? 'red' : 'gray', title: 'Kesintiler', sub: kesSub, right: `<em class="fold-v${kesN || T.k ? ' neg' : ''}">${kesN ? '−' + num(calc.kesSaat) + ' sa' : T.k ? '−' + tl0(T.cut) + ' ₺' : 'Yok'}</em>` }, kesBody, kesN > 0 || !!T.k)
      + fold('act', { icon: 'bank', color: 'teal', title: 'Bordro karşılaştırma', sub: calc.actual ? `Yatan: ${tl(calc.actual)} TL` : '', right: actDiff != null ? `<em class="fold-v ${Math.abs(actDiff) < 5 || actDiff > 0 ? 'pos' : 'neg'}">${actDiff > 0 ? '+' : ''}${tl0(actDiff)} ₺</em>` : '' },
        `<div class="pad"><label class="field"><span class="f-l">Hesabına yatan tutar</span><span class="inp"><input id="f_act" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="Maaş yatınca yaz" value="${calc.actual ? tl(calc.actual) : ''}" onfocus="A.focusIn(this)" onchange="A.setActual(this.value)" ${KEYS_DOWN}><em>TL</em></span></label><p class="hint">Hesapla arasındaki fark gösterilir.</p></div>`, !!calc.actual)
      + `</div>`;
  }


  // ----- Görünümlerin ortak parçaları -----
  const calcTop = (first) => topBar('Maaş Hesapla', { over: first ? `Merhaba, ${first}` : 'Merhaba', actions: iconBtn('more', 'A.calcMenu(this)', 'Diğer', 'soft') });
  const numIn = (k, cls = '') => `<input id="f_${k}" class="${cls}" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${num(calc[k] || 0)}" ${inAttr(k)}>`;
  const minusB = (k, cls = 'st-b') => `<button class="${cls} tap" aria-label="Azalt" onclick="A.step('${k}',-1)">${ic('remove')}</button>`;
  const plusB = (k, cls = 'st-b') => `<button class="${cls} tap" aria-label="Artır" onclick="A.step('${k}',1)">${ic('add')}</button>`;
  const SHORT = { shifts: 'Vardiya', izin: 'İzin günü', bayram: 'Bayram' };
  // Kompakt sayaç kartı (Kartlar görünümü)
  const cntTile = (k) => { const f = FIELDS[k]; return `<div class="cnt c-${f.color}"><div class="cnt-h">${ic(f.icon)}<span>${SHORT[k]}</span></div><label class="cnt-v">${numIn(k)}<em>${f.unit}</em></label><div class="cnt-b">${minusB(k)}${plusB(k)}</div></div>`; };
  const reportBtns = () => `<div class="qa">${[['list', 'Döküm', "A.push('detail',{draft:1})", 'blue'], ['pdf', 'PDF', 'A.pdfDraft()', 'red'], ['share', 'Paylaş', 'A.shareDraft()', 'green']].map(([i, t, a, c]) => `<button class="qa-b tap" onclick="${a}">${tile(i, c)}<span>${t}</span></button>`).join('')}</div>`;
  const firstName = () => (st.profile.name || '').trim().split(/\s+/)[0];
  const capOf = (T) => (T.k ? 'Eline geçecek · icra sonrası' : 'Tahmini net maaş');

  // Görünüme özel, hesapla birlikte anında güncellenen alan (Kadran: halka; Bento: fazla mesai kutusu)
  function liveFor(T) {
    const L = document.documentElement.dataset.layout;
    if (L === 'kadran') return ringHtml(T);
    if (L === 'bento') return bentoLive(T);
    return '';
  }

  // ===== 2) LİSTE =====
  function calcListe() {
    const T = totals(calc, cst());
    const rule = ruleFor(cst(), calc.days);
    return calcTop(firstName())
      + periodCard()
      + `<section class="lhero"><span class="lh-cap">${capOf(T)}</span><div class="lh-amt">${amtHtml(tl(T.final), 'h_tot')}</div><div id="h_mix">${mixBar(T.r, T.cut, kesOf(calc, cst()))}</div><div class="hero-stats" id="h_stats">${heroStats(T)}</div></section>`
      + secH('Çalışma bilgileri', `<em>${num(rule.limit)} saatten sonrası mesai</em>`)
      + card(stepRow('shifts'), stepRow('izin'), stepRow('bayram'))
      + extrasHtml(T)
      + secH('Rapor') + reportBtns();
  }

  // ===== 3) KADRAN =====
  function ringHtml(T) {
    const r = T.r;
    const parts = [['base', Math.max(0, r2(r.total - r.fmPay - r.ekfmPay - r.bayramPay))], ['fm', r2(r.fmPay + r.ekfmPay)], ['bay', r.bayramPay], ['cut', T.cut || 0]].filter((x) => x[1] > 0);
    const sum = parts.reduce((a, x) => a + x[1], 0) || 1;
    const R = 84, C = 2 * Math.PI * R, gap = parts.length > 1 ? 4 : 0;
    let off = 0;
    const segs = parts.map(([c, v]) => { const len = Math.max(0, (v / sum) * C - gap); const el = `<circle class="rg-${c}" cx="100" cy="100" r="${R}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`; off += (v / sum) * C; return el; }).join('');
    const rule = r.rule || ruleFor(cst(), calc.days);
    const pct = Math.min(100, Math.max(0, (r.counted / (rule.limit || 1)) * 100));
    return `<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="rg-bg" cx="100" cy="100" r="${R}"/>${segs}</svg><div class="ring-c"><span>${T.k ? 'Ele geçen' : 'Net maaş'}</span><b>${tl0(T.final)}<small>,${tl(T.final).split(',')[1] || '00'} ₺</small></b><em>${esc(calc.label)}</em></div></div>`
      + `<div class="rg-leg">${mixLegend(T.r, T.cut, kesOf(calc, cst()))}</div>`
      + `<div class="fmbar"><div class="fmbar-t"><span>Sayılan saat</span><b>${num(r.counted)} / ${num(rule.limit)} sa</b></div><div class="fmbar-p"><i style="width:${pct.toFixed(1)}%"></i></div><div class="fmbar-t"><span>Fazla mesai (ekler dahil)</span><b class="acc">${num(r.totalFmHours)} sa</b></div></div>`
      + `<div class="hero-stats kst">${heroStats(T, true)}</div>`;
  }
  const dial = (k) => { const f = FIELDS[k]; return `<div class="dial c-${f.color}"><label class="dl-v">${numIn(k)}<em>${f.unit}</em></label><span class="dl-l">${SHORT[k]}</span><div class="dl-bs">${minusB(k, 'dl-b')}${plusB(k, 'dl-b')}</div></div>`; };
  function calcKadran() {
    const T = totals(calc, cst());
    return calcTop(firstName())
      + periodCard()
      + `<section class="khero" id="h_live">${ringHtml(T)}</section>`
      + `<div class="dials">${dial('shifts')}${dial('izin')}${dial('bayram')}</div>`
      + extrasHtml(T)
      + secH('Rapor') + reportBtns();
  }

  // ===== 4) BENTO =====
  // Farklı boyutlarda kutulardan oluşan ızgara; net maaş kutusu iki sütun kaplar
  function bentoLive(T) {
    const r = T.r;
    const rule = r.rule || ruleFor(cst(), calc.days);
    const pct = Math.min(100, Math.max(0, (r.counted / (rule.limit || 1)) * 100));
    const df = calc.actual ? r2(calc.actual - T.final) : null;
    return `<span class="bx-l">${ic('schedule')}Fazla mesai</span><b class="bx-big">${num(r.totalFmHours)}<small> sa</small></b><div class="bx-p"><i style="width:${pct.toFixed(1)}%"></i></div><span class="bx-s">${num(r.counted)} / ${num(rule.limit)} sa sayıldı</span>`
      + (T.k ? `<span class="bx-s neg">İcra −${tl0(T.cut)} ₺</span>` : '')
      + (df != null ? `<span class="bx-s ${Math.abs(df) < 5 || df > 0 ? 'pos' : 'neg'}">Yatan farkı ${df > 0 ? '+' : ''}${tl0(df)} ₺</span>` : '');
  }
  const bxStep = (k) => { const f = FIELDS[k]; return `<div class="bx bx-in c-${f.color}"><span class="bx-l">${ic(f.icon)}${SHORT[k]}</span><label class="bx-v">${numIn(k)}<em>${f.unit}</em></label><div class="bx-bs">${minusB(k, 'bx-b')}${plusB(k, 'bx-b')}</div></div>`; };
  function calcBento() {
    const T = totals(calc, cst());
    const rule = ruleFor(cst(), calc.days);
    return calcTop(firstName())
      + `<div class="bento">`
      + `<section class="bx bx-hero"><div class="bx-m"><button class="tap" onclick="A.shiftMonth(-1)" aria-label="Önceki ay">${ic('chevL')}</button><button class="bx-ml tap" onclick="A.pickMonth()">${esc(calc.label)}${ic('expand')}</button><button class="tap" onclick="A.shiftMonth(1)" aria-label="Sonraki ay">${ic('chevR')}</button></div>`
      + `<span class="bx-cap">${capOf(T)}</span><div class="bx-amt">${amtHtml(tl(T.final), 'h_tot')}</div><div id="h_mix">${mixBar(T.r, T.cut, kesOf(calc, cst()))}</div></section>`
      + (ratesNote() ? `<div class="bx bx-wide">${ratesNote()}</div>` : '')
      + (VD ? `<div class="bx bx-wide bx-ban vban">${pvw ? '' : VD.calcBanner()}</div>` : '')
      + bxStep('shifts') + `<div class="bx bx-stat" id="h_live">${bentoLive(T)}</div>`
      + bxStep('izin') + bxStep('bayram')
      + `<button class="bx bx-act tap" onclick="A.push('detail',{draft:1})">${ic('list')}<b>Döküm</b><span>Adım adım hesap</span></button>`
      + `<div class="bx bx-two"><button class="tap" onclick="A.pdfDraft()">${ic('pdf')}<b>PDF</b></button><button class="tap" onclick="A.shareDraft()">${ic('share')}<b>Paylaş</b></button></div>`
      + `</div>`
      + extrasHtml(T);
  }

  // ===== 5) CAM =====
  // Renkli, bulanık arka plan üstünde yarı saydam kartlar
  const glassRow = (k) => { const f = FIELDS[k]; return `<div class="gl-row c-${f.color}"><span class="gl-ic">${ic(f.icon)}</span><div class="gl-t"><b>${esc(f.l)}</b><span>${f.unit}</span></div><div class="gl-c">${minusB(k, 'gl-b')}${numIn(k)}${plusB(k, 'gl-b')}</div></div>`; };
  function calcCam() {
    const T = totals(calc, cst());
    const rule = ruleFor(cst(), calc.days);
    return calcTop(firstName())
      + periodCard()
      + `<section class="gl-hero"><span class="gl-cap">${capOf(T)}</span><div class="gl-amt">${amtHtml(tl(T.final), 'h_tot')}</div><div id="h_mix">${mixBar(T.r, T.cut, kesOf(calc, cst()))}</div><div class="hero-stats" id="h_stats">${heroStats(T)}</div></section>`
      + `<section class="gl-card">${glassRow('shifts')}${glassRow('izin')}${glassRow('bayram')}</section>`
      + extrasHtml(T)
      + secH('Rapor') + reportBtns();
  }

  // ===== SADE =====
  function lkHero(T) {
    const r = T.r, rule = r.rule || ruleFor(cst(), calc.days), pct = Math.min(100, Math.max(0, (r.counted / (rule.limit || 1)) * 100));
    const parts = mixParts(r, T.cut, kesOf(calc, cst())), sum = parts.reduce((a, x) => a + x[2], 0) || 1, sa = { fm: r.totalFmHours, bay: calc.bayram };
    return `<span class="lk-cap">${capOf(T)}</span><div class="lk-amt">${amtHtml(tl(T.final), 'h_tot')}</div>`
      + `<div class="lk-bar">${parts.map(([c, , v]) => (v > 0 ? `<i class="${c}" style="flex:${(v / sum).toFixed(4)}"></i>` : '')).join('')}</div>`
      + `<div class="lk-rows">${parts.filter((x) => x[2] > 0).map(([c, l, v]) => `<div><i class="${c}"></i><span>${esc({ base: 'Sabit maaş', fm: 'Fazla mesai', bay: 'Bayram mesaisi', cut: 'İcra kesintisi' }[c] || l)}${sa[c] ? `<em>${num(sa[c])} saat</em>` : ''}</span><b class="${c === 'cut' || c === 'kes' ? 'neg' : ''}">${c === 'cut' || c === 'kes' ? '−' : ''}${tl(v)} ₺</b></div>`).join('')}</div>`
      + `<div class="lk-hrs"><div><span>Sayılan saat</span><b>${num(r.counted)} <em>/ ${num(rule.limit)}</em></b></div><div class="lk-p"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
  }
  const lkMonth = (label, prev, pick, next) => `<div class="lk-per"><button class="tap" aria-label="Önceki ay" onclick="${prev}">${ic('chevL')}</button><button class="lk-m tap" onclick="${pick}"><b>${esc(label)}</b>${ic('expand')}</button><button class="tap" aria-label="Sonraki ay" onclick="${next}">${ic('chevR')}</button></div>`;
  function calcSade() {
    const T = totals(calc, cst());
    return calcTop(firstName())
      + lkMonth(calc.label, 'A.shiftMonth(-1)', 'A.pickMonth()', 'A.shiftMonth(1)')
      + `<div class="lk-note">${ratesNote()}${VD ? `<div class="vban">${pvw ? '' : VD.calcBanner()}</div>` : ''}</div>`
      + `<section class="lk-hero" id="h_lk">${lkHero(T)}</section>`
      + secH('Çalışma bilgileri') + card(stepRow('shifts'), stepRow('izin'), stepRow('bayram'))
      + extrasHtml(T)
      + secH('Rapor') + reportBtns();
  }

  function calcFor(L) {
    if (L === 'sade') return calcSade();
    if (L === 'liste') return calcListe();
    if (L === 'kadran') return calcKadran();
    if (L === 'bento') return calcBento();
    if (L === 'cam') return calcCam();
    return calcKartlar();
  }
  function calcView() { return calcFor(document.documentElement.dataset.layout || 'kartlar'); }

  // Gerçek ekranın küçültülmüş önizlemesi (örnek değerlerle; tıklanamaz, kimlikler silinir)
  function previewHtml(L, scale) {
    const saved = calc; pvw = true;
    calc = normalize({ ...newCalc(), shifts: 21, izin: 0, bayram: 11, ekList: [{ n: 'Maç görevi', h: 6 }] });
    let html = '';
    try { html = calcFor(L); } finally { calc = saved; pvw = false; }
    html = html.replace(/ id="[^"]*"/g, '').replace(/ on(click|input|change|focus|keydown)="[^"]*"/g, '');
    return `<div class="pv pv-${L}" style="--s:${scale}"><div class="pv-in"><div class="pv-bg"></div>${html}</div></div>`;
  }

  // ===== GÖRÜNÜM VE TEMA SEÇİCİ =====
  function lookView() {
    const L = document.documentElement.dataset.layout || 'kartlar';
    const Pl = document.documentElement.dataset.palette || 'okyanus';
    const mode = st.theme || 'system';
    return topBar('Görünüm ve tema', { back: 1, over: 'Kendine göre ayarla' })
      + (camVar ? card(row({ icon: 'palette', color: 'blue', title: 'Liquid Glass', sub: 'Alt menü, pencereler ve düğmeler cam olur; her görünümde çalışır', trail: `<label class="v-sw"><input type="checkbox" aria-label="Liquid Glass" ${glassOn() ? 'checked' : ''} onchange="A.setGlass(this.checked)"><i></i></label>` })) : '')
      + secH('Ekran düzeni', `<em>${LAYOUTS.length} görünüm</em>`)
      + `<button class="trybtn tap" onclick="A.lookPicker()">${ic('palette')}<span><b>Tüm görünümleri tam ekran dene</b><span>Kaydırarak karşılaştır, beğendiğini seç</span></span>${chev}</button>`
      + `<div class="llist">${LAYOUTS.map((x) => `<div class="lrow tap${x.v === L ? ' on' : ''}" role="button" tabindex="0" onclick="A.setLayout('${x.v}')">${previewHtml(x.v, 0.2)}<span class="lr-t"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></span><span class="lr-r">${x.v === L ? ic('check') : ''}</span></div>`).join('')}</div>`
      + secH('Renk teması', `<em>${PALETTES.length} tema + kendi rengin</em>`)
      + `<div class="pgrid">${PALETTES.map((x) => `<button class="pcard tap${x.v === Pl ? ' on' : ''}" onclick="A.setPalette('${x.v}')"><span class="sw" style="background:linear-gradient(150deg,${x.c[0]},${x.c[1]})">${x.v === Pl ? ic('check') : ''}</span><span>${esc(x.t)}</span></button>`).join('')}`
      + `<button class="pcard tap${Pl === 'ozel' ? ' on' : ''}" onclick="A.pickCustom()"><span class="sw sw-own" style="${validHex(st.customColor) ? `background:${st.customColor}` : ''}">${Pl === 'ozel' ? ic('check') : ic('add')}</span><span>Kendi rengin</span></button></div>`
      + secH('Açık / koyu')
      + `<div class="seg2 seg3">${THEMES.map((x) => `<button class="tap${x.v === mode ? ' on' : ''}" onclick="A.setMode('${x.v}')">${esc(x.t)}</button>`).join('')}</div>`
      + `<p class="foot">Görünüm ve renk yalnızca ekranın şeklini değiştirir. Hesaplama, ücretler ve kurallar aynı kalır.</p>`;
  }

  // ================= AYRINTI =================
  function detailView(arg) {
    let d, rates, rec;
    if (arg.draft) { d = calc; rates = cst(); }
    else {
      rec = getRec(arg.id);
      const x = rec && parseRow(rec);
      if (!x) return topBar('Kayıt bulunamadı', { back: 1 }) + `<div class="empty"><span class="e-ic">${ic('history')}</span><b>Bu kayıt artık yok</b></div>`;
      d = x.d; rates = { ...st, ...(x.rates || {}) };
    }
    const rep = report(d, rates);
    const pdfAct = arg.draft ? 'A.pdfDraft()' : `A.pdfRec(${rec.id})`;
    const shAct = arg.draft ? 'A.shareDraft()' : `A.shareRec(${rec.id})`;
    const status = rec ? 'Son değişiklik: ' + dateTR(rec.created_at) : d.label;
    let h = topBar(d.label, { back: 1, over: 'Ayrıntılı döküm', actions: iconBtn('share', shAct, 'Paylaş', 'soft') + (rec ? iconBtn('more', `A.recMenu(this,${rec.id})`, 'Diğer', 'soft') : '') })
      + `<section class="hero sm"><div class="hero-top"><span class="pill static">${ic(rec ? 'check' : 'calc')}<span>${esc(status)}</span></span></div><div class="hero-cap">Tahmini net maaş</div><div class="hero-amt">${amtHtml(rep.total)}</div>${mixBar(rep.r, rep.icra ? rep.icra.cut : 0, kesOf(d, rates))}<div class="hero-stats"><div><span>Fazla mesai</span><b>${num(rep.r.totalFmHours)} sa</b></div>${d.bayram ? `<div><span>Bayram</span><b>${num(d.bayram)} sa</b></div>` : ''}<div><span>Çalışılan</span><b>${num(d.shifts)} gün</b></div></div></section>`;
    const SEC_IC = { 'Ay bilgisi': ['date', 'teal'], 'Saatler': ['schedule', 'purple'], 'Ödemeler': ['wallet', 'blue'], 'Kesintiler': ['gavel', 'red'] };
    h += '<div class="folds">';
    rep.sections.forEach((s, i) => {
      const ico = SEC_IC[s.title] || ['list', 'gray'];
      const sub = s.title === 'Ay bilgisi' ? `${d.label} · ${d.days} gün` : s.title === 'Saatler' ? `Fazla mesai ${num(rep.r.totalFmHours)} sa` : s.title === 'Ödemeler' ? (rep.icra ? 'İcra sonrası net ödeme' : 'Tahmini net ödeme') : `${s.rows.length} kalem`;
      h += fold('dt' + i, { icon: ico[0], color: ico[1], title: s.title, sub, right: s.title === 'Ödemeler' ? `<em class="fold-v">${esc(rep.total)} ₺</em>` : '' }, s.rows.map(([l, v, b]) => kv(l, v, { bold: b })).join(''), true);
    });
    h += '</div>';
    if (rep.compare) {
      const c = rep.compare;
      const cls = Math.abs(c.diff) < 5 ? 'pos' : c.diff < 0 ? 'neg' : 'pos';
      h += `<div class="folds">${fold('dtc', { icon: 'bank', color: 'teal', title: 'Yatan maaş ile karşılaştırma', sub: c.rows[c.rows.length - 1][1], right: `<em class="fold-v ${cls}">${esc(c.rows[2][1])}</em>` }, c.rows.map(([l, v, b]) => kv(l, v, { bold: b, cls: l === 'Fark' || l === 'Durum' ? cls : '' })).join(''), true)}</div>`;
    }
    h += secH('Notlar') + notesCard(rep.notes);
    h += `<div class="btn-row">${btn('PDF oluştur', pdfAct, 'primary', 'pdf')}${btn('Paylaş', shAct, 'soft', 'share')}</div>`;
    return h;
  }

  // ================= GEÇMİŞ =================
  function histItem(r) {
    const x = parseRow(r);
    const d = x && x.d;
    const s = d ? `${num(d.shifts)} gün · FM ${num(x.r.totalFmHours)} sa` : '';
    let diff = '';
    if (d && d.actual) { const df = r2(d.actual - r.total); diff = `<span class="badge-s ${Math.abs(df) < 5 || df > 0 ? 'pos' : 'neg'}">${df > 0 ? '+' : ''}${tl0(df)}</span>`; }
    const tags = d ? [izText(d), d.bayram ? `${num(d.bayram)} sa bayram` : '', d.kesSaat ? `−${num(d.kesSaat)} sa` : '', x.r.icra ? 'icra' : ''].filter(Boolean) : [];
    const mn = d && d.month ? AYLAR[d.month - 1] : r.title;
    return `<div class="swipe hcard" data-id="${r.id}"><div class="sw-bg">${ic('del')}${ic('del')}</div><div class="sw-row hc tap" onclick="A.openRec(${r.id})"><div class="hc-top"><span class="hc-m">${esc(mn)}</span>${diff}</div><b class="hc-a">${tl0(r.total)} <small>₺</small></b><span class="hc-s">${esc(s)}</span>${tags.length ? `<span class="hc-t">${tags.map((t) => `<i>${esc(t)}</i>`).join('')}</span>` : ''}</div></div>`;
  }
  function histView() {
    const rows = listHistory();
    const seg = `<div class="seg2">${[['month', 'Aylar'], ['year', 'Yıllık rapor']].map(([k, t]) => `<button class="tap${ui.seg === k ? ' on' : ''}" onclick="A.seg('${k}')">${t}</button>`).join('')}</div>`;
    let body = '';
    if (ui.seg === 'month') {
      if (!rows.length) body = `<div class="empty"><span class="e-ic">${ic('history')}</span><b>Henüz kayıt yok</b><span>Hesapladığın aylar buraya kendiliğinden gelir.</span>${btn('Hesaplamaya başla', "A.tab('calc')", 'primary', 'calc')}</div>`;
      else {
        const byYear = {};
        for (const r of rows) { const x = parseRow(r); const y = (x && x.d.year) || 'Diğer'; (byYear[y] = byYear[y] || []).push(r); }
        const mo = (r) => { const x = parseRow(r); return (x && x.d.month) || 0; };
        for (const y of Object.keys(byYear).sort((a, b) => (+b || 0) - (+a || 0))) {
          const tot = byYear[y].reduce((a, r) => a + (r.total || 0), 0);
          body += secH(String(y), `<em>${tl(tot)} ₺</em>`) + `<div class="hgrid">${byYear[y].sort((a, b) => mo(b) - mo(a)).map(histItem).join('')}</div>`;
        }
        body += `<p class="foot">İpucu: Bir ayı açmak için dokun, silmek için kartı sağa ya da sola kaydır.</p>`;
      }
    } else {
      const years = [...new Set(rows.map((r) => { const x = parseRow(r); return x && x.d.year; }).filter(Boolean))].sort((a, b) => b - a);
      if (years.length && !years.includes(ui.year)) ui.year = years[0];
      const y = buildYear(rows, ui.year);
      if (years.length > 1) body += `<div class="ychips">${years.map((yy) => `<button class="tap${yy === ui.year ? ' on' : ''}" onclick="A.year(${yy})">${yy}</button>`).join('')}</div>`;
      if (!y.items.length) body += `<div class="empty"><span class="e-ic">${ic('chart')}</span><b>${ui.year} için kayıt yok</b><span>Hesapladığın aylar buraya kendiliğinden gelir.</span></div>`;
      else {
        const sr = y.sums.summaryRows;
        body += `<section class="hero gold"><div class="hero-top"><span class="pill static">${ic('chart')}<span>${ui.year} yılı</span></span><span class="badge">${y.items.length} ay</span></div><div class="hero-cap">Toplam tahmini net</div><div class="hero-amt">${amtHtml(y.sums.total)}</div><div class="hero-stats"><div><span>Aylık ortalama</span><b>${esc(sr[2][1].replace(' TL', ''))}</b></div><div><span>Fazla mesai</span><b>${y.sums.fm} sa</b></div><div><span>Bayram</span><b>${y.sums.bayram} sa</b></div></div></section>`;
        const maxT = Math.max(1, ...y.items.map((it) => parseNum(it.total) || 0));
        const byM = {}; for (const it of y.items) byM[it.month] = it;
        const lastM = y.items[y.items.length - 1].month;
        body += secH('Aylık net') + card(`<div class="chart">${AYLAR.map((mn) => { const it = byM[mn]; const v = it ? parseNum(it.total) || 0 : 0; return `<div class="bar${it ? '' : ' none'}${mn === lastM ? ' last' : ''}"><span class="bv">${it ? Math.round(v / 1000) + 'b' : ''}</span><i style="height:${it ? Math.max(5, (v / maxT) * 78) : 3}%"></i><span class="bl">${mn.slice(0, 3)}</span></div>`; }).join('')}</div>`);
        body += `<div class="folds">` + fold('ym', { icon: 'list', color: 'blue', title: 'Aylar', sub: `${y.items.length} kayıtlı ay` }, [...y.items.map((it) => `<div class="row"><span class="mtile">${esc(it.month.slice(0, 3))}</span><div class="row-t"><b>${esc(it.month)}</b><span>${it.shifts} gün · FM ${it.fm} sa${it.bayram !== '0' ? ' · Bayram ' + it.bayram + ' sa' : ''}</span></div><div class="r-end"><b>${it.total} ₺</b>${it.actual ? `<span class="badge-s ${it.diff < 0 ? 'neg' : 'pos'}">${it.diffText}</span>` : ''}</div></div>`)].join(''), true)
          + fold('ys', { icon: 'chart', color: 'gold', title: 'Yıl özeti', sub: 'Toplamlar ve ortalamalar' }, sr.map(([l, v, b]) => kv(l, v, { bold: b })).join(''), true) + `</div>`;
        body += `<div class="btn-row">${btn('Yıllık PDF oluştur', `A.pdfYear(${ui.year})`, 'primary', 'pdf')}</div>`;
        body += secH('Notlar') + notesCard(y.sums.notes);
      }
    }
    const acts = ui.seg === 'month' && rows.length ? iconBtn('more', 'A.histMenu(this)', 'Diğer', 'soft') : '';
    return topBar('Geçmiş', { over: rows.length ? `${rows.length} kayıtlı ay` : 'Kayıtların', actions: acts }) + seg + body;
  }

  // ================= AYARLAR =================
  const SPEC = {
    net: ['Net maaş', 'TL', 1000, 10000000, 'wallet', true, 'blue'],
    fmRate: ['Fazla mesai saat ücreti', 'TL/sa', 1, 100000, 'schedule', true, 'purple'],
    bayramRate: ['Bayram mesaisi saat ücreti', 'TL/sa', 1, 100000, 'star', true, 'gold'],
    shiftHours: ['Bir vardiya', 'saat', 1, 24, 'work', false, 'blue'],
    leaveHours: ['Bir izin günü', 'saat', 1, 24, 'beach', false, 'green'],
  };
  const specVal = (k) => { const s = SPEC[k]; return s[5] ? `${tl(st[k])} ${s[1] === 'TL' ? 'TL' : 'TL / saat'}` : `${num(st[k])} saat sayılır`; };
  const specRow = (k) => row({ icon: SPEC[k][4], color: SPEC[k][6], title: SPEC[k][0], sub: specVal(k), act: `A.editS('${k}')` });
  const THEMES = [{ t: 'Telefonun ayarı', v: 'system' }, { t: 'Açık', v: 'light' }, { t: 'Koyu', v: 'dark' }];
  // Aylık yedek hatırlatması: seçilen günde bildirim gelir; o ay yedek alındıysa gelmez
  function backupRem() {
    const b = st.backupRem || {};
    return { on: b.on != null ? b.on !== false : !((cloudOn() && db.cloudAt) || (db.klasor && db.klasor.at && !db.klasor.err)), day: b.day >= 1 && b.day <= 28 ? b.day : 1, at: /^\d{1,2}:\d{2}$/.test(b.at || '') ? b.at : '20:00', last: db.lastBackup || null };
  }
  // ----- iCloud yedeği (yalnız iPhone): her değişiklikten sonra kendiliğinden alınır -----
  // İki yedek durur: son hali ve en az bir hafta önceki hali. Başka kurulumdan kalan yedeğin üzerine yazmadan önce o da saklanır (Bulut.swift).
  const CAPS = (() => { try { return JSON.parse(nat('caps') || '{}') || {}; } catch (e) { return {}; } })();
  const cloudOn = () => !!(CAPS.cloud && N && typeof N.cloudSave === 'function');
  let cloudErr = '', cloudTm = 0, cloudSent = 0;
  const whenT = (iso) => { const d = new Date(iso); return `${d.toDateString() === new Date().toDateString() ? 'bugün' : dateTR(iso)} ${timeTR(iso)}`; };
  const cloudT = () => cloudErr || (db.cloudAt ? `Güncel · son yedek ${whenT(db.cloudAt)}` : 'Hazırlanıyor');
  // içerik özeti: tarih alanları dışında aynıysa yedek yenilenmez
  const ozet = (t) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };
  const hasData = () => !!(db.history.length || (db.vardiya && Object.keys(db.vardiya.months || {}).length));
  // elle: “Şimdi yedekle”ye basıldı; içerik aynı olsa da yeniden yazılır. Saat yalnız yedek gerçekten yazılıp geri okununca değişir.
  let cloudEl = 0;
  function cloudPush(elle) {
    if (!cloudOn() || !hasData()) return;
    clearTimeout(cloudTm); cloudTm = 0;
    if (!elle && cloudSent === db.updatedAt && db.cloudAt) return;
    db.cloudDay = new Date().toDateString();
    if (!db.cloudId) db.cloudId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    cloudSent = db.updatedAt;
    const j = A.backupJson(); nat('cloudSave', db.cloudId, j, ozet(j.replace(/"(createdAt|date|appVersion)": "[^"]*",?/g, '')), elle ? '1' : '');
    if (elle) { clearTimeout(cloudEl); cloudEl = setTimeout(() => { cloudEl = 0; cloudErr = 'Yedeklenemedi'; cloudRow(); snack('iCloud’a yedeklenemedi, yeniden dene', null, null, 'info'); }, 10000); }
  }
  // Ayarlar'daki satırı yenile (alt pencere kapanıyorsa kapanmasını bekler)
  function cloudRow(n = 0) {
    if (ui.tab !== 'set' || ui.stacks.set.length) return;
    if (document.querySelector('.sheet')) { if (n < 10) setTimeout(() => cloudRow(n + 1), 200); return; }
    rerenderKeep();
  }
  window.__onCloudSaved = (r) => {
    const o = typeof r === 'string' ? JSON.parse(r) : r, first = !db.cloudAt;
    cloudErr = o.ok ? '' : o.err === 'boyut' ? 'Yedek iCloud sınırını aştı, dosyaya yedekle' : 'Yedeklenemedi';
    if (o.ok) { if (!o.same || !db.cloudAt) db.cloudAt = o.at || new Date().toISOString(); post({ t: 'save', db }); }
    if (first && VD) VD.sync();
    cloudRow();
    if (cloudEl && !o.same) { clearTimeout(cloudEl); cloudEl = 0; snack(o.ok ? `iCloud yedeği alındı · ${timeTR(db.cloudAt)}` : cloudErr, null, null, o.ok ? 'check' : 'info'); }
  };
  // Boş kurulumda iCloud'da yedek bulunursa bir kez sorulur
  let cloudAsked = false;
  window.__onCloudList = async (r) => {
    const l = (typeof r === 'string' ? JSON.parse(r) : r) || [];
    if (cloudWant) { const f = cloudWant; cloudWant = null; f(l); return; }
    if (hasData() || cloudAsked || !l.length || document.querySelector('.sheet')) return;
    cloudAsked = true;
    if (await confirmS('iCloud yedeğin bulundu', `${whenT(l[0].at)} tarihli yedekteki maaş ve vardiya kayıtların bu telefona yüklensin mi?`, 'Geri yükle', false, 'cloud')) nat('cloudLoad', l[0].id);
  };
  let cloudWant = null;
  window.__onCloudData = (t) => { if (t) A.applyBackup(t, true); else snack('Yedek okunamadı', null, null, 'info'); };
  // ----- Klasöre otomatik yedek (Android): seçilen klasöre her değişiklikten sonra ve her gün yazılır -----
  // İki dosya durur: son hali ve en az bir hafta önceki hali (Yedek.java)
  const klasorOn = () => !!(CAPS.klasor && N && typeof N.klasorYaz === 'function');
  let klTm = 0, klSent = 0, klElle = false;
  const klasorT = () => { const k = db.klasor; return !k ? 'Kapalı · klasör seçince her gün kendiliğinden alınır' : k.err ? k.err : k.at ? `${k.ad} · son yedek ${whenT(k.at)}` : `${k.ad} · hazırlanıyor`; };
  function klasorPush(elle) {
    clearTimeout(klTm); klTm = 0;
    if (!klasorOn() || !db.klasor || !hasData() || (!elle && klSent === db.updatedAt)) return;
    klSent = db.updatedAt; klElle = !!elle; db.klasor.gun = new Date().toDateString();
    nat('klasorYaz', A.backupJson());
  }
  window.__onKlasor = async (r) => { // klasör seçildi
    const o = typeof r === 'string' ? JSON.parse(r) : r;
    if (!o || !o.ok) { if (o && o.err) alertS('Klasör seçilemedi', o.err, 'info', 'red'); return; }
    db.klasor = { ad: o.ad || 'Seçilen klasör' }; post({ t: 'save', db }); rerenderKeep();
    if (hasData()) { klSent = 0; klasorPush(true); }
    else if (o.var && (await confirmS('Bu klasörde yedeğin var', 'Yedekteki maaş ve vardiya kayıtların bu telefona yüklensin mi?', 'Geri yükle', false, 'download'))) nat('klasorOku');
  };
  window.__onKlasorYazildi = (r) => {
    const o = typeof r === 'string' ? JSON.parse(r) : r, ilk = db.klasor && !db.klasor.at;
    if (!db.klasor) return;
    if (o.ok) { db.klasor.at = new Date().toISOString(); delete db.klasor.err; } else { db.klasor.err = 'Klasöre yazılamadı · dokunup yeniden seç'; klSent = 0; }
    post({ t: 'save', db });
    if (ilk && VD) VD.sync();
    if (klElle) { klElle = false; snack(o.ok ? `Yedek alındı · ${timeTR(db.klasor.at)}` : 'Klasöre yazılamadı', null, null, o.ok ? 'check' : 'info'); }
    cloudRow();
  };
  const canNotify = () => !!(N && typeof N.vardiyaSync === 'function');
  function backupDone() { db.lastBackup = new Date().toISOString(); persist(); if (VD) VD.sync(); rerenderKeep(); }
  const lastBackupT = () => (db.lastBackup ? `Son yedek: ${dateTR(db.lastBackup)}` : 'Henüz yedek alınmadı');
  function settingsView() {
    const br = backupRem();
    const pr = st.profile || {};
    const ver = nat('version') || window.__APP_VERSION || '';
    const themeName = (THEMES.find((x) => x.v === (st.theme || 'system')) || THEMES[0]).t;
    return topBar('Ayarlar', { })
      + `<section class="profile"><button class="pf-main tap" onclick="A.editName()"><span class="avatar">${esc(initials(pr.name))}</span><div class="row-t"><b>${esc(pr.name || 'Adını ekle')}</b></div>${ic('edit')}</button><button class="pf-role tap" onclick="A.pickRole()">${ic('shield')}<span>${esc(pr.role || 'Görevini seç')}</span>${ic('expand')}</button></section>`
      + ucretKart()
      + (VD ? secH('Vardiya') + card(row({ icon: 'schedule', color: 'blue', title: 'Bildirim ve alarm', sub: VD.notifSub(), act: "A.push('v_notif')" }), ...VD.setRows()) : '')
      + secH('Maaş') + card(
        row({ icon: 'trend', color: 'green', title: 'Zam uygula', act: 'A.raise()' }),
        row({ icon: 'history', color: 'gray', title: 'Ücret geçmişi', act: "A.push('rates')" }),
        row({ icon: 'gavel', color: 'gray', title: 'İcra kesintisi', sub: icraOf(st) ? `Net ödemeden ${icraLabel(st.icra)} oranında` : '', act: 'A.editIcra()', trail: icraOf(st) ? null : '<span class="val">Kapalı</span>' }))
      + `<div class="gap"></div><div class="folds">` + fold('s_rules', { icon: 'tune', color: 'blue', title: 'Hesap kuralları' },
        specRow('shiftHours') + specRow('leaveHours') + row({ icon: 'tune', color: 'gray', title: 'Ay kuralları', sub: 'Fazla mesai sınırı ve şirket eki', act: "A.push('rules')" })
        + row({ icon: 'reset', color: 'red', title: 'Varsayılanlara dön', sub: 'Ücretler ve kurallar sıfırlanır', act: 'A.resetSettings()', cls: 'danger' }), false) + `</div>`
      + secH('Yedek') + card(
        cloudOn() ? row({ icon: 'cloud', color: 'blue', title: 'iCloud yedeği', sub: cloudT(), act: 'A.cloudMenu()' }) : '',
        klasorOn() ? row({ icon: 'cloud', color: db.klasor && db.klasor.err ? 'red' : 'blue', title: 'Otomatik yedek', sub: klasorT(), act: 'A.klasorMenu()' }) : '',
        row({ icon: 'upload', color: 'teal', title: 'Dosyaya yedekle', sub: db.lastBackup ? `Son: ${dateTR(db.lastBackup)}` : '', act: 'A.backup()' }),
        row({ icon: 'download', color: 'blue', title: 'Dosyadan geri yükle', act: 'A.restore()' }),
        canNotify() ? row({ icon: 'schedule', color: 'gold', title: 'Yedek hatırlatması', act: 'A.backupRemSet()', trail: `<span class="val">${br.on ? `Ayın ${br.day}. günü` : 'Kapalı'}</span>` }) : '')
      + secH('Uygulama') + card(
        row({ icon: 'palette', color: 'purple', title: 'Görünüm ve tema', sub: `${(LAYOUTS.find((x) => x.v === document.documentElement.dataset.layout) || LAYOUTS[0]).t} · ${(PALETTES.find((x) => x.v === document.documentElement.dataset.palette) || PALETTES[0]).t} · ${themeName}`, act: "A.push('look')" }),
        row({ icon: 'book', color: 'gold', title: 'Nasıl kullanılır?', act: "A.push('guide')" }),
        row({ icon: 'help', color: 'blue', title: 'Nasıl hesaplanır?', act: "A.push('info')" }),
        CAPS.siri ? row({ icon: 'help', color: 'purple', title: 'Siri', act: "A.push('siri')" }) : '',
        updRow(),
        row({ icon: 'info', color: 'gray', title: 'Hakkında', act: "A.push('about')" }))
      + `<p class="foot center">MG Security PRO${ver ? ' · Sürüm ' + esc(ver) : ''}<br>by MGLabs · Mahsun GÜNEŞ</p>`;
  }
  const RULE_NAMES = { limit: ['Fazla mesai sınırı', 'Bu saatin üzeri fazla mesai sayılır'], bonus: ['Şirket eki', 'Şirketin eklediği saat'], drop: ['Kesinti', 'İzin olsa da olmasa da düşülen saat'] };
  function rulesView() {
    let h = topBar('Ay kuralları', { back: 1, over: 'Ayarlar' });
    for (const days of [28, 29, 30, 31]) {
      const r = ruleFor(st, days);
      h += secH(`${days} gün çeken ay`) + card(...Object.keys(RULE_NAMES).filter((k) => k !== 'drop').map((k) => row({ title: RULE_NAMES[k][0], sub: RULE_NAMES[k][1], act: `A.editRule(${days},'${k}')`, trail: `<span class="val">${num(r[k])} sa</span>` })));
    }
    return h + `<p class="foot">Sayılan saat, ayın fazla mesai sınırını geçerse fazla mesai olur; şirket eki buna eklenir. İzin günü olan ayda (yıllık izin, bayram tatili, ölüm, doğum, evlilik, babalık) şirket eki verilmez.</p>`;
  }
  function infoView() {
    const tx = (t, sub2) => `<div class="txt"><b>${esc(t)}</b>${sub2 ? `<span>${esc(sub2)}</span>` : ''}</div>`;
    const ruleRow = (dd) => { const r = ruleFor(st, dd); return kv(`${dd} gün`, `sınır ${num(r.limit)} · ek +${num(r.bonus)}`); };
    // Örnekler güncel kurallarla hesaplanır
    const ex = (t, d) => {
      const c = { ucretsiz: 0, ekfm: 0, fmManual: null, izin: 0, bayram: 0, ...d };
      const r = calculate(c, st);
      const parts = [`${num(c.shifts)} × ${num(st.shiftHours)} = ${num(r.worked)}`];
      if (r.drop) parts.push(`− ${num(r.drop)}`);
      if (c.izin) parts.push(`+ ${num(c.izin)} × ${num(st.leaveHours)} = ${num(r.counted)}`);
      else if (r.drop) parts.push(`= ${num(r.counted)}`);
      const f = `${parts.join(' ')} sa · ${num(r.counted)} − ${num(r.rule.limit)}${r.bonus ? ' + ' + num(r.bonus) : ''} = ${num(r.fmRaw)} → FM ${num(r.fm)} sa`;
      return `<div class="txt"><b>${esc(t)}</b><span>${esc(f)}</span><em>${esc(tl(r.total))} TL</em></div>`;
    };
    return topBar('Nasıl hesaplanır?', { back: 1, over: 'Formüller' })
      + secH('1 · Sayılan saat')
      + card(tx(`Çalıştığın gün × ${num(st.shiftHours)} + izin günü × ${num(st.leaveHours)}`, 'Elle girdiğin saat kesintileri (geç kalma vb.) bu toplamdan düşülür.'))
      + secH('2 · Fazla mesai')
      + card(tx('Sayılan saat − fazla mesai sınırı + şirket eki', 'İzin günü olan ayda şirket eki verilmez. Sonuç eksiye düşerse fazla mesai 0 sayılır.'),
        ruleRow(28), ruleRow(29), ruleRow(30), ruleRow(31))
      + secH('3 · Net maaş')
      + card(tx(`${tl(st.net)} + fazla mesai × ${tl(st.fmRate)} + bayram saati × ${tl(st.bayramRate)}`, 'Ek mesailer de fazla mesai ücretiyle ödenir. İcra kesintisi açıksa en son düşülür.'))
      + secH('Örnekler (güncel kurallarla)')
      + card(ex('30 gün · 21 gün çalışma, izin yok', { days: 30, shifts: 21 }),
        ex('30 gün · 15 gün çalışma, 7 gün izin', { days: 30, shifts: 15, izin: 7 }),
        ex('31 gün · 24 gün çalışma, 11 sa bayram', { days: 31, shifts: 24, bayram: 11 }),
        ex('31 gün · 10 gün çalışma, 15 gün izin', { days: 31, shifts: 10, izin: 15 }))
      + `<p class="foot">Örnekler Ayarlar’daki güncel kurallar ve ücretlerle hesaplanır. Sonuçlar tahminidir; kesin tutar bordroda yazar.</p>`;
  }

  // ================= ÜCRET GEÇMİŞİ =================
  const RNAME = { net: 'Net maaş', fmRate: 'Fazla mesai ücreti', bayramRate: 'Bayram ücreti' };
  function ratesView() {
    const log = Array.isArray(st.rateLog) ? st.rateLog : [];
    let h = topBar('Ücret geçmişi', { back: 1, over: 'Maaş ve ücretler' })
      + secH('Şu anki ücretler')
      + card(kv('Net maaş', `${tl(st.net)} TL`, { bold: true }), kv('Fazla mesai saat ücreti', `${tl(st.fmRate)} TL`), kv('Bayram mesaisi saat ücreti', `${tl(st.bayramRate)} TL`));
    if (!log.length) return h + `<div class="empty"><span class="e-ic">${ic('history')}</span><b>Henüz değişiklik yok</b><span>Zam uyguladığında ya da ücretleri değiştirdiğinde burada listelenir; istediğin zaman eski haline dönebilirsin.</span></div>`;
    h += secH('Değişiklikler', `<em>son ${log.length}</em>`);
    log.forEach((e, i) => {
      const isRaise = /^Zam/.test(e.reason);
      const lines = RK.filter((k) => e.from[k] !== e.to[k]).map((k) => {
        const up = e.to[k] > e.from[k];
        const pct = e.from[k] ? r2(((e.to[k] - e.from[k]) / e.from[k]) * 100) : 0;
        return `<div class="chg"><span>${RNAME[k]}</span><b>${tl(e.from[k])} → ${tl(e.to[k])}</b><em class="${up ? 'up' : 'down'}">${up ? '+' : ''}${num(pct)}%</em></div>`;
      }).join('');
      h += `<div class="card log${i === 0 ? ' latest' : ''}">${row({ icon: isRaise ? 'trend' : /dön/i.test(e.reason) ? 'reset' : 'edit', color: isRaise ? 'green' : 'blue', title: e.reason, sub: `${dateTR(e.at)}${e.ym ? ` · ${ymT(e.ym)} ve sonrası` : ''}`, trail: '' })}<div class="chgs">${lines}</div><div class="log-a">${btn(i === 0 ? 'Bu değişikliği geri al' : 'Bu değişiklikten önceki hale dön', `A.revertRates(${i})`, i === 0 ? 'soft' : 'ghost', 'reset')}</div></div>`;
    });
    return h + `<p class="foot">Her ay, o ayda geçerli olan ücretle hesaplanır. Son 15 değişiklik tutulur.</p>`;
  }

  // ================= UYGULAMA İÇİ GÜNCELLEME (iPhone Ad Hoc ve Android) =================
  // Telefon kurulum sayfasından yalnız son sürüm numarasını okur; yeni sürüm varsa haber verilir, "Güncelle" telefonun kendi kurulumunu başlatır
  const canUpd = () => !!(N && typeof N.updateCheck === 'function' && (() => { try { return JSON.parse(nat('caps') || '{}').update; } catch (e) { return false; } })());
  let upd = null, updT = 0, updAsk = false;
  const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  function updCheck(manual) {
    if (!canUpd() || (!manual && Date.now() - updT < 30 * 60000)) return;
    updT = Date.now(); updAsk = !!manual; nat('updateCheck');
  }
  window.__onUpdate = async (r) => {
    const o = typeof r === 'string' ? JSON.parse(r) : r, manual = updAsk; updAsk = false;
    const cur = nat('version') || '0';
    if (!o || !o.ok) { if (manual) snack('Güncelleme denetlenemedi. İnternet bağlantını kontrol et.', null, null, 'info'); return; }
    upd = verCmp(o.v, cur) > 0 ? { v: o.v, not: String(o.not || '') } : null;
    if (ui.tab === 'set' && !document.querySelector('.sheet')) rerenderKeep();
    if (!upd) { if (manual) snack(`En güncel sürümü kullanıyorsun (${cur})`, null, null, 'check'); return; }
    const today = new Date().toDateString();
    if (!manual && (st.updLater === `${upd.v} ${today}` || document.querySelector('.sheet,.v-busy') || onb)) return; // aynı sürüm günde bir kez sorulur, açık pencerenin üstüne çıkılmaz
    const s = await sheet({ icon: 'reset', color: 'blue', title: `Yeni sürüm hazır: ${upd.v}`, text: `Şu an ${cur} sürümünü kullanıyorsun. Güncelleyince kayıtların ve ayarların olduğu gibi kalır.`,
      content: upd.not ? `<div class="v-qlist"><div><b>Yenilikler</b><span>${esc(upd.not).replace(/\n/g, '<br>')}</span></div></div>` : '', actions: [{ t: 'Sonra', v: 0 }, { t: 'Güncelle', v: 1, primary: true }] });
    if (s.v === 1) A.updGo(); else { st.updLater = `${upd.v} ${today}`; saveSettings(); }
  };
  const updRow = () => (canUpd() ? row({ icon: 'reset', color: upd ? 'blue' : 'gray', title: upd ? `Yeni sürüm hazır: ${upd.v}` : 'Güncellemeleri denetle', sub: upd ? 'Dokun, uygulama içinden güncelle' : `Kullandığın sürüm ${nat('version') || ''}`, act: upd ? 'A.updGo()' : 'A.updCheck()' }) : '');

  // ================= HAKKINDA =================
  function aboutView() {
    const ver = nat('version') || window.__APP_VERSION || '';
    const y = Math.max(2026, new Date().getFullYear());
    return topBar('Hakkında', { back: 1, over: 'Ayarlar' })
      + `<div class="about"><img class="about-logo" src="logo.png" alt="MG Security PRO logosu"><h2>MG Security PRO</h2><span>Güvenlik Personeli Maaş ve Vardiya Yönetimi</span><span>by MGLabs · Sürüm ${esc(ver || '1.0')}</span></div>`
      + card(row({ icon: 'code', color: 'blue', title: 'Geliştirici', sub: 'Mahsun GÜNEŞ · MGLabs' }),
        row({ icon: 'info', color: 'gray', title: 'Sürüm', sub: ver || '1.0' }),
        CAPS.bitis ? row({ icon: 'schedule', color: 'gray', title: 'Kurulum izni', sub: `${dateTR(new Date(CAPS.bitis).toISOString())} tarihine kadar; bitmeden önce hatırlatılır` }) : '',
        row({ icon: 'shield', color: 'green', title: 'Gizlilik', sub: canUpd() ? 'Verilerin yalnızca bu telefonda saklanır, hiçbir bilgi dışarı gönderilmez. İnternet yalnızca yeni sürüm var mı diye bakmak için kullanılır.' : 'Verilerin yalnızca bu telefonda saklanır. Uygulama internete bağlanmaz, hiçbir bilgi dışarı gönderilmez.' }),
        row({ icon: 'book', color: 'gold', title: 'Nasıl kullanılır?', sub: 'Adım adım kullanım rehberi', act: "A.push('guide')" }),
        row({ icon: 'reset', color: 'purple', title: 'Tanıtımı yeniden göster', sub: 'İlk açılıştaki tanıtım ekranları', act: 'A.showOnb()' }))
      + secH('Uygulama hakkında')
      + card(`<div class="txt"><span>MG Security PRO; vardiyalı çalışan özel güvenlik personeli ve vardiya amirleri için hazırlanmış bir maaş ve vardiya yönetimi uygulamasıdır.</span></div>`,
        `<div class="txt"><span>Çalıştığın vardiya sayısını, izinlerini, bayram ve ek mesailerini girdiğinde; ayın gün sayısına göre fazla mesaini ve tahmini net maaşını hesaplar. Yıllık özet çıkarabilir, bordronla karşılaştırabilir ve PDF rapor olarak paylaşabilirsin.</span></div>`,
        `<div class="txt"><span>Vardiya bölümünde nöbet çizelgenin fotoğrafını eklersin; vardiyaların ve ekibin okunur, takvimde gösterilir, bildirim ve alarm kurulur, maaşın hesaplanır.</span></div>`)
      + secH('Önemli not')
      + notesCard(['Bu uygulamanın sonuçları tahminidir. Kesin tutar her zaman bordronda yazar.', 'Hesap kuralları (fazla mesai sınırı, şirket eki, kesinti) Ayarlar bölümünden işyerine göre değiştirilebilir.'])
      + `<p class="foot center">© ${y} MGLabs · Tüm hakları saklıdır.<br>Geliştirici: Mahsun GÜNEŞ</p>`;
  }

  // ================= NASIL KULLANILIR? =================
  const GUIDE = [
    { icon: 'settings', c: 'blue', t: 'İlk kurulum', s: 'Profil, maaş ve saat ücretleri', steps: [
      'Alttaki menüden <b>Ayarlar</b>’a gir.',
      'En üstteki profil kartına dokunup adını yaz, ardından <b>Görev</b> satırından görevini seç. Bu bilgiler PDF raporlarının başlığında görünür.',
      'Profil kartının altındaki kutulardan net maaşını, fazla mesai saat ücretini ve bayram mesaisi saat ücretini bordrona bakarak gir. Kutuya dokununca alttan açılan pencereye yeni rakamı yazıp “Kaydet”e bas.'],
      tip: 'Zam aldığında “Zam uygula”ya yüzdeyi (örn. %27) ya da yeni net maaşını (örn. 47.410) yaz; saat ücretleri de aynı oranda artar. Denemek için girdiysen hemen çıkan “Geri al”a dokun ya da Ayarlar → “Ücret geçmişi”nden istediğin değişiklikten önceki hale dön.' },
    { icon: 'calc', c: 'purple', t: 'Bir ayı hesaplama', s: 'Hesapla ekranı', steps: [
      '<b>Önce ayı seç:</b> Hesapla ekranının en üstündeki <b>Hesaplanan ay</b> kartında hesaplayacağın aya dokun. Oklarla bir önceki ya da sonraki aya geçebilir, ay adına dokunarak başka bir yılı seçebilirsin. İçinde bulunduğun ay altın sarısı noktayla işaretlidir.',
      'Ayın gün sayısı (28–31) seçtiğin aya göre kendiliğinden ayarlanır.',
      '<b>Çalıştığın gün</b>’e o ay kaç gün (vardiya) çalıştığını gir. 24 saat çalıştığın günler 2 gün sayılır; bu yüzden toplam, ayın gün sayısını geçebilir. − ve + düğmelerini kullanabilir ya da sayıya dokunup klavyeyle yazabilirsin.',
      'Ücretsiz izin ya da rapor gibi çalışmadığın günleri hiçbir yere yazmana gerek yok; bu günleri çalıştığın gün sayısına katmaman yeterli.',
      'İzin kullandıysan <b>İzin günü</b>ne dokun, türünü seçip gün sayısını gir (yıllık izin, bayram tatili, ölüm, doğum…). Her izin günü, ayarlardaki saat kadar (varsayılan 7,5 saat) çalışılmış sayılır; yıllık izin dışındakiler yıllık izin hakkından düşmez.',
      'Bayramda çalıştıysan <b>Bayram mesaisi</b>’ne saatini yaz. Tam vardiya 11, arife 5,5 saattir; + düğmesi 5,5’er saat artırır.'],
      tip: 'Çizelge eklediysen vardiya, izin ve bayram sayıları kendiliğinden dolar. Bir sayıyı elle değiştirirsen senin yazdığın kalır; “Çizelgeye dön” ile geri alabilirsin.' },
    { icon: 'bolt', c: 'gold', t: 'Ek mesai ekleme', s: 'Ne mesaisi olduğunu yazarak', steps: [
      'Çizelge dışında ek bir mesai yaptıysan <b>Ek mesailer</b> bölümünde “Ek mesai ekle”ye dokun.',
      '“Ne mesaisi?” alanına mesainin ne için yapıldığını yaz (örn. Etkinlik nöbeti, Maç görevi). Hazır seçeneklerden birine dokunarak da doldurabilirsin.',
      '“Süre” alanına kaç saat sürdüğünü yaz ve “Ekle”ye bas. Aynı ay içinde istediğin kadar ek mesai ekleyebilirsin.',
      'Bir ek mesaiyi değiştirmek ya da silmek için üzerine dokun.'],
      tip: 'Ek mesailer fazla mesai saat ücretiyle ödenir ve ayrıntılı dökümde ve PDF’te açıklamalarıyla ayrı ayrı yazar.' },
    { icon: 'wallet', c: 'green', t: 'Sonucu anlama', s: 'Özet kart ve ayrıntılı döküm', steps: [
      'Mavi kart o ayın <b>tahmini net maaşını</b> gösterir. Altında fazla mesai, bayram ve ek mesai saatleri yazar.',
      '<b>Ayrıntılı döküm</b>’e dokununca hesabın adım adım nasıl yapıldığını görürsün: sayılan saat, fazla mesai sınırı, şirket eki ve her ödeme kalemi.',
      'Fazla mesai şöyle bulunur: (çalışılan gün × vardiya saati + izin saati − saat kesintileri) − ayın fazla mesai sınırı + şirket eki.',
      'Varsayılan kurallar: 28 çeken ay 180 sa sınır / +2 sa ek, 29 çeken ay 187,5 / +2, 30 çeken ay 195 / +5,5, 31 çeken ay 202,5 / +2. İzin günü olan ayda şirket eki verilmez. Kuralları Ayarlar → Ay kuralları’ndan değiştirebilirsin.'],
      tip: 'Formüllerin tamamı ve örnek hesaplar Ayarlar → “Nasıl hesaplanır?” bölümünde.' },
    { icon: 'bank', c: 'teal', t: 'Bordroyla karşılaştırma', s: 'Hesabına yatan tutar', steps: [
      'Maaşın yattığında tutarı <b>Hesabına yatan tutar</b> alanına yaz.',
      'Mavi kartta yatan tutarla hesap arasındaki fark görünür. Ayrıntılı dökümde farkın kaç saat fazla mesaiye denk geldiği de yazar.',
      'Fark fazlaysa yeşil, eksikse kırmızı gösterilir.'],
      tip: 'Fark çıkarsa önce bordrodaki fazla mesai saatini ve izin gün sayısını kontrol et.' },
    { icon: 'gavel', c: 'red', t: 'Kesintiler', s: 'Saat kesintisi ve icra', steps: [
      '<b>Saat kesintisi:</b> Geç kaldığın ya da erken çıktığın için saat kesildiyse Hesapla ekranındaki <b>Kesintiler</b> bölümünde “Saat kesintisi ekle”ye dokun. Sebebini (örn. Geç kalma) ve kaç saat kesildiğini yaz.',
      'Saat kesintisi sayılan çalışma saatinden düşülür, bu yüzden fazla mesain azalır. Dökümde ve PDF’te sebebiyle ayrı satırda görünür. Değiştirmek ya da silmek için üzerine dokun.',
      '<b>İcra kesintisi:</b> Maaşına haciz uygulanıyorsa Kesintiler bölümündeki “İcra kesintisi yok” satırına ya da Ayarlar → <b>İcra kesintisi</b>’ne dokun.',
      'Maaşından ne kadarının kesildiğini seç: en yaygını <b>dörtte bir (1/4)</b>’dir. 1/3, 1/2, 1/5, 1/10 ya da kendi yüzdeni de seçebilirsin.',
      'Kesinti, mesailer dahil tahmini net ödemeden düşülür. Mavi kartta artık <b>eline geçecek</b> tutar yazar; kesilen tutar kartın altında ve ayrıntılı dökümde görünür.',
      'İcra bittiğinde aynı yerden “Kesinti yok”u seç. Biten aylar o günkü kesintiyle kalır.'],
      tip: 'Hesabına yatan tutarı girersen karşılaştırma icra sonrası tutarla yapılır.' },
    { icon: 'history', c: 'purple', t: 'Geçmiş ve yıllık rapor', s: 'Ayları görme, düzenleme, silme', steps: [
      'Hesapladığın her ay <b>Geçmiş</b> sekmesine kendiliğinden girer. Bir aya dokununca dökümü açılır.',
      'Biten ay, o günkü maaş ve saat ücretlerinle durur. Zam girerken hangi aydan geçerli olduğu sorulur; önceki aylar değişmez.',
      'Bir kaydı düzeltmek için dökümde sağ üstteki <b>⋮</b> düğmesinden “Hesapla ekranında düzenle”yi seç; değişiklik Geçmiş’e hemen yansır.',
      'Silmek için kaydı <b>sağa ya da sola kaydır</b>. Yanlışlıkla sildiysen alttaki “Geri al”a dokun.',
      '<b>Yıllık rapor</b> sekmesinde yılın toplamını, aylık ortalamayı, aylık grafiği ve yatan maaşlarla toplam farkı görürsün. Birden çok yıl varsa üstteki yıl düğmelerinden seç.'] },
    { icon: 'pdf', c: 'red', t: 'PDF ve paylaşma', s: 'Rapor oluşturma ve gönderme', steps: [
      'Hesapla ekranında <b>PDF oluştur</b>’a ya da dökümdeki PDF düğmesine dokun. Rapor telefonunun PDF görüntüleyicisinde açılır; oradan kaydedebilir, yazdırabilir ya da paylaşabilirsin.',
      'Aylık PDF’te logo, adın ve görevin, özet kutuları (net ödeme, fazla mesai, çalışılan gün, bayram), ödeme dağılımı grafiği, saatlerin ve ödemelerin tek tek dökümü, kesintiler ve bordro karşılaştırması bulunur.',
      'Yıllık raporda <b>Yıllık PDF oluştur</b> ile bütün yılın özetini alırsın: aylık grafik, ay ay tablo ve yıllık toplamlar.',
      '<b>Paylaş</b>, hesabı WhatsApp ya da e-posta gibi uygulamalara düz metin olarak gönderir.'],
      tip: 'PDF’in başlığında adının ve görevinin görünmesi için Ayarlar’daki profil kartını doldur.' },
    { icon: 'tune', c: 'gray', t: 'Kuralları ayarlama', s: 'Vardiya saati ve ay kuralları', steps: [
      'Ayarlar → <b>Hesap kuralları</b>’nda bir vardiyanın ve bir izin gününün kaç saat sayıldığını değiştirebilirsin.',
      '<b>Ay kuralları</b>’nda 28, 29, 30 ve 31 çeken aylar için fazla mesai sınırını ve şirket ekini ayrı ayrı ayarlarsın.',
      'Kuralları değiştirmek biten aylarını değiştirmez.'],
      tip: 'Yanlış bir şey değiştirdiysen “Varsayılanlara dön” ücretleri ve kuralları ilk haline getirir; kayıtların silinmez.' },
    ...((() => { try { return JSON.parse(nat('caps') || '{}').siri; } catch (e) { return false; } })() ? [{ icon: 'help', c: 'purple', t: 'Siri’ye sorma', s: 'Vardiya, izin, ekip ve maaş', steps: [
      'Uygulamayı güncelledikten sonra bir kez aç; Siri bilgileri buradan alır.',
      '“Hey Siri, yarın vardiyam var mı”, “cuma izinli miyim”, “vardiyam ne zaman” ya da “bu ay maaşım ne kadar” diye sor.',
      'Başka her şey için “Hey Siri, vardiyam soru sor” de ve sorunu söyle: “Bu ay kaç gece var”, “Yarın kimlerle çalışıyorum”, “Bayramda çalışıyor muyum”.',
      'Siri anlamazsa Ayarlar → <b>Siri</b> sayfasındaki dört adımı bir kez yap.',
    ] }] : []),
    { icon: 'work', c: 'gold', t: 'Personel işlemleri', s: 'Vardiya amirleri için', steps: [
      'Ayarlar’da adının altındaki görevi <b>Vardiya Amiri</b> seçince Vardiya sayfasının altında <b>Personel işlemleri</b> görünür.',
      '<b>Nöbet değişimi:</b> Personeli ve günü seç; o gün nöbeti alabilecek kişiler dinlenme süreleriyle listelenir. Vardiya amirinin nöbeti yalnız vardiya amirleriyle, diğer personelin nöbeti sabitler ve amirlerle de değişebilir.',
      '<b>Talepler:</b> Personeli ve talebini seç, tarihini ve alarm zamanını gir. O an gelince kimin ne istediğini yazan bir alarm çalar. Cevabı verince talebe dokunup Onaylandı ya da Onaylanmadı olarak işaretle.'] },
    { icon: 'upload', c: 'teal', t: 'Yedekleme ve yeni telefon', s: cloudOn() ? 'iCloud ve yedek dosyası' : 'Yedek dosyası ve geri yükleme', steps: [
      ...(cloudOn() ? ['Kayıtların iCloud’a kendiliğinden yedeklenir. Yeni telefonda aynı Apple hesabıyla uygulamayı açınca geri yüklemek isteyip istemediğin sorulur.', 'İstersen ayrıca dosyaya da yedek alabilirsin.'] : ['Kayıtların yalnızca bu telefonda durur. Uygulamayı kaldırırsan ya da telefonu sıfırlarsan silinir.']),
      'Ayarlar → <b>Dosyaya yedekle</b>’ye dokun. <b>Dosya olarak kaydet</b>’i seçersen yedek dosyasını (örn. Maas_Hesaplama_Yedek_2026-12-06.json) telefonunda istediğin klasöre ya da Google Drive’a kaydedersin. <b>Paylaş</b> ile dosyayı WhatsApp ya da e-postayla kendine de gönderebilirsin.',
      'Yeni telefonda uygulamayı kurduktan sonra Ayarlar → <b>Dosyadan geri yükle</b> → “Yedek dosyasını seç” ile bu dosyayı aç. Kayıtların, ayarların ve ücret geçmişin geri gelir.',
      'Eski sürümde metin olarak aldığın yedekleri “Yedek metnini yapıştır” ile yükleyebilirsin.'],
      tip: 'Ayda bir yedek almayı alışkanlık edin. Telefonun geri tuşu önce açık pencereyi, sonra alt sayfayı kapatır; Hesapla ekranındayken uygulamadan çıkar.' },
  ];
  // Siri: kendiliğinden gelen cümleler ve kesin çalışan yol (kişinin kendi adını verdiği kestirme)
  const siriView = () => {
    const step = (n, t) => `<div class="row"><span class="num purple">${n}</span><div class="row-t"><span class="s-st">${t}</span></div></div>`;
    return topBar('Siri', { back: 1 })
      + secH('Doğrudan sor') + card(...['Ayın 25’inde çalışıyor muyum', 'Yarın vardiyam var mı', 'Ne zaman izinliyim', 'Cuma kimlerle çalışıyorum', 'Bu ay maaşım ne kadar'].map((t) => `<div class="row"><div class="row-t"><b>“${t}”</b></div></div>`))
      + '<p class="foot">Siri takvimine bakarsa ya da başka bir şey anlatırsa aşağıdaki kestirmeyi kur.</p>'
      + secH('Olmazsa: bir kez kur') + card(
        step(1, 'Aşağıdaki düğmeyle <b>Kestirmeler</b>’i aç, sağ üstte <b>+</b>’ya bas.'),
        step(2, 'Aramaya <b>MG Security</b> yaz, <b>Soru sor</b>’u seç.'),
        step(3, 'Üstteki ada dokun, <b>Yeniden Adlandır</b> de ve <b>Nöbetim</b> yaz. Bitti’ye bas.'),
        step(4, '“Hey Siri, <b>Nöbetim</b>” de. Siri “Ne öğrenmek istiyorsun?” deyince sorunu söyle.'))
      + `<div class="btn-row">${btn('Kestirmeler’i aç', "A.openSc()", 'primary', 'bolt')}</div>`
      + `<p class="foot">Siri’nin dili Türkçe olmalı: iPhone Ayarlar › Siri › Dil.</p>`;
  };
  function guideView() {
    return topBar('Nasıl kullanılır?', { back: 1, over: 'Rehber' })
      + `<section class="hero gold"><div class="hero-top"><span class="pill static">${ic('book')}<span>Kullanım rehberi</span></span></div><div class="guide-h">Uygulamayı ${GUIDE.length} adımda öğren</div><div class="guide-s">Bir başlığa dokunarak açabilirsin. İlk kez kullanıyorsan 1. başlıktan başla.</div></section>`
      + secH('Başlıklar')
      + card(...GUIDE.map((g, i) => `<div class="acc${i === 0 ? ' open' : ''}" id="acc_${i}"><div class="row tap" onclick="A.acc(${i})"><span class="num ${g.c}">${i + 1}</span><div class="row-t"><b>${esc(g.t)}</b><span>${esc(g.s)}</span></div><span class="chev acc-ch">${ic('expand')}</span></div><div class="acc-b"><ol class="steps">${g.steps.map((x) => `<li>${x}</li>`).join('')}</ol>${g.tip ? `<div class="tip">${ic('bulb')}<span>${esc(g.tip)}</span></div>` : ''}</div></div>`))
      + `<div class="btn-row">${btn('Tanıtımı izle', 'A.showOnb()', 'soft', 'reset')}${btn('Hesaplamaya başla', "A.tab('calc')", 'primary', 'calc')}</div>`;
  }

  // ================= TANITIM (ilk açılış) =================
  const ONB = [
    { img: true, t: 'MG Security PRO’ya hoş geldin!', d: 'Özel güvenlik personeli için maaş ve vardiya yönetimi: vardiya, izin, bayram ve ek mesailerini hesaba katarak tahmini net maaşını hesaplar, nöbet çizelgeni takip eder.' },
    { icon: 'calc', t: 'Ayını gir, maaşını gör', d: 'Çalıştığın gün, izin ve bayram mesaisini gir. Tahmini net maaşın sen yazarken anında hesaplanır.' },
    { icon: 'bolt', t: 'Ek mesailerini ekle', d: 'Etkinlik, maç ya da eğitim gibi ek mesailerini açıklamasıyla birlikte ekle; raporda ayrı ayrı görünsün.' },
    { icon: 'event', t: 'Vardiyaların cebinde', d: 'Nöbet çizelgenin fotoğrafını Vardiya sekmesine ekle: vardiyaların ve ekibin okunur, takvimde görünür, bildirim ve uyanma alarmı kurulur, maaşın kendiliğinden hesaplanır.' },
    { icon: 'chart', t: 'Raporla ve paylaş', d: 'Aylar Geçmiş’e kendiliğinden girer; yıllık özetini gör, bordronla karşılaştır ve tek dokunuşla PDF rapor oluştur.' },
    { icon: 'settings', t: 'Önce ayarlarını yap', d: 'Net maaşını ve saat ücretlerini gir. Takılırsan Ayarlar → “Nasıl kullanılır?” bölümünde adım adım anlatım var.' },
  ];
  // ================= GÖRÜNÜM SEÇİCİ (ilk açılış) =================
  let lpick = null, tryL = null;
  function showLookPicker(startAt) {
    if (lpick) return;
    const el = document.createElement('div');
    el.className = 'lpick';
    const cur = document.documentElement.dataset.layout || 'kartlar';
    let idx = Math.max(0, LAYOUTS.findIndex((x) => x.v === (startAt || cur)));
    const slides = () => LAYOUTS.map((x) => `<section class="lp-s">${previewHtml(x.v, 0.62)}<b>${esc(x.t)}</b><span>${esc(x.d)}</span></section>`).join('');
    const pals = () => PALETTES.map((x) => `<button class="tap${x.v === (st.palette || 'okyanus') ? ' on' : ''}" data-p="${x.v}" aria-label="${esc(x.t)}" style="background:linear-gradient(150deg,${x.c[0]},${x.c[1]})"></button>`).join('')
      + `<button class="tap own${st.palette === 'ozel' ? ' on' : ''}" data-own="1" aria-label="Kendi rengin" style="${validHex(st.customColor) ? `background:${st.customColor}` : ''}">${ic('add')}</button>`;
    el.innerHTML = `<div class="lp-top"><b>Görünümünü seç</b><span>Kaydırarak ${LAYOUTS.length} görünümün hepsine bak. İstersen birini uygulamada canlı dene. Sonra Ayarlar’dan her zaman değiştirebilirsin.</span></div>`
      + `<div class="lp-track">${slides()}</div><div class="dots lp-dots">${LAYOUTS.map(() => '<i></i>').join('')}</div>`
      + `<div class="lp-pal"><span>Renk</span><div>${pals()}</div></div>`
      + `<div class="lp-bar"><button class="btn ghost tap" data-k="try">Canlı dene</button><button class="btn primary tap" data-k="use">Bunu kullan</button></div>`;
    document.body.appendChild(el);
    document.body.classList.add('picking');
    requestAnimationFrame(() => el.classList.add('show'));
    const track = el.querySelector('.lp-track');
    const sync = () => {
      el.querySelectorAll('.lp-dots i').forEach((d, k) => d.classList.toggle('on', k === idx));
      el.querySelector('[data-k=use]').textContent = `${LAYOUTS[idx].t} görünümünü kullan`;
    };
    const go = (i, smooth) => { idx = Math.max(0, Math.min(LAYOUTS.length - 1, i)); track.scrollTo({ left: idx * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' }); sync(); };
    let t0;
    track.addEventListener('scroll', () => { clearTimeout(t0); t0 = setTimeout(() => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (i !== idx) { idx = i; haptic(); sync(); } }, 60); }, { passive: true });
    el.querySelector('.lp-dots').addEventListener('click', (e) => { const i = [...e.currentTarget.children].indexOf(e.target); if (i >= 0) go(i, true); });
    el.querySelector('.lp-pal').addEventListener('click', (e) => {
      if (e.target.closest('[data-own]')) { A.pickCustom().then(() => el.querySelectorAll('.lp-pal button').forEach((x) => x.classList.toggle('on', x.dataset.own ? st.palette === 'ozel' : x.dataset.p === st.palette))).then(() => { const o = el.querySelector('[data-own]'); if (o && validHex(st.customColor)) o.style.background = st.customColor; }); return; }
      const b = e.target.closest('[data-p]'); if (!b) return;
      st.palette = b.dataset.p; saveSettings(); applyTheme(); haptic();
      el.querySelectorAll('.lp-pal button').forEach((x) => x.classList.toggle('on', x === b));
    });
    const close = () => { el.classList.remove('show'); document.body.classList.remove('picking'); setTimeout(() => el.remove(), 260); lpick = null; };
    el.querySelector('[data-k=use]').addEventListener('click', () => {
      haptic(); st.layout = LAYOUTS[idx].v; st.lookPicked = true; saveSettings(); applyTheme(); close(); hideTry(); render('fade');
      snack(`Görünüm: ${LAYOUTS[idx].t} · Ayarlar’dan değiştirebilirsin`, null, null, 'check');
    });
    el.querySelector('[data-k=try]').addEventListener('click', () => {
      haptic(); st.layout = LAYOUTS[idx].v; saveSettings(); applyTheme(); close(); ui.tab = 'calc'; ui.stacks.calc = []; render('fade'); showTry();
    });
    lpick = { close };
    setTimeout(() => go(idx, false), 30);
  }
  // Canlı deneme çubuğu: uygulama tamamen kullanılabilir, istenince diğer görünümlere dönülür
  function showTry() {
    hideTry();
    const L = LAYOUTS.find((x) => x.v === document.documentElement.dataset.layout) || LAYOUTS[0];
    const el = document.createElement('div');
    el.id = 'trybar';
    el.innerHTML = `<span><b>${esc(L.t)}</b> görünümünü deniyorsun</span><button class="tap" data-k="other">Diğerleri</button><button class="tap on" data-k="ok">Bunu seç</button>`;
    document.body.appendChild(el);
    document.body.classList.add('trying');
    el.querySelector('[data-k=other]').addEventListener('click', () => { haptic(); hideTry(); showLookPicker(L.v); });
    el.querySelector('[data-k=ok]').addEventListener('click', () => { haptic(); st.lookPicked = true; saveSettings(); hideTry(); snack(`Görünüm: ${L.t}`, null, null, 'check'); });
    tryL = el;
  }
  function hideTry() { if (tryL) { tryL.remove(); tryL = null; } document.body.classList.remove('trying'); }

  let onb = null;
  function showOnboarding(fromUser) {
    const el = document.createElement('div');
    el.className = 'onb';
    el.innerHTML = `<div class="onb-glow"></div><div class="onb-track">${ONB.map((o, i) => `<section class="onb-s"><div class="onb-art${o.img ? ' img' : ''}">${o.img ? '<img src="logo.png" alt="">' : ic(o.icon)}</div><h2>${esc(o.t)}</h2><p>${esc(o.d)}</p>${i === ONB.length - 1 ? `<div class="onb-dev">${ic('code')}<div><span>Uygulama geliştiricisi</span><b>Mahsun GÜNEŞ</b></div></div>` : ''}</section>`).join('')}</div><div class="onb-bar"><button class="onb-skip tap" data-k="skip">Atla</button><div class="dots">${ONB.map(() => '<i></i>').join('')}</div><button class="onb-next tap" data-k="next">İleri</button></div>`;
    document.body.appendChild(el);
    const track = el.querySelector('.onb-track');
    const finish = () => {
      el.classList.add('out'); setTimeout(() => el.remove(), 300); onb = null; syncBars();
      if (!st.onboarded) { st.onboarded = true; saveSettings(); }
      if (!fromUser && !st.profile.set) { ui.tab = 'set'; ui.stacks.set = []; render('fade'); setTimeout(() => snack('Önce adını ve maaşını ayarla', null, null, 'info'), 350); }
      if (!st.lookPicked) setTimeout(() => showLookPicker(), 380);
    };
    onb = { i: 0, finish, go(i) {
      onb.i = Math.max(0, Math.min(ONB.length - 1, i));
      track.style.transform = `translateX(${-onb.i * 100}%)`;
      el.querySelectorAll('.dots i').forEach((d, k) => d.classList.toggle('on', k === onb.i));
      el.querySelector('[data-k=next]').textContent = onb.i === ONB.length - 1 ? 'Başla' : 'İleri';
      el.querySelector('[data-k=skip]').style.visibility = onb.i === ONB.length - 1 ? 'hidden' : 'visible';
    } };
    el.querySelector('[data-k=next]').addEventListener('click', () => { haptic(); if (onb.i === ONB.length - 1) finish(); else onb.go(onb.i + 1); });
    el.querySelector('[data-k=skip]').addEventListener('click', finish);
    let x0 = null, y0 = 0;
    track.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    track.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) onb.go(onb.i + (dx < 0 ? 1 : -1));
    });
    requestAnimationFrame(() => el.classList.add('show'));
    onb.go(0);
    syncBars();
  }

  // ================= GEZİNME =================
  const TABS = [['calc', 'Hesapla', 'calc'], ...(window.__VARDIYA ? [['shift', 'Vardiya', 'event']] : []), ['hist', 'Geçmiş', 'history'], ['set', 'Ayarlar', 'settings']];
  function render(anim) {
    const stack = ui.stacks[ui.tab];
    const top = stack[stack.length - 1];
    let html;
    if (!top) html = ui.tab === 'calc' ? calcView() : ui.tab === 'shift' && VD ? VD.view() : ui.tab === 'hist' ? histView() : settingsView();
    else if (VD && String(top.v).startsWith('v_')) html = VD.sub(top.v, top.arg) || '';
    else if (top.v === 'detail') html = detailView(top.arg);
    else if (top.v === 'rules') html = rulesView();
    else if (top.v === 'about') html = aboutView();
    else if (top.v === 'guide') html = guideView();
    else if (top.v === 'rates') html = ratesView();
    else if (top.v === 'look') html = lookView();
    else if (top.v === 'siri') html = siriView();
    else html = infoView();
    $('main').innerHTML = `<div class="page ${anim && anim !== 'keep' ? anim : ''}">${html}</div>`;
    if (anim !== 'keep') window.scrollTo(0, 0);
    const ms = $('mstrip'), on = ms && ms.querySelector('.on');
    if (on) ms.scrollLeft = Math.max(0, on.offsetLeft - (ms.clientWidth - on.offsetWidth) / 2);
    document.querySelectorAll('.nav-i').forEach((t) => t.classList.toggle('on', t.dataset.tab === ui.tab));
    bindSwipes();
    onScroll(true);
  }
  function rerenderKeep() { const y = window.scrollY; render('keep'); window.scrollTo(0, y); onScroll(true); }
  function onScroll(force) {
    const s = window.scrollY > 4;
    const bar = $('topbar');
    if (bar) bar.classList.toggle('scrolled', s);
    if (s !== scrolled || force === true) scrolled = s;
  }
  window.addEventListener('scroll', () => onScroll(), { passive: true });

  let swiped = false;
  function bindSwipes() {
    document.querySelectorAll('.swipe').forEach((sw) => {
      const rw = sw.querySelector('.sw-row');
      let x0 = 0, y0 = 0, dx = 0, horiz = null;
      const end = () => {
        rw.style.transition = '';
        if (!horiz) return;
        swiped = true; setTimeout(() => { swiped = false; }, 400);
        if (Math.abs(dx) > sw.offsetWidth * 0.38) {
          rw.style.transform = `translateX(${dx > 0 ? 110 : -110}%)`;
          haptic();
          setTimeout(() => A.del(+sw.dataset.id), 180);
        } else rw.style.transform = '';
        horiz = null;
      };
      sw.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; horiz = null; rw.style.transition = 'none'; }, { passive: true });
      sw.addEventListener('touchmove', (e) => {
        const t = e.touches[0]; const mx = t.clientX - x0, my = t.clientY - y0;
        if (horiz === null && (Math.abs(mx) > 10 || Math.abs(my) > 10)) horiz = Math.abs(mx) > Math.abs(my) * 1.3;
        if (!horiz) return;
        if (e.cancelable) e.preventDefault();
        dx = mx; rw.style.transform = `translateX(${dx}px)`;
      }, { passive: false });
      sw.addEventListener('touchend', end);
      sw.addEventListener('touchcancel', end);
    });
  }

  // Klavye açıkken alt menüyü ve düğmeyi gizle
  let kbdTimer;
  document.addEventListener('focusin', (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { clearTimeout(kbdTimer); document.body.classList.add('kbd'); } });
  document.addEventListener('focusout', () => { kbdTimer = setTimeout(() => document.body.classList.remove('kbd'), 120); });
  let fullH = window.innerHeight;
  window.addEventListener('resize', () => {
    const ae = document.activeElement;
    const typing = ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName);
    if (!typing) { fullH = window.innerHeight; return; }
    if (window.innerHeight > fullH) fullH = window.innerHeight;
    if (window.innerHeight >= fullH * 0.85 && !ae.closest('.sheet')) ae.blur();
  });

  // Android geri tuşu
  window.__back = () => {
    if (lpick) { lpick.close(); return true; }
    if (onb) { if (onb.i > 0) { onb.go(onb.i - 1); return true; } return false; }
    if (layers.length) { layers[layers.length - 1].close(); return true; }
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) { ae.blur(); return true; }
    if (ui.stacks[ui.tab].length) { A.pop(); return true; }
    if (ui.tab !== 'calc') { A.tab('calc'); return true; }
    return false;
  };

  // Kaydırarak geri dönme: alt sayfalarda sağa kaydırınca bir önceki sayfaya dön
  (() => {
    let sx = null, sy = 0, dx = 0, pg = null, on = false, edge = false;
    const scroller = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { if (n.matches && n.matches('input,textarea,select,.sw,.mstrip,.ychips,.v-week')) return true; if (n.scrollWidth > n.clientWidth + 4 && getComputedStyle(n).overflowX !== 'visible') return true; } return false; };
    document.addEventListener('touchstart', (e) => {
      if (sx != null && on) cancel();
      sx = null;
      if (e.touches.length !== 1 || layers.length || lpick || onb || !ui.stacks[ui.tab].length) return;
      const t = e.touches[0];
      // büyütülmüş çizelge fotoğrafında parmak fotoğrafı kaydırır; sayfa geri gitmez (kenardan da)
      if (e.target && e.target.closest && e.target.closest('.v-ph.zoomed')) return;
      edge = t.clientX <= 36;
      if (!edge && scroller(e.target)) return;
      sx = t.clientX; sy = t.clientY; dx = 0; on = false; pg = document.querySelector('#main .page');
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (sx == null || !pg) return;
      // ikinci parmak değdi (iki parmakla büyütme) ya da fotoğraf bu arada büyütüldü: geri kaydırma iptal
      if (e.touches.length > 1 || (e.target && e.target.closest && e.target.closest('.v-ph.zoomed'))) { cancel(); return; }
      const t = e.touches[0]; dx = t.clientX - sx; const dy = t.clientY - sy;
      if (!on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 0.8) { sx = null; return; }
        if (dx > 14) on = true; else return;
      }
      pg.classList.add('swiping'); pg.style.transform = `translateX(${Math.max(0, dx)}px)`; pg.style.opacity = String(1 - Math.min(0.3, dx / 1000));
    }, { passive: true });
    const cancel = () => {
      const p = pg, was = on; sx = null; on = false;
      if (!p || !was) return;
      p.classList.remove('swiping'); p.style.transition = 'transform .2s ease, opacity .2s ease'; p.style.transform = ''; p.style.opacity = '';
    };
    const end = () => {
      if (sx == null || !pg) return;
      const p = pg; sx = null;
      if (on && dx > (edge ? 70 : 110)) { haptic(); A.pop(); return; }
      if (!on) return;
      p.classList.remove('swiping'); p.style.transition = 'transform .2s ease, opacity .2s ease'; p.style.transform = ''; p.style.opacity = '';
    };
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });
  })();

  // ================= İŞLEMLER =================
  const clamp = (k, v) => Math.min(FIELDS[k].max(), Math.max(0, v));
  const X0 = (k) => (mKey(calc.year, calc.month) === k ? calc : db.drafts[k]); // o ayın hesabı
  const ymT = (k) => { const [y, m] = k.split('-').map(Number); return `${AYLAR[m - 1]} ${y}`; };
  const A = window.A = {
    tab(t) {
      if (ui.tab === t) { if (!ui.stacks[t].length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } ui.stacks[t] = []; }
      ui.tab = t; haptic(); render('fade');
    },
    push(v, arg) { ui.stacks[ui.tab].push({ v, arg }); render('fwd'); },
    pop() { ui.stacks[ui.tab].pop(); render('back'); },
    focusIn(el) {
      setTimeout(() => { try { el.setSelectionRange(0, el.value.length); } catch (e) {} }, 30);
      setTimeout(() => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }, 350);
    },
    async pickMonth() {
      const s = await monthS(calc.year, calc.month);
      if (s) A.setMonth(s.y, s.m);
    },
    setMonth(y, m) {
      openMonth(y, m);
      haptic(); saveDraft(); rerenderKeep();
    },
    shiftMonth(d) {
      let y = calc.year, m = calc.month + d;
      if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
      A.setMonth(y, m);
    },
    setF(k, raw) {
      const f = FIELDS[k];
      let v = String(raw).trim() === '' ? 0 : parseNum(raw);
      if (Number.isNaN(v) || v < 0) { snack('Geçersiz sayı', null, null, 'info'); v = calc[k] || 0; }
      if (f.int) v = Math.round(v);
      if (v > f.max()) snack(`En fazla ${num(f.max())} olabilir`, null, null, 'info');
      calc[k] = r2(clamp(k, v));
      const el = $('f_' + k); if (el) el.value = num(calc[k]);
      saveDraft(); refreshHero();
    },
    step(k, dir) {
      if (k === 'izin') { A.izinS(); return; }
      const f = FIELDS[k];
      const cur = calc[k] || 0;
      let v = r2(cur + dir * f.step);
      if (k === 'bayram' && cur % 5.5) v = dir > 0 ? Math.ceil(cur / 5.5) * 5.5 : Math.floor(cur / 5.5) * 5.5;
      v = r2(clamp(k, v));
      if (v === cur) return;
      calc[k] = v;
      const el = $('f_' + k); if (el) el.value = num(v);
      haptic(); saveDraft(); refreshHero();
    },
    async addKes() {
      const it = await ekS(null, 'kes');
      if (!it || it.del) return;
      calc.kesList.push(it); calc.kesSaat = sumEk(calc.kesList);
      saveDraft(); rerenderKeep(); snack(`${it.n}: −${num(it.h)} sa eklendi`, null, null, 'minus');
    },
    async editKes(i) {
      const cur = calc.kesList[i]; if (!cur) return;
      const it = await ekS(cur, 'kes');
      if (!it) return;
      if (it.del) {
        const c0 = calc, old = calc.kesList.splice(i, 1)[0]; calc.kesSaat = sumEk(calc.kesList); saveDraft(); rerenderKeep();
        snack(`${old.n || 'Kesinti'} silindi`, 'Geri al', () => { c0.kesList.splice(Math.min(i, c0.kesList.length), 0, old); c0.kesSaat = sumEk(c0.kesList); saveDraft(); rerenderKeep(); }, 'del');
        return;
      }
      calc.kesList[i] = it; calc.kesSaat = sumEk(calc.kesList); saveDraft(); rerenderKeep();
    },
    async addEk() {
      const it = await ekS(null);
      if (!it || it.del) return;
      calc.ekList.push(it); calc.ekfm = sumEk(calc.ekList);
      saveDraft(); rerenderKeep(); snack(`${it.n} eklendi`);
    },
    async editEk(i) {
      const cur = calc.ekList[i]; if (!cur) return;
      const it = await ekS(cur);
      if (!it) return;
      if (it.del) {
        const c0 = calc, old = calc.ekList.splice(i, 1)[0]; calc.ekfm = sumEk(calc.ekList); saveDraft(); rerenderKeep();
        snack(`${old.n || 'Ek mesai'} silindi`, 'Geri al', () => { c0.ekList.splice(Math.min(i, c0.ekList.length), 0, old); c0.ekfm = sumEk(c0.ekList); saveDraft(); rerenderKeep(); }, 'del');
        return;
      }
      calc.ekList[i] = it; calc.ekfm = sumEk(calc.ekList); saveDraft(); rerenderKeep();
    },
    setActual(raw) {
      const t = String(raw).trim();
      const v = t === '' ? 0 : parseNum(t);
      if (Number.isNaN(v) || v < 0 || v > 10000000) { snack('Geçersiz tutar', null, null, 'info'); $('f_act').value = calc.actual ? tl(calc.actual) : ''; return; }
      calc.actual = v > 0 ? r2(v) : null;
      $('f_act').value = calc.actual ? tl(calc.actual) : '';
      saveDraft(); refreshHero();
    },
    live(el) {
      const m = /^f_(shifts|izin|bayram)$/.exec(el.id);
      if (!m) return;
      const t = el.value.trim();
      const v = t === '' ? 0 : parseNum(t);
      if (Number.isNaN(v) || v < 0) return;
      if (v <= FIELDS[m[1]].max()) calc[m[1]] = r2(v);
      refreshHero();
    },
    // İzin türü ve gün sayısı
    async izinS() {
      const L = izTur(), v = {}, top = () => r2(Object.values(v).reduce((a, x) => a + x, 0));
      for (const [k] of L) v[k] = 0;
      if (calc.izinT) for (const k of Object.keys(calc.izinT)) v[k] = calc.izinT[k]; else if (calc.izin) v['Yİ'] = calc.izin; // türü yazılmamış eski girişler yıllık izindi
      const satir = (k) => `<div class="row"><div class="row-t"><b>${esc(izAd(k))}</b></div><div class="stepper"><button class="st-b tap" data-k="${esc(k)}" data-n="-1" aria-label="Azalt">${ic('remove')}</button><input class="iz-v" data-v="${esc(k)}" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="${esc(izAd(k))} gün sayısı" value="${num(v[k])}" onfocus="A.focusIn(this)" ${KEYS_DOWN}><button class="st-b tap" data-k="${esc(k)}" data-n="1" aria-label="Artır">${ic('add')}</button></div></div>`;
      const r = await sheet({ icon: 'beach', color: 'green', title: 'İzin günü', text: `Türünü seçip gün sayısını gir. Her gün ${num(cst().leaveHours)} saat sayılır.`,
        content: `<div class="iz-l">${Object.keys(v).map(satir).join('')}</div><div class="err"></div>`, actions: [{ t: 'Vazgeç', v: 0 }, { t: 'Kaydet', v: 1, primary: true }],
        init: (box) => {
          box.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => {
            box.querySelector('.err').classList.remove('on');
            const k = b.dataset.k, y = Math.max(0, r2((v[k] || 0) + +b.dataset.n));
            if (+b.dataset.n > 0 && top() + 1 > calc.days) return;
            v[k] = y || 0; haptic(); box.querySelector(`[data-v="${k}"]`).value = num(y);
          }));
          box.querySelectorAll('.iz-v').forEach((e) => {
            e.addEventListener('input', () => { box.querySelector('.err').classList.remove('on'); const y = e.value.trim() === '' ? 0 : parseNum(e.value); v[e.dataset.v] = Number.isNaN(y) || y < 0 ? NaN : r2(y); });
            e.addEventListener('blur', () => { if (!Number.isNaN(v[e.dataset.v])) e.value = num(v[e.dataset.v]); });
          });
        },
        validate: (box, x) => (x !== 1 ? null : Object.values(v).some((x) => Number.isNaN(x)) ? 'Gün sayısını rakamla yaz.' : top() > calc.days ? `Toplam izin ${calc.days} günü geçemez (şu an ${num(top())}).` : null) });
      if (r.v !== 1) return;
      const t = Object.fromEntries(Object.entries(v).filter((x) => x[1] > 0));
      calc.izin = top(); if (calc.izin) calc.izinT = t; else delete calc.izinT;
      saveDraft(); rerenderKeep();
    },
    async resetCalc() {
      const has = VD && VD.hasSheet(calc.year, calc.month);
      if (!(await confirmS(`${calc.label} hesabı sıfırlansın mı?`, `Ek mesai, kesinti ve yatan maaş dahil bu ayın girdileri ve Geçmiş’teki kaydı silinir.${has ? ' Vardiya sayıları çizelgeden yeniden dolar.' : ''}`, 'Sıfırla', true, 'reset'))) return;
      const y = calc.year, m = calc.month;
      db.history = db.history.filter((x) => x.title !== calc.label);
      calc = calcFor0(y, m); saveDraft(); if (VD) VD.autoSync(); render('fade');
    },
    openSc() { nat('openShortcuts'); },
    async calcMenu(el) {
      const i = await menu(el, [{ t: 'Görünüm ve tema', icon: 'palette' }, { t: 'Nasıl kullanılır?', icon: 'book' }, { t: `${AYLAR[calc.month - 1]} hesabını sıfırla`, icon: 'reset', danger: true }]);
      if (i === 0) A.push('look'); else if (i === 1) A.push('guide'); else if (i === 2) A.resetCalc();
    },
    async useNow() {
      if (!(await confirmS('Güncel ücretlerle hesaplansın mı?', `${calc.label} şu an kayıtlı ücretlerinle yeniden hesaplanır.`, 'Güncelle', false, 'history'))) return;
      putHist(calc, true); persist(); rerenderKeep();
    },
    pdfDraft() { const rep = report(calc, cst()); sharePdf(PDF.monthlyPdf(rep, meta()), `Maas_Raporu_${fileSafe(calc.label)}`); },
    shareDraft() { shareText(reportText(report(calc, cst()))); },
    _rec(id) { const rec = getRec(id); const x = rec && parseRow(rec); return x && { x, rec, rep: report(x.d, { ...st, ...(x.rates || {}) }) }; },
    pdfRec(id) { const o = A._rec(id); if (o) sharePdf(PDF.monthlyPdf(o.rep, meta()), `Maas_Raporu_${fileSafe(o.x.d.label)}`); },
    shareRec(id) { const o = A._rec(id); if (o) shareText(reportText(o.rep)); },
    editRec(id) {
      const o = A._rec(id); if (!o) return;
      db.drafts[mKey(calc.year, calc.month)] = calc;
      calc = normalize({ ...newCalc(), ...JSON.parse(JSON.stringify(o.x.d)) });
      saveDraft();
      ui.stacks.hist = []; ui.stacks.calc = []; ui.tab = 'calc'; render('fade');
    },
    async recMenu(el, id) {
      const i = await menu(el, [{ t: 'Hesapla ekranında düzenle', icon: 'edit' }, { t: 'PDF oluştur', icon: 'pdf' }, { t: 'Kaydı sil', icon: 'del', danger: true }]);
      if (i === 0) A.editRec(id);
      else if (i === 1) A.pdfRec(id);
      else if (i === 2) A.delRec(id);
    },
    async delRec(id) {
      const rec = getRec(id); if (!rec) return;
      if (!(await confirmS(`${rec.title} silinsin mi?`, 'Kayıt geçmişten ve yıllık rapordan kaldırılır.', 'Sil', true, 'del'))) return;
      ui.stacks[ui.tab] = []; render('back'); A.del(id);
    },
    del(id) {
      const rec = getRec(id);
      if (!rec) return;
      const sx = parseRow(rec), sk = db.histSkip || (db.histSkip = {}), key = sx && mKey(sx.d.year, sx.d.month);
      if (sx) sk[key] = sig(X0(key) || sx.d);
      db.history = db.history.filter((r) => r.id !== id); persist();
      rerenderKeep();
      snack(`${rec.title} silindi`, 'Geri al', () => { if (!getRec(rec.id)) db.history.push(rec); if (sx) delete sk[key]; persist(); rerenderKeep(); }, 'del');
    },
    openRec(id) { if (swiped) return; A.push('detail', { id }); },
    async histMenu(el) {
      const i = await menu(el, [{ t: 'Tüm geçmişi sil', icon: 'sweep', danger: true }]);
      if (i === 0) A.clearHist();
    },
    async clearHist() {
      if (!(await confirmS('Tüm geçmiş silinsin mi?', `${db.history.length} kayıt silinecek.`, 'Tümünü sil', true, 'sweep'))) return;
      const old = db.history, os = { ...(db.histSkip || {}) };
      db.histSkip = { ...os }; for (const r of old) { const x = parseRow(r); if (x) { const k = mKey(x.d.year, x.d.month); db.histSkip[k] = sig(X0(k) || x.d); } }
      db.history = []; persist(); render('fade');
      snack('Tüm geçmiş silindi', 'Geri al', () => { db.history = old; db.histSkip = os; persist(); render('fade'); }, 'del');
    },
    seg(k) { if (ui.seg === k) return; ui.seg = k; haptic(); render('fade'); },
    year(y) { ui.year = y; haptic(); rerenderKeep(); },
    pdfYear(year) { const y = buildYear(listHistory(), year); sharePdf(PDF.yearlyPdf(year, y.items, y.sums, meta()), `Yillik_Maas_Ozeti_${year}`); },
    acc(i) { const el = $('acc_' + i); if (el) { el.classList.toggle('open'); haptic(); } },
    lookPicker() { haptic(); showLookPicker(); },
    async pickCustom() {
      const PRESET = ['#1e4fa3', '#0f766e', '#15803d', '#65a30d', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea', '#4f46e5', '#0284c7', '#0891b2', '#78716c', '#334155', '#7c2d12', '#be185d'];
      const cur = validHex(st.customColor) ? st.customColor : '#1e4fa3';
      let chosen = cur;
      const r = await sheet({ icon: 'palette', title: 'Kendi rengini seç', text: 'Bir renge dokun ya da “Başka renk” ile istediğin rengi seç. Uygulamanın düğmeleri, özet kartı ve vurguları bu renkten oluşturulur.',
        content: `<div class="cgrid">${PRESET.map((c) => `<button class="tap${c === cur ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div><label class="cpick tap"><span class="sw" id="cp_sw" style="background:${cur}"></span><span><b>Başka renk</b><span>Renk seçiciyi aç</span></span><input type="color" id="cp_in" value="${cur}"></label>`,
        actions: [CANCEL, { t: 'Uygula', v: 1, primary: true }],
        init: (box) => {
          const mark = (c) => { chosen = c; box.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x.dataset.c === c)); const sw = box.querySelector('#cp_sw'); if (sw) sw.style.background = c; };
          box.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { haptic(); mark(b.dataset.c); }));
          const inp = box.querySelector('#cp_in'); if (inp) { inp.addEventListener('input', () => mark(inp.value)); inp.addEventListener('change', () => mark(inp.value)); }
        } });
      if (r.v !== 1 || !validHex(chosen)) return;
      st.customColor = chosen.toLowerCase(); st.palette = 'ozel'; saveSettings(); applyTheme(); haptic(); rerenderKeep();
    },
    setGlass(on) { st.glass = !!on; saveSettings(); applyTheme(); haptic(); },
    setLayout(v) { if (!LAYOUTS.some((x) => x.v === v)) return; st.layout = v; saveSettings(); applyTheme(); haptic(); rerenderKeep(); snack(`Görünüm: ${LAYOUTS.find((x) => x.v === v).t}`, null, null, 'check'); },
    setPalette(v) { if (!PALETTES.some((x) => x.v === v)) return; st.palette = v; saveSettings(); applyTheme(); haptic(); rerenderKeep(); },
    setMode(v) { if (!THEMES.some((x) => x.v === v)) return; st.theme = v; saveSettings(); applyTheme(); haptic(); rerenderKeep(); },
    fold(id) {
      const el = $('fd_' + id); if (!el) return;
      FOLD[id] = el.classList.toggle('open');
      try { localStorage.setItem('maasHesap.ui', JSON.stringify(FOLD)); } catch (e) {}
      haptic();
    },
    showOnb() { showOnboarding(true); },

    async editIcra() {
      const cur = icraOf(st);
      const opts = [
        { t: 'Kesinti yok', v: 'off' },
        { t: 'Dörtte bir (1/4) · en yaygın', v: '1/4' },
        { t: 'Üçte bir (1/3)', v: '1/3' },
        { t: 'Yarısı (1/2)', v: '1/2' },
        { t: 'Beşte bir (1/5)', v: '1/5' },
        { t: 'Onda bir (1/10)', v: '1/10' },
        { t: 'Başka bir oran (%)', v: 'pct' },
      ];
      const curV = !cur ? 'off' : (opts.find((o) => o.v === cur.label) ? cur.label : 'pct');
      const r = await sheet({ icon: 'gavel', color: 'red', title: 'İcra kesintisi',
        text: 'Maaşına icra (haciz) kesintisi uygulanıyorsa ne kadarının kesildiğini seç. Kesinti, mesailer dahil tahmini net ödemeden düşülür. Genellikle dörtte biri (1/4) kesilir.',
        content: `<div class="opts">${opts.map((x, i) => `<button class="opt tap${x.v === curV ? ' on' : ''}" data-o="${i}"><span>${esc(x.t)}${x.v === 'pct' && cur && curV === 'pct' ? ' · ' + esc(icraLabel(cur)) : ''}</span>${ic('check')}</button>`).join('')}</div>`,
        init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => {
          haptic(); box.querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b)); setTimeout(() => close(+b.dataset.o), 160);
        })) });
      if (!(r.v >= 0)) return;
      const v = opts[r.v].v;
      if (v === 'off') st.icra = { on: false, ratio: cur ? cur.ratio : 0.25, label: cur ? cur.label : '1/4' };
      else if (v === 'pct') {
        const p = await numberS({ icon: 'gavel', color: 'red', title: 'Kesinti oranı', text: 'Net ödemenin yüzde kaçı kesiliyor?', value: cur ? num(r2(cur.ratio * 100)) : '25', unit: '%', min: 1, max: 90, label: 'Oran' });
        if (p == null) return;
        st.icra = { on: true, ratio: r2(p) / 100, label: `%${num(r2(p))}` };
      } else {
        const [a, b] = v.split('/').map(Number);
        st.icra = { on: true, ratio: a / b, label: v };
      }
      saveSettings(); rerenderKeep();
      snack(icraOf(st) ? `İcra kesintisi: ${icraLabel(st.icra)}` : 'İcra kesintisi kapatıldı', null, null, icraOf(st) ? 'gavel' : 'check');
    },
    // ----- Ayarlar -----
    ucretYil(y) { ui.ucretY = y; haptic(); rerenderKeep(); },
    // y: Ayarlar'da seçili yıl; o yılın ücreti açılır ve o dönem hazır seçilir
    async editS(k, y) {
      const s = SPEC[k], D = y && RK.includes(k) ? ucretYillari().find((x) => x.y === y) : null;
      if (D && y < today().y) { A.push('rates'); return; } // biten yılın ücreti buradan değişmez
      const eski = D ? D.r[k] : st[k];
      const v = await numberS({ icon: s[4], color: s[6], title: s[0], value: s[5] ? tl(eski) : num(eski), unit: s[5] ? (k === 'net' ? 'TL' : 'TL/sa') : 'saat', min: s[2], max: s[3], label: s[5] ? 'Tutar' : 'Saat' });
      if (v == null) return;
      if (RK.includes(k)) {
        if (v === eski && (D || !(st.rateHist || []).some((h) => h.from > nowK()))) return;
        const ym = await A.askFrom(true, D); if (ym === undefined) { snack('Ücret değişmedi', null, null, 'info'); return; }
        const before = setRate(k, v, ym); ui.ucretY = +(ym || nowK()).slice(0, 4);
        rerenderKeep();
        snack(`${RNAME[k]}: ${tl(v)} TL${ym && ym > nowK() ? ` · ${ymT(ym)} ve sonrası` : ''}`, 'Geri al', () => A.undoRates(before), 'check');
        return;
      }
      st[k] = v; saveSettings(); rerenderKeep(); snack('Kaydedildi');
    },
    // Yeni ücret hangi aydan geçerli? Henüz hiç hesap yoksa sorulmaz (ilk kurulum).
    async askFrom(fix, D) {
      if (!db.history.length && !Object.keys(db.drafts).length) return null;
      const n = today(), h = (st.rateHist || []).map((x) => x.from), ocak = n.m === 12 ? ymK(n.y + 1, 1) : ymK(n.y, 1), bu = ymK(n.y, n.m);
      // ileri bir ay için ücret girilmişse o ay, ücretler art arda elle giriliyorsa az önce seçilen ay hazır gelir
      const ileri = h.filter((k) => k > bu).pop(), son = fix && (st.rateLog || [])[0], az = son && son.ym && Date.now() - new Date(son.at) < 36e5 ? son.ym : null;
      // Ayarlar'da bir yıl seçiliyken: ileri dönemse onun ayı, bu yılsa (ve sonrası ayrıca girilmişse) bu ay hazır gelir
      const sec = D && D.from > bu ? D.from : D && ileri ? (az && +az.slice(0, 4) === D.y ? az : bu) : null;
      const def = sec || az || ileri || (h.includes(ocak) || (n.m > 2 && n.m < 12) ? bu : ocak);
      const L = [...new Set([def, ocak, bu])];
      const v = await pickS({ title: 'Hangi aydan itibaren geçerli?', value: def, options: [...L.map((k) => ({ v: k, t: `${ymT(k)} ve sonrası` })), { v: 'sec', t: 'Başka bir ay seç' }, ...(fix && !(D && D.from > bu) ? [{ v: 'fix', t: 'Yanlış yazmıştım, önceki ayları da düzelt' }] : [])] });
      if (v === undefined) return undefined;
      if (v === 'fix') return null;
      if (v !== 'sec') return v;
      const s = await monthS(n.y, n.m); return s ? ymK(s.y, s.m) : undefined;
    },
    undoRates(before) {
      const u = before.undo;
      st.rateHist = u.hist; st.rateLog = u.log; for (const k of RK) st[k] = before[k];
      db.history = JSON.parse(u.history); syncRates(); saveSettings();
      rerenderKeep(); snack('Eski ücretlere dönüldü', null, null, 'reset');
    },
    async revertRates(i) {
      const e = (st.rateLog || [])[i]; if (!e) return;
      const t = RK.map((k) => `${RNAME[k]}: ${tl(e.from[k])} TL`).join('\n');
      if (!(await confirmS(i === 0 ? 'Son değişiklik geri alınsın mı?' : `“${e.reason}” öncesine dönülsün mü?`, `Ücretler şu hale getirilecek:\n${t}${e.ym ? `\n\n${ymT(e.ym)} ve sonrası yeniden hesaplanır.` : ''}`, 'Eski haline dön', false, 'reset'))) return;
      const why = i === 0 ? 'Değişiklik geri alındı' : `“${e.reason}” öncesine dönüldü`;
      if (e.hist) {
        const cur = JSON.parse(JSON.stringify(st.rateHist || []));
        st.rateHist = JSON.parse(JSON.stringify(e.hist)); syncRates();
        logRates(e.to, e.from, why, e.ym, cur); reRate(e.ym || (rateAt(nowK()) || { from: nowK() }).from); saveSettings();
      } else setRates({ ...e.from }, why, nowK());
      rerenderKeep(); snack('Ücretler eski haline döndü', null, null, 'reset');
    },
    setProfile(k, v) { v = String(v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60); st.profile = { ...st.profile, [k]: v, set: true }; saveSettings(); },
    async editName() {
      const v = await textS({ icon: 'person', title: 'Ad soyad', label: 'Adın ve soyadın', value: st.profile.name || '', ph: 'Örn. Mehmet Yılmaz' });
      if (v == null) return;
      A.setProfile('name', v); rerenderKeep();
    },
    async pickRole() {
      const opts = [...ROLES.map((r) => ({ t: r, v: r })), { t: 'Kendim yazayım…', v: '__own' }];
      const cur = ROLES.includes(st.profile.role) ? st.profile.role : (st.profile.role ? '__own' : undefined);
      let v = await pickS({ title: 'Görevin', options: opts, value: cur });
      if (v === undefined) return;
      if (v === '__own') { v = await textS({ icon: 'shield', color: 'teal', title: 'Görev', label: 'Görevin', value: ROLES.includes(st.profile.role) ? '' : (st.profile.role || '') }); if (!v) return; }
      A.setProfile('role', v); rerenderKeep(); if (VD) VD.sync();
    },
    async raise() {
      let factor = null;
      const t = await textS({ icon: 'trend', color: 'green', title: 'Zam uygula', label: 'Zam oranı ya da yeni net', ph: '%27 ya da 47.410',
        text: `Şu anki net: ${tl(st.net)} TL. Yüzde (örn. %27) ya da yeni net maaşı (örn. 47.410) yaz. Saat ücretleri de aynı oranda artar.`,
        validate: (x) => {
          if (!x) return 'Bir değer yaz.';
          if (x.includes('%')) {
            const p = parseNum(x.replace(/%/g, ''));
            if (Number.isNaN(p) || p <= -90 || p > 500) return 'Geçersiz yüzde. Örn: %27';
            factor = 1 + p / 100; return null;
          }
          const v = parseNum(x);
          if (Number.isNaN(v) || v < 1000 || v > 10000000) return 'Yüzde (%27) ya da yeni net maaş (47.410) yaz.';
          factor = v / st.net; return null;
        } });
      if (t == null || factor == null) return;
      const pctTxt = t.includes('%') ? t.replace(/\s/g, '') : `yeni net ${t}`;
      const ym = await A.askFrom(false); if (ym === undefined) { snack('Ay seçilmediği için zam uygulanmadı', null, null, 'info'); return; }
      const was = ratesNow(), to = { net: r2(st.net * factor), fmRate: r2(st.fmRate * factor), bayramRate: r2(st.bayramRate * factor) };
      const before = setRates(to, `Zam uygulandı (${pctTxt})`, ym); ui.ucretY = +(ym || nowK()).slice(0, 4);
      rerenderKeep();
      const r = await sheet({ icon: 'check', color: 'green', title: 'Zam uygulandı',
        text: `Net maaş: ${tl(was.net)} → ${tl(to.net)} TL\nFazla mesai: ${tl(was.fmRate)} → ${tl(to.fmRate)} TL/sa\nBayram: ${tl(was.bayramRate)} → ${tl(to.bayramRate)} TL/sa${ym ? `\n\n${ymT(ym)} ve sonrası için geçerli. Önceki aylar eski maaşla kalır.` : ''}`,
        actions: [{ t: 'Geri al', v: 2 }, { t: 'Tamam', v: 1, primary: true }] });
      if (r.v === 2) A.undoRates(before);
    },
    async editRule(days, k) {
      const v = await numberS({ icon: 'tune', color: 'gray', title: `${days} gün · ${RULE_NAMES[k][0]}`, text: RULE_NAMES[k][1] + '.', value: num(ruleFor(st, days)[k]), unit: 'saat', min: 0, max: 400, label: 'Saat' });
      if (v == null) return;
      st.rules = { ...st.rules, [days]: { ...ruleFor(st, days), [k]: v } };
      saveSettings(); rerenderKeep(); snack('Kaydedildi');
    },
    async pickTheme() {
      const v = await pickS({ title: 'Tema', options: THEMES, value: st.theme || 'system' });
      if (v === undefined) return;
      st.theme = v; saveSettings(); applyTheme(); rerenderKeep();
    },
    backupJson() {
      const ver = nat('version') || window.__APP_VERSION || '';
      return JSON.stringify({ app: 'maas-hesapla', format: 2, appVersion: ver, createdAt: new Date().toISOString(), date: dateTR(),
        settings: db.settings, history: db.history, nextId: db.nextId, draft: db.draft || null, drafts: db.drafts || {}, histSkip: db.histSkip || {}, vardiya: db.vardiya || null }, null, 2);
    },
    async backup() {
      const r = await sheet({ icon: 'upload', color: 'teal', title: 'Verileri yedekle',
        text: `${db.history.length} kayıtlı ay, ayarların ve ücret geçmişin tek bir JSON dosyasına yazılır. Bu dosyayla yeni telefonda ya da uygulamayı yeniden kurunca her şeyi geri yükleyebilirsin.`,
        content: `<div class="opts"><button class="opt tap" data-o="0"><span>${ic('save')}Dosya olarak kaydet</span></button><button class="opt tap" data-o="1"><span>${ic('share')}Paylaş (Drive, WhatsApp, e-posta…)</span></button></div>`,
        init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { haptic(); close(+b.dataset.o); })) });
      if (!(r.v >= 0)) return;
      const name = `Maas_Hesaplama_Yedek_${new Date().toISOString().slice(0, 10)}.json`;
      const json = A.backupJson();
      if (r.v === 0) {
        if (N && typeof N.saveFile === 'function') { window.__onSaved = (ok) => { if (ok) backupDone(); snack(ok ? 'Yedek dosyası kaydedildi' : 'Yedek kaydedilmedi', null, null, ok ? 'check' : 'info'); }; nat('saveFile', name, 'application/json', json); }
        else if (await webShareFile(name, json)) { backupDone(); snack('Yedek dosyası hazır', null, null, 'check'); }
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); snack('Yedek dosyası indirildi'); }
      } else if (N && typeof N.shareFile === 'function') { nat('shareFile', name, 'application/json', json); backupDone(); }
      else if (!(await webShareFile(name, json))) shareText(json);
    },
    updCheck() { snack('Denetleniyor…', null, null, 'info'); updCheck(true); },
    async updGo() {
      nat('updateInstall');
      if (isAndroid) {
        const yaz = (t, y) => { const e = document.getElementById('upd_t'), b = document.getElementById('upd_b'); if (e) e.textContent = t; if (b && y >= 0) b.style.width = `${y}%`; };
        window.__onUpdProg = (y) => (y > 100 ? yaz('İndirildi. Açılan Android ekranında “Güncelle”ye bas.', 100) : yaz(`İndiriliyor… %${y}`, y));
        window.__onUpdErr = (m) => { const t = `Güncellenemedi: ${m}`; yaz(t, 0); snack(t, null, null, 'info'); };
        await sheet({ icon: 'reset', color: 'blue', title: 'Güncelleme', text: 'Kayıtların ve ayarların silinmez. Android ilk seferde bu uygulamadan yüklemeye izin vermeni isteyebilir.',
          content: '<div class="upd-p"><i id="upd_b"></i></div><p class="foot" id="upd_t">İndiriliyor…</p>', actions: [{ t: 'Tamam', v: 1, primary: true }] });
        return;
      }
      await sheet({ icon: 'reset', color: 'blue', title: 'Güncelleme başlıyor', text: 'Birazdan iPhone “Yükle” diye soracak, Yükle’ye bas ve ana ekrana dön. Simge dolunca uygulamayı yeniden aç. Kayıtların silinmez.', actions: [{ t: 'Tamam', v: 1, primary: true }] });
    },
    async backupRemSet() {
      const b = backupRem();
      const r = await sheet({ icon: 'schedule', color: 'gold', title: 'Yedek hatırlatması', text: 'Seçtiğin gün ve saatte “Yedek alma zamanı” bildirimi gelir. O ay yedek aldıysan bildirim gelmez.',
        content: `<label class="row v-dr"><input type="checkbox" id="br_on" ${b.on ? 'checked' : ''}><div class="row-t"><b>Hatırlat</b></div></label>`
          + `<label class="field"><span class="f-l">Ayın kaçında?</span><span class="inp"><select id="br_d">${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${i + 1 === b.day ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></span></label>`
          + `<label class="field"><span class="f-l">Saat</span><span class="inp"><input id="br_t" type="time" value="${esc(b.at)}" step="60"></span></label><div class="err"></div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }], validate: (box) => (/^\d{1,2}:\d{2}/.test(box.querySelector('#br_t').value) ? null : 'Saat seç.') });
      if (r.v !== 1) return;
      st.backupRem = { on: r.box.querySelector('#br_on').checked, day: +r.box.querySelector('#br_d').value || 1, at: r.box.querySelector('#br_t').value.slice(0, 5) };
      saveSettings();
      // bildirim izni daha önce istenmediyse şimdi istenir
      if (st.backupRem.on) { window.__vardiyaPerm = (ok) => { window.__vardiyaPerm = null; if (ok === false || ok === 'false') alertS('Bildirim izni yok', 'Hatırlatmanın gelebilmesi için telefonun Ayarlar › Bildirimler bölümünden MG Security PRO’ya izin ver.', 'info', 'red'); else if (VD) VD.sync(); }; nat('notifPerm'); }
      if (VD) VD.sync(); rerenderKeep(); snack('Kaydedildi');
    },
    async klasorMenu() {
      const k = db.klasor;
      if (!k || k.err) {
        if (await confirmS('Otomatik yedek', 'Telefonunda bir klasör seç (örneğin Belgeler içinde yeni bir klasör). Kayıtların her gün ve her değişiklikten sonra oraya kendiliğinden yazılır. Uygulamayı silsen de dosya kalır; telefonun bozulursa diye ara sıra bir kopyasını Drive’a at.', 'Klasör seç', false, 'cloud')) nat('klasorSec');
        return;
      }
      const o = await pickS({ title: 'Otomatik yedek', options: [{ v: 1, t: 'Şimdi yedekle' }, { v: 2, t: 'Başka klasör seç' }, { v: 3, t: 'Otomatik yedeği kapat' }] });
      if (o === 1) { if (!hasData()) snack('Yedeklenecek kayıt yok', null, null, 'info'); else { klSent = 0; klasorPush(true); } }
      else if (o === 2) nat('klasorSec');
      else if (o === 3) { nat('klasorKapat'); delete db.klasor; post({ t: 'save', db }); if (VD) VD.sync(); rerenderKeep(); snack('Otomatik yedek kapatıldı', null, null, 'info'); }
    },
    async cloudMenu() {
      const l = await new Promise((ok) => { cloudWant = ok; nat('cloudList'); setTimeout(() => { if (cloudWant === ok) { cloudWant = null; ok([]); } }, 3000); });
      const r = await sheet({ icon: 'cloud', color: 'blue', title: 'iCloud yedeği', text: 'Her gün ve her değişiklikten sonra kendiliğinden alınır; değişen bir şey yoksa eskisi kalır. Çizelge fotoğrafları yedeğe girmez.',
        content: `<div class="opts"><button class="opt tap" data-o="-1"><span>${ic('cloud')}Şimdi yedekle</span></button>${l.map((x, i) => `<button class="opt tap" data-o="${i}"><span>${ic('download')}Geri yükle: ${esc(whenT(x.at))}</span></button>`).join('')}</div>`,
        init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { haptic(); close(10 + +b.dataset.o); })) });
      if (r.v === 9) { cloudSent = 0; if (!hasData()) snack('Yedeklenecek kayıt yok', null, null, 'info'); else cloudPush(true); }
      else if (r.v >= 10 && l[r.v - 10]) nat('cloudLoad', l[r.v - 10].id);
    },
    async applyBackup(text, cloud) {
      let x = null;
      try { x = JSON.parse(String(text || '').trim()); } catch (e) { x = null; }
      if (!x || !Array.isArray(x.history)) { alertS('Dosya okunamadı', 'Seçtiğin dosya geçerli bir Maaş Hesaplama yedeği değil.', 'info', 'red'); return; }
      for (const h of x.history) { if (typeof h.input === 'string') { try { h.input = JSON.parse(h.input); } catch (e) {} } }
      if (!(cloud && !hasData()) && !(await confirmS('Yedek yüklensin mi?', `${x.history.length} kayıtlı ay ve ayarlar yüklenecek${x.date ? ` (yedek tarihi: ${x.date})` : ''}. Şu anki kayıtların yerine geçer.`, 'Yükle', true, 'download'))) return;
      db.settings = x.settings || {}; db.history = x.history;
      db.nextId = Math.max(x.nextId || 1, ...x.history.map((h) => (h.id || 0) + 1));
      db.drafts = x.drafts && typeof x.drafts === 'object' && !Array.isArray(x.drafts) ? x.drafts : {};
      db.histSkip = x.histSkip && typeof x.histSkip === 'object' ? x.histSkip : {}; delete db.autoHist;
      if (x.draft && x.draft.label) { db.draft = x.draft; calc = normalize({ ...newCalc(), ...x.draft }); }
      if (x.vardiya && typeof x.vardiya === 'object') { db.vardiya = x.vardiya; if (VD) VD.sync(); }
      st = getSettings();
      if ((st.rulesVer || 1) < 3) {
        for (const rec of db.history) {
          const y = parseRow(rec); if (!y) continue;
          const rates = { ...(y.rates || {}) };
          if (rates.rules) for (const k of Object.keys(rates.rules)) rates.rules[k] = { ...rates.rules[k], drop: 0 };
          else Object.assign(rates, ruleSnap(y.d.days));
          const T = totals(y.d, { ...st, ...rates });
          rec.total = T.final;
          rec.input = { d: y.d, r: { ...(y.r || {}), fm: T.r.fm, totalFmHours: T.r.totalFmHours, total: T.final, gross: T.r.total, icra: T.cut }, rates };
        }
        st.rulesVer = 3;
      }
      runMigrations();
      allHist(); saveSettings(); persist(); applyTheme(); const oe = document.querySelector('.onb'); if (oe) { oe.remove(); onb = null; syncBars(); } if (lpick) lpick.close(); render('fade');
      snack(`${db.history.length} ay yüklendi`);
    },
    async restore() {
      const r = await sheet({ icon: 'download', title: 'Yedekten geri yükle',
        text: 'Daha önce oluşturduğun JSON yedek dosyasını seç. Şu anki kayıtların ve ayarların yedektekilerle değiştirilir.',
        content: `<div class="opts"><button class="opt tap" data-o="0"><span>${ic('download')}Yedek dosyasını seç (.json)</span></button><button class="opt tap" data-o="1"><span>${ic('note')}Yedek metnini yapıştır</span></button></div>`,
        init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { haptic(); close(+b.dataset.o); })) });
      if (!(r.v >= 0)) return;
      if (r.v === 0) {
        window.__onFile = (text) => { if (text == null) { snack('Dosya açılamadı', null, null, 'info'); return; } A.applyBackup(text); };
        if (N && typeof N.openFile === 'function') nat('openFile');
        else {
          const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
          inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const fr = new FileReader(); fr.onload = () => window.__onFile(String(fr.result)); fr.readAsText(f); };
          inp.click();
        }
        return;
      }
      let txt = null;
      const t = await sheet({ icon: 'note', title: 'Yedek metnini yapıştır', text: 'Yedek dosyasının içeriğini ya da eski sürümde paylaştığın yedek metnini buraya yapıştır.',
        content: `<label class="field"><span class="f-l">Yedek metni</span><textarea id="sh_ta" rows="6" placeholder="Buraya yapıştır"></textarea></label><div class="err"></div>`,
        actions: [CANCEL, { t: 'Devam', v: 1, primary: true }],
        validate: (box) => { txt = box.querySelector('#sh_ta').value.trim(); if (!txt) return 'Yedek metnini yapıştır.'; try { const o = JSON.parse(txt); if (!o || !Array.isArray(o.history)) return 'Bu metinde kayıt bulunamadı.'; } catch (e) { return 'Geçerli bir yedek değil. Metnin tamamını kopyaladığından emin ol.'; } return null; } });
      if (t.v === 1 && txt) A.applyBackup(txt);
    },
    async resetSettings() {
      if (!(await confirmS('Varsayılanlara dönülsün mü?', 'Ücretler, kurallar ve ayarlar sıfırlanır. Profilin ve kayıtlı hesapların silinmez.', 'Sıfırla', true, 'reset'))) return;
      const before = ratesNow();
      db.settings = { profile: st.profile, theme: st.theme, palette: st.palette, customColor: st.customColor, layout: st.layout, glass: st.glass, lookPicked: st.lookPicked, onboarded: st.onboarded, icra: st.icra, rateLog: st.rateLog, backupRem: st.backupRem }; st = getSettings();
      logRates(before, ratesNow(), 'Varsayılanlara dönüldü', null, null); saveSettings(); applyTheme(); render('fade');
      snack('Varsayılan ayarlara dönüldü');
    },
  };

  function runMigrations() {
  // ================= KURAL GÜNCELLEMESİ (sürüm 2) =================
  // 31 çeken ay: sınır 202,5 · şirket eki 2 · 11 saat her zaman düşülür.
  // Eski varsayılanları kullananlar yeni kurala geçer, kayıtlı 31 günlük aylar yeniden hesaplanır.
  let migrated = 0;
  if ((st.rulesVer || 1) < 2) {
    const o = (db.settings.rules || {})[31] || (db.settings.rules || {})['31'];
    if (!o || (o.limit === 195 && o.bonus === 5.5 && (o.drop || 0) === 11)) st.rules = { ...st.rules, 31: { ...DEFAULTS.rules[31] } };
    for (const rec of db.history) {
      const x = parseRow(rec); if (!x) continue;
      const rates = { ...(x.rates || {}) };
      if (!rates.rules) Object.assign(rates, ruleSnap(x.d.days));
      const T = totals(x.d, { ...st, ...rates });
      if (x.d.days === 31 && Math.abs(T.final - rec.total) > 0.004) migrated++;
      rec.total = T.final;
      rec.input = { d: x.d, r: { ...(x.r || {}), fm: T.r.fm, totalFmHours: T.r.totalFmHours, total: T.final, gross: T.r.total, icra: T.cut }, rates };
    }
    st.rulesVer = 2; saveSettings();
  }

  // Sürüm 3: 31 çeken aydaki 11 saatlik kesinti tamamen kaldırıldı
  if ((st.rulesVer || 1) < 3) {
    for (const rec of db.history) {
      const x = parseRow(rec); if (!x) continue;
      const rates = { ...(x.rates || {}) };
      if (rates.rules) for (const k of Object.keys(rates.rules)) rates.rules[k] = { ...rates.rules[k], drop: 0 };
      else Object.assign(rates, ruleSnap(x.d.days));
      const T = totals(x.d, { ...st, ...rates });
      rec.total = T.final;
      rec.input = { d: x.d, r: { ...(x.r || {}), fm: T.r.fm, totalFmHours: T.r.totalFmHours, total: T.final, gross: T.r.total, icra: T.cut }, rates };
    }
    st.rulesVer = 3; saveSettings();
  }

  // Sürüm 4: 31 çeken ay kesin olarak 202,5 saat sınır / +2 saat şirket eki
  // (eski bottan gelen ya da metin olarak kaydedilmiş 195 / 5,5 kuralları düzeltilir)
  if ((st.rulesVer || 1) < 4) {
    st.rules = { ...st.rules, 31: { ...DEFAULTS.rules[31], drop: 0 } };
    for (const rec of db.history) {
      const x = parseRow(rec); if (!x || x.d.days !== 31) continue;
      const rates = { ...(x.rates || {}) };
      rates.rules = { ...(rates.rules || {}), 31: { ...DEFAULTS.rules[31], drop: 0 } };
      if (rates.shiftHours == null) { rates.shiftHours = st.shiftHours; rates.leaveHours = st.leaveHours; }
      const T = totals(x.d, { ...st, ...rates });
      rec.total = T.final;
      rec.input = { d: x.d, r: { ...(x.r || {}), fm: T.r.fm, totalFmHours: T.r.totalFmHours, total: T.final, gross: T.r.total, icra: T.cut }, rates };
    }
    st.rulesVer = 4; saveSettings();
  }
  }
  runMigrations();

  // ================= VARDİYALARIM =================
  // Nöbet çizelgesi okuma ve vardiya takvimi; hesap motoruna değil, yalnızca Hesapla ekranının alanlarına öneri verir
  if (window.__VARDIYA && window.__CIZELGE) {
    try {
      VD = window.__VARDIYA({
        backupRem: () => backupRem(),
        shiftOpen: () => ui.tab === 'shift' || (ui.stacks[ui.tab] || []).some((x) => /^v_/.test(x.v || x[0] || x)),
        C: window.__CIZELGE, esc, ic, tile, row, topBar, secH, card, btn, iconBtn, sheet, confirmS, alertS, textS, pickS, numberS, snack, haptic, nat, N, AYLAR, r2, tl, num, parseNum, field, CANCEL, monthS, KEYS_DOWN,
        db, persist, saveDraft: () => saveDraft(), st: () => st, calc: () => calc, stFor, menu, draftOf: (y, m) => (calc.year === y && calc.month === m ? calc : db.drafts[mKey(y, m)] || null), totals,
        newCalcFor: (y, m) => ({ label: `${AYLAR[m - 1]} ${y}`, year: y, month: m, days: daysInMonth(y, m), shifts: 0, izin: 0, bayram: 0, ucretsiz: 0, ekfm: 0, ekList: [], kesSaat: 0, kesList: [], actual: null, fmManual: null, hasU: false }),
        push: (v, arg) => A.push(v, arg), popAll: () => { ui.stacks[ui.tab] = []; render('back'); }, rerender: () => rerenderKeep(), goTab: (t) => A.tab(t), shareText,
        // Çizelgeden gelen değerleri Hesapla ekranına yaz (kullanıcı sonra elle değiştirebilir; hesap motoru aynı)
        // Ekrandaki ayı değiştirmeden başka bir ayın hesabıyla çalış (otomatik aktarma bütün çizelgeli aylar için)
        withMonth(y, m, f) {
          const keep = calc; openMonth(y, m);
          try { return f(calc); } finally { if (calc !== keep) { db.drafts[mKey(y, m)] = calc; calc = keep; db.draft = keep; } }
        },
        applyToCalc(y, m, v) {
          openMonth(y, m);
          calc.shifts = r2(clamp('shifts', Math.round(v.shifts || 0)));
          calc.izin = r2(clamp('izin', v.izin || 0));
          if (calc.izin && v.izinT && izSum(v.izinT) === calc.izin) calc.izinT = { ...v.izinT }; else delete calc.izinT;
          calc.bayram = r2(clamp('bayram', v.bayram || 0));
          calc.fromSheet = new Date().toISOString();
          // çizelgeden gelen değerler hesapla birlikte saklanır; sonradan elle değiştirilip değiştirilmediği buradan anlaşılır
          calc.auto = v.want ? { shifts: calc.shifts, izin: calc.izin, bayram: calc.bayram, w: v.want, t: JSON.stringify(calc.izinT) } : null;
          saveDraft();
          if (v.quiet) return;
          ui.tab = 'calc'; ui.stacks.calc = []; haptic(); render('fade');
          snack('Çizelgeden aktarıldı · değerleri buradan değiştirebilirsin', null, null, 'check');
        },
      });
      Object.assign(A, VD.actions);
      window.__VD = VD;
      window.__AY = () => calc; window.__DB = () => db; window.__ZAM = (net, ym) => { const r = setRates({ ...ratesNow(), net }, 'test', ym); rerenderKeep(); return r; }; // testler ekrandaki hesabı ve kayıtları okur
    } catch (e) { VD = null; }
  }

  // ================= BAŞLAT =================
  document.body.insertAdjacentHTML('beforeend', `<nav class="navbar">${TABS.map(([k, t, i]) => `<button class="nav-i tap" data-tab="${k}" onclick="A.tab('${k}')"><span class="ind">${ic(i)}</span><span class="lab">${t}</span></button>`).join('')}</nav>`);
  applyTheme();
  if (!st.onboarded && !db.history.length) { render(); showOnboarding(false); }
  else {
    if (!st.profile.set) { ui.tab = 'set'; setTimeout(() => snack('Önce adını ve maaşını ayarla', null, null, 'info'), 500); }
    render();
    if (!st.lookPicked) setTimeout(() => showLookPicker(), 450);
  }
  syncRates(); allHist(); onRates = allHist;
  persist(); booting = false;
  if (VD) { try { VD.boot(); } catch (e) {} }
  setTimeout(() => updCheck(false), 1500);
  if (cloudOn()) {
    onSave = () => { clearTimeout(cloudTm); cloudTm = setTimeout(cloudPush, 4000); };
    // uygulamadan çıkarken bekleyen yedek hemen alınır
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (cloudTm) cloudPush(); } else if (hasData() && db.cloudDay !== new Date().toDateString()) { cloudSent = -1; cloudPush(); } });
    if (hasData()) setTimeout(() => { cloudSent = -1; cloudPush(); }, 6000);
    else for (const t of [1200, 5000, 12000]) setTimeout(() => { if (!hasData() && !cloudAsked && !cloudWant) nat('cloudList'); }, t);
  }
  if (klasorOn()) {
    onSave = () => { if (!db.klasor) return; clearTimeout(klTm); klTm = setTimeout(klasorPush, 4000); };
    document.addEventListener('visibilitychange', () => { if (!db.klasor) return; if (document.hidden) { if (klTm) klasorPush(); } else if (db.klasor.gun !== new Date().toDateString()) { klSent = 0; klasorPush(); } });
    setTimeout(() => { if (db.klasor && !db.klasor.err) { klSent = 0; klasorPush(); } }, 6000);
  }
  // iPhone: kurulum izni bitmeden 30 gün önce, günde bir kez
  const kalanGun = CAPS.bitis ? Math.ceil((CAPS.bitis - Date.now()) / 86400000) : 999;
  if (kalanGun <= 30 && st.bitisGun !== new Date().toDateString()) setTimeout(() => { if (document.querySelector('.sheet') || onb) return; st.bitisGun = new Date().toDateString(); saveSettings(); alertS(`Kurulum iznin ${kalanGun > 0 ? `${kalanGun} gün sonra` : 'bugün'} bitiyor`, `${dateTR(new Date(CAPS.bitis).toISOString())} tarihinden sonra bu sürüm açılmaz. Yeni sürüm çıkınca uygulamanın içinden güncelle; bir de dosyaya yedek al.`, 'info', 'gold'); }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; setTimeout(() => updCheck(false), 800); if (syncRates()) { saveSettings(); if (!document.querySelector('.sheet')) rerenderKeep(); } });
}
