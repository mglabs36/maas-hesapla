// =====================================================================
//  VARDİYALARIM — nöbet çizelgesinden vardiya takvimi
//  Hesap motoruna dokunmaz: yalnızca "Hesapla" ekranındaki alanlara öneri
//  verir; kullanıcı aktarmadan önce ve sonra her değeri elle değiştirebilir.
// =====================================================================
function VARDIYA(X) {
  const C = X.C;
  const { esc, ic, tile, row, topBar, secH, card, btn, iconBtn, sheet, confirmS, alertS, textS, pickS, snack, haptic, nat, N, AYLAR, r2, tl, num, field, CANCEL, monthS, KEYS_DOWN } = X;
  const db = X.db;
  const p2 = (n) => String(n).padStart(2, '0');
  const ymKey = (y, m) => `${y}-${p2(m)}`;
  const ymParse = (k) => { const [y, m] = String(k).split('-').map(Number); return { y, m }; };
  const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const DSH = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const fmtHM = (m) => `${p2(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${p2(((m % 60) + 60) % 60)}`;
  const KIND_T = { shift: 'Çalışılan vardiya', get izin() { return `İzin: ${num(X.st().leaveHours)} saat sayılır`; }, off: 'OFF (hafta tatili)', none: 'Hesaba girmez' };
  const caps = (() => { try { return JSON.parse(nat('caps') || '{}') || {}; } catch (e) { return {}; } })();
  const NATIVE = !!(N && typeof N.scanSheet === 'function');

  // ----- Veri -----
  function V() {
    const v = db.vardiya = db.vardiya || {};
    v.months = v.months || {};
    v.log = Array.isArray(v.log) ? v.log : [];
    v.swaps = Array.isArray(v.swaps) ? v.swaps : [];
    v.codes = v.codes || {};
    v.leave = v.leave || {};
    v.notif = v.notif || {};
    const n = v.notif;
    n.codes = n.codes || {};
    for (const [k, b] of [['1', 60], ['2', 120], ['3', 60]]) n.codes[k] = Object.assign(n.codes[k] || {}, { on: true, mode: 'before', before: b, at: '06:00', prev: false, ...(n.codes[k] || {}) });
    n.alarm = n.alarm || {};
    for (const [k, t] of [['1', '05:30'], ['2', '16:00'], ['3', '05:30']]) { n.alarm[k] = Object.assign(n.alarm[k] || {}, { on: true, at: t, prev: false, ...(n.alarm[k] || {}) }); n.alarm[k].mode = 'at'; }
    for (const k of ['1', '2', '3']) { const a = n.alarm[k]; if (!Array.isArray(a.list) || !a.list.length) a.list = [{ at: a.at || '05:30', prev: !!a.prev }]; a.list = a.list.slice(0, 4); }
    n.remind = n.remind !== false;
    if (!(n.remindDay >= 1 && n.remindDay <= 28)) n.remindDay = 25;
    if (!n.remindAt) n.remindAt = '10:00';
    if (n.snooze == null) n.snooze = 5;
    if (!(n.alarmVol >= 30 && n.alarmVol <= 100)) n.alarmVol = 100;
    if (n.alarmRamp == null) n.alarmRamp = false;
    if (n.alarmVib == null) n.alarmVib = true;
    n.alarmSound = n.alarmSound || { id: 'default', t: 'Varsayılan' };
    v.leave2 = v.leave2 || {};
    n.eve = Object.assign(n.eve || {}, { on: false, at: '21:00', ...(n.eve || {}) });
    return v;
  }
  const save = () => { X.persist(); sync(); autoSync(false); };
  // Otomatik aktarma: çizelgesi olan BÜTÜN ayların hesabını kendiliğinden günceller (ay ekranda açık olmasa da).
  // Kullanıcı aktarılan değerleri sonradan elle değiştirdiyse o aya bir daha dokunmaz.
  let autoBusy = false;
  function autoSync(force) {
    const v = V();
    if (autoBusy || typeof X.applyToCalc !== 'function') return false;
    const c0 = X.calc(); if (!c0) return false;
    let n = 0;
    autoBusy = true;
    try {
      for (const k of Object.keys(v.months)) {
        const p = ymParse(k), open = p.y === c0.year && p.m === c0.month;
        if (X.withMonth(p.y, p.m, (c) => autoOne(c, k, force && open))) n++;
      }
    } finally { autoBusy = false; }
    if (n) { X.persist(); X.rerender(); }
    return n > 0;
  }
  function autoOne(c, k, force) {
    const v = V();
    const sg = suggest(c.year, c.month);
    const cur = { shifts: c.shifts, izin: c.izin, bayram: r2(c.bayram || 0) };
    const want = { shifts: sg.shifts, izin: sg.izin, bayram: r2(sg.bayram) }, w = JSON.stringify(want);
    const same = (a, b) => !!a && !!b && a.shifts === b.shifts && a.izin === b.izin && a.bayram === b.bayram;
    if (same(cur, want)) {
      // sayılar aynı: izin türü elle değiştirilmediyse çizelgedeki türler yazılır
      const t = sg.izin ? JSON.stringify(sg.izinT) : undefined, ct = JSON.stringify(c.izinT);
      const yaz = ct !== t && (!ct || (c.auto && c.auto.t === ct));
      if (yaz) { if (t) c.izinT = { ...sg.izinT }; else delete c.izinT; }
      if (!c.auto || c.auto.w !== w || yaz) c.auto = { ...cur, w, t: JSON.stringify(c.izinT) };
      return yaz;
    }
    if (!force) {
      const bos = !cur.shifts && !cur.izin && !cur.bayram;
      if (c.auto) { if (!same(cur, c.auto) || c.auto.w === w) return false; } // elle değiştirilmiş ya da zaten aktarılmış
      else if (!bos) {
        // Eski sürümden kalan hesap: değerler bu ay için aktarılmışsa ya da BAŞKA bir ayın çizelgesinden taşınmışsa düzeltilir
        const old = v.autoLast || {};
        const tasinmis = same(cur, old[k]) || Object.keys(V().months).some((q) => { if (q === k) return false; const p = ymParse(q), s = suggest(p.y, p.m); return same(cur, old[q]) || same(cur, { shifts: s.shifts, izin: s.izin, bayram: r2(s.bayram) }); });
        if (!tasinmis) return false;
      }
    }
    X.applyToCalc(c.year, c.month, { ...want, izinT: sg.izinT, want: w, quiet: true });
    return true;
  }
  const st = () => X.st();
  const myName = () => (V().name || st().profile.name || '').trim();
  function def(code) {
    const base = C.CODES[code] || null;
    const o = V().codes[code] || null;
    if (!base && !o) return { t: code || '?', kind: 'none', c: 'unk', unknown: true };
    return { ...(base || { c: 'other' }), ...(o || {}) };
  }
  const codeList = () => [...new Set([...Object.keys(C.CODES), ...Object.keys(V().codes)])].filter((k) => !(V().codes[k] && V().codes[k].hidden) && !(C.CODES[k] && C.CODES[k].gizli));
  const monthOf = (y, m) => V().months[ymKey(y, m)] || null;
  const cellOf = (y, m, d) => { const dt = new Date(y, m - 1, d); const r = monthOf(dt.getFullYear(), dt.getMonth() + 1); return r ? r.cells[dt.getDate()] || null : null; };
  const times = (code) => { const d = def(code); if (d.kind !== 'shift') return null; const s = C.hm(d.s), e = C.hm(d.e); if (s == null || e == null) return null; return { s, e: e <= s ? e + 1440 : e }; };
  const dateAt = (y, m, d, mins) => { const dt = new Date(y, m - 1, d, 0, 0, 0, 0); dt.setMinutes(mins); return dt; };
  const short = (code) => (code === 'OFF' ? 'OFF' : code);
  // Gündüz / gece / sabit sayısı: OR gündüz sayılır, 1+2 (24 saat) bir gündüz bir gece
  const gn = (c) => (c === '1' || c === 'OR' ? { g: 1, n: 0, t3: 0 } : c === '2' ? { g: 0, n: 1, t3: 0 } : c === '3' ? { g: 0, n: 0, t3: 1 } : c === '1+2' || c === '2+1' ? { g: 1, n: 1, t3: 0 } : { g: 0, n: 0, t3: 0 });
  // Vardiya saatleri yazısı: 24 saatte (1+2) iki vardiya ayrı yazılır: 07:00–19:00 / 19:00–07:00
  const span = (code, sh) => { const d = def(code); if (d.parts) return d.parts.map((p) => span(p, sh)).join(' / '); if (d.kind !== 'shift' || !d.s) return ''; return sh ? `${d.s.slice(0, 2)}–${d.e.slice(0, 2)}` : `${d.s}–${d.e}`; };
  const label = (code) => { const d = def(code); return d.kind === 'shift' && d.s ? `${d.t} ${span(code)}` : d.t; };

  // ----- Özet ve maaş önerisi -----
  function summary(y, m) {
    const rec = monthOf(y, m);
    const N0 = C.daysIn(y, m);
    const out = { days: N0, by: {}, shifts: 0, izin: 0, off: 0, none: 0, empty: 0, fm: 0, bayram: 0, hol: [], g: 0, n: 0, t3: 0 };
    if (!rec) return out;
    for (let d = 1; d <= N0; d++) {
      const c = rec.cells[d];
      if (!c) { out.empty++; continue; }
      out.by[c] = (out.by[c] || 0) + 1;
      const k = def(c).kind;
      if (k === 'shift') out.shifts += def(c).n || 1; else if (k === 'izin') out.izin++; else if (k === 'off') out.off++; else out.none++;
      { const q = gn(c); out.g += q.g; out.n += q.n; out.t3 += q.t3; }
      if (rec.fm && rec.fm[d]) out.fm++;
      // 24 saatte bayram saati gündüz ve gece vardiyası için ayrı ayrı hesaplanır
      const dc = def(c);
      for (const [pi, pc] of (dc.parts || [c]).entries()) {
        const t = times(pc);
        if (!t) continue;
        const dt0 = new Date(y, m - 1, d + ((dc.po && dc.po[pi]) || 0)); // 2+1'de gündüz kısmı ertesi gün
        const b = C.bayramHours(dt0.getFullYear(), dt0.getMonth() + 1, dt0.getDate(), fmtHM(t.s), fmtHM(t.e));
        if (b.h > 0) { out.bayram += b.h; out.hol.push({ d, code: pc, h: b.h, name: b.name, half: b.half }); }
      }
    }
    out.bayram = r2(out.bayram);
    return out;
  }
  // Çizelgeden maaş hesabına önerilen değerler (hesap motoru bunlarla, değiştirilmeden çalışır)
  function suggest(y, m) { const s = summary(y, m); const izinT = {}; for (const k of Object.keys(s.by)) if (def(k).kind === 'izin') izinT[k] = s.by[k]; return { shifts: s.shifts, izin: s.izin, izinT, bayram: s.bayram, s }; }
  // İzin türleri: [[kod, ad]] (kullanıcının eklediği izin kodları dahil)
  const izinTur = () => codeList().filter((k) => def(k).kind === 'izin').map((k) => [k, def(k).t]);
  // Ayın izinleri adlarıyla: [['Yıllık izin', 2], ['Bayram tatili', 1]]; tur: izin (7,5 saat sayılan) ya da none (rapor, ücretsiz)
  const turler = (sm, tur) => [...new Set([...codeList(), ...Object.keys(sm.by)])].filter((k) => sm.by[k] && def(k).kind === tur).map((k) => [def(k).t, sm.by[k]]);
  function projection(y, m) {
    const sg = suggest(y, m);
    // Hesapla sayfasındaki hesabın aynısı: iki sayfada farklı maaş görünmez. Hesap henüz yoksa çizelgeden bulunur.
    const c = X.draftOf(y, m), bos = !c || (!c.auto && !c.shifts && !c.izin && !c.bayram);
    const d = !bos ? c : { ...X.newCalcFor(y, m), ...(c || {}), shifts: sg.shifts, izin: sg.izin, bayram: sg.bayram };
    return { T: X.totals(d, X.stFor(y, m)), sg, d, elle: !bos && !(d.shifts === sg.shifts && d.izin === sg.izin && r2(d.bayram || 0) === r2(sg.bayram)) };
  }

  // ----- Sonraki vardiya / şu anki durum -----
  function shiftsAround(from, daysAhead) {
    const out = [];
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    for (let k = -1; k <= daysAhead; k++) {
      const dt = new Date(base); dt.setDate(base.getDate() + k);
      const y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate();
      const code = cellOf(y, m, d);
      if (!code) continue;
      const t = times(code);
      out.push({ y, m, d, code, def: def(code), start: t ? dateAt(y, m, d, t.s) : null, end: t ? dateAt(y, m, d, t.e) : null });
    }
    return out;
  }
  const dur = (ms) => { const mins = Math.max(0, Math.round(ms / 60000)); const g = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), mm = mins % 60; return g ? `${g} gün ${h} sa` : h ? `${h} sa ${mm} dk` : `${mm} dk`; };
  function dayWord(dt, now) {
    const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()), b = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const k = Math.round((b - a) / 86400000);
    return k === 0 ? 'Bugün' : k === 1 ? 'Yarın' : k === -1 ? 'Dün' : `${dt.getDate()} ${AYLAR[dt.getMonth()]} ${DAYS[dt.getDay()]}`;
  }
  // “Bugün çalışacağın ekip”, “Yarın çalışacağın ekip”, “25 Aralık Cuma günü çalışacağın ekip”: gün, bakılan ana göre yazılır
  const ekipT = (dt, now) => { const g = dayWord(dt, now); return `${/^(Bugün|Yarın|Dün)$/.test(g) ? g : `${g} günü`} çalışacağın ekip`; };
  // 07:00'de, 19:00'da: saatin okunuşuna göre ek
  const saatDe = (dt) => { const h = dt.getHours(), m = dt.getMinutes(), n = m || h, e = n === 0 ? 'da' : n % 10 ? ['', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'][n % 10] : { 10: 'da', 20: 'de', 30: 'da', 40: 'ta', 50: 'de' }[n]; return `${fmtHM(h * 60 + m)}'${e}`; };
  function status(now = new Date()) {
    const list = shiftsAround(now, 45);
    const cur = list.find((x) => x.start && x.start <= now && x.end > now);
    const next = list.find((x) => x.start && x.start > now);
    const todayCode = cellOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const offNext = list.find((x) => x.def.kind !== 'shift' && new Date(x.y, x.m - 1, x.d) > now);
    return { cur, next, todayCode, offNext, list };
  }

  // ----- Bildirim, alarm, widget ve Siri için cihaza gönderilen plan -----
  function plan() {
    const v = V(), n = v.notif, now = new Date();
    const list = shiftsAround(now, 40).filter((x) => x.start);
    const notifs = [], alarms = [], days = [];
    const team = (x) => { const t = teamOn(x.y, x.m, x.d); return t ? t.list.map((p) => p.n) : []; };
    for (const x of list) {
      const key = `${x.y}${p2(x.m)}${p2(x.d)}`;
      const nc = n.codes[x.code] || (x.def.kind === 'shift' ? n.codes['1'] : null);
      if (n.on && nc && nc.on) {
        let at;
        if (nc.mode === 'at') { const hm = C.hm(nc.at) || 0; at = dateAt(x.y, x.m, x.d - (nc.prev ? 1 : 0), hm); } else at = new Date(x.start.getTime() - (nc.before || 0) * 60000);
        const w = team(x);
        const tt = x.def.parts ? span(x.code) : `${fmtHM(x.start.getHours() * 60 + x.start.getMinutes())}–${fmtHM(x.end.getHours() * 60 + x.end.getMinutes())}`;
        const dl = x.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
        if (at > now) notifs.push({ id: `v${key}`, at: at.getTime(), title: `${dayWord(x.start, at)} ${x.def.t.toLocaleLowerCase('tr-TR')} vardiyan var`, sub: `${dl} · ${tt}`,
          body: w.length ? `${ekipT(x.start, at)}: ${w.slice(0, 8).join(', ')}${w.length > 8 ? ` ve ${w.length - 8} kişi daha` : ''}` : '', code: x.code, kind: x.def.kind, color: x.def.c || '' });
      }
      const ac = n.alarm[x.code] || (x.code === 'OR' || x.code === '1+2' ? n.alarm['1'] : x.code === '2+1' ? n.alarm['2'] : null) || null;
      if (n.alarmOn && ac && ac.on) {
        const tw = team(x);
        (ac.list || []).forEach((it, i) => {
          if (it.scope === 'one' && it.date !== `${x.y}-${p2(x.m)}-${p2(x.d)}`) return;
          const at = dateAt(x.y, x.m, x.d - (it.prev ? 1 : 0), C.hm(it.at) || 0);
          if (at > now) alarms.push({ id: `a${key}${i}`, at: at.getTime(), title: `${x.def.t} vardiyası · ${fmtHM(x.start.getHours() * 60 + x.start.getMinutes())}`, body: `${x.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })} · ${x.def.parts ? span(x.code) : `${fmtHM(x.start.getHours() * 60 + x.start.getMinutes())}–${fmtHM(x.end.getHours() * 60 + x.end.getMinutes())}`}`, code: x.code, kind: x.def.kind, color: x.def.c || '', snooze: n.snooze || 0, sound: n.alarmSound.id || 'default', vol: n.alarmVol, ramp: !!n.alarmRamp, vib: n.alarmVib !== false, team: tw.slice(0, 12).join(', '), teamT: ekipT(x.start, at), teamN: tw.length });
        });
      }
    }
    if (n.on && n.eve.on) {
      const hm = C.hm(n.eve.at) || 21 * 60;
      for (let k = 0; k < 30; k++) {
        const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, 0, 0); dt.setMinutes(hm);
        const nx = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1);
        const code = cellOf(nx.getFullYear(), nx.getMonth() + 1, nx.getDate());
        if (!code || dt <= now) continue;
        notifs.push({ id: `e${nx.getFullYear()}${p2(nx.getMonth() + 1)}${p2(nx.getDate())}`, at: dt.getTime(), title: `Yarın: ${label(code)}`, body: def(code).kind === 'shift' ? (() => { const t = teamOn(nx.getFullYear(), nx.getMonth() + 1, nx.getDate()), l = t ? t.list.map((p) => p.n) : []; return l.length ? `Yarın çalışacağın ekip: ${l.slice(0, 8).join(', ')}${l.length > 8 ? ` ve ${l.length - 8} kişi daha` : ''}` : ''; })() : 'Yarın çalışmıyorsun' });
      }
    }
    if ((n.on || n.alarmOn) && n.remind !== false) {
      for (let k = 0; k < 2; k++) {
        const dt = new Date(now.getFullYear(), now.getMonth() + k, n.remindDay || 25, 0, 0, 0); dt.setMinutes(C.hm(n.remindAt) || 600);
        const nx = new Date(dt.getFullYear(), dt.getMonth() + 1, 1);
        if (dt > now && !monthOf(nx.getFullYear(), nx.getMonth() + 1)) notifs.push({ id: `r${nx.getFullYear()}${p2(nx.getMonth() + 1)}`, at: dt.getTime(), title: `${AYLAR[nx.getMonth()]} çizelgesi eklenmedi`, body: 'Yeni ayın nöbet çizelgesinin fotoğrafını ekle; vardiyaların ve bildirimlerin kurulsun.' });
      }
    }
    // çizelge bitmeden 2 gün önce ikinci hatırlatma: yeni ay hâlâ eklenmemişse
    if ((n.on || n.alarmOn) && n.remind !== false) {
      for (let k = 0; k < 2; k++) {
        const a = new Date(now.getFullYear(), now.getMonth() + k, 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
        if (!monthOf(a.getFullYear(), a.getMonth() + 1) || monthOf(b.getFullYear(), b.getMonth() + 1)) continue;
        const son = list.filter((x) => x.y === a.getFullYear() && x.m === a.getMonth() + 1).pop();
        if (!son) continue;
        const dt = new Date(son.y, son.m - 1, son.d - 2, 0, 0, 0); dt.setMinutes(C.hm(n.remindAt) || 600);
        if (dt <= now || (dt.getDate() === (n.remindDay || 25) && dt.getMonth() === a.getMonth())) continue;
        notifs.push({ id: `s${b.getFullYear()}${p2(b.getMonth() + 1)}`, at: dt.getTime(), title: `${AYLAR[b.getMonth()]} çizelgesi hâlâ yok`, body: `Son vardiyan ${son.d} ${AYLAR[son.m - 1]}. Sonrası için ${n.alarmOn ? 'alarm' : 'bildirim'} kurulu değil; yeni çizelgeyi ekle.` });
      }
    }
    // iPhone: kurulum izninin bitmesine 30 ve 7 gün kala (yeni sürüm kurulmazsa uygulama o gün açılmaz)
    if (caps.bitis && (n.on || n.alarmOn)) {
      for (const g of [30, 7]) {
        const b = new Date(caps.bitis), dt = new Date(b.getFullYear(), b.getMonth(), b.getDate() - g, 12, 0, 0);
        if (dt > now) notifs.push({ id: `z${g}`, at: dt.getTime(), title: 'Uygulamayı güncelle', body: `Kurulum izni ${b.getDate()} ${AYLAR[b.getMonth()]} ${b.getFullYear()} tarihinde bitiyor. O güne kadar yeni sürüm kurulmazsa uygulama açılmaz.` });
      }
    }
    // Personel talepleri (vardiya amiri): seçilen gün ve saatte alarm; vardiya alarmları kapalı olsa da çalar
    const talepA = [];
    if (amirim()) for (const t of bekleyen()) { const at = talepAn(t); if (!at || at <= now || talepA.length >= 20) continue; talepA.push(talepAlarm(t, at.getTime())); if (alarmKit()) notifs.push(talepBildirim(t, at.getTime())); }
    // aylık hatırlatmalar (yeni çizelge, yedek) her zaman kurulur; vardiya bildirimleri çoksa sınıra takılıp düşmez
    const keep = notifs.filter((x) => 'rszt'.includes(x.id[0]));
    const bk = typeof X.backupRem === 'function' ? X.backupRem() : null;
    if (bk && bk.on) {
      const last = bk.last ? new Date(bk.last) : null;
      for (let k = 0; k < 3; k++) {
        const dt = new Date(now.getFullYear(), now.getMonth() + k, bk.day, 0, 0, 0); dt.setMinutes(C.hm(bk.at) || 0);
        // o ay zaten yedek alındıysa hatırlatılmaz
        if (dt <= now || (last && last.getFullYear() === dt.getFullYear() && last.getMonth() === dt.getMonth())) continue;
        keep.push({ id: `yedek${dt.getFullYear()}${p2(dt.getMonth() + 1)}`, at: dt.getTime(), title: 'Yedek alma zamanı',
          body: `${last ? `Son yedeğin ${last.getDate()} ${AYLAR[last.getMonth()]} ${last.getFullYear()} tarihli.` : 'Henüz yedek almadın.'} Ayarlar › Dosyaya yedekle’den dosyanı kaydet.` });
      }
    }
    notifs.sort((a, b) => a.at - b.at); alarms.sort((a, b) => a.at - b.at);
    for (let k = -1; k < 45; k++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
      const code = cellOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      const d0 = code ? def(code) : null;
      const t = code ? times(code) : null;
      days.push({ date: `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`, code: code || '', t: d0 ? d0.t : '', kind: d0 ? d0.kind : '', c: d0 ? d0.c : '',
        start: t ? dateAt(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), t.s).getTime() : 0, end: t ? dateAt(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), t.e).getTime() : 0 });
    }
    return { v: 1, name: myName(), updated: Date.now(), notifs: [...notifs.filter((x) => !keep.includes(x)).slice(0, 56 - keep.length), ...keep].sort((a, b) => a.at - b.at), alarms: [...alarms.slice(0, 40 - talepA.length), ...talepA].sort((a, b) => a.at - b.at), days, snooze: n.snooze || 0, sound: n.alarmSound.id || 'default' };
  }
  // Siri'nin sorulara cevap verebilmesi için özet (yalnız telefonda saklanır; app/web/siri.js okur)
  function siriData() {
    const now = new Date(), days = {}, team = {}, hol = {}, defs = {}, pay = {}, fm = {};
    for (const k of Object.keys(V().months)) { const c = V().months[k].cells; for (const d of Object.keys(c)) if (c[d]) { days[`${k}-${p2(+d)}`] = c[d]; defs[c[d]] = 1; } }
    for (let k = -1; k < 62; k++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k), y = dt.getFullYear(), m = dt.getMonth() + 1, d = dt.getDate(), r = monthOf(y, m);
      if (!r || !r.team) continue;
      const mine = r.cells[d];
      team[`${y}-${p2(m)}-${p2(d)}`] = r.team.filter((p) => p.c && p.c[d] && !isMe(p.n)).map((p) => { defs[p.c[d]] = 1; return [titleCase(p.n), p.c[d], !!(mine && def(mine).kind === 'shift' && overlaps(mine, p.c[d])), roleTag(p).trim()]; });
    }
    for (const k of Object.keys(defs)) { const x = def(k); defs[k] = { t: x.t, kind: x.kind, s: x.s || '', e: x.e || '', n: x.n || 1, parts: x.parts || null }; }
    for (const y of [now.getFullYear(), now.getFullYear() + 1]) { const H = C.holidays(y); for (const k of Object.keys(H)) hol[`${y}-${p2(H[k].m)}-${p2(H[k].d)}`] = H[k].t; }
    // maaş: kaydedilmiş aylar olduğu gibi, çizelgesi olan diğer aylar çizelgeden tahmin
    for (const k of Object.keys(V().months)) { const p = ymParse(k); try { const T = projection(p.y, p.m).T; pay[k] = r2(T.final); fm[k] = { fm: r2(T.r.totalFmHours) }; } catch (e) { /* o ay atlanır */ } }
    for (const h of db.history || []) { const m = /^(\S+) (\d{4})$/.exec(h.title || ''), i = m ? AYLAR.indexOf(m[1]) : -1; if (i >= 0 && Number.isFinite(h.total)) pay[`${m[2]}-${p2(i + 1)}`] = h.total; }
    let leave = null; try { const b = leaveBalance(); if (b) leave = { left: b.left, total: b.total, used: b.used, end: b.end.getTime() }; } catch (e) { /* izin ayarlanmamış */ }
    return { v: 1, days, defs, team, hol, leave, pay, fm };
  }
  // Telefonun gerçekten kurduğu bildirim ve alarmlar: her kurulumdan sonra telefon bildirir
  let syncT = null, gercek = null, istenen = 0, testCb = null;
  window.__vardiyaSynced = (r) => {
    let o; try { o = typeof r === 'string' ? JSON.parse(r) : r || {}; } catch (e) { return; }
    if (testCb) { const f = testCb; testCb = null; f(o); return; }
    const eski = JSON.stringify(gercek);
    gercek = { ...o, istenen };
    if (JSON.stringify(gercek) !== eski && !document.querySelector('.sheet,.menu,.v-busy') && X.shiftOpen && X.shiftOpen()) X.rerender();
  };
  // Bildirim ya da alarmın gelmesini engelleyen durumlar: [{ t, s, act }]
  function engeller() {
    const n = V().notif, o = gercek, l = [], ta = n.alarmOn || (amirim() && bekleyen().some((t) => talepAn(t) > new Date()));
    if (!o || !(n.on || ta)) return l;
    if (o.auth === 'denied') l.push({ t: 'Bildirim izni kapalı', s: ta && caps.alarm === 'android' ? 'Bildirimler gelmez, alarm çalarken kapatma ekranı açılmaz.' : 'Vardiya bildirimleri ve hatırlatmalar gelmez.', act: "A.vIzin('n')" });
    if (ta && o.alarmErr) l.push({ t: caps.alarm === 'android' ? 'Alarm izni eksik' : 'Alarmlar kurulu değil', s: o.alarmErr, act: "A.vIzin('a')" });
    else if (ta && caps.alarm !== 'notif' && typeof o.alarms === 'number' && o.alarms < o.istenen) l.push({ t: `${o.istenen} alarmdan ${o.alarms} tanesi kuruldu`, s: 'Telefon kalanları kurmadı. Dokununca yeniden denenir.', act: 'A.vYenidenKur()' });
    return l;
  }
  const gunAy = (t) => { const d = new Date(t); return `${d.getDate()} ${AYLAR[d.getMonth()]}`; };
  // Alarmların nereye kadar kurulu olduğu; sonraki ay eklenmemişse o ayın adı da yazılır
  function sonAlarm(P = plan()) {
    const n = V().notif, a = P.alarms.filter((x) => x.id[0] === 'a').pop(), now = new Date();
    if (!n.alarmOn) return null;
    const nx = [0, 1, 2].map((k) => new Date(now.getFullYear(), now.getMonth() + k, 1)).find((d) => !monthOf(d.getFullYear(), d.getMonth() + 1));
    return { at: a ? a.at : 0, ay: nx ? AYLAR[nx.getMonth()] : '', kalan: a ? Math.ceil((a.at - now) / 86400000) : 0 };
  }
  const uyariKart = (l) => (l.length ? card(...l.map((u) => row({ lead: `<span class="tile ${u.color || 'red'} hi">${ic(u.icon || 'info')}</span>`, title: u.t, sub: u.s, cls: 'v-ml', act: u.act }))) + '<div class="gap"></div>' : '');
  function sync() {
    if (!N || typeof N.vardiyaSync !== 'function') return;
    clearTimeout(syncT);
    syncT = setTimeout(() => { try { const P = plan(); istenen = P.alarms.length; nat('vardiyaSync', JSON.stringify(P)); } catch (e) {} if (typeof N.siriSync === 'function') try { nat('siriSync', JSON.stringify(siriData())); } catch (e) {} }, 250);
  }

  // ----- Ortak parçalar -----
  const codeCls = (code) => (code ? `k-${def(code).c || 'other'}` : 'k-empty');
  const chip = (code, extra = '') => `<span class="v-code ${codeCls(code)}${extra}">${esc(code ? short(code) : '·')}</span>`;
  // Takvimde gündüz güneş ve 1, gece ay ve 2 ile gösterilir; çizelgedeki öteki kodlar olduğu gibi yazılır
  const SYM = { 1: 'sun', 2: 'moon' };
  const sym = (c) => (!c ? '–' : SYM[c] ? ic(SYM[c]) + c : esc(short(c)));
  const symChip = (c) => `<span class="v-code ${codeCls(c)}" title="${esc(c ? def(c).t : '')}">${sym(c)}</span>`;
  function calGrid(y, m, cells, o = {}) {
    const N0 = C.daysIn(y, m);
    const off = (new Date(y, m - 1, 1).getDay() + 6) % 7;
    const now = new Date();
    const hol = C.holidays(y);
    let h = `<div class="v-cal">${DSH.map((x) => `<span class="v-dh">${x}</span>`).join('')}`;
    for (let i = 0; i < off; i++) h += '<span></span>';
    for (let d = 1; d <= N0; d++) {
      const c = cells[d] || null;
      const isT = now.getFullYear() === y && now.getMonth() + 1 === m && now.getDate() === d;
      const hd = hol[`${m}-${d}`];
      const flags = o.flags ? o.flags(d) : '';
      h += `<button class="v-day tap ${codeCls(c)}${isT ? ' today' : ''}${o.bad && o.bad(d) ? ' bad' : ''}${o.chg && o.chg(d) ? ' v-chg' : ''}" onclick="${o.act ? o.act(d) : `A.vDay(${y},${m},${d})`}" aria-label="${d} ${esc(c ? def(c).t : 'kayıt yok')}"><i>${d}</i><b>${sym(c)}</b>${hd ? `<em class="hol" title="${esc(hd.t)}"></em>` : ''}${flags}</button>`;
    }
    return h + '</div>';
  }
  function legend(sm) {
    const keys = Object.keys(sm.by).sort((a, b) => codeList().indexOf(a) - codeList().indexOf(b));
    return `<div class="v-leg">${keys.map((k) => `<span>${chip(k)}<b>${sm.by[k]}</b>${esc(def(k).t)}</span>`).join('')}${sm.empty ? `<span>${chip(null)}<b>${sm.empty}</b>Boş</span>` : ''}</div>`;
  }
  const ymLabel = (y, m) => `${AYLAR[m - 1]} ${y}`;
  const curYm = () => {
    // önceki / sonraki ay okları çizelgesi olmayan aylara da gider (boş ay gösterilir, oradan eklenebilir)
    if (ui.ym) return ymParse(ui.ym);
    const n = new Date();
    if (monthOf(n.getFullYear(), n.getMonth() + 1)) return { y: n.getFullYear(), m: n.getMonth() + 1 };
    const keys = Object.keys(V().months).sort();
    return keys.length ? ymParse(keys[keys.length - 1]) : { y: n.getFullYear(), m: n.getMonth() + 1 };
  };
  const ui = { ym: null, imp: null, logYear: new Date().getFullYear() };
  function addLog(kind, ym, items, note) {
    if (!items.length && !note) return;
    V().log.unshift({ at: new Date().toISOString(), kind, ym, items, note: note || '' });
    V().log = V().log.slice(0, 250);
  }

  // =================== ÇİZELGE FOTOĞRAFI ===================
  // Her ayın son eklenen çizelge fotoğrafı saklanır; aynı ay için yeni fotoğraf eklenince eskisi silinir.
  // Uygulamada telefonun dosyalarında, web sürümünde tarayıcının veritabanında (IndexedDB) durur.
  const hasNatImg = () => !!(N && typeof N.saveSheetImg === 'function');
  let imgSeq = 0; const imgWait = {};
  window.__onSheetImg = (id, url) => { const f = imgWait[id]; if (f) { delete imgWait[id]; f(url || null); } };
  function idb() { return new Promise((res, rej) => { try { const r = indexedDB.open('maasHesap.cizelge', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); }
  async function idbDo(mode, fn) { const d = await idb(); return new Promise((res, rej) => { const tx = d.transaction('img', mode); const q = fn(tx.objectStore('img')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }); }
  async function photoSave(ym, dataUrl) {
    try {
      const im = await loadImg(dataUrl);
      const sc = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      const url = cv.toDataURL('image/jpeg', 0.8);
      if (hasNatImg()) nat('saveSheetImg', ym, url.split(',')[1]);
      else await idbDo('readwrite', (os) => os.put(url, ym));
      return true;
    } catch (e) { return false; }
  }
  function photoLoad(ym) {
    if (hasNatImg()) return new Promise((res) => { const id = 'i' + (++imgSeq); const t = setTimeout(() => { delete imgWait[id]; res(null); }, 15000); imgWait[id] = (u) => { clearTimeout(t); res(u); }; nat('loadSheetImg', id, ym); });
    return idbDo('readonly', (os) => os.get(ym)).catch(() => null);
  }
  function photoDel(ym) { if (hasNatImg()) nat('delSheetImg', ym); else idbDo('readwrite', (os) => os.delete(ym)).catch(() => {}); }
  // İki parmakla yakınlaştırma / kaydırma, çift dokunuşla büyütme
  function pinchZoom(box, img) {
    let sc = 1, tx = 0, ty = 0, st0 = null, lastTap = 0;
    const apply = () => { img.style.transform = `translate(${tx}px,${ty}px) scale(${sc})`; box.classList.toggle('zoomed', sc > 1.02); };
    const clamp = () => {
      const bw = box.clientWidth, bh = box.clientHeight, iw = img.offsetWidth * sc, ih = img.offsetHeight * sc;
      tx = iw <= bw ? (bw - iw) / 2 : Math.min(0, Math.max(bw - iw, tx));
      ty = ih <= bh ? (bh - ih) / 2 : Math.min(0, Math.max(bh - ih, ty));
    };
    const fit = () => { sc = 1; tx = 0; ty = 0; clamp(); apply(); };
    const dist2 = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t) => { const r = box.getBoundingClientRect(); return { x: (t[0].clientX + t[1].clientX) / 2 - r.left, y: (t[0].clientY + t[1].clientY) / 2 - r.top }; };
    box.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) { const m = mid(e.touches); st0 = { d: dist2(e.touches), sc, tx, ty, mx: m.x, my: m.y }; }
      else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 280) { const r = box.getBoundingClientRect(); const x = e.touches[0].clientX - r.left, y = e.touches[0].clientY - r.top; if (sc > 1.2) fit(); else { const ns = 2.6; tx = x - (x - tx) * (ns / sc); ty = y - (y - ty) * (ns / sc); sc = ns; clamp(); apply(); } lastTap = 0; return; }
        lastTap = now; st0 = { px: e.touches[0].clientX, py: e.touches[0].clientY, tx, ty };
      }
    }, { passive: true });
    box.addEventListener('touchmove', (e) => {
      if (!st0) return;
      if (e.touches.length === 2 && st0.d) {
        const m = mid(e.touches), ns = Math.max(1, Math.min(6, st0.sc * (dist2(e.touches) / st0.d)));
        tx = m.x - (st0.mx - st0.tx) * (ns / st0.sc); ty = m.y - (st0.my - st0.ty) * (ns / st0.sc); sc = ns;
      } else if (e.touches.length === 1 && st0.px != null) { tx = st0.tx + (e.touches[0].clientX - st0.px); ty = st0.ty + (e.touches[0].clientY - st0.py); }
      clamp(); apply(); e.preventDefault();
    }, { passive: false });
    box.addEventListener('touchend', (e) => { if (!e.touches.length) st0 = null; else if (e.touches.length === 1) st0 = { px: e.touches[0].clientX, py: e.touches[0].clientY, tx, ty }; });
    img.addEventListener('load', fit); if (img.complete) fit();
    box.__zoom = (k) => { const bw = box.clientWidth / 2, bh = box.clientHeight / 2; const ns = k ? Math.min(6, sc * 1.6) : 1; if (!k) { fit(); return; } tx = bw - (bw - tx) * (ns / sc); ty = bh - (bh - ty) * (ns / sc); sc = ns; clamp(); apply(); };
  }
  // Çizelge tablosu: herkesin günlük vardiyası ve toplamları; kullanıcının satırı ayrı renkte
  const r0 = (cells) => Object.values(cells || {});
  function tableHtml(ym) {
    const p = ymParse(ym); const r = V().months[ym]; const N0 = C.daysIn(p.y, p.m);
    const hol = C.holidays(p.y);
    const now = new Date(); const todayD = now.getFullYear() === p.y && now.getMonth() + 1 === p.m ? now.getDate() : 0;
    const people = [{ n: titleCase(myName()) || 'Sen', c: r.cells, me: true, role: V().meRole || '' }, ...(r.team || []).map((x) => ({ n: x.n, c: x.c, role: x.role, boss: x.boss }))];
    const ord = (x) => (isBoss(x) ? 0 : x.role === 'Vardiya Amiri' ? 1 : x.role === 'Sabit' ? 2 : 3);
    const GRP = ['Yönetim', 'Vardiya amirleri', 'Sabit gündüz', 'Personel'];
    people.sort((a, b) => ord(a) - ord(b) || a.n.localeCompare(b.n, 'tr'));
    const cnt = (c) => { const o = { g: 0, n: 0, t3: 0, off: 0, iz: 0 }; for (let d = 1; d <= N0; d++) { const k = c[d]; if (!k) continue; const q = gn(k); if (q.g || q.n || q.t3) { o.g += q.g; o.n += q.n; o.t3 += q.t3; } else if (def(k).kind === 'off') o.off++; else o.iz++; } return o; };
    const colCls = (d) => { const x = new Date(p.y, p.m - 1, d); return `${(x.getDay() + 6) % 7 >= 5 ? ' we' : ''}${hol[`${p.m}-${d}`] ? ' hl' : ''}${d === todayD ? ' td' : ''}`; };
    let h = `<div class="v-tbl-wrap"><table class="v-tbl"><thead><tr><th class="nm"><span>Personel</span><small>${people.length} kişi</small></th>`;
    for (let d = 1; d <= N0; d++) { const x = new Date(p.y, p.m - 1, d); h += `<th class="dc${colCls(d)}"><small>${DSH[(x.getDay() + 6) % 7]}</small><b>${d}</b></th>`; }
    h += `<th class="sm s1">Gündüz</th><th class="sm s2">Gece</th><th class="sm s3">Sabit</th><th class="sm iz">İzin</th><th class="sm tot">Toplam</th></tr></thead><tbody>`;
    const dayTot = Array.from({ length: N0 + 1 }, () => ({ g: 0, n: 0 }));
    let lastG = -1;
    for (const x of people) {
      const g = ord(x);
      if (g !== lastG) { h += `<tr class="grp"><th class="nm">${GRP[g]}</th><td colspan="${N0 + 5}"></td></tr>`; lastG = g; }
      const o = cnt(x.c);
      h += `<tr class="${x.me ? 'me' : ''}"><th class="nm"><b>${esc(x.n)}${x.me ? ' <em>Sen</em>' : ''}</b>${x.role ? `<small>${esc(x.role)}</small>` : ''}</th>`;
      for (let d = 1; d <= N0; d++) {
        const k = x.c[d] || '';
        { const q = gn(k); dayTot[d].g += q.g + q.t3; dayTot[d].n += q.n; }
        h += `<td class="dc${colCls(d)}">${k ? `<i class="${codeCls(k)}">${esc(short(k))}</i>` : '<i class="k-empty">·</i>'}</td>`;
      }
      h += `<td class="sm s1">${o.g || '–'}</td><td class="sm s2">${o.n || '–'}</td><td class="sm s3">${o.t3 || '–'}</td><td class="sm iz">${o.off + o.iz || '–'}</td><td class="sm tot"><b>${o.g + o.n + o.t3}</b></td></tr>`;
    }
    h += `</tbody><tfoot><tr><th class="nm">Gündüz çalışan</th>${dayTot.slice(1).map((t, i) => `<td class="dc${colCls(i + 1)}">${t.g}</td>`).join('')}<td colspan="5"></td></tr><tr><th class="nm">Gece çalışan</th>${dayTot.slice(1).map((t, i) => `<td class="dc${colCls(i + 1)}">${t.n}</td>`).join('')}<td colspan="5"></td></tr></tfoot></table></div>`;
    return h;
  }
  function chartView(ym) {
    const p = ymParse(ym);
    const rec = V().months[ym];
    const tab = ui.chartTab || (rec && rec.photo ? 'photo' : 'table');
    let h = topBar(ymLabel(p.y, p.m), { back: true, over: 'Çizelge', actions: tab === 'photo' ? iconBtn('add', 'A.vZoom(1)', 'Büyüt', 'soft') + iconBtn('reset', 'A.vZoom(0)', 'Sığdır', 'soft') : '' });
    h += `<div class="v-tabbar"><div class="seg2"><button class="tap${tab === 'photo' ? ' on' : ''}" onclick="A.vChartTab('photo')">Çizelge fotoğrafı</button><button class="tap${tab === 'table' ? ' on' : ''}" onclick="A.vChartTab('table')">Çizelge tablosu</button></div></div>`;
    if (!rec) return h + '<p class="foot">Bu ay için çizelge yok.</p>';
    if (tab === 'table') {
      const used = [...new Set([r0(rec.cells), ...(rec.team || []).map((x) => r0(x.c))].flat())].filter(Boolean);
      const leg = used.sort((a, b) => codeList().indexOf(a) - codeList().indexOf(b)).map((k) => `<span><i class="${codeCls(k)}">${esc(short(k))}</i>${esc(def(k).t)}</span>`).join('');
      return h + `<div class="v-tleg">${leg}<span><i class="k-hl"></i>Resmî tatil</span></div>` + tableHtml(ym) + `<p class="foot">Senin satırın vurgulu gösterilir, bugünün sütunu çerçevelidir. Toplam = gündüz + gece + sabit günleri. Tabloyu sağa sola ve yukarı aşağı kaydırabilirsin.</p>`;
    }
    setTimeout(async () => {
      const box = document.getElementById('v_ph'); if (!box) return;
      const url = await photoLoad(ym);
      if (!document.getElementById('v_ph')) return;
      if (!url) { box.innerHTML = `<div class="empty">${tile('event', 'gray')}<b>Fotoğraf bulunamadı</b><span>Bu ayın çizelgesini yeniden eklersen fotoğrafı da saklanır.</span></div>`; return; }
      box.innerHTML = `<img src="${url}" alt="${esc(ymLabel(p.y, p.m))} çizelgesi">`;
      pinchZoom(box, box.querySelector('img'));
    }, 20);
    return h + `<div class="v-ph" id="v_ph"><div class="spin"></div></div>`
      + `<p class="foot">İki parmakla büyütüp küçültebilir, çift dokunarak yakınlaştırabilirsin. ${rec.photo ? `${new Date(rec.photo.at).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} tarihinde eklendi. ` : ''}Aynı ay için yeni çizelge eklediğinde bu fotoğraf otomatik olarak yenisiyle değişir.</p>`;
  }

  // =================== ANA EKRAN ===================
  const withChips = (list, code) => list.map((p) => `<span>${esc(p.n)}${p.c !== code ? ` <em>${esc(p.c)}</em>` : ''}</span>`).join('');
  function heroTxt(S, now) {
    if (S.cur) return { big: `${S.cur.def.t} vardiyasındasın`, sub: `${saatDe(S.cur.end)} bitiyor · ${dur(S.cur.end - now)} kaldı`, cap: 'Şu an' };
    if (S.todayCode && def(S.todayCode).kind !== 'shift') return { big: def(S.todayCode).t, sub: S.next ? `Sonraki: ${dayWord(S.next.start, now)} ${label(S.next.code)}` : '', cap: 'Bugün' };
    if (S.next) return { big: `${dayWord(S.next.start, now)} ${S.next.def.t.toLocaleLowerCase('tr-TR')}`, sub: `${saatDe(S.next.start)} başlıyor · ${dur(S.next.start - now)} sonra`, cap: 'Sıradaki' };
    return { big: 'Yaklaşan vardiya yok', sub: 'Yeni ayın çizelgesini ekleyebilirsin', cap: 'Bugün' };
  }
  // Vardiya başlayınca, bitince ya da gün değişince sayfa kendiliğinden yenilenir; kalan süre her dakika güncellenir
  let durum = '';
  const durumK = (S, now) => `${now.toDateString()}|${S.cur ? S.cur.start.getTime() : ''}|${S.next ? S.next.start.getTime() : ''}`;
  function tazele() {
    if (document.hidden || ui.tab !== 'shift' || (ui.stacks.shift || []).length || document.querySelector('.sheet')) return;
    const now = new Date(), S = status(now);
    if (durum && durum !== durumK(S, now)) { X.rerender(); return; }
    const el = document.querySelector('#main .v-sub'); if (el) el.textContent = heroTxt(S, now).sub;
  }
  function view() {
    const { y, m } = curYm();
    const rec = monthOf(y, m);
    const now = new Date();
    const S = status(now);
    const nm = myName();
    durum = durumK(S, now);
    let h = topBar('Vardiyalarım', { over: nm || 'Nöbet çizelgen', actions: iconBtn('add', 'A.vAdd()', 'Çizelge ekle', 'soft') + (rec ? iconBtn('more', `A.vMore(this,${y},${m})`, 'Diğer', 'soft') : '') });
    if (!nm) h += card(row({ icon: 'person', color: 'gold', title: 'Adını soyadını yaz', sub: 'Çizelgede seni bulabilmem için gerekli', act: 'A.vName()' }));
    // alarmın çalmayacağı durumlar ve çizelgenin bitmek üzere olması
    const uy = engeller(), sa = Object.keys(V().months).length ? sonAlarm() : null;
    if (sa && sa.ay && sa.kalan <= 7) uy.push({ icon: 'event', color: 'gold', t: sa.at ? `Son alarmın ${gunAy(sa.at)}` : 'Kurulu alarmın yok', s: `Devamı için ${sa.ay} çizelgesini ekle.`, act: 'A.vAdd()' });
    h += uyariKart(uy);
    // Bugün / sıradaki vardiya
    if (Object.keys(V().months).length) {
      const { big, sub, cap } = heroTxt(S, now);
      const nx = S.list.filter((x) => new Date(x.y, x.m - 1, x.d) >= new Date(now.getFullYear(), now.getMonth(), now.getDate())).slice(0, 7);
      h += `<section class="hero v-hero"><div class="hero-top"><span class="pill static">${ic('event')}<span>${esc(cap)}</span></span></div>`
        + `<div class="v-big">${esc(big)}</div><div class="v-sub">${esc(sub)}</div>`
        + (nx.length ? `<div class="v-week">${nx.map((x) => { const dt = new Date(x.y, x.m - 1, x.d); return `<div><span>${DSH[(dt.getDay() + 6) % 7]}</span>${symChip(x.code)}<em>${x.d}</em></div>`; }).join('')}</div>` : '') + '</section>';
    }
    // Ay seçimi (sade)
    h += `<div class="v-mbar">${iconBtn('chevL', 'A.vShift(-1)', 'Önceki ay', 'soft2')}<button class="tap v-mlab" onclick="A.vPickMonth()"><b>${esc(ymLabel(y, m))}</b>${ic('expand')}</button>${iconBtn('chevR', 'A.vShift(1)', 'Sonraki ay', 'soft2')}</div>`;
    if (!rec) {
      h += `<div class="card"><div class="empty">${tile('event', 'blue')}<b>${esc(ymLabel(y, m))} çizelgesi yok</b><span>Nöbet çizelgesinin fotoğrafını ekle; vardiyaların takvime işlenir, maaşın hesaplanır.</span>`
        + `<div class="btn-row">${btn('Fotoğraftan ekle', 'A.vAdd()', 'primary', 'upload')}</div><button class="v-link tap" onclick="A.vManual(${y},${m})">Elle doldur</button></div></div>` + persKart();
      return h;
    }
    const sm = summary(y, m);
    h += `<div class="card v-calcard">${calGrid(y, m, rec.cells, { flags: (d) => (rec.edited && rec.edited[d] ? '<em class="ed"></em>' : '') + (rec.fm && rec.fm[d] ? '<em class="fmb">FM</em>' : '') + (V().swaps.some((x) => x.ym === ymKey(y, m) && x.d === d) ? '<em class="swp"></em>' : '') })}`
      + `<div class="v-count"><span class="c-g">${ic('sun')}<b>${sm.g}</b> gündüz</span><span class="c-n">${ic('moon')}<b>${sm.n}</b> gece</span>${sm.t3 ? `<span><b>${sm.t3}</b> 3. vardiya</span>` : ''}<span><b>${sm.off}</b> OFF</span>${[...turler(sm, 'izin'), ...turler(sm, 'none')].map(([t, n]) => `<span><b>${n}</b> ${esc(t.toLocaleLowerCase('tr-TR'))}</span>`).join('')}</div></div>`;
    // Maaş: Hesapla sayfasındaki rakamın aynısı
    const P = projection(y, m);
    if (P.elle || !X.draftOf(y, m)) setTimeout(() => autoSync(false), 0);
    h += '<div class="gap"></div>' + card(
      row({ lead: `<span class="tile green hi">${ic('wallet')}</span>`, title: `${tl(P.T.final)} ₺`, sub: `${AYLAR[m - 1]} tahmini net${P.elle ? ' · elle değiştirildi' : ''}`, act: `A.vGoCalc(${y},${m})`, cls: 'v-pay' }),
      ...(sm.hol.length ? [row({ icon: 'star', color: 'gold', title: `Bayram mesaisi ${num(sm.bayram)} saat`, act: `A.vBayram(${y},${m})` })] : []),
    );
    // Ekip: vardiyadaysan şu anki, değilsen sıradaki vardiyanın ekibi (bitmiş vardiyanın ekibi gösterilmez)
    const vt = S.cur || S.next, tm = vt ? teamOn(vt.y, vt.m, vt.d) : null;
    if (tm) h += secH(S.cur ? 'Şu an çalıştığın ekip' : ekipT(vt.start, now), `<em>${esc(label(tm.code))}</em>`) + card(`<div class="v-team"><div>${tm.list.length ? tm.list.map((p) => `<span>${esc(p.n)}${p.c !== tm.code ? ` <em>${p.c === '3' ? '07–17' : esc(p.c)}</em>` : ''}</span>`).join('') : '<span class="none">Aynı saatlerde başka kimse yok</span>'}</div></div>`);
    // Araçlar
    const k = ymKey(y, m), lb = leaveBalance();
    const T4 = [['event', 'Çizelge', `A.push('v_chart','${k}')`, 'blue'], ...(rec.team && rec.team.length ? [['person', 'Ekip', `A.push('v_team','${k}')`, 'purple']] : []),
      ['beach', lb ? `${lb.left} gün izin` : 'Yıllık izin', "A.push('v_leave')", 'green'], ['share', 'Paylaş', `A.vExport(${y},${m})`, 'teal']];
    h += `<div class="qa v-qa n${T4.length}">${T4.map(([i, t, a, c]) => `<button class="qa-b tap" onclick="${a}">${tile(i, c)}<span>${esc(t)}</span></button>`).join('')}</div>` + persKart();
    if (!C.hasDini(y)) h += `<p class="foot">${y} yılının dini bayram tarihleri uygulamada yok.</p>`;
    else if (C.diniTahmin(y) && Object.values(C.holidays(y)).some((q) => q.m === m && /Ramazan|Kurban/.test(q.t))) h += `<p class="foot">${y} dini bayram tarihleri önceden hesaplandı; Diyanet takvimi açıklanınca bir gün değişebilir.</p>`;
    return h;
  }
  const overlaps = (a, b) => { const ta = times(a), tb = times(b); return !!(ta && tb && ta.s < tb.e && tb.s < ta.e); };
  const isMe = (n) => { const me = myName(); return !!(me && C.nameScore(me, String(n).split(/\s+/).map((w) => C.up(w).replace(/[^A-Z]/g, '')).filter(Boolean)) >= 0.72); };
  // Aynı saatlerde çalışan arkadaşlar (gündüzde 07:00–17:00 çalışan sabitler de görünür)
  function teamOn(y, m, d) {
    const r = monthOf(y, m);
    const code = r && r.cells[d];
    if (!r || !code || def(code).kind !== 'shift' || !r.team || !r.team.length) return null;
    const list = r.team.filter((p) => p.c && p.c[d] && !isMe(p.n) && overlaps(code, p.c[d])).map((p) => ({ n: p.n + roleTag(p), c: p.c[d] }));
    list.sort((a, b) => (a.c === code ? 0 : 1) - (b.c === code ? 0 : 1));
    return { code, list };
  }
  function leaveUsed(y) {
    let used = 0;
    for (const k of Object.keys(V().months)) { const p = ymParse(k); if (p.y !== y) continue; const r = V().months[k]; for (const d of Object.keys(r.cells)) if (r.cells[d] === 'Yİ') used++; }
    return used;
  }
  // ----- Yıllık izin -----
  // Dönem: yenilenme tarihinden (çoğunlukla işe giriş yıldönümü) bir sonraki yenilenmeye kadar.
  // Hak: elle girilir ya da işe giriş tarihine göre İş Kanunu'nun alt sınırlarıyla bulunur
  // (1–5 yıl 14 gün, 5–15 yıl 20 gün, 15 yıl ve üstü 26 gün; 18 yaş altı ve 50 yaş üstü en az 20 gün).
  const ymd = (dt) => `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
  const parseYmd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  function leaveCfg() {
    const L = V().leave2;
    if (!Array.isArray(L.codes) || !L.codes.length) L.codes = ['Yİ'];
    if (!L.mode) L.mode = L.start ? 'auto' : 'manual';
    return L;
  }
  function leavePeriod(now = new Date()) {
    const L = leaveCfg();
    const st = parseYmd(L.start);
    const md = L.mode === 'auto' && st ? [st.getMonth() + 1, st.getDate()] : String(L.renew || '01-01').split('-').map(Number);
    let start = new Date(now.getFullYear(), (md[0] || 1) - 1, md[1] || 1);
    if (start > now) start = new Date(now.getFullYear() - 1, (md[0] || 1) - 1, md[1] || 1);
    const end = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
    return { start, end, key: ymd(start) };
  }
  function seniority(now = new Date()) {
    const st = parseYmd(leaveCfg().start); if (!st) return null;
    let y = now.getFullYear() - st.getFullYear();
    if (now.getMonth() < st.getMonth() || (now.getMonth() === st.getMonth() && now.getDate() < st.getDate())) y--;
    return Math.max(0, y);
  }
  function autoEntitlement() {
    const L = leaveCfg(); const y = seniority();
    if (y == null) return null;
    let d = y < 1 ? 0 : y < 5 ? 14 : y < 15 ? 20 : 26;
    if (L.age50 && y >= 1) d = Math.max(d, 20);
    return d;
  }
  function leaveBalance() {
    const L = leaveCfg();
    const base = L.mode === 'auto' ? autoEntitlement() : Number(L.total) || 0;
    if (base == null || (!(base > 0) && !(L.carry > 0))) return null;
    const P = leavePeriod();
    const same = L.priorFor === P.key;
    const prior = same ? Number(L.prior) || 0 : 0;
    const carry = same ? Number(L.carry) || 0 : 0;
    const extra = same ? Number(L.extra) || 0 : 0;
    const days = [];
    for (const k of Object.keys(V().months).sort()) {
      const p = ymParse(k); const r = V().months[k];
      for (const d of Object.keys(r.cells).map(Number).sort((a, b) => a - b)) {
        if (!L.codes.includes(r.cells[d])) continue;
        const dt = new Date(p.y, p.m - 1, d); if (dt >= P.start && dt < P.end) days.push(dt);
      }
    }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const past = days.filter((d) => d <= today).length, planned = days.length - past;
    const total = base + carry + extra;
    const used = prior + days.length;
    return { base, carry, extra, total, prior, inApp: days.length, past, planned, days, used, left: Math.max(0, total - used), over: Math.max(0, used - total), start: P.start, end: P.end, key: P.key, seniority: seniority(), auto: L.mode === 'auto' };
  }
  const fmtD = (dt) => dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  // Kalan iznin halka göstergesi (yalnız ekranda; hesapla ilgisi yok)
  function leaveRing(B, size = 116) {
    const pct = B.total > 0 ? Math.min(1, B.used / B.total) : 0;
    const R = 46, Cc = 2 * Math.PI * R;
    return `<svg class="v-ring" viewBox="0 0 108 108" width="${size}" height="${size}" aria-hidden="true"><circle cx="54" cy="54" r="${R}" class="bg"/><circle cx="54" cy="54" r="${R}" class="fg${B.over ? ' over' : ''}" stroke-dasharray="${(Cc * pct).toFixed(1)} ${Cc.toFixed(1)}" transform="rotate(-90 54 54)"/><text x="54" y="52" class="n">${B.left}</text><text x="54" y="70" class="t">gün kaldı</text></svg>`;
  }
  function leaveCard(link) {
    const B = leaveBalance();
    if (!B) return card(row({ icon: 'beach', color: 'green', title: 'Yıllık izin hakkını ayarla', sub: 'Hak, yenilenme tarihi, devreden ve daha önce kullandığın günler', act: 'A.vLeaveSet()' }));
    return `<div class="card v-lcard${link ? ' tap' : ''}"${link ? ` onclick="A.push('v_leave')"` : ''}>${leaveRing(B, link ? 96 : 116)}<div class="v-lc-t"><b>${B.left} gün yıllık iznin var</b><span>${fmtD(B.start).replace(/ \d{4}$/, '')} – ${fmtD(new Date(B.end.getTime() - 86400000))}</span>`
      + `<div class="v-lbar"><i style="width:${B.total ? Math.min(100, (B.used / B.total) * 100).toFixed(1) : 0}%"></i></div>`
      + `<div class="v-lst"><span><b>${B.total}</b>hak</span><span><b>${B.used}</b>kullanılan</span>${B.planned ? `<span><b>${B.planned}</b>planlı</span>` : ''}<span class="pos"><b>${B.left}</b>kalan</span></div></div>${link ? '<span class="chev">' + ic('chevR') + '</span>' : ''}</div>`;
  }

  // =================== İÇE AKTARMA ===================
  function needName() {
    if (myName()) return Promise.resolve(myName());
    return textS({ icon: 'person', color: 'gold', title: 'Çizelgedeki adın', text: 'Çizelgede yazdığı gibi adını ve soyadını yaz. Satırın bu ada göre bulunur.', label: 'Ad soyad', value: st().profile.name || '', ph: 'Örn. Mehmet Yılmaz', validate: (v) => (v.trim().length < 3 ? 'Adını ve soyadını yaz.' : null) })
      .then((v) => { if (v) { V().name = v; X.persist(); } return v; });
  }
  let busy = null;
  function showBusy(t) {
    hideBusy();
    busy = document.createElement('div'); busy.className = 'v-busy';
    busy.innerHTML = `<div><div class="spin"></div><b>${esc(t)}</b><div class="v-prog" hidden><i></i></div><span>Yazılar telefonda okunuyor, internete gönderilmiyor.</span></div>`;
    document.body.appendChild(busy);
    nat('keepOn', true);
    busyText = (x, pct) => {
      const b = busy && busy.querySelector('b'); if (b) b.textContent = x;
      const pg = busy && busy.querySelector('.v-prog');
      if (pg && pct != null) { pg.hidden = false; pg.firstChild.style.width = `${Math.round(Math.min(1, pct) * 100)}%`; }
    };
  }
  window.__vOcrProg = (f) => { if (busyText) busyText(`Çizelge okunuyor… ${Math.round(Math.min(1, +f || 0) * 100)}%`, +f || 0); };
  function hideBusy() { if (busy) { busy.remove(); busy = null; nat('keepOn', false); } }
  async function add() {
    const nm = await needName();
    if (!nm) return;
    const opts = NATIVE ? [{ v: 'camera', t: 'Fotoğraf çek' }, { v: 'library', t: 'Galeriden seç' }] : [{ v: 'web', t: 'Fotoğraf seç ya da çek' }];
    const r = await sheet({ icon: 'upload', color: 'blue', title: 'Çizelge fotoğrafı', text: 'Çizelgenin tamamı görünsün; mümkünse düz, net ve parlamasız çek. Ekrandan çekiyorsan telefonu ekrana paralel tut.',
      content: `<div class="opts">${opts.map((o, i) => `<button class="opt tap" data-o="${i}"><span>${ic(o.v === 'library' ? 'list' : 'upload')}${esc(o.t)}</span></button>`).join('')}</div>`,
      init: (box, fire, close) => box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { haptic(); close(+b.dataset.o); })) });
    if (!(r.v >= 0)) return;
    const src = opts[r.v].v;
    if (src === 'web') return webPick();
    if (V().crop && N && typeof N.pickImage === 'function') {
      nat('pickImage', src);
      return;
    }
    nat('scanSheet', src);
  }
  // Telefonun gönderdiği sonuçlar. Baştan kurulur: kamera açıkken uygulama bellekten atılıp yeniden açılırsa da fotoğraf işlenir.
  window.__onOcrStart = () => showBusy('Çizelge okunuyor…');
  window.__onOcr = (res) => { hideBusy(); onOcr(typeof res === 'string' ? JSON.parse(res) : res); };
  window.__onPicked = async (r) => {
    const o = typeof r === 'string' ? JSON.parse(r) : r;
    if (!o || !o.ok) { if (o && o.err && o.err !== 'cancel') alertS('Fotoğraf alınamadı', o.err, 'info', 'red'); return; }
    const out = await cropUI('data:image/jpeg;base64,' + o.b64);
    if (!out) return;
    showBusy('Çizelge okunuyor…');
    nat('scanImage', out.split(',')[1]);
  };
  // Web (PWA) sürümü: metin tanıma tarayıcıda Tesseract ile yapılır (yalnızca ilk kullanımda indirilir)
  function webPick() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      showBusy('Çizelge okunuyor… (ilk seferde biraz sürebilir)');
      try {
        let img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(f); });
        if (V().crop) {
          hideBusy();
          const c0 = document.createElement('canvas'); const s0 = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)); c0.width = Math.round(img.naturalWidth * s0); c0.height = Math.round(img.naturalHeight * s0); c0.getContext('2d').drawImage(img, 0, 0, c0.width, c0.height);
          const out = await cropUI(c0.toDataURL('image/jpeg', 0.92)); if (!out) return;
          img = await loadImg(out);
          showBusy('Çizelge okunuyor… (ilk seferde biraz sürebilir)');
        }
        const sc = Math.min(3, Math.max(1, 2400 / img.naturalWidth));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
        const g = cv.getContext('2d'); g.filter = 'grayscale(1) contrast(1.35)'; g.drawImage(img, 0, 0, cv.width, cv.height);
        if (!window.Tesseract) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = res; s.onerror = () => rej(new Error('Metin tanıma indirilemedi. İnternet bağlantını kontrol et.')); document.head.appendChild(s); });
        const w = await window.Tesseract.createWorker('tur');
        await w.setParameters({ tessedit_pageseg_mode: '11' });
        const { data } = await w.recognize(cv);
        await w.terminate();
        const words = (data.words || []).filter((x) => x.confidence > 15).map((x) => ({ t: x.text, x: x.bbox.x0, y: x.bbox.y0, w: x.bbox.x1 - x.bbox.x0, h: x.bbox.y1 - x.bbox.y0 }));
        const th = document.createElement('canvas'); const ts = Math.min(1, 1600 / cv.width); th.width = Math.round(cv.width * ts); th.height = Math.round(cv.height * ts);
        th.getContext('2d').drawImage(img, 0, 0, th.width, th.height);
        hideBusy();
        onOcr({ ok: true, words, w: cv.width, h: cv.height, img: th.toDataURL('image/jpeg', 0.7) });
      } catch (e) { hideBusy(); alertS('Okunamadı', (e && e.message) || 'Fotoğraf okunamadı.', 'info', 'red'); }
    };
    inp.click();
  }
  // ----- Kırpma ekranı: köşelerden sürükleyerek okunacak alanı seç -----
  function cropUI(src) {
    return new Promise(async (done) => {
      let img; try { img = await loadImg(src); } catch (e) { done(null); return; }
      const ov = document.createElement('div'); ov.className = "v-cropui";
      ov.innerHTML = `<div class="v-cu-top"><button class="tap" data-x="0">Vazgeç</button><b>Çizelgeyi kırp</b><button class="tap pri" data-x="1">Kullan</button></div><div class="v-cu-st"><div class="v-cu-in"><img alt=""><div class="v-cu-box"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i></div></div></div><p>Köşeleri sürükleyerek yalnızca tabloyu bırak. Kenar boşlukları okumayı zorlaştırır.</p><div class="v-cu-bt"><button class="tap" data-r="-1">${ic('reset')} Sola döndür</button><button class="tap" data-r="all">Tümü</button></div>`;
      document.body.appendChild(ov);
      let rot = 0; let cur = img;
      const im = ov.querySelector('img'), box = ov.querySelector('.v-cu-box'), wrap = ov.querySelector('.v-cu-in'), st = ov.querySelector('.v-cu-st');
      let R = { x: 0.03, y: 0.03, w: 0.94, h: 0.94 };
      const layout = () => {
        const W = st.clientWidth - 24, H = st.clientHeight - 24; const iw = cur.naturalWidth || cur.width, ih = cur.naturalHeight || cur.height;
        const k = Math.min(W / iw, H / ih); wrap.style.width = Math.round(iw * k) + 'px'; wrap.style.height = Math.round(ih * k) + 'px';
        draw();
      };
      const draw = () => { box.style.left = R.x * 100 + '%'; box.style.top = R.y * 100 + '%'; box.style.width = R.w * 100 + '%'; box.style.height = R.h * 100 + '%'; };
      const setImg = (c) => { cur = c; im.src = c.toDataURL ? c.toDataURL('image/jpeg', 0.9) : c.src; im.onload = layout; };
      setImg(img);
      let drag = null;
      const pt = (e) => { const b = wrap.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; return { x: (t.clientX - b.left) / b.width, y: (t.clientY - b.top) / b.height }; };
      const down = (e) => { const h = e.target.dataset && e.target.dataset.h; const p = pt(e); drag = { h: h || (e.target === box ? 'move' : null), p, r: { ...R } }; if (!drag.h) drag = null; else e.preventDefault(); };
      const move = (e) => {
        if (!drag) return; e.preventDefault();
        const p = pt(e); const dx = p.x - drag.p.x, dy = p.y - drag.p.y; const r = { ...drag.r }; const MIN = 0.08;
        if (drag.h === 'move') { r.x = Math.min(1 - r.w, Math.max(0, r.x + dx)); r.y = Math.min(1 - r.h, Math.max(0, r.y + dy)); }
        else {
          if (drag.h.includes('w')) { const nx = Math.min(r.x + r.w - MIN, Math.max(0, r.x + dx)); r.w += r.x - nx; r.x = nx; }
          if (drag.h.includes('e')) r.w = Math.min(1 - r.x, Math.max(MIN, r.w + dx));
          if (drag.h.includes('n')) { const ny = Math.min(r.y + r.h - MIN, Math.max(0, r.y + dy)); r.h += r.y - ny; r.y = ny; }
          if (drag.h.includes('s')) r.h = Math.min(1 - r.y, Math.max(MIN, r.h + dy));
        }
        R = r; draw();
      };
      const up = () => { drag = null; };
      wrap.addEventListener('touchstart', down, { passive: false }); wrap.addEventListener('mousedown', down);
      window.addEventListener('touchmove', move, { passive: false }); window.addEventListener('mousemove', move);
      window.addEventListener('touchend', up); window.addEventListener('mouseup', up);
      const onR = () => layout(); window.addEventListener('resize', onR);
      const finish = (v) => {
        window.removeEventListener('touchmove', move); window.removeEventListener('mousemove', move); window.removeEventListener('touchend', up); window.removeEventListener('mouseup', up); window.removeEventListener('resize', onR);
        ov.remove(); done(v);
      };
      ov.querySelector('[data-x="0"]').onclick = () => { haptic(); finish(null); };
      ov.querySelector('[data-r="all"]').onclick = () => { haptic(); R = { x: 0, y: 0, w: 1, h: 1 }; draw(); };
      ov.querySelector('[data-r="-1"]').onclick = () => {
        haptic(); rot = (rot + 270) % 360;
        const iw = cur.naturalWidth || cur.width, ih = cur.naturalHeight || cur.height;
        const c = document.createElement('canvas'); c.width = ih; c.height = iw; const g = c.getContext('2d');
        g.translate(0, iw); g.rotate(-Math.PI / 2); g.drawImage(cur, 0, 0);
        R = { x: R.y, y: 1 - R.x - R.w, w: R.h, h: R.w };
        setImg(c);
      };
      ov.querySelector('[data-x="1"]').onclick = () => {
        haptic();
        const iw = cur.naturalWidth || cur.width, ih = cur.naturalHeight || cur.height;
        const sx = Math.round(R.x * iw), sy = Math.round(R.y * ih), sw = Math.max(8, Math.round(R.w * iw)), sh = Math.max(8, Math.round(R.h * ih));
        const c = document.createElement('canvas'); c.width = sw; c.height = sh; c.getContext('2d').drawImage(cur, sx, sy, sw, sh, 0, 0, sw, sh);
        finish(c.toDataURL('image/jpeg', 0.92));
      };
    });
  }
  // ----- İkinci okuma: her hücre tek tek, büyütülüp ayrı ayrı okunur; okunamayanlar aynı fotoğraftaki
  //       benzer hücrelerle karşılaştırılır (1, 2, 3, OFF şekilleri fotoğrafın kendisinden öğrenilir) -----
  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
  // ===== Tablo ızgarası: çizelgenin yatay ve dikey çizgileri bulunur (OpenCV'deki uyarlamalı eşik + morfolojik
  // çizgi ayıklama + eğiklik araması yöntemiyle, uygulamanın kendi kodunda; internetsiz, her iki telefonda aynı).
  // Sonuç okunan yazılarla aynı birimdedir: h = yatay çizgilerin y'si, v = dikey çizgilerin x'i (açı a'ya göre düzeltilmiş)
  // OpenCV (opencv.js 4.10, uygulamanın içinde; internetsiz). İlk çizelge okumada bir kez yüklenir.
  let cvP = null;
  function loadCV() {
    if (cvP) return cvP;
    cvP = new Promise((resolve) => {
      // (opencv.js modülü kendisi "then" içerir; Promise'e öyle verilirse sonsuz döngü olur: kutuya konur)
      const done = (m) => resolve({ m: m && m.Mat ? m : null });
      const ready = () => {
        const c = window.cv;
        if (!c) return done(null);
        if (c.Mat) return done(c);
        if (typeof c.then === 'function') return c.then((m) => { try { delete m.then; } catch (e) { /* */ } window.cv = m; done(m); }, () => done(null));
        c.onRuntimeInitialized = () => done(window.cv);
      };
      if (window.cv) return ready();
      const sc = document.createElement('script');
      sc.src = 'opencv.js'; sc.async = true;
      sc.onload = ready; sc.onerror = () => done(null);
      document.head.appendChild(sc);
      setTimeout(() => done(window.cv && window.cv.Mat ? window.cv : null), 25000);
    });
    return cvP;
  }
  // ===== Perspektif düzeltme =====
  // Ekran hafif yandan çekilince satırlar ve sütunlar birbirine paralel kalmaz; tek açıyla düzeltmek yetmez.
  // Tablo çizgilerinin eğimi sayfa boyunca doğrusal değişir kabul edilir (yatay: m0 + m1·y, dikey: n0 + n1·x), çizgilerin
  // en keskin üst üste bindiği değerler aranır; fotoğraf ve okunan yazılar bu ölçüye göre düzleştirilir.
  async function rectify(res) {
    const P = await findGrid(res, true); if (!P) return res;
    const ocv = (await loadCV()).m; if (!ocv) return res;
    const { hp, vp, W, H, k, s0, img } = P;
    // noktalar (u: çizgi boyunca, v: çizgiye dik), ortaya göre
    const pts = (arr, hor) => { const n = arr.length / 2, st = Math.max(1, Math.floor(n / 12000)), o = []; for (let i = 0; i < n; i += st) { const x = arr[i * 2] - W / 2, y = arr[i * 2 + 1] - H / 2; o.push(hor ? x : y, hor ? y : x); } return o; };
    const fit = (q, L) => {
      const half = L / 2, hist = new Float64Array(L * 2 + 8);
      // çizgi v = c + (m0 + m1·c/half)·u  =>  c ≈ (v - m0·u) / (1 + m1·u/half)
      const sc = (m0, m1) => { hist.fill(0); for (let i = 0; i < q.length; i += 2) { const c = (q[i + 1] - m0 * q[i]) / (1 + (m1 * q[i]) / half) + L; if (c >= 0 && c < hist.length - 1) { const f = Math.floor(c); hist[f] += 1 - (c - f); hist[f + 1] += c - f; } } let t = 0; for (const v of hist) t += v * v; return t; };
      let b = [0, 0], bs = sc(0, 0); const base = bs;
      for (let a = -0.06; a <= 0.0601; a += 0.003) for (let c = -0.05; c <= 0.0501; c += 0.005) { const v = sc(a, c); if (v > bs) { bs = v; b = [a, c]; } }
      for (const st of [0.001, 0.0004, 0.00015]) { let go = true, it = 0; while (go && it++ < 40) { go = false; for (const [da, dc] of [[st, 0], [-st, 0], [0, st * 2], [0, -st * 2], [st, st], [-st, -st], [st, -st], [-st, st]]) { const v = sc(b[0] + da, b[1] + dc); if (v > bs) { bs = v; b = [b[0] + da, b[1] + dc]; go = true; } } } }
      return { m0: b[0], m1: b[1], gain: bs / base };
    };
    const h = fit(pts(hp, true), H), v = fit(pts(vp, false), W);
    // düz tablodaki (X, Y) noktasının fotoğraftaki yeri: iki çizginin kesişimi
    const at = (X, Y) => { const mh = h.m0 + (h.m1 * Y) / (H / 2), mv = v.m0 + (v.m1 * X) / (W / 2); const x = (X + mv * Y) / (1 - mv * mh); return [x, Y + mh * x]; };
    const cr = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], q = cr.map(([x, y]) => at(x, y));
    const mv = Math.max(...q.map((p, i) => Math.hypot(p[0] - cr[i][0], p[1] - cr[i][1])));
    window.__vrect = { h, v, mv: Math.round(mv), W, H };
    // paralellik zaten iyiyse (kayma çok küçük) dokunulmaz
    if (mv < Math.max(W, H) * 0.0012 || h.gain * v.gain < 1.05 || mv > Math.max(W, H) * 0.12) return res;
    const iw = img.naturalWidth, ih = img.naturalHeight, f = iw / W, mats = [];
    try {
      const toI = ([x, y]) => [(x + W / 2) * f, (y + H / 2) * f];
      const A = ocv.matFromArray(4, 1, ocv.CV_32FC2, q.flatMap(toI)), B = ocv.matFromArray(4, 1, ocv.CV_32FC2, cr.flatMap(toI)); mats.push(A, B);
      const M = ocv.getPerspectiveTransform(A, B); mats.push(M);
      const c = document.createElement('canvas'); c.width = iw; c.height = ih; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const src = ocv.matFromImageData(g.getImageData(0, 0, iw, ih)), dst = new ocv.Mat(); mats.push(src, dst);
      ocv.warpPerspective(src, dst, M, new ocv.Size(iw, ih), ocv.INTER_CUBIC, ocv.BORDER_REPLICATE);
      g.putImageData(new ImageData(new Uint8ClampedArray(dst.data), iw, ih), 0, 0);
      const m = Array.from(M.data64F), z = iw / (res.w || iw);
      const mp = (w) => { const x = (w.x + w.w / 2) * z, y = (w.y + w.h / 2) * z, d = m[6] * x + m[7] * y + m[8]; return { ...w, x: (m[0] * x + m[1] * y + m[2]) / d / z - w.w / 2, y: (m[3] * x + m[4] * y + m[5]) / d / z - w.h / 2 }; };
      window.__vrect.used = true;
      return { ...res, img: c.toDataURL('image/jpeg', 0.93), words: res.words.map(mp), mlkit: Array.isArray(res.mlkit) ? res.mlkit.map(mp) : res.mlkit, orig: Array.isArray(res.orig) ? res.orig.map(mp) : res.orig };
    } catch (e) { return res; } finally { for (const x of mats) try { x.delete(); } catch (e) { /* */ } }
  }
  async function findGrid(res, onlyPts) {
    if (!res || !res.img) return null;
    let img; try { img = await loadImg(res.img); } catch (e) { return null; }
    const s0 = img.naturalWidth / (res.w || img.naturalWidth);
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.max(50, Math.round(img.naturalWidth * k)), H = Math.max(50, Math.round(img.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data;
    const gray = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
    const minH = Math.max(25, Math.round(W * 0.025)), minV = Math.max(15, Math.round(H * 0.02));
    const hp = [], vp = [];
    let usedCV = false;
    const ocv = (await loadCV()).m;
    if (ocv) {
      // OpenCV: uyarlamalı eşik + uzun yatay / dikey çekirdekle morfolojik açma (tablo çizgilerini ayıklar)
      const mats = [];
      try {
        const src = ocv.matFromImageData(g.getImageData(0, 0, W, H)); mats.push(src);
        const gm = new ocv.Mat(); mats.push(gm); ocv.cvtColor(src, gm, ocv.COLOR_RGBA2GRAY);
        const bin = new ocv.Mat(); mats.push(bin);
        const blk = (Math.max(6, Math.round(Math.max(W, H) / 120)) * 2) + 1;
        ocv.adaptiveThreshold(gm, bin, 255, ocv.ADAPTIVE_THRESH_MEAN_C, ocv.THRESH_BINARY_INV, blk, 10);
        const kh = ocv.getStructuringElement(ocv.MORPH_RECT, new ocv.Size(minH, 1)); mats.push(kh);
        const kv = ocv.getStructuringElement(ocv.MORPH_RECT, new ocv.Size(1, minV)); mats.push(kv);
        const hm = new ocv.Mat(); mats.push(hm); ocv.morphologyEx(bin, hm, ocv.MORPH_OPEN, kh);
        const vm = new ocv.Mat(); mats.push(vm); ocv.morphologyEx(bin, vm, ocv.MORPH_OPEN, kv);
        const hd = hm.data, vd = vm.data;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 3) if (hd[y * W + x]) hp.push(x, y);
        for (let x = 0; x < W; x++) for (let y = 0; y < H; y += 3) if (vd[y * W + x]) vp.push(x, y);
        usedCV = true;
      } catch (e) { hp.length = 0; vp.length = 0; usedCV = false; }
      for (const m of mats) try { m.delete(); } catch (e) { /* */ }
    }
    if (!usedCV) {
    // uyarlamalı eşik (integral görüntü ile yerel ortalama)
    const I = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += gray[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
    const r = Math.max(6, Math.round(Math.max(W, H) / 120));
    const B = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
        const sum = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
        const mean = sum / ((x1 - x0) * (y1 - y0));
        const v = gray[y * W + x];
        // koyu dolgulu hücrelerin (siyah, koyu gri) içi çizgi sayılmasın: yalnız çevresinden belirgin koyu ya da çok koyu pikseller
        B[y * W + x] = v < mean - 10 ? 1 : 0;
      }
    }
    // uzun yatay / dikey koşular (morfolojik açma yerine koşu uzunluğu; 2 piksellik boşluklar tolere edilir)
    for (let y = 0; y < H; y++) {
      let st = -1, gap = 0;
      for (let x = 0; x <= W; x++) {
        const on = x < W && B[y * W + x];
        if (on) { if (st < 0) st = x; gap = 0; }
        else if (st >= 0) { if (++gap > 2 || x === W) { const e = x - gap; if (e - st >= minH) for (let q = st; q <= e; q += 3) hp.push(q, y); st = -1; gap = 0; } }
      }
    }
    for (let x = 0; x < W; x++) {
      let st = -1, gap = 0;
      for (let y = 0; y <= H; y++) {
        const on = y < H && B[y * W + x];
        if (on) { if (st < 0) st = y; gap = 0; }
        else if (st >= 0) { if (++gap > 2 || y === H) { const e = y - gap; if (e - st >= minV) for (let q = st; q <= e; q += 3) vp.push(x, q); st = -1; gap = 0; } }
      }
    }
    }
    if (hp.length < 200 || vp.length < 200) return null;
    if (onlyPts) return { hp, vp, W, H, k, s0, img };
    // eğiklik: yatay çizgi piksellerinin izdüşümü en keskin olan açı (-3°…3°)
    const sharp = (t) => { const h = new Float64Array(H + W); let sc = 0; for (let i = 0; i < hp.length; i += 2) { const yy = Math.round(hp[i + 1] - t * hp[i] + W * 0.05); if (yy >= 0 && yy < h.length) h[yy]++; } for (let i = 0; i < h.length; i++) sc += h[i] * h[i]; return sc; };
    let best = 0, bs = -1;
    for (let d = -3; d <= 3.0001; d += 0.1) { const t = Math.tan((d * Math.PI) / 180); const v = sharp(t); if (v > bs) { bs = v; best = t; } }
    for (let d = -0.1; d <= 0.1001; d += 0.02) { const t = best + Math.tan((d * Math.PI) / 180); const v = sharp(t); if (v > bs) { bs = v; best = t; } }
    const t = best;
    // çizgi konumları: izdüşüm tepeleri
    const peaks = (vals, n, frac) => {
      const h = new Float64Array(n);
      for (const v of vals) { const q = Math.round(v); if (q >= 0 && q < n) h[q]++; }
      const sm = new Float64Array(n); for (let i = 0; i < n; i++) sm[i] = h[i] + (i > 0 ? h[i - 1] : 0) * 0.5 + (i < n - 1 ? h[i + 1] : 0) * 0.5;
      let mx = 0; for (const v of sm) mx = Math.max(mx, v);
      const out = [];
      for (let i = 0; i < n; i++) {
        if (sm[i] < mx * frac) continue;
        if (out.length && i - out[out.length - 1].e <= 3) { const o = out[out.length - 1]; o.e = i; o.s += sm[i]; o.m += sm[i] * i; } else out.push({ b: i, e: i, s: sm[i], m: sm[i] * i });
      }
      return out.map((o) => o.m / o.s);
    };
    const off = Math.round(W * 0.05), n = H + W;
    const hy = [], vx = [];
    for (let i = 0; i < hp.length; i += 2) hy.push(hp[i + 1] - t * hp[i] + off);
    for (let i = 0; i < vp.length; i += 2) vx.push(vp[i] + t * vp[i + 1] + off);
    let h = peaks(hy, n, 0.25).map((v) => (v - off) / k / s0), v = peaks(vx, n, 0.2).map((v) => (v - off) / k / s0);
    if (h.length < 4 || v.length < 8) return null;
    // Satır aralığı düzenlidir: karalanmış (siyah) hücreler yüzünden bulunamayan çizgiler eşit aralıkla tamamlanır,
    // aradaki sahte çizgiler atılır
    { const g0 = []; for (let i = 1; i < h.length; i++) g0.push(h[i] - h[i - 1]); const gm = g0.slice().sort((p, q) => p - q)[Math.floor(g0.length / 2)];
      const near = (d) => Math.abs(d - gm) < gm * 0.12, anc = h.filter((y, i) => (i > 0 && near(y - h[i - 1])) || (i + 1 < h.length && near(h[i + 1] - y)));
      if (anc.length >= 6) {
        const out = [];
        for (let i = 0; i < anc.length; i++) {
          if (i) { const D = anc[i] - anc[i - 1], n = Math.round(D / gm); if (n >= 2 && n <= 4 && Math.abs(D / n - gm) < gm * 0.1) for (let q = 1; q < n; q++) out.push(anc[i - 1] + (D * q) / n); else if (n >= 2) for (const y of h) if (y > anc[i - 1] && y < anc[i]) out.push(y); }
          out.push(anc[i]);
        }
        h = [...h.filter((y) => y < anc[0]), ...out, ...h.filter((y) => y > anc[anc.length - 1])];
      } }
    return { t, h, v, cv: usedCV };
  }
  const TILE_H = 64;
  // Hücreyi fotoğrafta bulur: tahmini yerin çevresinden geniş bir kesit alır, tablo çizgilerini (ya da renk
  // geçişlerini) arayıp hücrenin gerçek sınırlarına oturur; eğik ya da perspektifli fotoğraflarda kaymayı önler.
  function cellCanvas(img, s, geo, d, pitch) {
    const b = C.cellBox(geo, d);
    const P = Math.max(4, (pitch || geo.h * 2) * s), Bw = Math.max(4, geo.b * s);
    const H1 = 168, k = H1 / (2.4 * P), W1 = Math.max(16, Math.round(1.8 * Bw * k));
    const c1 = document.createElement('canvas'); c1.width = W1; c1.height = H1;
    const g1 = c1.getContext('2d', { willReadFrequently: true });
    g1.fillStyle = '#fff'; g1.fillRect(0, 0, W1, H1); g1.imageSmoothingQuality = 'high';
    g1.translate(W1 / 2, H1 / 2); g1.rotate(-(geo.theta || 0)); g1.scale(k, k);
    g1.drawImage(img, -b.cx * s, -b.cy * s);
    g1.setTransform(1, 0, 0, 1, 0, 0);
    const D = g1.getImageData(0, 0, W1, H1).data;
    const lum = (x, y) => { const i = (y * W1 + x) * 4; return 0.299 * D[i] + 0.587 * D[i + 1] + 0.114 * D[i + 2]; };
    const prof = (n, m, f) => { const p = new Float32Array(n); for (let a = 0; a < n; a++) { let t = 0; for (let q = 0; q < m.length; q++) t += f(a, m[q]); p[a] = t / m.length; } return p; };
    const rng = (a, z) => { const o = []; for (let v = Math.round(a); v < Math.round(z); v++) o.push(v); return o; };
    const rowP = prof(H1, rng(W1 * 0.32, W1 * 0.68), (y, x) => lum(x, y));
    const P1 = P * k, B1 = Bw * k, cy0 = H1 / 2, cx0 = W1 / 2;
    const score = (p, i) => { if (i < 3 || i > p.length - 4) return 0; const line = Math.max(0, Math.min(p[i - 3], p[i + 3]) - p[i]); const step = Math.abs(p[i + 2] - p[i - 2]) / 2; return Math.max(line, step); };
    // çizgi, beklenen yerine (hücre ortasından yarım satır / sütun) ne kadar yakınsa o kadar güvenilir: koyu hücrelerde
    // komşu satırın çizgisi ya da yazının kenarı seçilmesin
    const pick = (p, lo, hi, at, tol) => { let bi = -1, bs = 0, br = 0; for (let i = Math.max(3, Math.round(lo)); i <= Math.min(p.length - 4, Math.round(hi)); i++) { const r = score(p, i), v = r * Math.max(0.15, 1 - Math.abs(i - at) / tol); if (v > bs) { bs = v; br = r; bi = i; } } return { i: bi, s: br }; };
    let top = pick(rowP, cy0 - 0.85 * P1, cy0 - 0.22 * P1, cy0 - 0.5 * P1, 0.4 * P1), bot = pick(rowP, cy0 + 0.22 * P1, cy0 + 0.85 * P1, cy0 + 0.5 * P1, 0.4 * P1);
    let y0, y1;
    if (top.s > 10 && bot.s > 10 && bot.i - top.i > 0.55 * P1 && bot.i - top.i < 1.45 * P1) { y0 = top.i; y1 = bot.i; }
    else { y0 = cy0 - Math.min(0.5 * P1, geo.h * 0.85 * s * k); y1 = cy0 + Math.min(0.5 * P1, geo.h * 0.85 * s * k); }
    const colP = prof(W1, rng(y0 + (y1 - y0) * 0.25, y1 - (y1 - y0) * 0.25), (x, y) => lum(x, y));
    let lft = pick(colP, cx0 - 0.85 * B1, cx0 - 0.22 * B1, cx0 - 0.5 * B1, 0.4 * B1), rgt = pick(colP, cx0 + 0.22 * B1, cx0 + 0.85 * B1, cx0 + 0.5 * B1, 0.4 * B1);
    let x0, x1;
    if (lft.s > 10 && rgt.s > 10 && rgt.i - lft.i > 0.55 * B1 && rgt.i - lft.i < 1.45 * B1) { x0 = lft.i; x1 = rgt.i; }
    else { x0 = cx0 - 0.45 * B1; x1 = cx0 + 0.45 * B1; }
    // iç kısım (kenar çizgileri dışarıda kalsın)
    const iw = x1 - x0, ih = y1 - y0;
    const sx = x0 + iw * 0.08, sy = y0 + ih * 0.1, sw = iw * 0.84, shh = ih * 0.8;
    const sc = TILE_H / shh;
    const cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(sw * sc)); cv.height = TILE_H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
    g.drawImage(c1, sx, sy, sw, shh, 0, 0, cv.width, cv.height);
    const W = cv.width, H = cv.height;
    const id = g.getImageData(0, 0, W, H), px = id.data;
    const L = new Float32Array(W * H);
    const hist = new Array(256).fill(0);
    for (let i = 0, k = 0; i < px.length; i += 4, k++) { const l = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]); L[k] = l; hist[l]++; }
    // Otsu eşiği ile siyah-beyaz; yazı her zaman azınlıktadır (koyu zeminli OFF gibi hücreler ters çevrilir)
    let sumAll = 0; for (let t = 0; t < 256; t++) sumAll += t * hist[t];
    let wB = 0, sB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = L.length - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sumAll - sB) / wF; const v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
    // karalanmış (tamamen siyah) hücre: boş sayılır (işten ayrılan / henüz başlamayan personel)
    // (renk kanallarının en büyüğüne bakılır: koyu yeşil Yİ hücresi siyah sayılmasın)
    let satM = 0;
    { let sm = 0, sq = 0, nn = 0; for (let i = 0; i < px.length; i += 4) { const v = Math.max(px[i], px[i + 1], px[i + 2]); sm += v; sq += v * v; nn++; satM += v - Math.min(px[i], px[i + 1], px[i + 2]); } satM /= nn; const mu = sm / nn, sd = Math.sqrt(Math.max(0, sq / nn - mu * mu));
      if (mu < 40 && sd < 35) { for (let i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = 255; } g.putImageData(id, 0, 0); return { cv, L: new Array(W * H).fill(1), w: W, h: H, black: true }; } }
    const B = new Uint8Array(W * H); let dark = 0;
    for (let k = 0; k < L.length; k++) { B[k] = L[k] <= thr ? 1 : 0; dark += B[k]; }
    const inv = dark > L.length * 0.5;
    if (inv) for (let k = 0; k < B.length; k++) B[k] = 1 - B[k];
    // hücre çizgilerini sil (neredeyse dolu satır / sütunlar) ve kenarları temizle
    // (kesintisiz uzunluğa bakılır: "OFF" harflerinin yatay kolları çizgi sanılıp harfler parçalanmasın)
    for (let y = 0; y < H; y++) { let c = 0, m = 0; for (let x = 0; x < W; x++) { c = B[y * W + x] ? c + 1 : 0; if (c > m) m = c; } if (m > W * 0.5 || y < H * 0.06 || y > H * 0.94) for (let x = 0; x < W; x++) B[y * W + x] = 0; }
    for (let x = 0; x < W; x++) { let c = 0, m = 0; for (let y = 0; y < H; y++) { c = B[y * W + x] ? c + 1 : 0; if (c > m) m = c; } if (m > H * 0.68 || x < W * 0.04 || x > W * 0.96) for (let y = 0; y < H; y++) B[y * W + x] = 0; }
    // kenara değen küçük parçalar (hücre çizgisi kırıntıları) atılır; boş hücre "1" sanılmasın
    // (renkli zeminli hücrelerde yapılmaz: koyu yeşil Yİ gibi düşük karşıtlıklı yazılar parçalanabiliyor)
    if (satM < 35) {
      const lab = new Int32Array(W * H); let nl = 0; const st = []; const comps = [];
      for (let k0 = 0; k0 < B.length; k0++) {
        if (!B[k0] || lab[k0]) continue;
        nl++; lab[k0] = nl; st.length = 0; st.push(k0);
        let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0; const mem = [];
        while (st.length) {
          const k = st.pop(); mem.push(k); n++;
          const x = k % W, y = (k - x) / W;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && B[k - 1] && !lab[k - 1]) { lab[k - 1] = nl; st.push(k - 1); }
          if (x < W - 1 && B[k + 1] && !lab[k + 1]) { lab[k + 1] = nl; st.push(k + 1); }
          if (y > 0 && B[k - W] && !lab[k - W]) { lab[k - W] = nl; st.push(k - W); }
          if (y < H - 1 && B[k + W] && !lab[k + W]) { lab[k + W] = nl; st.push(k + W); }
        }
        const ch = y1 - y0 + 1;
        const edge = x0 < W * 0.07 || x1 > W * 0.93 || y0 < H * 0.1 || y1 > H * 0.9;
        const small = ch < H * 0.3 || n < W * H * 0.01;
        const thin = n / ch < Math.max(3, H * 0.06); // ince dikey çizgi parçası
        if ((edge && small) || (thin && ch > H * 0.25)) { for (const k of mem) B[k] = 0; continue; }
        comps.push({ x0, x1, y0, y1, n, mem });
      }
      // kalan parçalar yatayda üst üste gelenlerle birleştirilir (çizgi silinince ikiye bölünen OFF harfleri);
      // yazı boyuna ulaşmayan küçük kümeler atılır
      comps.sort((p, q) => p.x0 - q.x0);
      const grp = [];
      for (const c of comps) { const g = grp[grp.length - 1]; if (g && c.x0 <= g.x1 + 1) { g.x1 = Math.max(g.x1, c.x1); g.y0 = Math.min(g.y0, c.y0); g.y1 = Math.max(g.y1, c.y1); g.n += c.n; g.items.push(c); } else grp.push({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, n: c.n, items: [c] }); }
      for (const g of grp) if (g.y1 - g.y0 + 1 < H * 0.28 && g.n < W * H * 0.025) for (const c of g.items) for (const k of c.mem) B[k] = 0;
    }
    // yazı hücrenin ortasındadır: geriye yalnız kenara yakın dar bir parça kaldıysa o, hücre çizgisidir (boş hücre)
    { let x0 = W, x1 = -1; for (let k = 0; k < B.length; k++) if (B[k]) { const x = k % W; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 >= 0 && x1 - x0 + 1 < W * 0.4 && Math.abs((x0 + x1) / 2 - W / 2) > W * 0.2) B.fill(0); }
    // yazı ile zemin arasındaki ışık farkı (altı çizelgede ölçüldü: boş hücrede zeminin en çok
    // %7'si, yazılı hücrede en az %29'u). Fark küçükse yazı değil, ekran deseni / gölgedir: hücre boş
    let si = 0, ni = 0, so = 0, no = 0; for (let k = 0; k < B.length; k++) if (B[k]) { si += L[k]; ni++; } else { so += L[k]; no++; }
    const empty = !!(ni && no && Math.abs(so / no - si / ni) < (so / no) * 0.14); if (empty) B.fill(0);
    for (let i = 0, k = 0; i < px.length; i += 4, k++) { const v = B[k] ? 0 : 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    g.putImageData(id, 0, 0);
    return { cv, L: Array.from(B, (v) => 1 - v), w: W, h: H, empty: empty || !ni };
  }
  // İki bağımsız okumanın (tek hücre okuması, sayfa okuması, yazı şekli) üzerinde uyuştuğu kod; çelişki varsa null
  function sureOf(c) {
    const vals = [c.code, c.first, c.syn].filter(Boolean);
    const n = {}; for (const v of vals) n[v] = (n[v] || 0) + 1;
    const top = Object.keys(n).find((k) => n[k] >= 2);
    if (!top) return null;
    if ((c.code && c.code !== top) || (c.first && c.first !== top)) return null;
    return top;
  }
  // Şekil kanıtı (renge bakılmaz): hücrenin yazı şekli, AYNI fotoğrafta iki ayrı okumayla kesinleşmiş hücrelerin
  // şekilleriyle karşılaştırılır. En yakın kesin hücrelerin neredeyse hepsi aynı koddaysa ve başka koddaki en yakın
  // hücre belirgin şekilde uzaksa o kod verilir (çizelgenin kendi yazı tipi, kendi fotoğrafından öğrenilir).
  function shapeVotes(todo) {
    const refs = [];
    for (const c of todo) { const k = c.sh && sureOf(c); if (k) refs.push({ c, k, sh: c.sh }); }
    const kinds = {}; for (const r of refs) kinds[r.k] = (kinds[r.k] || 0) + 1;
    for (const c of todo) {
      if (!c.sh) continue;
      const near = [];
      for (const r of refs) if (r.c !== c) near.push({ k: r.k, d: dist(c.sh, r.sh) });
      if (near.length < 4) continue;
      near.sort((a, b) => a.d - b.d);
      const K = near.slice(0, 7);
      const cnt = {}; for (const q of K) cnt[q.k] = (cnt[q.k] || 0) + 1;
      const k1 = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      if (!k1 || kinds[k1] < 2) continue;
      const same = K.filter((q) => q.k === k1);
      if (same.length < Math.min(5, Math.max(2, kinds[k1] - 1)) || same.length < K.length * 0.85) continue;
      const dIn = same[Math.floor(same.length / 2)].d;
      const other = near.find((q) => q.k !== k1);
      const dOut = other ? other.d : 9;
      if (dIn > 0.12 || dOut < Math.max(0.1, dIn * 1.6)) continue;
      c.shp = k1; c.shpD = Math.round(dIn * 1000) / 1000;
    }
    return refs.length;
  }
  // Hücredeki yazının şekli: kenar çizgilerini at, koyu piksellerin kutusunu 12×16'ya indir
  function shape(t) {
    const { L, w, h } = t;
    const x0 = Math.floor(w * 0.1), x1 = Math.ceil(w * 0.9), y0 = Math.floor(h * 0.14), y1 = Math.ceil(h * 0.86);
    let bx0 = w, bx1 = -1, by0 = h, by1 = -1, ink = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (L[y * w + x] < 0.5) { ink++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    const area = (x1 - x0) * (y1 - y0);
    if (ink < area * 0.012 || bx1 < 0) return null; // boş hücre
    const GW = 12, GH = 16, v = new Float32Array(GW * GH);
    const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      let c = 0, n = 0;
      const sx0 = bx0 + Math.floor((gx * bw) / GW), sx1 = bx0 + Math.max(Math.floor(((gx + 1) * bw) / GW), Math.floor((gx * bw) / GW) + 1);
      const sy0 = by0 + Math.floor((gy * bh) / GH), sy1 = by0 + Math.max(Math.floor(((gy + 1) * bh) / GH), Math.floor((gy * bh) / GH) + 1);
      for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) { n++; if (L[y * w + x] < 0.5) c++; }
      v[gy * GW + gx] = n ? c / n : 0;
    }
    return { v, ar: bw / bh };
  }
  const dist = (a, b) => { let d = 0; for (let i = 0; i < a.v.length; i++) d += Math.abs(a.v[i] - b.v[i]); return d / a.v.length + Math.abs(Math.log(a.ar / b.ar)) * 0.25; };
  // Yazı tipinden üretilen örnek şekiller (1, 2, 3, OFF, DR, Yİ): metin tanıma tek rakamları atlasa da
  // hücrenin şekli bu örneklerle karşılaştırılır. Çizelgelerdeki Calibri / Arial benzeri yazılar için birkaç yazı tipi.
  // Android telefonlarda Calibri yoktur (yerine Roboto gelir, "1" başka çizilir); ona ölçüsü uyan küçük yazı tipi
  // uygulamanın içinden yüklenir
  let synFont = false;
  async function loadSynFont() {
    if (synFont || !hasTess() || typeof FontFace === 'undefined') return;
    try {
      const l = await Promise.all([['Regular', '400'], ['Bold', '700']].map(([n, w]) => new FontFace('CizelgeYazi', `url(fonts/CizelgeYazi-${n}.woff)`, { weight: w }).load()));
      l.forEach((f) => document.fonts.add(f)); synFont = true; SYN = null;
    } catch (e) { /* yüklenemezse telefondaki yazı tipleriyle devam */ }
  }
  let SYN = null;
  function synTemplates() {
    if (SYN) return SYN;
    SYN = [];
    const fonts = ['bold 46px Calibri', '46px Calibri', 'bold 46px Arial', '46px Arial', 'bold 46px Helvetica', '46px Helvetica', 'bold 46px "Helvetica Neue"', 'bold 46px sans-serif', '46px sans-serif', 'bold 46px Verdana', 'bold 46px "Segoe UI"', 'bold 46px Roboto'];
    if (synFont) fonts.splice(0, 99, 'bold 46px CizelgeYazi', '46px CizelgeYazi');
    for (const f of fonts) for (const c of ['1', '2', '3', 'OFF', 'DR', 'OR', 'BT', 'Y.İ']) {
      const cv = document.createElement('canvas'); cv.width = c.length > 1 ? 150 : 70; cv.height = TILE_H;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, TILE_H); g.fillStyle = '#000'; g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c, cv.width / 2, TILE_H / 2 + 2);
      const d = g.getImageData(0, 0, cv.width, TILE_H).data; const L = new Array(cv.width * TILE_H);
      for (let i = 0, k = 0; i < d.length; i += 4, k++) L[k] = d[i] < 128 ? 0 : 1;
      const sh = shape({ L, w: cv.width, h: TILE_H }); if (sh) SYN.push({ c: c === 'Y.İ' ? 'Yİ' : c, sh });
    }
    return SYN;
  }
  function synGuess(sh) {
    const best = {};
    for (const x of synTemplates()) { const dd = dist(sh, x.sh); if (best[x.c] == null || dd < best[x.c]) best[x.c] = dd; }
    const ks = Object.keys(best).sort((a, b) => best[a] - best[b]);
    if (!ks.length) return null;
    return { code: ks[0], d: best[ks[0]], margin: ks[1] ? best[ks[1]] - best[ks[0]] : 1 };
  }
  let ocrSeq = 0; const ocrWait = {};
  window.__onOcrImg = (id, r) => { const f = ocrWait[id]; if (f) { delete ocrWait[id]; f(typeof r === 'string' ? JSON.parse(r) : r); } };
  let webWorker = null;
  // ----- Tesseract (Android'de uygulamanın içinde, internetsiz) -----
  const hasTess = () => !!(N && typeof N.ocrTess === 'function' && caps.tess);
  // Telefona aynı anda en çok 3 kesit verilir; süre, kesit gerçekten işe alınınca başlar. (Hepsi birden verilince
  // yavaş telefonda sırada bekleyenlerin süresi dolup hücreler boş kalıyordu.) Okunamayan kesit bir kez daha denenir.
  let tessN = 0; const tessQ = [];
  async function tessOcr(canvas, mode) {
    if (tessN >= 3) await new Promise((r) => tessQ.push(r)); else tessN++;
    try { return (await tessOnce(canvas, mode)) || (await tessOnce(canvas, mode)); }
    finally { const n = tessQ.shift(); if (n) n(); else tessN--; }
  }
  function tessOnce(canvas, mode) {
    return new Promise((res) => {
      const id = 't' + (++ocrSeq);
      const t = setTimeout(() => { delete ocrWait[id]; res(null); }, 90000);
      ocrWait[id] = (r) => { clearTimeout(t); res(r && r.ok ? r.words : null); };
      nat('ocrTess', id, canvas.toDataURL('image/png').split(',')[1], mode);
    });
  }
  // Fotoğrafı okumaya hazırla: büyüt, griye çevir, uyarlamalı eşikle siyah-beyaz yap, tablo çizgilerini sil.
  // (Masaüstü testlerinde en iyi sonucu veren işlem; renkli ve gri hücrelerdeki yazılar belirginleşir)
  function prepImage(img, scale, opt = {}) {
    const W = Math.round((img.naturalWidth || img.width) * scale), H = Math.round((img.naturalHeight || img.height) * scale);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
    const D = g.getImageData(0, 0, W, H); const px = D.data;
    const gray = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
    // uyarlamalı eşik: Gauss ağırlıklı yerel ortalama (σ ≈ 6.5 px, 3 kez kutu bulanıklığıyla), C = 15
    const C0 = 15;
    const sig = 6.5 * (opt.sig || scale) / 3, bw = Math.max(3, Math.round(Math.sqrt(4 * sig * sig + 1)) | 1), br = bw >> 1;
    let A = new Uint16Array(gray), Bf = new Uint16Array(W * H);
    const hpass = (src, dst) => {
      for (let y = 0; y < H; y++) {
        const o = y * W; let sum = 0;
        for (let x = -br; x <= br; x++) sum += src[o + Math.min(W - 1, Math.max(0, x))];
        for (let x = 0; x < W; x++) {
          dst[o + x] = (sum / bw + 0.5) | 0;
          sum += src[o + Math.min(W - 1, x + br + 1)] - src[o + Math.max(0, x - br)];
        }
      }
    };
    const vpass = (src, dst) => {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let y = -br; y <= br; y++) sum += src[Math.min(H - 1, Math.max(0, y)) * W + x];
        for (let y = 0; y < H; y++) {
          dst[y * W + x] = (sum / bw + 0.5) | 0;
          sum += src[Math.min(H - 1, y + br + 1) * W + x] - src[Math.max(0, y - br) * W + x];
        }
      }
    };
    for (let k = 0; k < 3; k++) { hpass(A, Bf); vpass(Bf, A); }
    const bin = new Uint8Array(W * H); // 1 = siyah
    for (let i = 0; i < bin.length; i++) if (gray[i] <= A[i] - C0) bin[i] = 1;
    A = null; Bf = null;
    // uzun yatay (≥ 80) ve dikey (≥ 60) siyah çizgileri sil
    const LH = opt.lh || Math.round(80 * scale / 3), LV = opt.lv || Math.round(60 * scale / 3);
    const kill = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) { let x = 0; while (x < W) { if (!bin[y * W + x]) { x++; continue; } let e = x; while (e < W && bin[y * W + e]) e++; if (e - x >= LH) for (let k = x; k < e; k++) kill[y * W + k] = 1; x = e; } }
    for (let x = 0; x < W; x++) { let y = 0; while (y < H) { if (!bin[y * W + x]) { y++; continue; } let e = y; while (e < H && bin[e * W + x]) e++; if (e - y >= LV) for (let k = y; k < e; k++) kill[k * W + x] = 1; y = e; } }
    for (let i = 0, j = 0; j < bin.length; i += 4, j++) { const v = bin[j] && !kill[j] ? 0 : 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    g.putImageData(D, 0, 0);
    return cv;
  }
  // Hazırlanan görüntüyü bindirmeli şeritlere bölüp aynı anda okur; kelimeler fotoğraf koordinatlarına çevrilir
  async function tessPage(img, onProg) {
    const scale = Math.max(1, Math.min(3, 4800 / Math.max(img.naturalWidth, 1)));
    const cv = prepImage(img, scale);
    const W = cv.width, H = cv.height;
    const nb = Math.max(1, Math.min(4, Math.round(H / 900))), bh = Math.ceil(H / nb), ov = Math.round(70 * scale);
    const bands = [];
    for (let i = 0; i < nb; i++) {
      const a = Math.max(0, i * bh - ov), b = Math.min(H, (i + 1) * bh + ov);
      const c = document.createElement('canvas'); c.width = W; c.height = b - a; c.getContext('2d').drawImage(cv, 0, a, W, b - a, 0, 0, W, b - a);
      bands.push({ a, b, c, lo: i === 0 ? -1 : i * bh, hi: i === nb - 1 ? H + 1 : (i + 1) * bh });
    }
    let done = 0;
    const parts = await Promise.all(bands.map(async (B) => {
      const ws = await tessOcr(B.c, 'page');
      done++; if (onProg) onProg(done / bands.length);
      if (!ws) return null;
      return ws.filter((w) => { const cy = B.a + w.y + w.h / 2; return cy >= B.lo && cy < B.hi; })
        .map((w) => ({ t: w.t, x: w.x / scale, y: (B.a + w.y) / scale, w: w.w / scale, h: w.h / scale }));
    }));
    if (parts.every((p) => !p)) return null;
    return parts.flat().filter(Boolean);
  }
  async function ocrImage(canvas) {
    if (hasTess()) return tessOcr(canvas, 'cells');
    if (N && typeof N.ocrImage === 'function') {
      return new Promise((res) => {
        const id = 'm' + (++ocrSeq);
        const t = setTimeout(() => { delete ocrWait[id]; res(null); }, 30000);
        ocrWait[id] = (r) => { clearTimeout(t); res(r && r.ok ? r.words : null); };
        nat('ocrImage', id, canvas.toDataURL('image/png').split(',')[1]);
      });
    }
    if (!NATIVE && window.Tesseract) {
      if (!webWorker) { webWorker = await window.Tesseract.createWorker('eng'); await webWorker.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123OFYIDRUMBEGTİÜÖ.' }); }
      const { data } = await webWorker.recognize(canvas);
      return (data.words || []).map((x) => ({ t: x.text, x: x.bbox.x0, y: x.bbox.y0, w: x.bbox.x1 - x.bbox.x0, h: x.bbox.y1 - x.bbox.y0 }));
    }
    return null;
  }
  // İsim sütununun sağ sınırı: görev sütunu (VARDİYA AMİRİ, GÜVENLİK MÜDÜRÜ, SABİT) başlamadan biter
  const ROLE_RX = /VARDIY|AMIRI|GUVENL|MUDUR|SABIT|GOREVI/;
  function nameColRight(words, geos, hMed) {
    const nx1s = geos.map((g) => g.nx1).sort((a, b) => a - b);
    const q75 = nx1s[Math.floor(nx1s.length * 0.75)] || nx1s[nx1s.length - 1];
    const x0 = Math.min(...geos.map((g) => g.nx));
    const rx = (words || []).filter((w) => w.x > x0 + hMed * 3 && ROLE_RX.test(C.up(w.t))).map((w) => w.x).sort((a, b) => a - b);
    const roleX = rx.length >= 2 ? rx[Math.floor(rx.length * 0.25)] : Infinity;
    const mx = nx1s[nx1s.length - 1];
    return Math.min(mx + hMed * 1.2, roleX - hMed * 0.4, Number.isFinite(roleX) ? Infinity : q75 + hMed * 6);
  }
  // İsim sütunu satır satır okunur: her satırın isim hücresi kesilir, siyah-beyaza çevrilir, çizgileri silinir,
  // aralarında boşlukla alt alta dizilir ve tek seferde okunur. İlk okumada adı hiç görülmeyen satırlar da
  // (gün hücrelerinde kod olan her satır) bulunur.
  // Android: ML Kit'in sayfa okumasından her kişinin isim hücresindeki kelimeler (isimlerde Tesseract'tan çoğu zaman daha temiz)
  function mlNames(P, res) {
    if (!res.mlkit || !res.mlkit.length) return null;
    const geos = (P.people || []).map((p) => p.geo).filter((g) => g && g.nx != null);
    if (geos.length < 3) return null;
    const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const hMed = med(geos.map((g) => g.h)) || 12, th0 = med(geos.map((g) => g.theta || 0)) || 0;
    const co = Math.cos(th0), si = Math.sin(th0);
    const ys0 = geos.map((g) => g.y).sort((a, b) => a - b);
    const dif = []; for (let i = 1; i < ys0.length; i++) if (ys0[i] - ys0[i - 1] > hMed) dif.push(ys0[i] - ys0[i - 1]);
    const pt = dif.length ? med(dif) : hMed * 2.2;
    const x0 = Math.min(...geos.map((g) => g.nx)) - hMed * 1.5, x1 = nameColRight(res.words, geos, hMed);
    const ws = res.mlkit.map((w) => {
      const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
      let t = String(w.t || '').toLocaleUpperCase('tr-TR').replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '');
      t = t.replace(/^0(?=[A-ZÇĞİÖŞÜ]{2})/, 'O').replace(/([A-ZÇĞİÖŞÜ])0(?=[A-ZÇĞİÖŞÜ])/g, '$1O');
      return { t, xr: cx * co + cy * si, yr: -cx * si + cy * co, xl: w.x * co + cy * si };
    }).filter((w) => /^[A-ZÇĞİÖŞÜ]{2,}$/.test(w.t) && w.xl >= x0 && w.xl < x1 && !ROLE_RX.test(C.up(w.t)));
    return P.people.map((p) => {
      if (!p.geo) return '';
      const row = ws.filter((w) => Math.abs(w.yr - p.geo.y) < pt * 0.42).sort((a, b) => a.xr - b.xr);
      return row.map((w) => w.t).join(' ');
    });
  }
  async function nameLines(P, res, grid) {
    if (!res.img) return null;
    const geos = (P.people || []).map((p) => p.geo).filter((g) => g && g.nx != null && g.nx1 != null);
    if (geos.length < 3) return null;
    const img = await loadImg(res.img);
    const s = img.naturalWidth / (res.w || img.naturalWidth);
    const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const hMed = med(geos.map((g) => g.h)) || 12, th0 = med(geos.map((g) => g.theta || 0)) || 0;
    const co = Math.cos(th0), si = Math.sin(th0);
    const A = med(geos.map((g) => g.a)), B = med(geos.map((g) => g.b));
    const ys0 = geos.map((g) => g.y).sort((a, b) => a - b);
    const dif = []; for (let i = 1; i < ys0.length; i++) if (ys0[i] - ys0[i - 1] > hMed) dif.push(ys0[i] - ys0[i - 1]);
    const pt = dif.length ? med(dif) : hMed * 2.2;
    const colX0 = Math.min(...geos.map((g) => g.nx)) - hMed * 0.6, colX1 = nameColRight(res.words, geos, hMed);
    // satırlar: kod okunan gün hücrelerinin y konumları
    const yrs = [];
    for (const w of res.words || []) {
      const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
      const xr = cx * co + cy * si, yr = -cx * si + cy * co;
      const d = Math.round((xr - A) / B);
      if (d < 1 || d > P.days || Math.abs(xr - (A + B * d)) > B * 0.4) continue;
      const n = C.normCode(w.t); if (n.code) yrs.push(yr);
    }
    yrs.sort((a, b) => a - b);
    // zincirlenmeden kümele: her y en yakın küme ortasına (satır aralığının %30'u içinde) katılır
    const rowsY = [];
    for (const y of yrs) {
      let best = null, bd = 1e9;
      for (const r of rowsY) { const d0 = Math.abs(r.sum / r.n - y); if (d0 < bd) { bd = d0; best = r; } }
      if (best && bd < pt * 0.3) { best.n++; best.sum += y; } else rowsY.push({ n: 1, sum: y });
    }
    const cand = rowsY.filter((r) => r.n >= Math.min(8, P.days * 0.3)).map((r) => r.sum / r.n);
    for (const g of geos) if (!cand.some((y) => Math.abs(y - g.y) < pt * 0.4)) cand.push(g.y);
    // tablo çizgilerinin arasındaki her satır (ay içinde bir iki gün gelenlerin satırında kod az olduğundan atlanmasın);
    // günlük sayım satırlarından yukarısı
    if (grid && grid.h && Math.abs(grid.t || 0) < 0.004) {
      const gh = [...grid.h].sort((a, b) => a - b), top = ys0[0] - pt * 0.6;
      const cy = (P.dayCounts || []).map((x) => x.geo.y), end = cy.length ? Math.min(...cy) - pt * 0.4 : ys0[ys0.length - 1] + pt * 14;
      for (let i = 1; i < gh.length; i++) { const w = gh[i] - gh[i - 1], y = (gh[i] + gh[i - 1]) / 2; if (w < pt * 0.7 || w > pt * 1.4 || y < top || y > end) continue; if (!cand.some((q) => Math.abs(q - y) < pt * 0.4)) cand.push(y); }
    }
    cand.sort((a, b) => a - b);
    if (!cand.length) return null;
    // isim hücreleri
    const H = 72, gap = 48;
    const bw = colX1 - colX0, bh = Math.min(hMed * 2.0, pt * 0.86);
    const tiles = cand.map((yr) => {
      const xm = (colX0 + colX1) / 2;
      const cx = xm * co - yr * si, cy = xm * si + yr * co;
      const k = (H) / Math.max(4, bh * s);
      const cv = document.createElement('canvas'); cv.width = Math.round(bw * s * k); cv.height = H;
      const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, H); x.imageSmoothingQuality = 'high';
      x.translate(cv.width / 2, H / 2); x.rotate(-th0); x.scale(k, k); x.drawImage(img, -cx * s, -cy * s);
      return cv;
    });
    const MW = Math.max(...tiles.map((t) => t.width)) + 40;
    const M = document.createElement('canvas'); M.width = MW; M.height = tiles.length * (H + gap) + gap;
    const g = M.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, M.width, M.height);
    tiles.forEach((t, i) => g.drawImage(t, 20, gap + i * (H + gap)));
    // siyah-beyaz, satır yüksekliğinin %70'inden uzun dikey ve iki harf boyundan uzun yatay çizgiler silinir
    // yazı ~%45 satır yüksekliği; eşik penceresi yazı boyuna göre (27 px yazı = 3)
    const pc = prepImage(M, 1, { lv: Math.round(H * 0.7), lh: Math.round(H * 1.6), sig: 3 * (H * 0.45) / 27 });
    const words = hasTess() ? await tessOcr(pc, 'block') : await ocrImage(pc);
    if (!words) return null;
    const out = cand.map((y) => ({ y, w: [] }));
    for (const w of words) {
      const i = Math.floor((w.y + w.h / 2 - gap / 2) / (H + gap));
      if (i < 0 || i >= out.length) continue;
      const t = String(w.t || '').replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
      if (t.length < 2) continue;
      const lo = (t.match(/[a-zçğıöşü]/g) || []).length; if (lo / t.length >= 0.5) continue;
      out[i].w.push({ x: w.x, t });
    }
    const kk = (H) / Math.max(4, bh * s);
    return out.map((o) => {
      o.w.sort((a, b) => a.x - b.x);
      o.text = o.w.map((w) => w.t).join(' ');
      // sayfaya eklenecek kelimeler (fotoğraf koordinatlarında, yaklaşık)
      o.words = o.w.map((w) => { const xr = colX0 + (w.x - 20) / kk / s; return { t: w.t, x: xr * co - o.y * si, y: xr * si + o.y * co - hMed / 2, w: Math.max(hMed, w.t.length * hMed * 0.6), h: hMed }; });
      return o;
    });
  }
  // ===== Satır doğrulaması =====
  // 1) Karışan harfli izin kodları (Yİ / Mİ, Üİ / Öİ) bitişik izin bloklarında çoğunluğa göre birleştirilir:
  //    tek okumaya dayanan farklı kod, bloğun kesin okunmuş koduna çevrilir.
  // 2) Aynı izin koduyla çevrili, yazısı olan ama okunamamış hücre o izindir (izinler blok hâlinde yazılır).
  // 3) Çizelgenin satır sonundaki toplamları (gündüz, gece, toplam, toplam saat) okunan vardiyalarla karşılaştırılır:
  //    tutuyorsa vardiyalar kesindir; fazla vardiya okunduysa harfli okuması olan hücreler izne çevrilir,
  //    eksik varsa okunamayan hücreler eksik vardiya türüyle doldurulur. Tutmayan satır işaretli kalır.
  const FAM = { 'Yİ': 'Y', 'Mİ': 'Y', 'Üİ': 'U', 'Öİ': 'U' };
  function verifyRows(rows, cells, N0, dayCounts) {
    const byRow = new Map();
    for (const c of cells) { if (!byRow.has(c.R)) byRow.set(c.R, {}); byRow.get(c.R)[c.d] = c; }
    const reads = (c) => (c ? [c.code, c.first, c.lrn, c.shp].filter(Boolean) : []);
    const isShift = (k) => !!k && /^(1|2|3|OR|1\+2|2\+1)$/.test(k);
    const isLeave = (k) => !!k && !isShift(k) && k !== 'OFF' && !!C.CODES[k];
    // fotoğraf genelinde her ailede en çok okunan kod (tek başına kalan hücreler için)
    const famTop = {};
    { const n = {}; for (const R of rows) for (const k of Object.values(R.r.cells)) if (FAM[k]) n[k] = (n[k] || 0) + 1;
      for (const k of Object.keys(n)) { const f = FAM[k]; if (!famTop[f] || n[k] > n[famTop[f]]) famTop[f] = k; } }
    for (const R of rows) {
      const r = R.r, cl = r.cells, G = r.guess = r.guess || {}, cs = byRow.get(R) || {}, runOf = {};
      // 1) aile birleştirme
      for (let d = 1; d <= N0; d++) {
        if (!FAM[cl[d]]) continue;
        const f = FAM[cl[d]]; let e = d; while (e + 1 <= N0 && FAM[cl[e + 1]] === f) e++;
        const n = {}, sure = {};
        for (let q = d; q <= e; q++) { n[cl[q]] = (n[cl[q]] || 0) + 1; if (!G[q]) sure[cl[q]] = (sure[cl[q]] || 0) + 1; }
        const ks = Object.keys(n);
        let top = ks.sort((a, b) => (sure[b] || 0) - (sure[a] || 0) || n[b] - n[a])[0];
        if (ks.length === 1 && e === d) {
          // tek başına duran hücre: önce kişinin kendi satırında çoğunlukta olan, yoksa fotoğraf genelinde en çok okunan kod
          const m = {}; for (let q = 1; q <= N0; q++) if (q !== d && FAM[cl[q]] === f) m[cl[q]] = (m[cl[q]] || 0) + 1;
          const own = Object.keys(m).sort((a, b) => m[b] - m[a])[0];
          top = (own && m[own] >= 3 ? own : famTop[f]) || top;
        }
        const share = (n[top] || 0) / (e - d + 1);
        for (let q = d; q <= e; q++) {
          runOf[q] = { len: e - d + 1, share, top };
          if (cl[q] === top) { if ((e > d && (sure[top] || 0) >= 2) || (cs[q] && cs[q].first === top)) delete G[q]; continue; }
          const rd = reads(cs[q]).filter((v) => FAM[v] === f && v !== top);
          // farklı kodu iki ayrı okuma birlikte gösteriyorsa (ör. gerçekten tek gün mazeret izni) değiştirilmez
          if (rd.length >= 2 && rd.every((v) => v === cl[q])) continue;
          cl[q] = top;
          if ((e > d && (sure[top] || 0) >= 2) || (cs[q] && cs[q].first === top)) delete G[q]; else G[q] = true;
        }
        d = e;
      }
      // 1b) "DR" (rapor) tek başına okununca "OR" (oryantasyon) sanılabiliyor: ardışık DR / OR günlerinden birini sayfa
      //     okuması DR görmüşse hepsi DR'dir
      for (let d = 1; d <= N0; d++) {
        if (cl[d] !== 'OR' && cl[d] !== 'DR') continue;
        let e = d; while (e + 1 <= N0 && (cl[e + 1] === 'OR' || cl[e + 1] === 'DR')) e++;
        let dr = 0, or = 0; for (let q = d; q <= e; q++) { const f = cs[q] && cs[q].first; if (f === 'DR') dr++; else if (f === 'OR') or++; }
        if (dr > or) for (let q = d; q <= e; q++) { cl[q] = 'DR'; if (dr >= 2) delete G[q]; }
        d = e;
      }
      // 1c) aynı iznin ortasında kalan tek vardiya günü, sayfa okumasında görülmemişse izin sayılır ve kontrol için işaretlenir
      for (let d = 2; d < N0; d++) if (isShift(cl[d]) && isLeave(cl[d - 1]) && cl[d - 1] === cl[d + 1] && !(cs[d] && (cs[d].first === cl[d] || cs[d].lrn === cl[d]))) { cl[d] = cl[d - 1]; G[d] = true; }
      // 2) aynı izinle çevrili hücre
      for (let d = 2; d < N0; d++) {
        const L = cl[d - 1], Rr = cl[d + 1];
        if (!isLeave(L) || L !== Rr || G[d - 1] || G[d + 1]) continue;
        if (cl[d] === L) { delete G[d]; continue; }
        const c = cs[d]; if (!c || !c.sh) continue;
        if (cl[d] && !G[d]) continue;
        if ([c.code, c.first].some((v) => v && isShift(v))) continue;
        cl[d] = L; delete G[d];
      }
      // 2b) 1 ile 3 ayrımı: kişi ya 1 (07–19) ya 3 (07–17) düzeninde çalışır. Hiçbir okumada görülmeyen, yalnız şekle
      //     dayanan ve satırda başka örneği olmayan "3" (ya da "1"), satırın kendi düzenine çevrilir
      for (let d = 1; d <= N0; d++) {
        const k = cl[d], o = k === '3' ? '1' : k === '1' ? '3' : null;
        if (!o || (cs[d] && (cs[d].code === k || cs[d].first === k || cs[d].lrn === k))) continue;
        let a = 0, b = 0; for (let q = 1; q <= N0; q++) if (q !== d) { if (cl[q] === k) a++; else if (cl[q] === o) b++; }
        if (!a && b >= 4) { cl[d] = o; G[d] = true; }
      }
      // 3) satır toplamları
      const tt = r.totals, T = C.totalOf(tt);
      if (!tt || T == null) continue;
      const cnt = () => C.counts(cl);
      let k0 = cnt();
      // fazla vardiya: harfli okuması olan vardiya hücreleri izne çevrilir (en zayıf okunanlardan başlayarak)
      if (k0.g + k0.n > T) {
        const cand = [];
        for (let d = 1; d <= N0; d++) {
          if (!isShift(cl[d])) continue;
          const lv = [...reads(cs[d]), cs[d] && cs[d].gTop].filter((v) => isLeave(v) || v === 'OFF');
          if (!lv.length) continue;
          const sup = reads(cs[d]).filter((v) => v === cl[d]).length;
          cand.push({ d, to: lv[0], sup });
        }
        cand.sort((a, b) => a.sup - b.sup);
        let ex = k0.g + k0.n - T;
        for (const q of cand) { if (ex <= 0) break; cl[q.d] = q.to; G[q.d] = true; ex--; }
        k0 = cnt();
      }
      // eksik vardiya: yazısı olup kodu okunamayan hücreler, eksik olan vardiya türüyle doldurulur
      if (k0.g + k0.n < T && !C.fits(cl, tt)) {
        const needG = tt.g != null ? tt.g - k0.g : null, needN = tt.n != null ? tt.n - k0.n : (tt.g != null ? T - tt.g - k0.n : null);
        const open = [];
        for (let d = 1; d <= N0; d++) { const c = cs[d]; if (c && c.sh && (!cl[d] || !C.CODES[cl[d]])) open.push(d); }
        const deficit = T - k0.g - k0.n;
        if (open.length === deficit) {
          // hangi tür eksik? yalnız biri eksikse o; ikisi de eksikse hücrenin şekil / grup okumasına göre
          for (const d of open) {
            const c = cs[d], hint = [c.syn, c.shp, groupHint(c)].find((v) => v === '1' || v === '2' || v === '3');
            let to = null;
            if (needN != null && needG != null) { if (needN > 0 && needG <= 0) to = '2'; else if (needG > 0 && needN <= 0) to = rowUses3(cl) ? '3' : '1'; else to = hint || null; }
            else to = hint || null;
            if (!to) continue;
            cl[d] = to;
          }
          k0 = cnt();
        }
      }
      const ok = C.fits(cl, tt);
      r.verified = ok;
      (window.__vver = window.__vver || []).push([r.name, tt, k0, T, ok]);
      // toplamlar tutuyor ve gündüz / gece ayrımı da biliniyorsa: vardiya günleri kesin
      if (ok && (tt.g != null || tt.n != null || !Object.values(cl).some((k) => k === '2') || !Object.values(cl).some((k) => k === '1' || k === '3'))) {
        for (let d = 1; d <= N0; d++) if (isShift(cl[d])) delete G[d];
      }
      // toplamlar tutuyorsa vardiya olmayan günler de vardiya değildir (kanıtlandı); kodu, hücrenin kendi
      // sayfa okumasında aynen görülmüşse (ya da büyük çoğunluğu aynı okunan bir izin bloğundaysa) kesindir
      if (ok) for (let d = 1; d <= N0; d++) {
        if (!G[d] || !cl[d] || isShift(cl[d])) continue;
        const c = cs[d]; if (!c) continue;
        const other = reads(c).filter((v) => v !== cl[d] && !isShift(v) && !(FAM[v] && FAM[v] === FAM[cl[d]]));
        if (other.length) continue;
        const ro = runOf[d];
        if (c.first === cl[d] || (ro && FAM[c.first] && FAM[c.first] === FAM[cl[d]] && ro.len >= 3 && ro.share >= 0.6)) delete G[d];
      }
      // tutmuyorsa: tek okumaya dayanan vardiya günleri kontrol edilsin diye işaretlenir
      if (!ok) for (let d = 1; d <= N0; d++) if (isShift(cl[d]) && reads(cs[d]).filter((v) => v === cl[d]).length < 2) G[d] = true;
    }
    // 3c) Günlük toplamlar (çizelgenin altındaki kişi sayıları)
    try { verifyCols(rows, byRow, N0, dayCounts, reads, isShift, isLeave); } catch (e) { /* günlük toplam olmadan devam */ }
    // 4) Tek kanıta dayanan hiçbir gün sessizce geçmez: vardiyaları toplamla kanıtlanmamış satırda ya da izin / OFF
    //    kodunda en az iki ayrı kanıt yoksa gün "kontrol et" diye işaretlenir (izin bloğunun ortasındaki günler hariç)
    for (const R of rows) {
      const r = R.r, cl = r.cells, G = r.guess, cs = byRow.get(R) || {};
      let seen = 0; for (let d = 1; d <= N0; d++) if (cs[d] && (cs[d].first || (cs[d].sh && cs[d].code && (cs[d].syn === cs[d].code || cs[d].gTop === cs[d].code)))) seen++;
      for (let d = 1; d <= N0; d++) {
        const c = cs[d]; if (!c) continue;
        if (seen < N0 * 0.3) {
          // neredeyse boş satır (ayda bir iki gün gelen): hiçbir okumada yazı görülmeyen hücre boştur
          if (cl[d] && !c.first && !c.code && !c.lrn && !isShift(cl[d])) { delete cl[d]; delete G[d]; }
        } else if (!cl[d] && !(c.t && c.t.black) && isLeave(cl[d - 1]) && cl[d - 1] === cl[d + 1]) { cl[d] = cl[d - 1]; G[d] = true; }
      }
      for (let d = 1; d <= N0; d++) {
        const k = cl[d], c = cs[d]; if (!k || G[d] || !c) continue;
        if (isShift(k) && (r.verified || c.colOk)) continue;
        if (c.lrn === k) continue;
        const same = (v) => v === k || (FAM[v] && FAM[v] === FAM[k]);
        // (yazı tipi örneği harfli kodlarda zayıf: yalnız vardiya rakamlarında kanıt sayılır)
        const ev = [c.first, c.code, c.shp, isShift(k) ? c.syn : null].filter((v) => v && same(v)).length;
        const nb = isLeave(k) && (cl[d - 1] === k || cl[d + 1] === k);
        // satır toplamı tutuyorsa bu günün vardiya olmadığı kanıtlıdır: "1" gibi okumalar karşı kanıt sayılmaz
        const con = [c.first, c.code].some((v) => v && !same(v) && !(r.verified && isShift(v)));
        if (ev >= 2 || (ev >= 1 && nb && !con) || (ev >= 1 && c.first && same(c.first) && !con)) continue;
        if (nb && !con && cl[d - 1] === k && cl[d + 1] === k) continue;
        G[d] = true;
      }
    }
    // Aynı fotoğrafta hem Üİ hem Öİ varsa noktaları karışabilir: iki okumanın birlikte göstermediği tek günler işaretlenir
    const U = ['Üİ', 'Öİ']; if (U.every((k) => rows.some((R) => Object.values(R.r.cells).includes(k)))) for (const R of rows) {
      const cl = R.r.cells, cs = byRow.get(R) || {};
      for (let d = 1; d <= N0; d++) { const k = cl[d]; if (U.includes(k) && cl[d - 1] !== k && cl[d + 1] !== k && reads(cs[d]).filter((v) => v === k).length < 2) R.r.guess[d] = true; }
    }
  }
  // Satır toplamları tutuyor mu?
  const rowOk = (r) => C.totalOf(r.totals) != null && C.fits(r.cells, r.totals);
  // ===== Günlük toplam doğrulaması =====
  // Çizelgenin altında her gün için kaç kişinin 1, 2 ve 3 çalıştığı yazar. Bazı çizelgelerde müdür gibi bir satır bu
  // sayıma katılmaz: hangi satırın katılmadığı, sayıların en çok tuttuğu seçenekten bulunur. Sayım satırı günlerin
  // çoğunda okunan vardiyalarla tutmuyorsa (yanlış okunmuş ya da başka türlü sayılıyor) hiç kullanılmaz.
  // Sayımın tutmadığı günde, hem o günün hem de kendi satırının açığını aynı anda kapatan TEK hücre varsa düzeltilir.
  function verifyCols(rows, byRow, N0, dayCounts, reads, isShift, isLeave) {
    const D = (dayCounts || []).filter((x) => Object.keys(x.vals).length >= 5);
    if (!D.length || rows.length < 4) return;
    const has = (code, k) => code === k || (!!code && /^(1\+2|2\+1)$/.test(code) && k !== '3');
    const fitOf = (x, ex) => { let ok = 0, n = 0; for (const d of Object.keys(x.vals)) { let q = 0; for (const R of rows) if (R !== ex && has(R.r.cells[d], x.k)) q++; n++; if (q === x.vals[d]) ok++; } return { ok, n }; };
    const total = (ex) => D.reduce((q, x) => q + fitOf(x, ex).ok, 0);
    let ex = null, bs = total(null);
    for (const R of rows) { const v = total(R); if (v > bs + 1) { bs = v; ex = R; } }
    const use = D.filter((x) => { const f = fitOf(x, ex); return f.ok >= 5 && f.ok / f.n >= 0.7; });
    if (!use.length) return;
    const inc = rows.filter((R) => R !== ex);
    const diff = (x, d) => { if (x.vals[d] == null) return null; let q = 0, or = 0; for (const R of inc) { if (has(R.r.cells[d], x.k)) q++; if (x.k === '1' && R.r.cells[d] === 'OR') or++; } const v = x.vals[d] - q; return or && v === or ? 0 : v; }; // OR sayılmış da olabilir, sayılmamış da
    const kd = (c) => (c === '1' || c === '3' ? 'g' : c === '2' ? 'n' : '');
    // hücreyi "to" yapmak satırın toplamına uyuyor mu? (toplamı okunamayan satırda bilinmez: null)
    const rowFits = (R, d, to) => { if (C.totalOf(R.r.totals) == null) return null; const cl = { ...R.r.cells }; if (to) cl[d] = to; else delete cl[d]; return rowOk({ cells: cl, totals: R.r.totals }); };
    for (let pass = 0; pass < 2; pass++) {
      for (let d = 1; d <= N0; d++) {
        const df = {}; for (const x of use) { const v = diff(x, d); if (v != null) df[x.k] = v; }
        const more = Object.keys(df).filter((k) => df[k] === 1), less = Object.keys(df).filter((k) => df[k] === -1);
        if (Object.values(df).some((v) => Math.abs(v) > 1) || more.length > 1 || less.length > 1 || (!more.length && !less.length)) continue;
        const want = more[0] || null, over = less[0] || null;
        const cand = [];
        for (const R of inc) {
          const c = (byRow.get(R) || {})[d], cur = R.r.cells[d] || null;
          if (!c || (c.t && c.t.black)) continue;
          // gündüz toplamı 1 ile 3'ü ayırmaz: toplamı tutan satırda yalnız 1 ↔ 3 değişebilir
          const swap13 = want && over && kd(want) === 'g' && kd(over) === 'g';
          if (R.r.verified && !(swap13 && cur === over && reads(c).filter((z) => z === cur).length < 2)) continue;
          if (over ? cur !== over : isShift(cur)) continue;
          // harfli kod (MG, Bİ, Dİ …) açıkça okunmuş ve hiçbir okuma vardiya göstermiyorsa toplam tutmasa da yazı geçerlidir
          if (want && cur && c.first === cur && (isLeave(cur) || c.code === cur) && !reads(c).some((v) => v !== cur)) continue;
          const rd = [...reads(c), c.syn, c.gTop].filter(Boolean);
          let to = want;
          if (!to) { to = rd.find((v) => isLeave(v) || v === 'OFF') || null; }
          // yazısı seçilemeyen hücreye, ancak satırın geri kalanı doluysa (soluk yazı) vardiya önerilir
          const full = Object.keys(R.r.cells).length >= N0 * 0.8;
          if (want && !c.sh && !full) continue;
          const fit = rowFits(R, d, to);
          const ev = rd.includes(to), weak = !cur || !!(R.r.guess && R.r.guess[d]);
          if (fit === true || (fit === null && weak && (ev || (!cur && full)))) cand.push({ R, d, to, c, fit, ev });
        }
        if (cand.length !== 1) continue;
        const q = cand[0], G = q.R.r.guess = q.R.r.guess || {};
        if (q.to) q.R.r.cells[d] = q.to; else delete q.R.r.cells[d];
        // satır + gün toplamı birlikte tutuyorsa vardiya kesindir; izin türü ya da tek toplam kaldıysa kontrol edilir
        const kesin = q.to && isShift(q.to) && q.fit === true && (q.ev || !reads(q.c).length); // hiçbir okumanın göstermediği vardiya, yazılı koda rağmen konuyorsa sorulur
        if (kesin) delete G[d]; else G[d] = true;
        if (q.fit === true) { q.R.r.verified = true; for (let e = 1; e <= N0; e++) if (isShift(q.R.r.cells[e]) && (e !== d || kesin)) delete G[e]; }
      }
    }
    // Üç sayımı da tutan günde tek şüpheli hücre bir vardiya ise o hücre de kanıtlanmıştır
    for (let d = 1; d <= N0; d++) {
      const v = use.map((x) => diff(x, d));
      const all = ['1', '2'].every((k) => use.some((x) => x.k === k && x.vals[d] != null)) && v.every((q) => q === 0 || q == null);
      const un = inc.filter((R) => !R.r.verified && (byRow.get(R) || {})[d] && R.r.guess && R.r.guess[d]);
      if (all && un.length === 1 && kd(un[0].r.cells[d]) && un[0].r.cells[d] !== '3' && ((q) => reads(q).includes(un[0].r.cells[d]) || q.syn === un[0].r.cells[d])(byRow.get(un[0])[d])) { delete un[0].r.guess[d]; byRow.get(un[0])[d].colOk = true; }
      // sayım tutmuyorsa o gün satırıyla kanıtlanmamış ve tek okumaya dayanan vardiyalar işaretlenir
      if (v.some((q) => q)) for (const R of inc) { const c = (byRow.get(R) || {})[d]; if (c && isShift(R.r.cells[d]) && reads(c).filter((z) => z === R.r.cells[d]).length < (R.r.verified ? 1 : 2)) (R.r.guess = R.r.guess || {})[d] = true; }
    }
    window.__vcol = { ex: ex ? ex.r.name : null, use: use.map((x) => [x.k, fitOf(x, ex)]), all: D.map((x) => [x.k, fitOf(x, ex)]) };
  }
  const groupHint = (c) => (c && c.gTop) || null;
  const rowUses3 = (cl) => { let a = 0, b = 0; for (const k of Object.values(cl)) { if (k === '3') a++; else if (k === '1') b++; } return a > b; };
  async function refine(P, res) {
    window.__vver = []; window.__vcol = null;
    if (!res.img) return;
    let img;
    try { img = await loadImg(res.img); } catch (e) { return; }
    const s = img.naturalWidth / (res.w || img.naturalWidth);
    const N0 = P.days;
    const rows = [];
    if (P.me && P.me.geo) rows.push({ r: P.me, me: true });
    for (const p of P.people) if (p.geo && !(P.me && p.name === P.me.name)) rows.push({ r: p, me: false });
    // satır aralığı (iki kişi satırı arasındaki uzaklık)
    const ys = rows.map((R) => R.r.geo.y).sort((a, b) => a - b);
    const dif = []; for (let i = 1; i < ys.length; i++) { const v = ys[i] - ys[i - 1]; if (v > 0) dif.push(v); }
    dif.sort((a, b) => a - b);
    const pitch = dif.length ? dif[Math.floor(dif.length / 2)] : null;
    const cells = [];
    for (const R of rows) {
      R.r.guess = R.r.guess || {};
      for (let d = 1; d <= N0; d++) {
        const t = cellCanvas(img, s, R.r.geo, d, pitch);
        const f = R.r.cells[d] || null;
        cells.push({ R, d, t, sh: t.black ? null : shape(t), first: !t.black && f && C.CODES[f] ? f : null, code: null });
      }
    }
    // 1) Her hücre ayrı ayrı, büyütülüp siyah-beyaza çevrilerek okunur (ilk okumadaki kayma ve renk sorunları olmasın)
    const todo = cells.filter((c) => c.sh);
    const PER = 96, COLS = 8;
    let ocrOk = false;
    // Mozaikler önce hazırlanır, sonra aynı anda en çok 3'ü okunur (daha hızlı, ekran takılmaz)
    const jobs = [];
    const mosaic = (part) => {
      const sw = Math.max(...part.map((c) => c.t.w)) + 70, sh = TILE_H + 56;
      const rowsN = Math.ceil(part.length / COLS);
      const M = document.createElement('canvas'); M.width = COLS * sw; M.height = rowsN * sh;
      const g = M.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, M.width, M.height);
      part.forEach((c, k) => { const x = (k % COLS) * sw + (sw - c.t.w) / 2, y = Math.floor(k / COLS) * sh + 28; g.drawImage(c.t.cv, Math.round(x), y); });
      return { part, sw, sh, M };
    };
    for (let i = 0; i < todo.length; i += PER) {
      jobs.push(mosaic(todo.slice(i, i + PER)));
      await new Promise((r) => setTimeout(r, 0)); // ekran güncellensin
    }
    // Günlük toplam satırlarının rakamları da tek tek okunur (sayfa okumasında bu küçük rakamların çoğu kaçıyor)
    const cntCells = [];
    for (const x of P.dayCounts || []) for (let d = 1; d <= N0; d++) {
      try { const t = cellCanvas(img, s, x.geo, d, pitch); if (!t.black && shape(t)) cntCells.push({ cnt: x, d, t }); } catch (e) { /* hücre okunmaz */ }
    }
    for (let i = 0; i < cntCells.length; i += PER) jobs.push(mosaic(cntCells.slice(i, i + PER)));
    let doneN = 0;
    const runJob = async (J) => {
      let words = null;
      // Android: her hücre kendi kutusunda ayrı okunur (tahmine kalmasın); olmazsa mozaik bütün olarak okunur
      if (hasTess()) { try { words = await tessOcr(J.M, `${J.part[0].cnt ? 'gridn' : 'grid'}:${J.sw}:${J.sh}:${COLS}:${J.part.length}`); } catch (e) { words = null; } }
      if (!words || !words.length) { try { words = await ocrImage(J.M); } catch (e) { words = null; } }
      doneN += J.part.length;
      if (busyText) busyText(`Hücreler tek tek okunuyor… ${Math.round((doneN / Math.max(1, todo.length + cntCells.length)) * 100)}%`, doneN / Math.max(1, todo.length + cntCells.length));
      if (!words) return;
      ocrOk = true;
      const { part, sw, sh } = J;
      const txt = {};
      for (const wd of words) {
        const cx = wd.x + wd.w / 2, cy = wd.y + wd.h / 2;
        const col = Math.floor(cx / sw), rw = Math.floor(cy / sh), k = rw * COLS + col;
        if (col < 0 || col >= COLS || k < 0 || k >= part.length) continue;
        (txt[k] = txt[k] || []).push({ x: cx, t: wd.t });
      }
      part.forEach((c, k) => {
        if (!txt[k]) return;
        const raw = txt[k].sort((a, b) => a.x - b.x).map((x) => x.t).join('');
        if (c.cnt) { const q = raw.replace(/[OoQ]/g, '0').replace(/[Il|]/g, '1').replace(/[^0-9A-Za-z]/g, ''); if (/^\d{1,2}$/.test(q)) c.val = +q; return; }
        const n = C.normCode(raw);
        if (n.code && C.CODES[n.code]) { c.code = n.code; c.raw = raw; }
      });
    };
    if (busyText) busyText('Hücreler tek tek okunuyor… 0%', 0);
    let qi = 0;
    await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, async () => { while (qi < jobs.length) { const J = jobs[qi++]; await runJob(J); } }));
    // (test: kayıtlı bir okuma raporundaki tek hücre okumalarıyla aynı süreci bilgisayarda yeniden çalıştırmak için)
    if (typeof window.__vReplay === 'function') { ocrOk = true; for (const c of todo) { const r = window.__vReplay(rows.indexOf(c.R), c.d); c.code = r || null; } }
    if (typeof window.__vReplayCnt === 'function') for (const c of cntCells) { const v = window.__vReplayCnt(c.cnt.k, c.d); if (v != null) c.val = v; }
    for (const x of P.dayCounts || []) for (const d of Object.keys(x.vals)) if (x.vals[d] > rows.length) delete x.vals[d]; // bitişik okunmuş rakamlar
    // iki okuma farklıysa o günün sayımı kullanılmaz
    for (const c of cntCells) { if (c.val == null) continue; const o = c.cnt.vals[c.d]; if (o == null) c.cnt.vals[c.d] = c.val; else if (o !== c.val) delete c.cnt.vals[c.d]; }
    // 1b) Yazı tipi örnekleriyle şekil karşılaştırması (rakamlar için güçlü, OFF/DR ayrımında zayıf)
    for (const c of todo) { const g0 = synGuess(c.sh); if (g0 && g0.margin > 0.025) c.syn = g0.code; }
    // Öğrenilmiş hücreler: kullanıcının daha önce düzelttiği hücre şekilleri (aynı çizelge yazı tipi)
    const LRN = V().learn || [];
    if (LRN.length) for (const c of todo) {
      let best = null, bd = 9;
      for (const L of LRN) { const dd = dist(c.sh, L); if (dd < bd) { bd = dd; best = L; } }
      if (best && bd < 0.06) { c.lrn = best.c; c.lrnD = bd; }
    }
    for (const c of todo) if (c.R.me) { c.R.r.shapes = c.R.r.shapes || {}; c.R.r.shapes[c.d] = { v: Array.from(c.sh.v, (x) => Math.round(x * 100) / 100), ar: Math.round(c.sh.ar * 1000) / 1000 }; }
    // Yazı tipi karşılaştırması bu fotoğrafta güvenilir mi? İlk okumayla çoğunlukla çelişen tahmin kodları kullanılmaz
    // (telefonda yazı tipleri farklı olabildiği için örn. kalın "1" hep "2" sanılabiliyor)
    {
      const agree = {}, seen = {};
      for (const c of todo) if (c.syn && c.first && ['1', '2', '3'].includes(c.first)) { seen[c.syn] = (seen[c.syn] || 0) + 1; if (c.syn === c.first) agree[c.syn] = (agree[c.syn] || 0) + 1; }
      const bad = new Set(Object.keys(seen).filter((k) => seen[k] >= 4 && (agree[k] || 0) / seen[k] < 0.75));
      if (bad.size && !window.__nocal) for (const c of todo) if (c.syn && bad.has(c.syn)) c.syn = null;
    }
    // 1c) Aynı fotoğrafta kesin okunmuş hücrelerin yazı şekilleriyle karşılaştırma (renge bakılmaz)
    try { shapeVotes(todo); } catch (e) { /* şekil kanıtı olmadan devam */ }
    // 2) Benzer görünen hücreleri grupla; grubun kodu çoğunluk oyuyla belirlenir
    //    (tek tek okuma 2 oy, ilk okuma 1 oy, yazı tipi karşılaştırması 1 oy)
    const groups = [];
    for (const c of todo) {
      let gb = null, gd = 9;
      for (const gq of groups) { const dd = dist(c.sh, gq.rep); if (dd < gd) { gd = dd; gb = gq; } }
      if (gb && gd < 0.14) gb.items.push(c); else groups.push({ rep: c.sh, items: [c] });
    }
    for (const gq of groups) {
      const votes = {};
      for (const c of gq.items) {
        if (c.code) votes[c.code] = (votes[c.code] || 0) + 2;
        if (c.first) votes[c.first] = (votes[c.first] || 0) + 1;
        if (c.syn && ['1', '2', '3'].includes(c.syn)) votes[c.syn] = (votes[c.syn] || 0) + (window.__nocal ? 1 : 0.5);
        if (c.lrn) votes[c.lrn] = (votes[c.lrn] || 0) + 3;
        if (c.shp) votes[c.shp] = (votes[c.shp] || 0) + 2;
      }
      const tot = Object.values(votes).reduce((a, b) => a + b, 0);
      const top = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
      gq.top = top && votes[top] >= (window.__nocal ? 2 : 1.5) && votes[top] / tot >= 0.55 ? top : null;
      gq.strong = !!(gq.top && votes[top] >= 8 && votes[top] / tot >= 0.8);
    }
    // oyu olmayan küçük gruplar, en yakın oylu gruba bağlanır (ör. az okunan 3'ler)
    const voted = groups.filter((g) => g.top);
    for (const gq of groups) {
      if (gq.top || !voted.length) continue;
      let best = null, bd = 9;
      for (const v of voted) { const dd = dist(gq.rep, v.rep); if (dd < bd) { bd = dd; best = v; } }
      if (best && bd < 0.2) { gq.top = best.top; gq.strong = false; gq.weak = true; }
    }
    const groupOf = new Map();
    for (const gq of groups) for (const c of gq.items) groupOf.set(c, gq);
    for (const gq of groups) for (const c of gq.items) c.gTop = gq.top || null;
    for (const R of rows) R.r.evid = 0;
    // İlk okumada neredeyse boş görünen satır (ör. yalnız fazla mesai yazılan ek satır): yalnız ilk okumada görülen hücreler alınır
    const firstN = new Map();
    // (sayfa okuması zayıfsa tek hücre okumaları da sayılır: dolu satır "boş satır" sanılmasın)
    for (const c of cells) if (c.first || (c.sh && c.code && C.CODES[c.code] && (c.syn === c.code || c.gTop === c.code))) firstN.set(c.R, (firstN.get(c.R) || 0) + 1);
    try { window.__vdbg = cells.map((c) => ({ c, n: c.R.r.name, d: c.d, first: c.first, code: c.code, syn: c.syn, shp: c.shp || null, shpD: c.shpD != null ? c.shpD : null, g: groupOf.get(c) ? groups.indexOf(groupOf.get(c)) : -1, top: groupOf.get(c) ? groupOf.get(c).top : null })); } catch (e) {}
    // 3) Sonuç: tek tek okunan kod; okunamadıysa grubun kodu (tahmin); o da yoksa ilk okuma
    for (const c of cells) {
      const R = c.R.r;
      R.blank = R.blank || {};
      if (c.t && c.t.black) R.blank[c.d] = true; else delete R.blank[c.d];
      const gq = groupOf.get(c);
      let code = null, guess = false, sparseHit = false;
      // hücre boş görünüyor ama sayfa okuması orada bir kod gördüyse (koyu zeminde soluk yazı, ör. kırmızı B.T): o kod, kontrol edilmek üzere
      // (satırın geri kalanı boşsa ekran deseninin harf sanılmasıdır, alınmaz)
      if (!c.sh) { code = c.first && !(c.t && c.t.black) && !(c.t && c.t.empty && (firstN.get(c.R) || 0) < N0 * 0.5) ? c.first : null; guess = !!code; }
      // senin düzelttiğin bir hücreyle neredeyse aynı şekil: öğrenilen kod
      else if (c.lrn && c.lrnD < 0.045) code = c.lrn;
      // az dolu satır (ay ortasında başlayan / ayrılan, tek gün gelen): ilk okuma ya da hücrenin tek başına okunması
      else if ((firstN.get(c.R) || 0) < N0 * 0.3) {
        code = c.code || (c.first && (!ocrOk || c.syn === c.first) ? c.first : null);
        // hiçbir okumada görünmeyen tek hücre (ör. ay içinde bir gün gelen): şekli hem örnekle hem benzer hücre grubuyla uyuşuyorsa
        if (!code && c.syn && gq && gq.top === c.syn && gq.items.length >= 3) { code = c.syn; sparseHit = true; }
        // Android: satırda birkaç gün yazılı ve bu hücrede de yazı var ama okunamadı: boş geçilmez, tahmin olarak işaretlenir
        if (!code && hasTess() && (firstN.get(c.R) || 0) >= 3) { const v = [c.syn, c.shp, c.gTop].filter((x) => ['1', '2', '3'].includes(x)); if (v.length) { code = v[0]; guess = true; } }
      }
      // aynı harfle başlayan iki harf kodu (BT / Bİ): ilk okumadaki (sayfanın bütün okunması) yazılış daha güvenilir
      else if (c.code && c.first && c.code !== c.first && /^[A-Z]/.test(c.first) && c.first[0] === c.code[0]) code = c.first;
      else if (c.code && c.first && c.code !== c.first && gq && gq.top) { code = gq.top; guess = gq.top !== c.first && gq.top !== c.code; }
      // tek okuma grupla çelişiyor ve ilk okuma ya da şekil karşılaştırması grubu destekliyorsa grubun kodu (ör. koyu OFF hücresi '3' okunmuşsa)
      else if (c.code && gq && gq.top && gq.top !== c.code && (c.first === gq.top || (c.syn === gq.top && gq.top === 'OFF' && /^[123]$/.test(c.code)))) code = gq.top;
      else if (c.code && !(gq && gq.strong && gq.top !== c.code)) code = c.code;
      else if (gq && gq.top) { code = gq.top; guess = !(c.code === gq.top || c.first === gq.top || c.syn === gq.top); }
      else if (c.first) { code = c.first; guess = ocrOk; }
      else if (c.code) code = c.code;
      else if (c.syn) { code = c.syn; guess = true; }
      // Şekil kanıtı: hücre, bu fotoğrafta kesin okunmuş hücrelere birebir benziyor ve başka bir okuma da (yazı tipi
      // örneği, sayfa okuması, benzer hücre grubu) aynı kodu gösteriyorsa o kod kesindir. İki okuma birlikte başka
      // kodu gösteriyorsa (tek hücre + sayfa okuması) değiştirilmez.
      const sparse = (firstN.get(c.R) || 0) < N0 * 0.3;
      if (c.shp && c.sh) {
        const conf = c.code && c.first && c.code === c.first;
        if (code === c.shp) guess = false;
        else if (!conf && (c.syn === c.shp || c.first === c.shp || c.lrn === c.shp || (gq && gq.top === c.shp))) { code = c.shp; guess = false; }
        else if (!code && !sparse) { code = c.shp; guess = true; }
      }
      // Noktalı İ ile biten izin kodları (Yİ, Üİ, Eİ …) hücre tek başına okununca "1" sanılabiliyor:
      // sayfa okuması ya da tek okuma harfli kodu görmüşse harfli kod alınır (satır toplamlarıyla ayrıca doğrulanır)
      const LET = (v) => !!v && /^[A-ZÇĞÖŞÜ]İ$/.test(v);
      if (code === '1' && c.first !== '1' && !(c.code === '1' && c.syn === '1') && (LET(c.first) || (LET(c.code) && c.syn !== '1'))) { code = LET(c.first) ? c.first : c.code; guess = true; }
      if (code) {
        // kaç bağımsız okuma bu kodu gösteriyor, kaçı başka kod gösteriyor
        // (yazı şekli karşılaştırması harfli kodlarda zayıf: boş ya da renkli hücreler de "Yİ" sanılabiliyor;
        //  yalnız rakamlar için karşı oy sayılır)
        const synCon = c.syn && ['1', '2', '3'].includes(c.syn) ? c.syn : null;
        const pro = [c.code, c.first, c.syn, c.shp, c.lrn].filter((v) => v && v === code).length;
        const con = [c.code, c.first, synCon, c.shp, c.lrn].filter((v) => v && v !== code).length;
        if (pro >= 2 && pro > con) guess = false;
        // tek bir okumaya dayanan ve başka okumayla çelişen kod (ör. soluk yeşil Yİ'nin "Mİ" okunması) kesin sayılmaz
        else if (pro <= 1 && con >= 1 && !(c.lrn === code && c.lrnD < 0.045)) guess = true;
        // çok sayıda hücrenin oy birliğiyle aynı kodu verdiği benzer şekil grubu, karşı okuma yoksa yeterlidir
        if (guess && gq && gq.strong && gq.top === code && !con) guess = false;
      }
      if (c.code || c.first || sparseHit) R.evid = (R.evid || 0) + 1;
      if (code) R.cells[c.d] = code; else delete R.cells[c.d];
      if (guess) R.guess[c.d] = true; else delete R.guess[c.d];
      if (R.raw && c.raw) R.raw[c.d] = c.raw;
    }
    // 3b) Satır doğrulaması: izin blokları ve çizelgenin kendi satır toplamları (gündüz / gece / toplam / saat)
    try { verifyRows(rows, cells, N0, P.dayCounts); } catch (e) { /* doğrulama olmadan devam */ }
    // BT (bayram tatili) ile Bİ (babalık izni) okumada karışabiliyor: satırda BT varsa ardışık Bİ'ler de BT'dir
    for (const R of rows) {
      const cl = R.r.cells; if (!Object.values(cl).includes('BT')) continue;
      for (const d of Object.keys(cl)) if (cl[d] === 'Bİ' && (cl[+d - 1] === 'BT' || cl[+d + 1] === 'BT')) cl[d] = 'BT';
    }
    // “Mİ” diye bir kod yok: Yİ'nin yanlış okunmasıdır; kontrol için işaretlenir
    for (const R of rows) for (const d of Object.keys(R.r.cells)) if (R.r.cells[d] === 'Mİ') { R.r.cells[d] = 'Yİ'; R.r.guess[d] = true; }
    // 4) Ekip isimleri: isim sütunu bütün olarak kesilir, temizlenir (siyah-beyaz, çizgisiz) ve yeniden okunur;
    //    ilk okumada kaçan ad / soyad tamamlanır.
    if ((ocrOk || hasTess())) {
      try {
        if (busyText) busyText('İsimler okunuyor…');
        const team = rows.filter((R) => !R.me);
        const geos = rows.map((R) => R.r.geo).filter((g) => g && g.nx != null && g.nx1 != null);
        if (team.length && geos.length >= 2) {
          const hMed = geos.map((g) => g.h).sort((a, b) => a - b)[Math.floor(geos.length / 2)] || 12;
          const th0 = geos.map((g) => g.theta || 0).sort((a, b) => a - b)[Math.floor(geos.length / 2)];
          const co = Math.cos(th0), si = Math.sin(th0);
          const colX0 = Math.min(...geos.map((g) => g.nx)) - hMed * 0.5, colX1 = nameColRight(res.words, geos, hMed);
          const xm = (colX0 + colX1) / 2;
          const ysO = geos.map((g) => xm * si + g.y * co);
          const pt = pitch || hMed * 2.2;
          const yTop = Math.min(...ysO) - pt * 0.7, yBot = Math.max(...ysO) + pt * 0.7;
          const X0 = Math.max(0, (colX0 - Math.abs(si) * (yBot - yTop)) * s), X1 = Math.min(img.naturalWidth, (colX1 + Math.abs(si) * (yBot - yTop)) * s);
          const Y0 = Math.max(0, yTop * s), Y1 = Math.min(img.naturalHeight, yBot * s);
          const crop = document.createElement('canvas'); crop.width = Math.round(X1 - X0); crop.height = Math.round(Y1 - Y0);
          crop.getContext('2d').drawImage(img, X0, Y0, crop.width, crop.height, 0, 0, crop.width, crop.height);
          // yazı yüksekliği ~40 px olacak şekilde büyüt; satır yüksekliğinin %60'ından uzun dikey çizgiler (hücre kenarı) silinir
          const sc = Math.max(1.5, Math.min(5, 40 / Math.max(4, hMed * s)));
          const pc = prepImage(crop, sc, { lv: Math.max(12, Math.round(pt * s * sc * 0.6)), lh: Math.max(20, Math.round(hMed * s * sc * 2.5)) });
          const words = hasTess() ? await tessOcr(pc, 'block') : await ocrImage(pc);
          if (words && words.length) {
            const LET = /[A-Za-zÇĞİÖŞÜçğıöşü]/g;
            const ok = (t) => { const L = (t.match(LET) || []).length; const lo = (t.match(/[a-zçğıöşü]/g) || []).length; return L >= 2 && lo / L < 0.5; };
            // kelimeleri satırlara (y) göre kümele
            const ws = words.map((wd) => {
              const ox = (X0 + (wd.x + wd.w / 2) / sc) / s, oy = (Y0 + (wd.y + wd.h / 2) / sc) / s;
              return { x: ox, yr: -ox * si + oy * co, t: wd.t.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü.]/g, '') };
            }).filter((w) => ok(w.t)).sort((a, b) => a.yr - b.yr);
            const lines = [];
            for (const w of ws) { const L = lines[lines.length - 1]; if (L && w.yr - L.y < pt * 0.45) { L.w.push(w); L.y = L.w.reduce((a, b) => a + b.yr, 0) / L.w.length; } else lines.push({ y: w.yr, w: [w] }); }
            // satırları en yakın kişiye bire bir eşle
            const pairs = [];
            lines.forEach((L, li) => team.forEach((R, ri) => { const d0 = Math.abs(R.r.geo.y - L.y); if (d0 < pt * 0.5) pairs.push({ li, ri, d0 }); }));
            pairs.sort((a, b) => a.d0 - b.d0);
            const usedL = new Set(), usedR = new Set();
            const SKIPW = /^(ADI|SOYADI|AD|SOYAD|VARDIYA|VARDİYA|AMIRI|AMİRİ|GUVENLIK|GÜVENLİK|MUDURU|MÜDÜRÜ|SABIT|SABİT|GOREVI|GÖREVİ)$/;
            for (const pq of pairs) {
              if (usedL.has(pq.li) || usedR.has(pq.ri)) continue; usedL.add(pq.li); usedR.add(pq.ri);
              const R = team[pq.ri];
              const old = String(R.r.name || '').replace(/[^A-Za-zÇĞİÖŞÜçğıöşü ]/g, ' ').replace(/\s+/g, ' ').trim();
              const ow = old.split(' ').filter((t) => t.length >= 2);
              let nw = lines[pq.li].w.sort((a, b) => a.x - b.x).map((w) => w.t.replace(/\./g, '')).filter((t) => !SKIPW.test(C.up(t)));
              // çizgi kalıntısından gelen baştaki İ/I: kalanı eski okumada varsa at
              nw = nw.map((t) => (/^[İI|]/.test(t) && t.length > 4 && ow.some((o) => C.up(o) === C.up(t.slice(1)) || C.sim(C.up(o), C.up(t.slice(1))) > 0.85) ? t.slice(1) : t));
              // bitişik okunan kelimeler (VELİYILMAZ): eski okumada ayrıysa ayır
              nw = nw.flatMap((t) => {
                const U = C.up(t);
                for (let a = 0; a < ow.length - 1; a++) { const j2 = C.up(ow[a] + ow[a + 1]); if (U === j2 || C.sim(U, j2) > 0.85) return [ow[a], ow[a + 1]]; }
                return [t];
              });
              if (nw.length < 2 || nw.length > 5) continue;
              const covers = ow.filter((o) => nw.some((n) => C.sim(C.up(n), C.up(o)) > 0.6 || C.up(n).includes(C.up(o)) || C.up(o).includes(C.up(n)))).length;
              if (ow.length && covers < Math.ceil(ow.length / 2)) continue;
              R.r.name2 = nw.join(' ');
            }
          }
        }
      } catch (e) { /* isim yeniden okunamazsa ilk okuma kalır */ }
    }
  }
  let busyText = null;

  // ===== Fotoğraf kalitesi =====
  // Keskinlik: yazı ve çizgi bulunan küçük karelerde en dik ışık geçişinin, karedeki ışık farkına oranı (ortanca).
  // Altı gerçek çizelgede 0,68 ve üstü; okumanın bozulduğu bulanık kopyalarında 0,25 ve altı ölçüldü.
  async function photoIssues(src) {
    const img = await loadImg(src), k = 1600 / img.naturalWidth, W = 1600, H = Math.max(40, Math.round(img.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, L = new Uint8Array(W * H), hist = new Array(256).fill(0);
    for (let i = 0, j = 0; j < L.length; i += 4, j++) { L[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8; hist[L[j]]++; }
    let q = 0, med = 0; while (med < 255 && (q += hist[med]) < L.length / 2) med++;
    const T = 32, r = [], tile = [], grad = [];
    for (let y = 0; y + T < H; y += T) for (let x = 0; x + T < W; x += T) {
      tile.length = 0; grad.length = 0;
      for (let b = y; b < y + T; b++) for (let a = x; a < x + T; a++) { const i = b * W + a, v = L[i]; tile.push(v); grad.push(Math.max(Math.abs(L[i + 1] - v), Math.abs(L[i + W] - v))); }
      tile.sort((a, b) => a - b); const n = tile.length, sp = tile[Math.floor(n * 0.99)] - tile[Math.floor(n * 0.01)];
      if (sp > 50) { grad.sort((a, b) => a - b); r.push(grad[Math.floor(n * 0.99)] / sp); }
    }
    r.sort((a, b) => a - b); const sharp = r.length >= 60 ? r[Math.floor(r.length / 2)] : null;
    window.__vq = { sharp, med, n: r.length, w: img.naturalWidth };
    const out = [];
    if (med < 50) out.push(['Karanlık', 'Işığı ya da ekran parlaklığını artır.']);
    else if (sharp == null) out.push(['Soluk ya da boş', 'Çizelgenin tamamı net görünsün.']);
    if (sharp != null && sharp < 0.3) out.push(['Bulanık', 'Telefonu sabit tut, netlemek için ekrana dokun, sonra çek.']);
    if (img.naturalWidth < 900) out.push(['Çok küçük', 'Resmin aslını seç; mesajlaşma uygulamaları fotoğrafı küçültebiliyor.']);
    return out;
  }
  // Sorun varsa kullanıcıya sorulur; "Yine de oku" derse true
  async function photoOk(list) {
    if (!list.length) return true;
    hideBusy();
    const r = await sheet({ icon: 'info', color: 'gold', title: 'Fotoğraf iyi görünmüyor', text: 'Böyle okunursa yanlış gün çıkma ihtimali yüksek. Yeniden çekmeni öneririm.',
      content: `<div class="v-qlist">${list.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
      actions: [{ t: 'Yine de oku', v: 2 }, { t: 'Yeniden çek', v: 1, primary: true }] });
    if (r.v === 1) { setTimeout(add, 250); return false; }
    if (r.v !== 2) return false;
    showBusy('Çizelge okunuyor…');
    return true;
  }
  async function onOcr(res) {
    if (!res || !res.ok) { hideBusy(); if (res && res.err && res.err !== 'cancel') alertS('Okunamadı', res.err, 'info', 'red'); return; }
    if (res.img) { let q = []; try { q = await photoIssues(res.img); } catch (e) { q = []; } if (!(await photoOk(q))) return; }
    // Android'de gelişmiş okuma çalışmadıysa nedeni kontrol ekranında gösterilir (sorun bildirilebilsin)
    ui.ocrWarn = null;
    if (hasTess() && res.tessErr) ui.ocrWarn = `Gelişmiş okuma çalışmadı, yedek okuma kullanıldı (${String(res.tessErr).slice(0, 160)}).`;
    else if (hasTess() && res.engine === 'tess' && (res.words || []).length < 40) ui.ocrWarn = `Gelişmiş okuma çok az yazı buldu (${(res.words || []).length} kelime).`;
    if (hasTess() && res.img && res.engine !== 'tess') {
      // Android: çizelge, temizlenmiş görüntü üzerinde Tesseract ile okunur (ML Kit tablolarda zayıf)
      try {
        showBusy('Çizelge okunuyor…');
        const im0 = await loadImg(res.img);
        const k = im0.naturalWidth / (res.w || im0.naturalWidth);
        const tw = await tessPage(im0, (f) => busyText && busyText(`Çizelge okunuyor… ${Math.round(f * 100)}%`, f));
        if (tw && tw.length > 40) res = { ...res, words: tw.map((w) => ({ ...w, x: w.x / k, y: w.y / k, w: w.w / k, h: w.h / k })), mlkit: res.words };
      } catch (e) { /* olmazsa ilk okuma kullanılır */ }
    }
    else if (!hasTess() && N && typeof N.ocrImage === 'function' && res.img && Array.isArray(res.words)) {
      // iPhone: temizlenmiş (siyah-beyaz, çizgisiz) görüntü de okunur; ilk okumada kaçan yazılar eklenir
      try {
        showBusy('Çizelge okunuyor…');
        const im0 = await loadImg(res.img);
        const k = im0.naturalWidth / (res.w || im0.naturalWidth);
        const sc = Math.max(1, Math.min(2, 3200 / Math.max(im0.naturalWidth, 1)));
        const cv = prepImage(im0, sc, { lh: Math.round(80 * sc / 3 * 1.5), lv: Math.round(60 * sc / 3 * 1.5) });
        const nb = Math.max(1, Math.min(3, Math.round(cv.height / 1100))), bh = Math.ceil(cv.height / nb), ov = Math.round(60 * sc);
        const add = [];
        for (let i = 0; i < nb; i++) {
          const a0 = Math.max(0, i * bh - ov), b0 = Math.min(cv.height, (i + 1) * bh + ov);
          const c = document.createElement('canvas'); c.width = cv.width; c.height = b0 - a0; c.getContext('2d').drawImage(cv, 0, a0, cv.width, b0 - a0, 0, 0, cv.width, b0 - a0);
          if (busyText) busyText(`Çizelge okunuyor… ${Math.round(((i + 1) / nb) * 100)}%`, (i + 1) / nb);
          const ws = await ocrImage(c);
          (ws || []).forEach((w) => { const cy = a0 + w.y + w.h / 2; if (cy >= (i === 0 ? -1 : i * bh) && cy < (i === nb - 1 ? cv.height + 1 : (i + 1) * bh)) add.push({ t: w.t, x: w.x / sc / k, y: (a0 + w.y) / sc / k, w: w.w / sc / k, h: w.h / sc / k }); });
        }
        const ov2 = (p, q) => { const x1 = Math.max(p.x, q.x), y1 = Math.max(p.y, q.y), x2 = Math.min(p.x + p.w, q.x + q.w), y2 = Math.min(p.y + p.h, q.y + q.h); return x2 > x1 && y2 > y1 ? ((x2 - x1) * (y2 - y1)) / Math.min(p.w * p.h, q.w * q.h) : 0; };
        const merged = res.words.slice();
        for (const w of add) if (w.w > 0 && w.h > 0 && !merged.some((o) => ov2(o, w) > 0.25)) merged.push(w);
        res = { ...res, words: merged, orig: res.words };
      } catch (e) { /* olmazsa ilk okuma kullanılır */ }
    }
    await loadSynFont();
    // Tablo çizgileri: satır ve sütunlar çizgilerden bulunur (yazılar doğru hücreye yerleşir)
    let grid = null;
    window.__vrect = null;
    try { if (busyText) busyText('Fotoğraf düzleştiriliyor…'); res = await rectify(res); } catch (e) { /* düzeltilemezse fotoğraf olduğu gibi okunur */ }
    try { if (busyText) busyText('Tablo çizgileri bulunuyor…'); grid = await findGrid(res); } catch (e) { grid = null; }
    window.__vgrid = grid ? { t: grid.t, h: grid.h.length, v: grid.v.length, cv: !!grid.cv } : null;
    let P = C.parseSheet(res.words, { name: myName(), grid });
    if (grid) {
      // çizgilerle bulunan tablo, yazı hizasından bulunandan kötüyse (eğri / perspektifli fotoğraf) kullanılmaz
      const P0 = C.parseSheet(res.words, { name: myName() });
      const sc = (Q) => (Q.ok ? (Q.me ? 1000 : 0) + Q.people.reduce((a, p) => a + Object.values(p.cells).filter((c) => C.CODES[c]).length, 0) : -1);
      window.__vgrid.sc = [sc(P), sc(P0)];
      if (sc(P0) > sc(P) * 1.04) { P = P0; grid = null; window.__vgrid.used = false; } else window.__vgrid.used = true;
    }
    // Son günlerin sütunları fotoğrafın dışında mı?
    if (P.ok && P.people.length && res.w) {
      const g0 = P.people[0].geo, x1 = g0.a + g0.b * (P.days + 0.35);
      if (x1 > res.w) { const last = Math.max(0, Math.floor((res.w - g0.a) / g0.b)); if (!(await photoOk([['Sağ kenar kesik', `${last + 1}–${P.days} arasındaki günler fotoğrafta görünmüyor.`]]))) return; }
    }
    // İsim sütunu satır satır yeniden okunur; adı ilk okumada kaçan satırlar da bulunur
    let lines = null;
    if (P.ok && (hasTess() || (N && typeof N.ocrImage === 'function'))) {
      try {
        if (busyText) busyText('İsimler okunuyor…');
        lines = await nameLines(P, res, grid);
        if (lines) {
          const ov2 = (p, q) => { const x1 = Math.max(p.x, q.x), y1 = Math.max(p.y, q.y), x2 = Math.min(p.x + p.w, q.x + q.w), y2 = Math.min(p.y + p.h, q.y + q.h); return x2 > x1 && y2 > y1 ? ((x2 - x1) * (y2 - y1)) / Math.min(p.w * p.h, q.w * q.h) : 0; };
          const geoYs = P.people.map((p) => p.geo && p.geo.y).filter((y) => y != null);
          const pt0 = lines.length > 1 ? Math.abs(lines[1].y - lines[0].y) : 20;
          const merged = res.words.slice();
          for (const L of lines) {
            if (geoYs.some((y) => Math.abs(y - L.y) < pt0 * 0.4)) continue; // bu satırın adı zaten var
            const parts = L.words.flatMap((w) => { const fx = /^[A-ZÇĞİÖŞÜ]+$/.test(C.up(w.t)) ? fixTok(w.t) : [w.t]; return fx.length > 1 ? fx.map((t, k) => ({ ...w, t, x: w.x + k * w.w * 0.5, w: w.w * 0.48 })) : [w]; });
            for (const w of parts) if (!merged.some((o) => ov2(o, w) > 0.3)) merged.push(w);
          }
          const realN = (PP) => PP.people.filter((p) => cleanName(p.name).length >= 3).length;
          const P2 = C.parseSheet(merged, { name: myName(), grid });
          if (P2.ok && (P2.me || !P.me) && (P2.people.length > P.people.length || (P2.people.length === P.people.length && realN(P2) > realN(P)))) { P = P2; res = { ...res, words: merged }; }
        }
      } catch (e) { /* isim sütunu okunamazsa ilk okuma kalır */ }
    }

    if ((!P.ok || !P.me) && res.orig) { const P2 = C.parseSheet(res.orig, { name: myName() }); if (P2.ok && (P2.me || !P.ok)) { P = P2; res = { ...res, words: res.orig }; } }
    if ((!P.ok || !P.me) && res.mlkit) { const P2 = C.parseSheet(res.mlkit, { name: myName() }); if (P2.ok && (P2.me || !P.ok)) { P = P2; res = { ...res, words: res.mlkit }; } }
    if (!P.ok) { hideBusy(); alertS('Çizelge okunamadı', P.err, 'info', 'red'); return; }
    let y = P.year, m = P.month;
    // Android: kullanıcının adı sayfa okumasında eksikse ("YILMAZ") isim sütununun ayrı okumasında aranır; sormadan önce
    if (hasTess() && !P.me && P.people.length && lines) {
      const N = C.up(myName()).replace(/[^A-Z]/g, ''); let L = null, bs = 0.8;
      for (const q of lines) { const t = C.up(q.text || '').replace(/[^A-Z]/g, ''), v = N && t ? Math.max(C.sim(t, N), C.sim(t.slice(-N.length), N)) : 0; if (v >= bs) { bs = v; L = q; } }
      const p = L && P.people.filter((q) => q.geo).sort((a, b) => Math.abs(a.geo.y - L.y) - Math.abs(b.geo.y - L.y))[0];
      if (p && Math.abs(p.geo.y - L.y) < p.geo.h) P.me = { name: p.name, cells: p.cells, raw: p.raw, fm: p.fm, geo: p.geo, totals: p.totals, missing: [], unknown: [] };
    }
    if (!P.me && P.people.length) {
      hideBusy();
      const v = await pickS({ title: `“${myName()}” bulunamadı · hangisi sensin?`, options: P.people.map((p, i) => ({ v: i, t: p.name })) });
      if (v === undefined) return;
      const p = P.people[v];
      P.me = { name: p.name, cells: p.cells, raw: p.raw, fm: p.fm, geo: p.geo, missing: [], unknown: [] };
      if (await confirmS('Bu adı kaydedeyim mi?', `Sonraki çizelgelerde seni “${p.name}” olarak arayayım mı?`, 'Kaydet', false, 'person')) { V().name = p.name; X.persist(); }
    }
    if (!P.me) { hideBusy(); alertS('Satırlar okunamadı', 'Çizelgedeki isimler ve günler okunamadı. Daha yakından ve düz bir fotoğraf dene.', 'info', 'red'); return; }
    showBusy('Hücreler tek tek okunuyor…');
    window.__vlines = lines ? lines.map((L) => [Math.round(L.y), L.text]) : null;
    try { await refine(P, res); } catch (e) { /* ilk okuma yeterli olmazsa kullanıcı düzeltir */ }
    // İsim adayları: satır satır okuma (Tesseract) ve Android'de ML Kit'in sayfa okuması.
    // En "isim gibi" olan seçilir; Türkçe harfler (Ğ, Ü, Ş…) adaylardan hangisinde varsa o yazılış kullanılır.
    try {
      const ml = mlNames(P, res);
      const pt0 = lines && lines.length > 1 ? Math.max(8, Math.min(...lines.slice(1).map((L, i) => L.y - lines[i].y).filter((d) => d > 4))) : 20;
      P.people.forEach((p, pi) => {
        if (!p.geo) return;
        const cands = [];
        if (lines && lines.length) {
          let best = null, bd = 1e9;
          for (const L of lines) { const d0 = Math.abs(L.y - p.geo.y); if (d0 < bd) { bd = d0; best = L; } }
          if (best && bd <= pt0 * 0.45) cands.push(cleanName(best.text));
        }
        const mlc = ml && ml[pi] ? cleanName(ml[pi]) : '';
        if (mlc) cands.push(mlc);
        // ilk okumadaki isim de aday (sonraki okumalar baş harfi kaçırabiliyor: İBRAHİM -> BRAHİM)
        if (p.name2 && cleanName(p.name)) cands.push(cleanName(p.name));
        const old = cleanName(p.name2 || p.name); const ow = old.split(' ').filter((t) => t.length >= 2);
        let pick = old, ps = nameScore(old);
        for (const cand of cands) {
          const nw = cand.split(' ').filter(Boolean);
          if (nw.length < 2 || nw.length > 5) continue;
          const covers = ow.filter((o) => nw.some((n) => C.sim(C.up(n), C.up(o)) > 0.6 || C.up(n).includes(C.up(o)) || C.up(o).includes(C.up(n)))).length;
          if (ow.length >= 2 && covers < Math.ceil(ow.length / 2)) continue;
          // ML Kit isimleri temiz okur: öncelik onda (Tesseract adayı ancak açıkça daha iyiyse seçilir)
          const sc = nameScore(cand) + (cand === mlc ? 2.5 : 0); if (sc > ps) { pick = cand; ps = sc; }
        }
        // Türkçe harfli yazılış: aynı kelimenin (Türkçe harfler sayılmadan) başka adaydaki yazılışı daha çok Türkçe harf içeriyorsa
        const pool = [old, ...cands].join(' ').split(' ').filter(Boolean);
        const trN = (w) => (w.match(/[ÇĞİÖŞÜ]/g) || []).length;
        const caps = (q) => /^[A-ZÇĞİÖŞÜ]+$/.test(q);
        const fixed = pick.split(' ').map((w, wi) => {
          let b = w; const U = C.up(w);
          if (!NAMES.has(U)) {
            // sözlükteki ada çok benzeyen kelime (VAVUZ -> YAVUZ, BRAHİM -> İBRAHİM): adaylardan birinde o ad okunmuşsa
            for (const q of pool) if (NAMES.has(C.up(q)) && C.sim(C.up(q), U) >= 0.75) { b = NAME_TR.get(C.up(q)); break; }
            if (b === w) for (const q of pool) if (caps(q) && trN(q) > trN(b) && Math.abs(q.length - w.length) <= 1 && C.sim(C.up(q), U) >= 0.8) b = q;
            // ilk kelimenin baş harfi okunmamışsa (BRAHİM -> İBRAHİM): sözlükte tek bir ad bununla bitiyorsa
            if (b === w && wi === 0 && U.length >= 4) { const hits = [...NAMES].filter((N) => N.length === U.length + 1 && N.endsWith(U)); if (hits.length === 1) b = NAME_TR.get(hits[0]); }
          }
          return b;
        }).join(' ');
        if (fixed !== old) p.name2 = fixed;
      });
    } catch (e) { /* isim adayları olmazsa ilk okuma kalır */ }
    window.__vnames = P.people.map((p) => [p.name, p.name2 || '']);
    // Okuma raporu (yalnız kullanıcı paylaşırsa gönderilir): sorunları birebir yeniden üretmek için
    try {
      const r1 = (w) => ({ t: w.t, x: Math.round(w.x * 10) / 10, y: Math.round(w.y * 10) / 10, w: Math.round(w.w * 10) / 10, h: Math.round(w.h * 10) / 10 });
      ui.ocrReport = { v: 5, dayCounts: (P.dayCounts || []).map((x) => [x.k, x.vals]), col: window.__vcol || null, app: (() => { try { return window.Android && window.Android.version ? String(window.Android.version()) : ''; } catch (e) { return ''; } })(), at: new Date().toISOString(), ua: navigator.userAgent, caps, engine: res.engine || '', angle: res.angle, scale: res.scale, tessErr: res.tessErr || '', w: res.w, h: res.h,
        words: (res.words || []).map(r1), mlkit: (res.mlkit || []).map(r1), names: window.__vnames, lines: window.__vlines || null,
        cells: (window.__vdbg || []).map((c) => [c.n, c.d, c.first, c.code, c.syn, c.top, c.shp, c.shpD, (c.c && c.c.R.r.cells[c.d]) || null, !!(c.c && c.c.R.r.guess && c.c.R.r.guess[c.d])]) };
    } catch (e) { ui.ocrReport = null; }
    hideBusy();
    if (!m) {
      await alertS('Ay okunamadı', 'Çizelgenin hangi aya ait olduğunu seç.', 'date', 'gold');
      const n = new Date(); const sel = await monthS(n.getFullYear(), n.getMonth() + 1); if (!sel) return; y = sel.y; m = sel.m;
    }
    const me = P.me;
    const N0 = C.daysIn(y, m);
    const cells = {};
    for (let d = 1; d <= N0; d++) if (me.cells[d]) cells[d] = me.cells[d];
    const team = P.people.filter((p) => p.name !== me.name).map((p) => { const c = {}; for (const d of Object.keys(p.cells)) if (C.CODES[p.cells[d]] || V().codes[p.cells[d]]) c[d] = p.cells[d]; const ocr = cleanName(p.name2 || p.name) || cleanName(p.name) || 'İSİM OKUNAMADI'; return { n: learnedName(ocr), ocr, c, role: roleName(p.role), boss: isBossRole(p.role), evid: p.evid, q: { geo: p.geo, tot: C.totalOf(p.totals) != null, ok: !!p.verified, g: Object.keys(p.guess || {}).filter((d) => p.guess[d] && c[d]).map(Number) } }; })
      // tek gün bile çalışan (ay ortasında başlayan / ayrılan, yardıma gelen) herkes alınır; okunmuş en az bir hücre yeter
      .filter((p) => Object.keys(p.c).length >= 1 && p.evid !== 0 && (p.evid == null || p.evid >= Math.min(4, Object.keys(p.c).length)))
      .map(({ evid, ...p }) => p);
    // Aynı kişi çizelgede iki satırda olabilir (ör. en altta ek satır): satırlar birleşir,
    // aynı gün hem gündüz hem gece varsa 24 saat (1+2) olur
    const nk = (n) => C.up(n || '').replace(/[^A-Z]/g, '');
    const sameP = (a, b) => { const A = nk(a), B = nk(b); return A.length >= 5 && B.length >= 5 && C.sim(A, B) >= 0.85; };
    const meNames = [me.name, me.name2, myName(), ...P.people.filter((q) => q.name === me.name).map((q) => q.name2)].filter(Boolean);
    for (let i = team.length - 1; i >= 0; i--) {
      const t = team[i];
      if (meNames.some((n) => sameP(n, t.ocr) || sameP(n, t.n))) {
        for (const d of Object.keys(t.c)) { const mc = mergeCode(cells[d], t.c[d]); if (mc) cells[d] = mc; }
        team.splice(i, 1);
      }
    }
    for (let i = 0; i < team.length; i++) for (let j = team.length - 1; j > i; j--) {
      if (!(sameP(team[i].n, team[j].n) || sameP(team[i].ocr, team[j].ocr))) continue;
      for (const d of Object.keys(team[j].c)) { const mc = mergeCode(team[i].c[d], team[j].c[d]); if (mc) team[i].c[d] = mc; }
      if (!team[i].role && team[j].role) { team[i].role = team[j].role; team[i].boss = team[j].boss; }
      if (team[i].q && team[j].q) { team[i].q.g = [...new Set([...team[i].q.g, ...team[j].q.g])]; team[i].q.ok = team[i].q.ok && (team[j].q.ok || !team[j].q.tot); }
      team.splice(j, 1);
    }
    // En alttaki ek satırda isim eksik okunmuşsa ("YILMAZ"): birkaç günlük satır, adı içinde geçen TEK kişiye eklenir
    for (let j = team.length - 1; j >= 0; j--) {
      const t = team[j], nd = Object.keys(t.c).length; if (nd > 5) continue;
      const l = team.filter((q, i) => i !== j && Object.keys(q.c).length > nd && inName(q.n, t.n) && Object.keys(t.c).every((d) => mergeCode(q.c[d], t.c[d])));
      if (l.length !== 1) continue;
      for (const d of Object.keys(t.c)) l[0].c[d] = mergeCode(l[0].c[d], t.c[d]);
      if (l[0].q && t.q) l[0].q.g = [...new Set([...l[0].q.g, ...t.q.g])];
      team.splice(j, 1);
    }
    ui.impMeRole = roleName(me.role || (P.people.find((q) => q.name === me.name) || {}).role);
    ui.imp = { y, m, cells, orig: { ...cells }, raw: me.raw || {}, fm: { ...(me.fm || {}) }, guess: { ...(me.guess || {}) }, shapes: me.shapes || null, blank: { ...(me.blank || (P.people.find((q) => q.name === me.name) || {}).blank || {}) }, geo: me.geo, img: res.img || null, iw: res.w, ih: res.h, name: me.name, meq: { tot: C.totalOf(me.totals) != null, ok: !!me.verified }, team, hours: P.hours || {}, applyHours: true };
    X.push('v_review');
  }
  // Kullanıcının düzelttiği isimler: aynı (ya da çok benzer) okunan isim sonraki aylarda kendiliğinden düzelir
  function learnedName(ocr) {
    const map = V().nameFix || {}; const U = C.up(ocr).replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
    if (!U) return ocr;
    if (map[U]) return map[U];
    let best = null, bs = 0;
    for (const k of Object.keys(map)) { const sv = C.sim(U.replace(/ /g, ''), k.replace(/ /g, '')); if (sv > bs) { bs = sv; best = k; } }
    return best && bs >= 0.8 ? map[best] : ocr;
  }
  function rememberName(ocr, name) {
    const U = C.up(ocr || '').replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
    if (!U) return;
    const v = V(); v.nameFix = v.nameFix || {};
    if (name) v.nameFix[U] = name; else delete v.nameFix[U];
  }
  // OCR'ın isimlerin başına eklediği çizgi, tırnak ve küçük harfli kırıntıları temizle
  // Sık kullanılan adlar: bitişik okunan ad-soyadı ayırmak ve çizgiden gelen baştaki 'İ' harfini atmak için
  const NAME_TR = new Map('ABDULLAH ADEM AHMET ALPER ALPEREN ALİ ANIL ARDA ARİF ATAKAN AYDIN AYLİN AYŞE AYŞEGÜL BARIŞ BATUHAN BAYRAM BEKİR BEKİRCAN BERAT BERK BERKAY BETÜL BORA BURAK BURCU BURHAN BÜLENT BÜŞRA BİLGİN BİRKAN CAN CANER CELAL CELİL CEM CEMAL CENK CEVDET CEYHUN COŞKUN CİHAN DENİZ DERYA DOĞAN DOĞUKAN DURMUŞ DUYGU DİLEK EBRU EGE EKREM ELİF EMRE EMİN EMİNE EMİR EMİRHAN ENES ENGİN ERAY ERCAN ERDAL ERDEM EREN ERHAN ERKAN ERSİN ERTUĞRUL ESRA ESİN EYYÜP EYÜP FADİME FATMA FATİH FERHAT FIRAT FUAT FURKAN GAMZE GÖKAY GÖKHAN GÜLAY GÜLSÜM GÜRKAN GİRAY GİZEM HACER HAKAN HAKKI HALİL HAMZA HANDE HARUN HASAN HATİCE HAVVA HAYDAR HÜLYA HÜSEYİN HÜSNÜ HİKMET KAAN KADİR KEMAL KENAN KORAY KORKMAZ KUBİLAY KÜBRA KÜRŞAT LEVENT MAHMUT MEHMET MEHMETCAN MELEK MELİKE MERT MERVE MERYEM MESUT METİN MEVLÜT MUHAMMED MUHAMMET MURAT MUSA MUSTAFA NAZLI NAİM NECATİ NECMİ NESLİHAN NURAY NURİ NİHAT OKAN OKTAY ONUR ORHAN ORHUN OSMAN OĞUZ OĞUZHAN PINAR RABİA RAMAZAN RAŞİT RECEP REŞAT RIZA SALİH SAMET SAVAŞ SAİT SEDA SEDAT SEFA SELÇUK SELİM SELİN SEMRA SENCER SERCAN SERDAR SERHAT SERKAN SEVDA SEVGİ SEZER SONER SONGÜL SÜLEYMAN SÜMEYYE SİBEL SİNAN TAHA TAHİR TAMER TANER TARIK TAYFUN TOLGA TUBA TUNA TUNCAY TURGUT TUĞRUL TÜLAY UMUT UĞUR VEDAT VEYSEL VOLKAN VURAL YAHYA YAKUP YALÇIN YASEMİN YASİN YAVUZ YAŞAR YILMAZ YUNUS YUSUF YUSUFCAN YİĞİT ZAFER ZEHRA ZEKERİYA ZEKİ ZEYNEP ZİYA ÇAĞLA ÖMER ÖZCAN ÖZGÜR ÖZKAN ÖZLEM ÜMÜT ÜMİT İBRAHİM İLHAN İLKER İLYAS İREM İRFAN İSA İSMAİL ŞAHİN ŞENOL ŞEYMA ŞÜKRAN ŞÜKRÜ ERDOĞAN ALİ GÖRKEM MAHMUT YAKUP EMRE RESUL AKIN ALPAY ATİLLA AYHAN BAHADIR BEDİRHAN BİLAL CEYHAN DOĞAN DURSUN ERKAN ERSAN FAHRİ FARUK FEVZİ GÜRSEL HALİT HAYRETTİN İSMET KAMİL KEREM KUDRET LÜTFİ MEHMETALİ MİTHAT MUAMMER MUHAMMET MUHARREM MURAT NEVZAT NİYAZİ OKTAY ÖNDER ÖZER RAMİZ REMZİ RIDVAN SABRİ SADIK SAFFET SEDAT SELAHATTİN SERDAR SERTAÇ SITKI ŞAKİR ŞEREF TALHA TEKİN TUNAHAN UFUK VAHİT YASİN YİĞİTCAN YUNUSEMRE ZAFER ZÜLFİKAR DERYA ZEYNEP EMİNE'.split(' ').filter((x, i, a) => x && a.indexOf(x) === i).map((x) => [C.up(x), x]));
  const NAMES = new Set(NAME_TR.keys());
  const fixTok = (w0, first = true) => {
    const w = String(w0).normalize('NFC');
    const U = C.up(w);
    // sözlükteki ad: Türkçe yazılışı kullanılır (NIHAT -> NİHAT, IBRAHIM -> İBRAHİM)
    if (NAMES.has(U)) return [NAME_TR.get(U)];
    // baştaki çizgi/kırıntı (en çok 2 harf): İBERAT -> BERAT, JZEHRA -> ZEHRA (yalnızca ilk kelimede)
    // (yalnız çizgiye benzeyen harfler atılır: ERDOĞAN -> DOĞAN olmasın)
    const junk = (n) => /^[IJL1]+$/.test(U.slice(0, n));
    if (first) for (const off of [1, 2]) if (U.length - off >= 4 && junk(off) && NAMES.has(U.slice(off))) return [NAME_TR.get(U.slice(off))];
    // bitişik ad+soyad: AHMETYILMAZ -> AHMET YILMAZ, AYSENURDEMIR -> AYŞE NUR DEMİR
    if (U.length >= 7) {
      for (const off of first ? [0, 1, 2].filter((o) => !o || junk(o)) : [0]) {
        for (let k = Math.min(10, U.length - 3 - off); k >= (off || !first ? 4 : 3); k--) {
          const head = U.slice(off, off + k);
          if (NAMES.has(head)) return [NAME_TR.get(head), ...fixTok(w.slice(off + k), false)];
        }
      }
    }
    return [w];
  };
  const inName = (a, b) => { const t = (n) => C.up(n || '').split(/[^A-Z]+/).filter((w) => w.length > 1); let A = t(a), B = t(b); if (A.length > B.length) [A, B] = [B, A]; return A.length > 0 && A.some((w) => w.length >= 4) && A.every((w) => B.includes(w)); };
  const cleanName = (n) => {
    let t = String(n || '').normalize('NFC').replace(/[‘’'"`|_\[\]{}()<>~=—–:;,©.]/g, ' ').split(/\s+/).filter(Boolean)
      .filter((w) => { const lo = (w.match(/[a-zçğıöşü]/g) || []).length; return !(w.length <= 4 && lo > w.length / 2) && /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(w); })
      .filter((w) => !ROLE_RX.test(C.up(w).replace(/[^A-Z]/g, '')));
    // baştaki 1-2 harflik kırıntılar (PE, FI, J) atılır
    while (t.length > 1 && C.up(t[0]).replace(/[^A-Z]/g, '').length <= 2 && t.slice(1).join('').length >= 6) t.shift();
    t = t.flatMap((w, i) => (/^[A-Za-zÇĞİÖŞÜçğıöşü]+$/.test(w) ? fixTok(w, i === 0) : [w]))
      .filter((w, i, a) => !(i === a.length - 1 && i >= 2 && C.up(w).replace(/[^A-Z]/g, '').length <= 2));
    return t.filter((w, i) => !i || C.up(w) !== C.up(t[i - 1])).join(' ');
  };
  const nameScore = (n) => String(n || '').split(' ').filter(Boolean).reduce((a, w) => {
    const U = C.up(w);
    if (NAMES.has(U)) return a + 3;
    if (!/^[A-ZÇĞİÖŞÜ]+$/.test(w)) return a - 2;
    return a + (w.length >= 3 && w.length <= 12 && /[AEIOUÖÜ]/.test(U) && !/[QWX]/.test(U) ? 1.5 : -1);
  }, 0);
  // İki satırın aynı günkü kodları: gündüz (1 / OR) ve gece (2) birlikte -> 24 saat; çalışılan vardiya izinli günden önce gelir
  const mergeCode = (a, b) => {
    if (!a) return b || null; if (!b || a === b) return a;
    const S = new Set([a, b]);
    if ((S.has('1') || S.has('OR')) && S.has('2')) return '1+2';
    if (S.has('1+2')) return '1+2';
    const sa = def(a).kind === 'shift', sb = def(b).kind === 'shift';
    return sb && !sa ? b : a;
  };
  function learnShape(sh, code) {
    const v = V(); v.learn = v.learn || [];
    const L = v.learn;
    const it = { v: sh.v, ar: sh.ar, c: code };
    let bi = -1, bd = 9;
    for (let i = 0; i < L.length; i++) { const dd = dist(it, L[i]); if (dd < bd) { bd = dd; bi = i; } }
    if (bi >= 0 && bd < 0.03) { L[bi] = it; } else { L.push(it); if (L.length > 300) L.shift(); }
    X.persist();
  }
  const isBossRole = (r) => /M\W*[UÜ]+\W*D\W*[UÜ]+\W*R/.test(C.up(r || ''));
  const roleName = (r) => { const u = C.up(r || ''); return /M\W*U+\W*D\W*U+\W*R/.test(u) ? 'Güvenlik Müdürü' : /AM\W*I\W*R/.test(u) ? 'Vardiya Amiri' : /SAB\W*I\W*T|SASIF/.test(u) ? 'Sabit' : ''; };
  const AMIR = 'Vardiya Amiri', MUDUR = 'Güvenlik Müdürü';
  const isBoss = (p) => !!p && (p.boss || p.role === MUDUR);
  const roleTag = (p) => (isBoss(p) ? ` (${MUDUR})` : p && p.role === AMIR ? ` (${AMIR})` : '');
  // Ayarlar'da seçilen görev (çizelgede yazan görev değil)
  const gorevim = () => C.up((X.st().profile || {}).role || '').trim();
  const amirim = () => gorevim() === C.up(AMIR), mudurum = () => gorevim() === C.up(MUDUR);
  const titleCase = (s) => String(s).toLocaleLowerCase('tr-TR').replace(/(^|\s)(\S)/g, (a, b, c) => b + c.toLocaleUpperCase('tr-TR'));

  // Fotoğraftan gün hücresi kesiti (kontrol ekranında okunan değerin altında görünür)
  let imgEl = null, imgSrc = null;
  function cropAll(root, geo0, key) {
    const I = ui.imp, geo = geo0 || (I && I.geo), kk = key || 'crop';
    if (!I || !I.img || !geo) return;
    const run = () => {
      const s = imgEl.naturalWidth / (I.iw || imgEl.naturalWidth);
      (root || document).querySelectorAll(`[data-${kk}]`).forEach((el) => {
        const k = el.dataset[kk];
        const b = k === 'name' ? C.nameBox(geo) : C.cellBox(geo, +k);
        const cv = document.createElement('canvas');
        const w = Math.max(8, Math.round(b.w * s)), h = Math.max(8, Math.round(b.h * s));
        const sc = Math.min(4, 120 / w);
        cv.width = Math.round(w * sc); cv.height = Math.round(h * sc);
        const g = cv.getContext('2d');
        g.translate(cv.width / 2, cv.height / 2); g.rotate(-(geo.theta || 0)); g.scale(sc, sc);
        g.drawImage(imgEl, -b.cx * s, -b.cy * s);
        el.innerHTML = ''; el.appendChild(cv);
      });
    };
    if (imgEl && imgSrc === I.img && imgEl.complete) { run(); return; }
    imgEl = new Image(); imgSrc = I.img; imgEl.onload = run; imgEl.src = I.img;
  }
  // Okuma güven özeti: kimin vardiyaları çizelgenin kendi toplamlarıyla tutuyor, kime bakmak gerekiyor
  function trustCard(I, mine) {
    const T = (I.team || []).map((t, i) => ({ t, i })).filter((x) => x.t.q);
    if (!T.length) return '';
    const all = T.length + 1, tot = T.filter((x) => x.t.q.tot).length + (I.meq && I.meq.tot ? 1 : 0), ok = T.filter((x) => x.t.q.tot && x.t.q.ok).length + (I.meq && I.meq.tot && I.meq.ok ? 1 : 0);
    const look = T.filter((x) => x.t.q.g.length || (x.t.q.tot && !x.t.q.ok));
    const clean = all - look.length - (mine ? 1 : 0);
    const lvl = clean >= all * 0.9 ? 'ok' : clean >= all * 0.7 ? 'gs' : 'warn';
    return secH('Okuma özeti', `<em>${clean} / ${all} kişide şüphe yok</em>`)
      + `<div class="v-chk ${lvl} solo">${ic(lvl === 'ok' ? 'check' : 'info')}<span>${tot ? `${ok} kişinin vardiyaları çizelgedeki toplamıyla birebir tutuyor. ${tot < all ? `${all - tot} kişinin toplamı fotoğrafta okunamadı. ` : ''}` : 'Satır toplamları fotoğrafta okunamadı, o yüzden toplamla kontrol yapılamadı. '}${look.length ? `Şu ${look.length} kişiye bak:` : 'Ekipte bakman gereken kimse yok.'}</span></div>`
      + (look.length ? card(...look.map(({ t, i }) => row({ lead: `<span class="v-av k-other">${esc(initials(t.n))}</span>`, title: t.n, sub: [t.q.g.length ? `${t.q.g.length} gün emin değil: ${t.q.g.slice(0, 8).join(', ')}${t.q.g.length > 8 ? '…' : ''}` : '', t.q.tot && !t.q.ok ? 'toplamı tutmuyor' : ''].filter(Boolean).join(' · '), act: `A.vRvTeam(${i})` }))) : '');
  }
  function reviewView() {
    const I = ui.imp;
    if (!I) return topBar('Çizelge', { back: true }) + '<p class="foot">İçe aktarılacak çizelge yok.</p>';
    const N0 = C.daysIn(I.y, I.m);
    const old = monthOf(I.y, I.m);
    const diff = [];
    // Okunamayan (boş) günler eski kaydı silmez; yalnızca elle boşaltılırsa değişiklik sayılır
    if (old) for (let d = 1; d <= N0; d++) { const a = old.cells[d] || null, b = I.cells[d] || null; if (a !== b && (b || (I.edit && I.edit[d]))) diff.push(d); }
    I.take = I.take || {};
    for (const d of diff) if (!Object.prototype.hasOwnProperty.call(I.take, d)) I.take[d] = !(old.edited && old.edited[d]) && !(I.cells[d] && def(I.cells[d]).unknown);
    const missing = [], guess = [];
    for (let d = 1; d <= N0; d++) { if (!I.cells[d] && I.blank && I.blank[d]) continue; if (!I.cells[d] || def(I.cells[d]).unknown) missing.push(d); else if (I.guess && I.guess[d] && !(I.edit && I.edit[d])) guess.push(d); }
    const cnt = { g: 0, n: 0, t3: 0, off: 0 };
    for (const d of Object.keys(I.cells)) { const c = I.cells[d]; const q = gn(c); cnt.g += q.g; cnt.n += q.n; cnt.t3 += q.t3; if (c === 'OFF') cnt.off++; }
    let h = topBar(ymLabel(I.y, I.m), { back: true, over: old ? 'Çizelge güncellemesi' : 'Okunan çizelge' });
    h += card(row({ lead: I.img ? `<span class="v-crop name" data-crop="name"></span>` : tile('person', 'blue'), title: I.name || myName(), sub: `${cnt.g} gündüz · ${cnt.n} gece${cnt.t3 ? ` · ${cnt.t3} 3. vardiya` : ''} · ${cnt.off} izinli` }));
    if (ui.ocrWarn) h += `<div class="v-chk warn solo">${ic('info')}<span>${esc(ui.ocrWarn)} Bu ekranın görüntüsünü gönderirsen düzeltebilirim.</span></div>`;
    if (missing.length) h += `<div class="v-chk warn solo">${ic('info')}<span>${missing.length} gün okunamadı (kırmızı). Dokunup doğru kodu seç.</span></div>`;
    if (guess.length) h += `<div class="v-chk gs solo">${ic('info')}<span>${guess.length} gün benzer hücrelere bakılarak tahmin edildi (turuncu). Fotoğrafla karşılaştır.</span></div>`;
    if (!missing.length && !guess.length) h += `<div class="v-chk ok solo">${ic('check')}<span>Bütün günler okundu. Yine de fotoğrafla karşılaştırıp kaydet.</span></div>`;
    h += `<div class="card"><div class="v-rv">`;
    for (let d = 1; d <= N0; d++) {
      const c = I.cells[d] || null;
      const dt = new Date(I.y, I.m - 1, d);
      const cls = missing.includes(d) ? ' bad' : guess.includes(d) ? ' gs' : diff.includes(d) ? ' v-chg' : I.edit && I.edit[d] ? ' ed' : '';
      h += `<button class="v-rc tap${cls}" onclick="A.vRvCell(${d})"><span class="v-rd">${d} <small>${DSH[(dt.getDay() + 6) % 7]}</small></span>${I.img ? `<span class="v-crop" data-crop="${d}"></span>` : ''}${chip(c)}${I.fm[d] ? '<em class="fmb">FM</em>' : ''}</button>`;
    }
    h += `</div></div>`;
    h += trustCard(I, guess.length + missing.length);
    if (old && diff.length) {
      h += secH('Değişen günler', `<em>${diff.length} gün</em>`) + `<div class="card">${diff.map((d) => `<label class="row v-dr"><input type="checkbox" ${I.take[d] ? 'checked' : ''} onchange="A.vTake(${d},this.checked)"><div class="row-t"><b>${d} ${AYLAR[I.m - 1]} ${DAYS[new Date(I.y, I.m - 1, d).getDay()]}</b><span>${esc(old.cells[d] ? label(old.cells[d]) : 'Boş')} → ${esc(I.cells[d] ? label(I.cells[d]) : 'Boş')}${old.edited && old.edited[d] ? ' · elle değiştirmiştin' : ''}</span></div>${chip(old.cells[d] || null)}${ic('chevR')}${chip(I.cells[d] || null)}</label>`).join('')}</div>`;
    } else if (old) h += `<p class="foot">Kayıtlı çizelgeyle aynı; değişen gün yok.</p>`;
    const hk = Object.keys(I.hours || {}).filter((k) => { const d0 = def(k); return d0.kind === 'shift' && (d0.s !== I.hours[k][0] || d0.e !== I.hours[k][1]); });
    if (hk.length) h += card(`<label class="row v-dr"><input type="checkbox" ${I.applyHours ? 'checked' : ''} onchange="A.vHoursTake(this.checked)"><div class="row-t"><b>Çizelgedeki vardiya saatlerini kullan</b><span>${hk.map((k) => `${k}) ${I.hours[k][0]}–${I.hours[k][1]}`).join(' · ')}</span></div></label>`);
    if (I.team && I.team.length) {
      h += secH('Ekip', `<em>${I.team.length} kişi</em>`) + card(...I.team.map((t, i) => row({ lead: `<span class="v-av k-${(def(Object.values(t.c)[0] || 'OFF').c) || 'other'}">${esc(initials(t.n))}</span>`, title: t.n, sub: `${t.role ? t.role + ' · ' : ''}${Object.keys(t.c).length} gün okundu${t.ocr && t.ocr !== t.n ? ` · okunan: ${t.ocr}` : ''}`, act: `A.vRvName(${i})`, trail: `<span class="chev">${ic('edit')}</span>` })));
      h += '<p class="foot">Yanlış okunan bir ismi düzeltmek için dokun. Düzelttiğin isimler hatırlanır; sonraki çizelgelerde aynı isim okununca kendiliğinden doğru yazılır.</p>';
    }
    h += `<div class="btn-row">${btn('Vazgeç', 'A.pop()', 'ghost')}${btn(old ? 'Güncelle' : 'Kaydet', 'A.vSaveImp()', 'primary', 'check')}</div>`;
    if (ui.ocrReport) h += `<p class="foot"><button class="v-link tap" onclick="A.vReport()">Okuma yanlışsa raporu paylaş</button><br>Rapor yalnız okunan yazıları ve kutu konumlarını içerir; fotoğraf eklenmez.</p>`;
    setTimeout(() => cropAll(), 30);
    return h;
  }
  async function codeSheet(cur, o = {}) {
    const list = codeList();
    let picked = cur;
    const r = await sheet({ title: o.title || 'Kod seç', text: o.text,
      content: `<div class="v-codes">${list.map((k) => `<button class="tap${k === cur ? ' on' : ''}" data-k="${esc(k)}">${chip(k)}<span>${esc(def(k).t)}</span></button>`).join('')}<button class="tap" data-k="__new">${chip('+')}<span>Başka kod</span></button>${o.clear ? `<button class="tap" data-k="__clr">${chip(null)}<span>Boş bırak</span></button>` : ''}</div>${o.extra || ''}`,
      actions: o.actions || [],
      init: (box, fire, close) => box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { haptic(); picked = b.dataset.k; if (o.stay) { box.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b)); return; } close(1); })) });
    if (r.v === -1 && !o.stay) return undefined;
    if (o.stay && r.v !== 1) return undefined;
    if (picked === '__new') {
      const t = await textS({ title: 'Yeni kod', text: 'Çizelgede yazan kodu yaz (örn. Rİ, EĞT, 4). Sonra ayarlardan saatini ve türünü düzenleyebilirsin.', label: 'Kod', ph: 'Örn. EĞT', validate: (v) => (!v.trim() ? 'Kodu yaz.' : v.trim().length > 6 ? 'En fazla 6 karakter.' : null) });
      if (!t) return undefined;
      const k = t.trim().toLocaleUpperCase('tr-TR');
      if (!C.CODES[k] && !V().codes[k]) { V().codes[k] = { t: k, kind: 'none', c: 'other' }; X.persist(); }
      return { code: k, box: r.box };
    }
    if (picked === '__clr') return { code: null, box: r.box };
    return { code: picked, box: r.box };
  }

  // =================== AYARLAR VE ALT SAYFALAR ===================
  // Ayarlar sekmesindeki vardiya satırları (ayrı bir vardiya ayarları sayfası yok)
  const notifSub = () => { const n = V().notif; return n.on || n.alarmOn ? [n.on ? 'Bildirim açık' : '', n.alarmOn ? 'Alarm açık' : ''].filter(Boolean).join(' · ') : 'Kapalı'; };
  const setRows = () => [
    row({ icon: 'person', color: 'gold', title: 'Çizelgedeki adın', sub: myName() || 'Ayarlanmadı', act: 'A.vName()' }),
    row({ icon: 'tune', color: 'teal', title: 'Kodlar ve vardiya saatleri', act: "A.push('v_codes')" }),
    row({ icon: 'edit', color: 'blue', title: 'Fotoğrafı eklerken kırp', trail: toggle(!!V().crop, 'A.vCrop(this.checked)') }),
    row({ icon: 'history', color: 'gray', title: 'Değişiklik geçmişi', act: "A.push('v_log')" }),
  ];
  const COLORS = [['day', 'Sarı'], ['night', 'Lacivert'], ['mid', 'Yeşil'], ['leave', 'Açık yeşil'], ['sick', 'Kırmızı'], ['unpaid', 'Turuncu'], ['other', 'Mor'], ['off', 'Gri']];
  function usedDays(k) { let n = 0; for (const r of Object.values(V().months)) for (const c of Object.values(r.cells)) if (c === k) n++; return n; }
  function codesView() {
    const all = codeList();
    const rowOf = (k) => { const d = def(k); const own = !C.CODES[k]; const ch = C.CODES[k] && V().codes[k] && !V().codes[k].hidden; return row({ lead: chip(k), title: d.t, sub: `${d.kind === 'izin' ? `${num(X.st().leaveHours)} saat sayılır, yıllık izinden ${leaveCfg().codes.includes(k) ? 'düşer' : 'düşmez'}` : KIND_T[d.kind] || ''}${d.kind === 'shift' && d.s ? ` · ${span(k)}` : ''}${own ? ' · senin eklediğin' : ch ? ' · düzenlendi' : ''}`, act: `A.vCode('${esc(k)}')` }); };
    const shifts = all.filter((k) => def(k).kind === 'shift'), others = all.filter((k) => def(k).kind !== 'shift');
    const hidden = Object.keys(V().codes).filter((k) => V().codes[k].hidden && C.CODES[k]);
    let h = topBar('Kodlar ve saatler', { back: true, actions: iconBtn('add', 'A.vCodeAdd()', 'Yeni kod ekle', 'soft') });
    h += card(row({ icon: 'add', color: 'blue', title: 'Yeni kod ekle', sub: 'Çizelgende geçen başka bir kod varsa (ör. 4, GT, EK) adını, türünü ve saatlerini gir', act: 'A.vCodeAdd()' }));
    h += secH('Vardiya kodları', `<em>${shifts.length} kod</em>`) + card(...shifts.map(rowOf));
    h += secH('İzin ve diğer kodlar', `<em>${others.length} kod</em>`) + card(...others.map(rowOf));
    if (hidden.length) h += secH('Silinen kodlar') + card(...hidden.map((k) => row({ lead: chip(k), title: C.CODES[k].t, sub: 'Geri almak için dokun', act: `A.vCodeRestore('${esc(k)}')` })));
    return h + `<p class="foot">Bir koda dokunarak adını, türünü, saatlerini ve rengini değiştirebilir ya da silebilirsin. “Çalışılan vardiya” günleri maaş hesabında çalıştığın gün, izin günleri izin günü olarak sayılır; yıllık izin hakkından yalnız Yıllık izin sayfasında seçili kodlar düşer. Bayram mesaisi, vardiyanın başladığı gün resmî tatilse hesaplanır (arifede 13:00’ten sonrası); yemek molası düşülür, 31 Aralık sayılmaz.</p>`;
  }
  async function codeEditSheet(k) {
    const isNew = k == null;
    const d = isNew ? { t: '', kind: 'shift', s: '07:00', e: '19:00', c: 'mid' } : def(k);
    const kinds = Object.keys(KIND_T);
    const colorBtns = COLORS.map(([c, t]) => `<button class="tap v-cc k-${c}${(d.c || 'other') === c ? ' on' : ''}" data-c="${c}" aria-label="${t}"><span>${esc(isNew ? 'A' : short(k)).slice(0, 3)}</span></button>`).join('');
    const used = isNew ? 0 : usedDays(k);
    const r = await sheet({ icon: 'tune', color: 'teal', title: isNew ? 'Yeni kod' : `Kod: ${k}`,
      content: (isNew ? field('vc_k', 'Kod (çizelgede yazdığı gibi)', '', '', 'text', 'ör. 4, GT, EK') : '')
        + field('vc_t', 'Adı', d.t, '', 'text', 'ör. Ara vardiya')
        + `<div class="f-l">Hesapta nasıl sayılsın?</div><div class="opts">${kinds.map((x) => `<button class="opt tap${x === d.kind ? ' on' : ''}" data-kind="${x}"><span>${esc(KIND_T[x])}</span>${ic('check')}</button>`).join('')}</div>`
        + `<div id="vc_tm" class="v-tm2"${d.kind === 'shift' ? '' : ' hidden'}><label class="field"><span class="f-l">Başlangıç</span><span class="inp"><input id="vc_s" type="time" value="${esc(d.s || '07:00')}" step="60"></span></label><label class="field"><span class="f-l">Bitiş</span><span class="inp"><input id="vc_e" type="time" value="${esc(d.e || '19:00')}" step="60"></span></label></div>`
        + `<div class="f-l">Renk</div><div class="v-ccs">${colorBtns}</div>`
        + (isNew ? '' : `<button class="v-link tap red" data-del="1">${C.CODES[k] ? 'Bu kodu listeden kaldır' : 'Bu kodu sil'}${used ? ` (${used} günde kullanılıyor)` : ''}</button>`)
        + (!isNew && C.CODES[k] && V().codes[k] ? `<button class="v-link tap" data-reset="1">Varsayılana döndür</button>` : '')
        + '<div class="err"></div>',
      actions: [CANCEL, { t: isNew ? 'Ekle' : 'Kaydet', v: 1, primary: true }],
      init: (box, fire, close) => {
        box.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { haptic(); box.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('on', x === b)); box.querySelector('#vc_tm').hidden = b.dataset.kind !== 'shift'; }));
        box.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { haptic(); box.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); }));
        const kin = box.querySelector('#vc_k'); if (kin) kin.addEventListener('input', () => { const v = C.up(kin.value).replace(/[^A-Z0-9İÜÖÇŞĞ]/g, '').slice(0, 4) || 'A'; box.querySelectorAll('.v-cc span').forEach((x) => { x.textContent = v.slice(0, 3); }); });
        const del = box.querySelector('[data-del]'); if (del) del.addEventListener('click', () => close(2));
        const rs = box.querySelector('[data-reset]'); if (rs) rs.addEventListener('click', () => close(3));
      },
      validate: (box) => {
        if (isNew) {
          const nk = C.up(box.querySelector('#vc_k').value).replace(/\s+/g, '');
          if (!nk) return 'Kodu yaz.';
          if (nk.length > 4) return 'Kod en fazla 4 karakter olabilir.';
          if (!/^[A-Z0-9İÜÖÇŞĞ]+$/.test(nk)) return 'Kodda yalnızca harf ve rakam olabilir.';
          if (codeList().includes(nk)) return 'Bu kod zaten var; listeden ona dokunarak düzenleyebilirsin.';
          if (!box.querySelector('#vc_t').value.trim()) return 'Koda bir ad ver.';
        }
        const on = box.querySelector('[data-kind].on');
        if (on && on.dataset.kind === 'shift' && (C.hm(box.querySelector('#vc_s').value) == null || C.hm(box.querySelector('#vc_e').value) == null)) return 'Başlangıç ve bitiş saatini seç.';
        return null;
      } });
    if (r.v === 2) {
      if (!(await confirmS(`${k} kodu ${C.CODES[k] ? 'kaldırılsın' : 'silinsin'} mi?`, used ? `Bu kod çizelgende ${used} günde geçiyor. O günler olduğu gibi kalır; kodu yeniden eklersen eski hâline döner.` : 'Kod listeden kaldırılır.', C.CODES[k] ? 'Kaldır' : 'Sil', true, 'del'))) return;
      if (C.CODES[k]) V().codes[k] = { hidden: true }; else delete V().codes[k];
      save(); X.rerender(); snack(`${k} kodu kaldırıldı`, 'Geri al', () => { act.vCodeRestore(k, d); }); return;
    }
    if (r.v === 3) { delete V().codes[k]; save(); X.rerender(); snack('Varsayılan ayarlar geri yüklendi'); return; }
    if (r.v !== 1) return;
    const key = isNew ? C.up(r.box.querySelector('#vc_k').value).replace(/\s+/g, '') : k;
    const kind = (r.box.querySelector('[data-kind].on') || {}).dataset.kind || d.kind;
    const c = (r.box.querySelector('[data-c].on') || {}).dataset.c || d.c || 'other';
    const o = { ...(isNew ? {} : V().codes[k] || {}), t: r.box.querySelector('#vc_t').value.trim() || d.t || key, kind, c };
    delete o.hidden;
    if (kind === 'shift') { o.s = fmtHM(C.hm(r.box.querySelector('#vc_s').value)); o.e = fmtHM(C.hm(r.box.querySelector('#vc_e').value)); } else { delete o.s; delete o.e; }
    V().codes[key] = o; save(); X.rerender(); snack(isNew ? `${key} kodu eklendi` : 'Kaydedildi', null, null, 'check');
  }
  // Saat seçici: <input type=time> (telefonun kendi saat çarkı)
  async function timeS(title, val) {
    const r = await sheet({ icon: 'schedule', color: 'blue', title, content: `<label class="field"><span class="f-l">Saat</span><span class="inp"><input id="v_tm" type="time" value="${esc(val)}" step="60"></span></label><div class="err"></div>`,
      actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }], validate: (box) => (C.hm(box.querySelector('#v_tm').value) == null ? 'Saat seç.' : null) });
    if (r.v !== 1) return null;
    return fmtHM(C.hm(r.box.querySelector('#v_tm').value));
  }
  const minsT = (m) => (m >= 60 ? `${Math.floor(m / 60)} sa${m % 60 ? ` ${m % 60} dk` : ''}` : `${m} dk`);
  const shiftCodes = () => codeList().filter((k) => def(k).kind === 'shift');
  function ensureCode(k) {
    const n = V().notif;
    // Oryantasyon ve 24 saat gündüz vardiyası saatinde başlar: bildirim ve alarm ayarları ilk kez gündüzden alınır
    const src = (k === 'OR' || k === '1+2') && n.codes['1'] ? '1' : k === '2+1' && n.codes['2'] ? '2' : null;
    if (!n.codes[k]) n.codes[k] = src ? JSON.parse(JSON.stringify(n.codes[src])) : { on: false, mode: 'before', before: 90, at: '06:00', prev: false };
    if (!n.alarm[k]) n.alarm[k] = src && n.alarm[src] ? JSON.parse(JSON.stringify({ ...n.alarm[src], list: (n.alarm[src].list || []).filter((a) => a.scope !== 'one') })) : { on: false, at: '05:30', prev: false, mode: 'at', list: [{ at: '05:30', prev: false, scope: 'all' }] };
    if (!n.alarm[k].list || !n.alarm[k].list.length) n.alarm[k].list = [{ at: n.alarm[k].at || '05:30', prev: false, scope: 'all' }];
    if (!Array.isArray(n.alarm[k].list) || !n.alarm[k].list.length) n.alarm[k].list = [{ at: n.alarm[k].at || '05:30', prev: !!n.alarm[k].prev, scope: 'all' }];
  }
  function notifView() {
    const n = V().notif;
    shiftCodes().forEach(ensureCode);
    const can = !!(N && typeof N.vardiyaSync === 'function');
    let h = topBar('Bildirim ve alarm', { back: true });
    if (!can) h += card(`<div class="notes">${ic('info')}<div><p>Zamanlanmış bildirim ve alarm, uygulamanın iPhone (IPA) ve Android (APK) sürümlerinde çalışır. Web sürümünde takvim ve maaş aktarımı kullanılabilir; bildirim için “Takvime aktar” ile takvim hatırlatıcısı kurabilirsin.</p></div></div>`);
    h += uyariKart(engeller());
    h += card(row({ icon: 'schedule', color: 'blue', title: 'Vardiya bildirimleri', sub: n.on ? 'Açık' : 'Kapalı', trail: toggle(n.on, 'A.vNotifOn(this.checked)', !can) }));
    if (n.on) {
      h += secH('Ne zaman haber verilsin?') + card(...shiftCodes().map((k) => { const c = n.codes[k]; return row({ lead: chip(k), title: `${def(k).t} vardiyası`, sub: !c.on ? 'Kapalı' : c.mode === 'at' ? `${c.prev ? 'Önceki gün' : 'Aynı gün'} saat ${c.at}` : `Başlamadan ${minsT(c.before)} önce`, act: `A.vNotifCode('${k}')` }); }),
        row({ icon: 'event', color: 'gray', title: 'Akşam özeti', sub: n.eve.on ? `Her akşam ${n.eve.at}: yarınki vardiyan` : 'Kapalı', act: 'A.vEve()' }),
        row({ icon: 'check', color: 'blue', title: 'Bildirimi test et', sub: '10 saniye sonra deneme bildirimi gelir', act: "A.vTest('n')" }));
    }
    if (n.on) h += `<p class="foot">Bildirimler telefonun varsayılan bildirim sesiyle gelir.${caps.alarm === 'android' ? ' Sesi telefonun Ayarlar › Bildirimler › MG Security PRO bölümünden değiştirebilirsin.' : ' iPhone, uygulamaların SMS tonunu kullanmasına izin vermez; bildirimler iPhone’un uygulama bildirim sesiyle gelir.'}</p>`;
    const al = caps.alarm;
    h += secH('Uyanma alarmı') + card(row({ icon: 'bolt', color: 'gold', title: 'Vardiya alarmı', sub: !can ? 'Uygulama sürümünde' : al === 'alarmkit' ? 'iPhone Saat alarmı gibi çalar, sessizde bile' : al === 'android' ? 'Telefonun alarm sesiyle, kapatana kadar çalar' : 'Sesli bildirim olarak gelir', trail: toggle(!!n.alarmOn, 'A.vAlarmOn(this.checked)', !can) }));
    const shortD = (v) => { const [yy, mm, dd] = String(v || '').split('-').map(Number); return yy ? new Date(yy, mm - 1, dd).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : ''; };
    const alarmSub = (c) => (!c.on ? 'Kapalı' : c.list.map((it) => `${it.at}${it.prev ? ' (önceki gün)' : ''} · ${it.scope === 'one' ? `yalnız ${shortD(it.date)}` : 'bütün vardiyalar'}`).join('\n'));
    if (n.alarmOn) h += card(...shiftCodes().map((k) => { const c = n.alarm[k]; return row({ lead: chip(k), title: `${def(k).t} vardiyası`, sub: alarmSub(c), cls: 'v-ml', act: `A.vAlarmCode('${k}')` }); }),
      row({ icon: 'reset', color: 'purple', title: 'Erteleme', sub: n.snooze ? `${n.snooze} dakika sonra tekrar çalar` : 'Kapalı', act: 'A.vSnooze()' }),
      row({ icon: 'bolt', color: 'gold', title: 'Alarm sesi', sub: n.alarmSound.t || 'Varsayılan', act: 'A.vSound()' }),
      ...(caps.alarm === 'android' ? [
        row({ icon: 'tune', color: 'orange', title: 'Alarm ses seviyesi', sub: `%${n.alarmVol} · alarm çalarken telefonun alarm sesi bu seviyeye getirilir`, act: 'A.vAlarmVol()' }),
        row({ icon: 'bolt', color: 'red', title: 'Titreşim', sub: n.alarmVib !== false ? 'Açık: alarm çalarken telefon titrer (sessizde de)' : 'Kapalı', trail: toggle(n.alarmVib !== false, 'A.vAlarmVib(this.checked)') }),
        row({ icon: 'reset', color: 'teal', title: 'Sesi yavaşça yükselt', sub: n.alarmRamp ? 'Açık: ses 15 saniyede en yükseğe çıkar' : 'Kapalı: ilk andan itibaren tam seste çalar', trail: toggle(!!n.alarmRamp, 'A.vAlarmRamp(this.checked)') })] : []),
      row({ icon: 'check', color: 'blue', title: 'Alarmı test et', sub: '15 saniye sonra deneme alarmı çalar', act: "A.vTest('a')" }));
    if (n.alarmOn && al === 'alarmkit') h += `<p class="foot">iPhone’da alarm, telefonun “Zil ve Uyarılar” ses düzeyinde çalar (Ayarlar › Ses ve Dokunuş). Uygulama bu düzeyi değiştiremez; alarm kısık geliyorsa o düzeyi yükselt ya da en yüksek ses için “Siren” veya “Klasik” sesini seç.</p>`;
    if (n.alarmOn && gercek && gercek.pil !== undefined && (!gercek.pil || gercek.oto)) h += secH('Alarm hiç kaçmasın') + card(
      gercek.pil ? '' : row({ icon: 'bolt', color: 'orange', title: 'Pil kısıtlamasını kaldır', sub: 'Telefon, pil için uygulamayı durdurursa alarm çalmayabilir', cls: 'v-ml', act: "A.vIzin('pil')" }),
      gercek.oto ? row({ icon: 'tune', color: 'orange', title: 'Otomatik başlatma', sub: `${gercek.oto} telefonlarda bu izin de açık olmalı; açılan ekranda MG Security PRO’yu aç`, cls: 'v-ml', act: "A.vIzin('oto')" }) : '');
    if (n.on || n.alarmOn) h += secH('Hatırlatma') + card(row({ icon: 'upload', color: 'teal', title: 'Yeni çizelge hatırlatması', sub: n.remind !== false ? `Gelecek ayın çizelgesi eklenmediyse her ayın ${n.remindDay}’inde ve son vardiyandan 2 gün önce, saat ${n.remindAt}` : 'Kapalı', cls: 'v-ml', act: 'A.vRemindSet()' }));
    const P = plan(), sa = sonAlarm(P), kn = gercek && typeof gercek.notifs === 'number', ka = gercek && typeof gercek.alarms === 'number' && caps.alarm !== 'notif';
    if (sa) h += `<p class="foot">${sa.at ? `Son alarm: ${gunAy(sa.at)} ${new Date(sa.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}.${sa.ay ? ` Devamı için ${sa.ay} çizelgesini ekle.` : ''}` : 'Kurulu alarm yok.'}</p>`;
    h += `<p class="foot">${n.on || n.alarmOn ? `Telefonda ${gercek && gercek.auth === 'denied' ? 0 : kn && caps.alarm === 'android' ? gercek.notifs : P.notifs.length} bildirim${n.alarmOn ? ` ve ${ka ? gercek.alarms : P.alarms.length} alarm` : ''} kurulu. Çizelge değişince kendiliğinden yenilenir.` : 'Açtığında önümüzdeki 40 günün vardiyaları için kurulur ve çizelge değiştikçe yenilenir.'}</p>`;
    return h;
  }
  const toggle = (on, act, dis) => `<label class="v-sw${dis ? ' dis' : ''}"><input type="checkbox" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''} onchange="${act}"><i></i></label>`;
  function logView() {
    const L = V().log;
    let h = topBar('Değişiklik geçmişi', { back: true, actions: L.length || V().swaps.length ? iconBtn('del', 'A.vLogClear()', 'Tümünü temizle', 'soft') : '' });
    const sw = V().swaps;
    if (sw.length) h += secH('Nöbet değişimleri') + card(...sw.slice(0, 40).map((s, i) => { const p = ymParse(s.ym); return row({ icon: 'reset', color: 'purple', title: `${s.d} ${AYLAR[p.m - 1]} · ${short(s.from || '–')} → ${short(s.to || '–')}`, sub: `${s.with ? `${s.with} ile` : 'Nöbet değişimi'}${s.note ? ` · ${s.note}` : ''}`, act: `A.vSwapDel(${i})`, trail: `<span class="chev">${ic('del')}</span>` }); }));
    h += secH('Geçmiş');
    if (!L.length) return h + '<p class="foot">Henüz değişiklik yok.</p>';
    h += '<p class="foot">Bir kayda dokunarak silebilirsin. Kayıtları silmek takvimdeki vardiyaları değiştirmez.</p>';
    h += card(...L.slice(0, 80).map((x, i) => {
      const p = ymParse(x.ym);
      const it = x.items.slice(0, 6).map((c) => `${c.d}: ${short(c.from || '–')}→${short(c.to || '–')}`).join(' · ') + (x.items.length > 6 ? ` · +${x.items.length - 6}` : '');
      const t = { import: 'Fotoğraftan eklendi', update: 'Yeni çizelgeyle güncellendi', edit: 'Elle değiştirildi', swap: 'Nöbet değişimi', manual: 'Elle dolduruldu' }[x.kind] || 'Değişiklik';
      return row({ icon: x.kind === 'edit' ? 'edit' : x.kind === 'swap' ? 'reset' : 'upload', color: x.kind === 'update' ? 'gold' : 'gray', title: `${ymLabel(p.y, p.m)} · ${t}`, sub: `${new Date(x.at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${it ? ' · ' + it : ''}${x.note ? ' · ' + x.note : ''}`, act: `A.vLogDel(${i})`, trail: `<span class="chev">${ic('del')}</span>` });
    }));
    return h;
  }
  function leaveView() {
    const y = ui.logYear;
    const L = leaveCfg();
    const B = leaveBalance();
    let h = topBar('Yıllık izin', { back: true, over: 'İzin ve rapor', actions: iconBtn('settings', 'A.vLeaveSet()', 'İzin ayarları', 'soft') });
    h += leaveCard(false);
    if (B) {
      h += secH('Bu dönem') + card(
        kvRow('Yıllık hak', `${B.base} gün${B.auto ? ` · ${B.seniority} yıl kıdem` : ''}`),
        B.carry ? kvRow('Önceki dönemden devreden', `${B.carry} gün`) : '',
        B.extra ? kvRow('Ek izin hakkı', `${B.extra} gün`) : '',
        kvRow('Toplam hak', `${B.total} gün`, true),
        B.prior ? kvRow('Uygulama dışında kullanılan', `${B.prior} gün`) : '',
        kvRow('Çizelgede kullanılan', `${B.past} gün`),
        B.planned ? kvRow('Çizelgede planlanan', `${B.planned} gün`) : '',
        kvRow(B.over ? 'Hakkı aşan' : 'Kalan', `${B.over ? B.over : B.left} gün`, true, B.over ? 'neg' : 'pos'),
        kvRow('Yenilenme', fmtD(B.end)));
      if (B.days.length) {
        const byM = {};
        B.days.forEach((d) => { const k = `${d.getFullYear()}-${d.getMonth()}`; (byM[k] = byM[k] || { y: d.getFullYear(), m: d.getMonth(), list: [] }).list.push(d); });
        h += secH('Kullanılan ve planlanan günler', `<em>${B.days.length} gün</em>`) + card(...Object.values(byM).map((g) => `<div class="v-lmon"><b>${AYLAR[g.m]} ${g.y}</b><div class="v-dl">${g.list.map((d) => `<span class="${d > new Date() ? 'plan' : ''}">${d.getDate()} ${DSH[(d.getDay() + 6) % 7]}</span>`).join('')}</div></div>`));
      }
    }
    h += secH('Ayarlar') + card(
      row({ icon: 'tune', color: 'blue', title: 'Hak nasıl belirlensin?', sub: L.mode === 'auto' ? `İşe giriş tarihine göre otomatik${L.start ? ` · ${fmtD(parseYmd(L.start))}` : ''}` : `Elle: ${L.total || 0} gün`, act: 'A.vLeaveSet()' }),
      row({ icon: 'event', color: 'teal', title: 'Yenilenme tarihi', sub: L.mode === 'auto' && L.start ? 'İşe giriş yıldönümü' : `Her yıl ${(() => { const md = String(L.renew || '01-01').split('-').map(Number); return new Date(2001, md[0] - 1, md[1]).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }); })()}`, act: 'A.vLeaveSet()' }),
      row({ icon: 'check', color: 'green', title: 'Yıllık izinden düşülen kodlar', sub: L.codes.join(', '), act: 'A.vLeaveCodes()' }));
    // Yıllık döküm (bütün izin ve rapor kodları)
    const groups = {};
    for (const k of Object.keys(V().months).sort()) {
      const p = ymParse(k); if (p.y !== y) continue;
      const r = V().months[k];
      for (const d of Object.keys(r.cells).map(Number).sort((a, b) => a - b)) {
        const c = r.cells[d]; const k0 = def(c).kind;
        if (k0 === 'shift' || k0 === 'off') continue;
        (groups[c] = groups[c] || []).push({ m: p.m, d });
      }
    }
    h += secH(`${y} izin ve rapor dökümü`) + `<div class="ychips">${[y - 1, y, y + 1].map((x) => `<button class="tap${x === y ? ' on' : ''}" onclick="A.vLeaveYear(${x})">${x}</button>`).join('')}</div>`;
    const keys = Object.keys(groups);
    if (!keys.length) return h + `<p class="foot">${y} yılı çizelgelerinde izin ya da rapor günü yok.</p>`;
    h += card(...keys.map((k) => `<div class="v-lmon"><b>${chip(k)} ${esc(def(k).t)} <em>${groups[k].length} gün</em></b><div class="v-dl">${groups[k].map((x) => `<span>${x.d} ${AYLAR[x.m - 1].slice(0, 3)}</span>`).join('')}</div></div>`));
    return h + `<p class="foot">Kalan izin, kayıtlı çizelgelerden ve buraya girdiğin bilgilerden hesaplanır. Otomatik hak, İş Kanunu’ndaki en az günlerdir; iş yerinde daha fazla veriliyorsa “Elle” seçip kendi hakkını yaz.</p>`;
  }
  const kvRow = (l, v, b, cls) => `<div class="kv${b ? ' b' : ''}"><span class="k">${esc(l)}</span><span class="v${cls ? ' ' + cls : ''}">${esc(v)}</span></div>`;
  const initials = (n) => String(n).replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr-TR');
  function teamView(ym) {
    const p = ymParse(ym);
    const r = V().months[ym];
    if (!r) return topBar('Ekip', { back: true });
    const N0 = C.daysIn(p.y, p.m);
    const d = Math.min(ui.teamDay || (new Date().getFullYear() === p.y && new Date().getMonth() + 1 === p.m ? new Date().getDate() : 1), N0);
    const G = { day: [], night: [], off: [], other: [] };
    const put = (x) => {
      // 24 saat çalışan (1+2) hem gündüz hem gece listesinde görünür
      // (2+1'de gece kısmı bu gün, gündüz kısmı ertesi gün; ertesi günün listesine önceki günden gelir)
      const dp = def(x.c);
      if (dp.parts) { dp.parts.forEach((pc, i) => { if (((dp.po && dp.po[i]) || 0) === (x.off || 0)) put({ ...x, c: pc, of: x.c }); }); return; }
      const k = def(x.c).kind, t = times(x.c);
      const grp = k === 'shift' && t ? (t.s >= 17 * 60 || t.e > 1440 ? 'night' : 'day') : k === 'off' ? 'off' : 'other';
      G[grp].push(x);
    };
    if (r.cells[d]) put({ n: titleCase(myName()), c: r.cells[d], me: true, role: ui.meRole || V().meRole || '' });
    for (const x of r.team || []) { const c = x.c && x.c[d]; if (c && !def(c).unknown) put({ n: x.n, c, role: isBoss(x) ? MUDUR : x.role }); }
    // önceki günün 2+1'i: gündüz kısmı bugün
    if (d > 1) {
      const pv = (c) => c && def(c).po && def(c).po.includes(1);
      if (pv(r.cells[d - 1])) put({ n: titleCase(myName()), c: r.cells[d - 1], me: true, role: ui.meRole || V().meRole || '', off: 1 });
      for (const x of r.team || []) { if (pv(x.c && x.c[d - 1])) put({ n: x.n, c: x.c[d - 1], role: isBoss(x) ? MUDUR : x.role, off: 1 }); }
    }
    const dt = new Date(p.y, p.m - 1, d);
    const hol = C.holidays(p.y)[`${p.m}-${d}`];
    let h = topBar(`${d} ${AYLAR[p.m - 1]} ${DAYS[dt.getDay()]}`, { back: true, over: `${ymLabel(p.y, p.m)} · ekip` });
    h += `<div class="v-two"><button class="tap" onclick="A.push('v_swap','${ym}')">${ic('swap')}<span><b>Nöbet değişimi</b><em>Değişime uygun kişiler</em></span></button><button class="tap" onclick="A.push('v_stats','${ym}')">${ic('trend')}<span><b>Nöbet sayıları</b><em>Kim kaç gün çalıştı</em></span></button></div>`;
    h += `<div class="v-tdays" id="v_tdays">${Array.from({ length: N0 }, (_, i) => { const x = new Date(p.y, p.m - 1, i + 1); const mine = r.cells[i + 1]; return `<button class="tap${i + 1 === d ? ' on' : ''}${(x.getDay() + 6) % 7 >= 5 ? ' we' : ''}" onclick="A.vTeamDay(${i + 1})"><em>${DSH[(x.getDay() + 6) % 7]}</em><b>${i + 1}</b>${mine ? `<i class="${codeCls(mine)}"></i>` : '<i></i>'}</button>`; }).join('')}</div>`;
    h += `<div class="v-tsum"><div class="k-day"><b>${G.day.length}</b><span>Gündüz</span></div><div class="k-night"><b>${G.night.length}</b><span>Gece</span></div><div class="k-off"><b>${G.off.length}</b><span>OFF</span></div>${G.other.length ? `<div class="k-leave"><b>${G.other.length}</b><span>Diğer</span></div>` : ''}</div>`;
    if (hol) h += `<p class="v-hol solo">${ic('star')}${esc(hol.t)}${hol.k === 'h' ? ' (13:00’ten sonra)' : ''}</p>`;
    const sec = (title, sub0, list) => {
      if (!list.length) return '';
      const rows = list.sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || (b.role === AMIR ? 1 : 0) - (a.role === AMIR ? 1 : 0) || (b.role === MUDUR ? 1 : 0) - (a.role === MUDUR ? 1 : 0) || String(a.c).localeCompare(String(b.c)) || a.n.localeCompare(b.n, 'tr')).map((x) => {
        const t = times(x.c);
        const hrs = t ? `${fmtHM(t.s)}–${fmtHM(t.e)}` : def(x.c).t;
        return `<div class="v-trow${x.me ? ' me' : ''}"><span class="v-av ${codeCls(x.of || x.c)}">${esc(initials(x.n))}</span><div class="v-tn"><b>${esc(x.n)}${x.me ? ' <em class="you">sen</em>' : ''}</b><span>${x.role === AMIR || x.role === MUDUR ? `(${x.role}) · ` : x.role === 'Sabit' ? 'Sabit · ' : ''}${esc(hrs)}${x.of ? ' · 24 saat' : ''}</span></div>${chip(x.of || x.c)}</div>`;
      }).join('');
      return secH(title, `<em>${list.length} kişi${sub0 ? ' · ' + sub0 : ''}</em>`) + `<div class="card v-tlist">${rows}</div>`;
    };
    h += sec('Gündüz', '1 ve 3', G.day) + sec('Gece', '2', G.night) + sec('OFF', '', G.off) + sec('Diğer', 'izin / rapor', G.other);
    setTimeout(() => { const el = document.querySelector('#v_tdays .on'); if (el && el.scrollIntoView) el.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 30);
    return h + '<p class="foot">Gündüze 1, OR (oryantasyon) ve 3 (07:00–17:00), geceye 2 kodlu çalışanlar sayılır. 24 saat (1+2) çalışan iki listede de, kendi saatleriyle görünür.</p>';
  }
  // ===== Nöbet değişimine uygun kişiler =====
  // Bir gün için boşta olanlar ve karşı vardiyada olanlar; önceki / sonraki vardiyayla arasındaki dinlenme hesaplanır.
  const pKey = (n) => C.up(n || '').replace(/[^A-Z]/g, '');
  const sameName = (a, b) => { const A = pKey(a), B = pKey(b); return A === B || (A.length >= 5 && B.length >= 5 && C.sim(A, B) >= 0.85); };
  // Çizelgeden çizelgeye bir isim eksik ya da az farklı okunabilir ("MEHMET" / "MEHMET YILMAZ"): önce en çok benzeyen,
  // yoksa bütün kelimeleri ötekinin içinde aynen geçen TEK kişi aynı sayılır; iki aday varsa eşleştirilmez
  const findName = (list, n, name, part) => {
    let best = null, bs = 0; const N = pKey(n);
    for (const q of list) { const k = pKey(name(q)); if (!sameName(k, N)) continue; const v = k === N ? 2 : C.sim(k, N); if (v > bs) { bs = v; best = q; } }
    if (best) return best;
    const l = list.filter((q) => (!part || part(q)) && inName(name(q), n));
    return l.length === 1 ? l[0] : null;
  };
  const codeOn = (n, y, m, d) => { const dt = new Date(y, m - 1, d), r = monthOf(dt.getFullYear(), dt.getMonth() + 1); if (!r) return null; const p = n === null ? { c: r.cells } : findName(r.team || [], n, (q) => q.n); return p && p.c ? p.c[dt.getDate()] || null : null; };
  // kişi o gün "code" çalışırsa önce ve sonra kaç saat dinlenir (komşu günlerin vardiyalarına göre); komşu yoksa null
  function restOf(n, y, m, d, code) {
    const t = times(code); if (!t) return { before: null, after: null };
    const g = (k) => { const c = codeOn(n, y, m, d + k), q = c && times(c); return q ? { c, s: q.s + k * 1440, e: q.e + k * 1440 } : null; };
    const a = g(-1), b = g(1);
    return { before: a ? (t.s - a.e) / 60 : null, after: b ? (b.s - t.e) / 60 : null, pc: a && a.c, nc: b && b.c };
  }
  const MINREST = 11; // iki vardiya arasında en az dinlenme (İş Kanunu)
  // Görev bu ayın çizelgesinde okunamadıysa kişinin öteki aylardaki görevine bakılır
  const roleOf = (p) => { if (isBoss(p)) return MUDUR; if (p.role) return p.role; for (const k of Object.keys(V().months).sort().reverse()) { const q = findName(V().months[k].team || [], p.n, (z) => z.n); if (q && (q.role || q.boss)) return isBoss(q) ? MUDUR : q.role; } return ''; };
  // who: nöbeti değişecek kişi (null: sen). Vardiya amirinin nöbetini yalnız vardiya amiri alabilir; öteki personel için
  // sabitler ve amirler de önerilir. Güvenlik müdürü hiçbir değişimde yer almaz.
  // Senin görevin Ayarlar'dan, ötekilerin görevi çizelgeden bilinir.
  function swapList(y, m, d, who = null) {
    const r = monthOf(y, m); if (!r) return null;
    const ekip = (r.team || []).filter((p) => !isMe(p.n)), kisi = who === null ? { n: null, c: r.cells } : findName(ekip, who, (q) => q.n);
    const mine = kisi && kisi.c && kisi.c[d]; if (!mine || def(mine).kind !== 'shift') return null;
    const rol = who === null ? (amirim() ? AMIR : mudurum() ? MUDUR : '') : roleOf(kisi);
    const out = { mine, rol, free: [], tired: [], other: [] };
    if (rol === MUDUR) return out;
    const aday = ekip.filter((p) => p !== kisi).map((p) => ({ n: p.n, ad: p.n, c: p.c, role: roleOf(p) }));
    if (who !== null && !mudurum()) aday.push({ n: null, ad: `${titleCase(myName()) || 'Sen'} (sen)`, c: r.cells, role: amirim() ? AMIR : '' });
    for (const p of aday) {
      if (p.role === MUDUR || (rol === AMIR && p.role !== AMIR)) continue;
      const c = p.c && p.c[d], k = c ? def(c).kind : null, q = restOf(p.n, y, m, d, mine);
      const bad = (q.before != null && q.before < MINREST) || (q.after != null && q.after < MINREST);
      const why = [q.before != null && q.before < MINREST ? (q.before <= 0 ? `önceki gün ${def(q.pc).t.toLocaleLowerCase('tr-TR')} vardiyasından çıkıyor` : `önce yalnız ${num(q.before)} saat dinlenir`) : '', q.after != null && q.after < MINREST ? (q.after <= 0 ? `ertesi gün ${def(q.nc).t.toLocaleLowerCase('tr-TR')} vardiyası var` : `sonra yalnız ${num(q.after)} saat dinlenir`) : ''].filter(Boolean).join(' · ');
      if (k === 'off') (bad ? out.tired : out.free).push({ n: p.ad, role: p.role, c, why });
      else if (k === 'shift' && !def(c).parts && !overlaps(c, mine)) {
        const me = restOf(kisi.n, y, m, d, c), mb = (me.before != null && me.before < MINREST) || (me.after != null && me.after < MINREST);
        out.other.push({ n: p.ad, role: p.role, c, why: [why, mb ? (who === null ? 'senin dinlenmen de yetmiyor' : `${titleCase(kisi.n)} için dinlenme yetmiyor`) : ''].filter(Boolean).join(' · '), bad: bad || mb });
      }
    }
    out.other.sort((a, b) => (a.bad ? 1 : 0) - (b.bad ? 1 : 0));
    return out;
  }
  const gunSeridi = (p, cells, d, act) => {
    setTimeout(() => { const el = document.querySelector('#v_tdays .on'); if (el && el.scrollIntoView) el.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 30);
    return `<div class="v-tdays" id="v_tdays">${Array.from({ length: C.daysIn(p.y, p.m) }, (_, i) => { const x = new Date(p.y, p.m - 1, i + 1), c = cells[i + 1]; return `<button class="tap${i + 1 === d ? ' on' : ''}${(x.getDay() + 6) % 7 >= 5 ? ' we' : ''}" onclick="${act}(${i + 1})"><em>${DSH[(x.getDay() + 6) % 7]}</em><b>${i + 1}</b><i class="${c ? codeCls(c) : ''}"></i></button>`; }).join('')}</div>`;
  };
  // Gösterilecek gün: seçilmemişse bugünden sonraki ilk vardiya
  const ilkVardiya = (p, cells, d0) => {
    const N0 = C.daysIn(p.y, p.m), now = new Date(), td = now.getFullYear() === p.y && now.getMonth() + 1 === p.m ? now.getDate() : 1;
    let d = d0 || 0; if (!d) for (d = td; d <= N0 && !(cells[d] && def(cells[d]).kind === 'shift'); d++); return d > N0 ? td : d;
  };
  function swapBody(p, d, who) {
    const S = swapList(p.y, p.m, d, who), ad = who === null ? '' : titleCase(who);
    if (!S) return `<div class="card"><div class="empty">${tile('event', 'gray')}<b>${who === null ? 'Bu gün çalışmıyorsun' : `${esc(ad)} bu gün çalışmıyor`}</b><span>Değiştirmek istediğin vardiya gününü yukarıdan seç.</span></div></div>`;
    if (S.rol === MUDUR) return `<div class="card"><div class="empty">${tile('swap', 'gray')}<b>Nöbet değişimi önerilmez</b><span>Güvenlik müdürü için nöbet değişimi yapılmaz.</span></div></div>`;
    const o = S.other.filter((x) => !x.bad).length;
    let h = card(row({ lead: chip(S.mine), title: `${who === null ? 'Senin vardiyan' : ad}: ${label(S.mine)}`, sub: [S.free.length ? `${S.free.length} kişi boşta` : '', o ? (who === null ? `${o} kişiyle karşılıklı değişebilirsin` : `${o} kişiyle karşılıklı değişebilir`) : ''].filter(Boolean).join(' · ') || (S.rol === AMIR ? 'Bu gün için uygun vardiya amiri görünmüyor' : 'Bu gün için uygun kimse görünmüyor') }));
    const sec = (t, sub0, l, cls) => (l.length ? secH(t, `<em>${l.length} kişi${sub0 ? ` · ${sub0}` : ''}</em>`) + `<div class="card v-tlist v-swl">${l.map((x) => `<div class="v-trow"><span class="v-av ${cls || codeCls(x.c)}">${esc(initials(x.n))}</span><div class="v-tn"><b>${esc(x.n)}</b><span>${esc([x.role === AMIR || x.role === 'Sabit' ? x.role : '', x.why].filter(Boolean).join(' · ') || (x.c === 'OFF' ? 'O gün izinli' : label(x.c)))}</span></div>${chip(x.c)}</div>`).join('')}</div>` : '');
    h += sec('Uygun', 'o gün boşta', S.free, 'k-off') + sec('Karşılıklı değişilebilir', 'diğer vardiyada', S.other.filter((x) => !x.bad)) + sec('Boşta ama dinlenmesi yetmez', '', S.tired, 'k-other') + sec('Diğer vardiyada, dinlenme yetmez', '', S.other.filter((x) => x.bad), 'k-other');
    return h + `<p class="foot">${S.rol === AMIR ? 'Vardiya amirinin nöbeti yalnız çizelgede görevi vardiya amiri olanlarla değişir. ' : ''}İki vardiya arasında en az ${MINREST} saat dinlenme aranır. İzinli (Yİ, Üİ …) ve raporlu kişiler gösterilmez. Liste kayıtlı çizelgeye göredir${amirim() ? '.' : '; son kararı amirinle netleştir.'}</p>`;
  }
  function swapView(arg) {
    const [ym, d0] = String(arg || '').split('|'), p = ymParse(ym), r = V().months[ym];
    if (!r) return topBar('Nöbet değişimi', { back: true });
    const d = ilkVardiya(p, r.cells, ui.swapYm === arg && ui.swapDay ? ui.swapDay : +d0 || 0);
    ui.swapYm = arg; ui.swapDay = d;
    return topBar(`${d} ${AYLAR[p.m - 1]} ${DAYS[new Date(p.y, p.m - 1, d).getDay()]}`, { back: true, over: 'Nöbet değişimine uygun kişiler' })
      + gunSeridi(p, r.cells, d, 'A.vSwapDay') + swapBody(p, d, null);
  }

  // =================== PERSONEL İŞLEMLERİ (Ayarlar'da görevi Vardiya Amiri olanlarda) ===================
  // Talep: { id, n: kişi, tur, bas, bit: 'YYYY-AA-GG', at, saat: hatırlatma günü ve saati, not, durum: '' | 'ok' | 'red', olus }
  const TALEP = [['Yıllık izin', 'beach', 'green'], ['Nöbet değişimi', 'swap', 'purple'], ['OFF isteği', 'event', 'blue'], ['Ücretsiz izin', 'beach', 'gold'], ['Ölüm izni', 'beach', 'gray'], ['Doğum izni', 'beach', 'gray'], ['Evlilik izni', 'beach', 'gray'], ['Babalık izni', 'beach', 'gray']];
  const TEKGUN = ['Nöbet değişimi', 'OFF isteği'];
  const talepler = () => { const v = V(); if (!Array.isArray(v.talep)) v.talep = []; return v.talep; };
  const talepAn = (t) => { const d = parseYmd(t.at); return d ? dateAt(d.getFullYear(), d.getMonth() + 1, d.getDate(), C.hm(t.saat) || 0) : null; };
  const bekleyen = () => talepler().filter((t) => !t.durum).sort((a, b) => (talepAn(a) || 0) - (talepAn(b) || 0));
  const talepGun = (t) => { const a = parseYmd(t.bas), b = parseYmd(t.bit || t.bas); return a && b ? Math.round((b - a) / 86400000) + 1 : 0; };
  // “15–24 Şubat”, “28 Şubat – 3 Mart”; başka yılsa yıl da yazılır
  function talepAralik(t) {
    const a = parseYmd(t.bas), b = parseYmd(t.bit || t.bas); if (!a || !b) return '';
    const yl = b.getFullYear() !== new Date().getFullYear() ? ` ${b.getFullYear()}` : '', g = (x) => `${x.getDate()} ${AYLAR[x.getMonth()]}`;
    return +a === +b ? g(a) + yl : a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `${a.getDate()}–${g(b)}${yl}` : `${g(a)}${a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : ''} – ${g(b)}${yl}`;
  }
  const talepAd = (t) => { const k = t.tur.toLocaleLowerCase('tr-TR').replace(/^off /, 'OFF '); return /(talebi|talep|isteği|istek)$/.test(k) ? k : `${k} talebi`; };
  const talepBaslik = (t) => `${t.n}: ${talepAralik(t)} ${talepAd(t)}`;
  const talepDetay = (t) => { const g = talepGun(t), o = new Date(t.olus); return [`${t.n}, ${talepAralik(t)} ${g > 1 ? `tarihleri arasında (${g} gün)` : 'için'} ${talepAd(t)} iletmişti. Onay bekliyor.`, t.not ? `Not: ${t.not}` : '', `Talebin kaydedildiği gün: ${o.getDate()} ${AYLAR[o.getMonth()]} ${o.getFullYear()}`].filter(Boolean).join('\n'); };
  const talepAlarm = (t, at) => { const n = V().notif; return { id: `t${t.id}`, at, title: talepBaslik(t), body: talepDetay(t), cap: 'TALEP HATIRLATMASI', code: '', kind: '', color: 'leave', snooze: n.snooze || 0, sound: n.alarmSound.id || 'default', vol: n.alarmVol, ramp: !!n.alarmRamp, vib: n.alarmVib !== false, team: '' }; };
  // iPhone'un alarm ekranında yalnız başlık görünür; ayrıntı aynı anda bildirim olarak da gelir
  const talepBildirim = (t, at) => ({ id: `t${t.id}`, at, title: 'Talep hatırlatması', sub: talepBaslik(t), body: talepDetay(t) });
  const alarmKit = () => caps.alarm !== 'android' && caps.alarm !== 'notif';
  // Talep girilecek ve nöbeti değişecek kişiler: ekibi kayıtlı en yeni çizelge
  function personel(mudurDa) {
    const k = Object.keys(V().months).sort().reverse().find((x) => (V().months[x].team || []).length); if (!k) return [];
    const o = { [AMIR]: 0, Sabit: 1, '': 2, [MUDUR]: 3 };
    return V().months[k].team.filter((p) => !isMe(p.n)).map((p) => ({ n: titleCase(p.n), role: roleOf(p) })).filter((p) => mudurDa || p.role !== MUDUR).sort((a, b) => o[a.role] - o[b.role] || a.n.localeCompare(b.n, 'tr'));
  }
  const persCard = (l, act) => card(...l.map((p, i) => row({ lead: `<span class="v-av k-other">${esc(initials(p.n))}</span>`, title: p.n, sub: p.role, act: `${act}(${i})` })));
  const persBos = () => `<div class="card"><div class="empty">${tile('person', 'gray')}<b>Kayıtlı ekip yok</b><span>Nöbet çizelgesinin fotoğrafını ekleyince personel burada sıralanır.</span></div></div>`;
  const persKart = () => { if (!amirim()) return ''; const b = bekleyen(), g = b.filter((t) => talepAn(t) <= new Date()).length; return '<div class="gap"></div>' + card(row({ icon: 'work', color: 'gold', title: 'Personel işlemleri', sub: g ? `${g} talep cevap bekliyor` : b.length ? `Nöbet değişimi ve talepler · ${b.length} bekleyen` : 'Nöbet değişimi ve talepler', act: "A.push('v_pers')" })); };
  function persView() {
    const b = bekleyen().length;
    return topBar('Personel işlemleri', { back: true }) + card(
      row({ icon: 'swap', color: 'purple', title: 'Nöbet değişimi', sub: 'Personeli ve günü seç, uygun kişileri gör', act: "A.push('v_pswap')" }),
      row({ icon: 'work', color: 'gold', title: 'Talepler', sub: b ? `${b} bekleyen talep` : 'İzin ve diğer talepler, onay hatırlatması', act: "A.push('v_talep')" }));
  }
  function persSwapView() {
    ui.pers = personel(false);
    return topBar('Nöbet değişimi', { back: true, over: 'Personel seç' }) + (ui.pers.length ? persCard(ui.pers, 'A.vPersSec') : persBos());
  }
  function persSwapDay() {
    const S = ui.ps; if (!S) return topBar('Nöbet değişimi', { back: true });
    const p = ymParse(S.ym), r = V().months[S.ym], q = r && findName((r.team || []).filter((x) => !isMe(x.n)), S.n, (x) => x.n);
    let h = topBar(S.n, { back: true, over: 'Nöbet değişimine uygun kişiler' })
      + `<div class="v-mbar">${iconBtn('chevL', 'A.vPersAy(-1)', 'Önceki ay', 'soft2')}<div class="v-mlab"><b>${esc(ymLabel(p.y, p.m))}</b></div>${iconBtn('chevR', 'A.vPersAy(1)', 'Sonraki ay', 'soft2')}</div>`;
    if (!q) return h + `<div class="card"><div class="empty">${tile('event', 'gray')}<b>${r ? 'Bu ayın çizelgesinde adı yok' : `${esc(ymLabel(p.y, p.m))} çizelgesi yok`}</b><span>Uygun kişiler kayıtlı çizelgeden bulunur.</span></div></div>`;
    S.d = ilkVardiya(p, q.c, S.d);
    const c = q.c[S.d];
    h += gunSeridi(p, q.c, S.d, 'A.vPersGun') + secH(`${S.d} ${AYLAR[p.m - 1]} ${DAYS[new Date(p.y, p.m - 1, S.d).getDay()]}`) + swapBody(p, S.d, S.n);
    return h + (c && def(c).kind === 'shift' ? `<div class="btn-row">${btn('Talep olarak kaydet', 'A.vPersTalep()', 'ghost', 'bolt')}</div>` : '');
  }
  const talepRow = (t) => { const k = TALEP.find((x) => x[0] === t.tur) || ['', 'edit', 'blue'], an = talepAn(t), gec = !t.durum && an && an <= new Date(), g = talepGun(t);
    return row({ icon: k[1], color: t.durum === 'red' ? 'red' : k[2], title: t.n, sub: `${talepAralik(t)} · ${t.tur}${g > 1 ? ` · ${g} gün` : ''}${t.durum ? ` · ${t.durum === 'ok' ? 'Onaylandı' : 'Onaylanmadı'}` : an ? ` · ${gec ? 'Hatırlatma geldi, cevap bekliyor' : `Alarm ${gunAy(an)} ${t.saat}`}` : ''}`, cls: 'v-ml', act: `A.vTalep('${esc(t.id)}')` }); };
  function talepView() {
    const b = bekleyen(), s = talepler().filter((t) => t.durum).sort((x, y) => (x.bas < y.bas ? 1 : -1)).slice(0, 30);
    ui.pers = personel(true);
    return topBar('Talepler', { back: true }) + uyariKart(engeller())
      + (b.length ? secH('Bekleyen talepler', `<em>${b.length}</em>`) + card(...b.map(talepRow)) : '')
      + secH('Yeni talep', '<em>personel seç</em>') + (ui.pers.length ? persCard(ui.pers, 'A.vTalepYeni') : '') + '<div class="gap"></div>' + card(row({ icon: 'add', color: 'blue', title: 'Listede olmayan biri', sub: 'Adını kendin yaz', act: 'A.vTalepYeni(-1)' }))
      + (s.length ? secH('Sonuçlananlar') + card(...s.map(talepRow)) : '')
      + secH('Alarm') + card(row({ icon: 'bolt', color: 'gold', title: 'Alarmı test et', sub: '15 saniye sonra örnek talep alarmı çalar', act: "A.vTest('t')" }))
      + '<p class="foot">Alarm seçtiğin gün ve saatte çalar, kimin ne istediğini yazar. Vardiya alarmların kapalı olsa da çalar; ses ve erteleme süresi alarm ayarlarındaki gibidir. Onaylanan talep çizelgeye kendiliğinden işlenmez.</p>';
  }
  // Talep girme ve düzenleme penceresi
  async function talepForm(t, yeni) {
    const tek = TEKGUN.includes(t.tur), now = new Date();
    const giris = (id, ad, tip, v) => `<label class="field"><span class="f-l">${ad}</span><span class="inp"><input id="${id}" type="${tip}" value="${esc(v || '')}"></span></label>`;
    // hazır gelen hatırlatma: talebin ayının 1'i; o gün geçtiyse yarın
    const once = (bas) => { const d = parseYmd(bas), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); if (!d) return ''; const a = new Date(d.getFullYear(), d.getMonth(), 1); return ymd(a > now ? a : y); };
    let elle = !yeni;
    const al = (box) => { const g = (id) => { const e = box.querySelector(id); return e ? e.value.trim() : ''; }; const bas = g('#vt_b'); return { bas, bit: tek ? bas : g('#vt_s') || bas, at: g('#vt_a'), saat: g('#vt_h'), not: g('#vt_n') }; };
    const r = await sheet({ icon: (TALEP.find((x) => x[0] === t.tur) || ['', 'edit'])[1], color: 'gold', title: t.n, text: `${t.tur.charAt(0).toLocaleUpperCase('tr-TR')}${t.tur.slice(1)}`,
      content: (tek ? giris('vt_b', 'Hangi gün', 'date', t.bas) : `<div class="f-two">${giris('vt_b', 'Başlangıç', 'date', t.bas)}${giris('vt_s', 'Bitiş', 'date', t.bit)}</div>`)
        + `<div class="f-two">${giris('vt_a', 'Alarm günü', 'date', t.at || once(t.bas))}${giris('vt_h', 'Alarm saati', 'time', t.saat || '10:00')}</div>` + field('vt_n', 'Not (isteğe bağlı)', t.not || '', '', 'text') + '<div class="err"></div>',
      actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
      init: (box) => {
        const b = box.querySelector('#vt_b'), e = box.querySelector('#vt_s'), a = box.querySelector('#vt_a');
        a.addEventListener('input', () => { elle = true; });
        box.addEventListener('input', () => box.querySelector('.err').classList.remove('on'));
        b.addEventListener('change', () => { if (e && (!e.value || e.value < b.value)) e.value = b.value; if (!elle && b.value) a.value = once(b.value); });
      },
      validate: (box, v) => { if (v !== 1) return null; const x = al(box), an = talepAn(x); return !parseYmd(x.bas) ? 'Tarihi seç.' : x.bit < x.bas ? 'Bitiş, başlangıçtan önce olamaz.' : !an || !x.saat ? 'Alarm günü ve saatini seç.' : an <= new Date() ? 'Alarm zamanı geçmiş; ileri bir zaman seç.' : null; } });
    if (r.v !== 1) return false;
    Object.assign(t, al(r.box)); t.durum = '';
    const L = talepler(); if (!L.includes(t)) L.push(t);
    X.persist();
    window.__vardiyaPerm = (ok) => { window.__vardiyaPerm = null; if (ok === false || ok === 'false') alertS('Alarm izni yok', 'Talep kaydedildi ama alarmın çalabilmesi için telefonun Ayarlar bölümünden MG Security PRO’ya izin ver.', 'info', 'red'); sync(); };
    nat('alarmPerm'); sync();
    snack(`Alarm: ${gunAy(talepAn(t))} ${t.saat}`, null, null, 'bolt');
    return true;
  }
  // ===== Kim kaç gün çalıştı =====
  // Kayıtlı çizelgelerden kişi başına gündüz (1, 3, OR) ve gece (2) sayısı; 24 saat iki tarafa da yazılır.
  function statRows(list, upto) {
    const P = [];
    const find = (n, me, m) => {
      let p = me ? P.find((q) => q.me) : findName(P.filter((q) => !q.me), n, (q) => q.n, (q) => !q.by[m]);
      if (!p) P.push(p = { n, me: !!me, g: 0, s: 0, by: {}, nn: {} });
      if (!me) { p.nn[n] = (p.nn[n] || 0) + 1; p.n = Object.keys(p.nn).sort((a, b) => p.nn[b] - p.nn[a] || b.length - a.length)[0]; }
      return p;
    };
    for (const { y, m, r } of list) {
      const put = (n, c, me) => {
        const p = find(n, me, m); let g = 0, s = 0;
        for (const d of Object.keys(c || {})) { if (upto && new Date(y, m - 1, +d) > upto) continue; const q = gn(c[d]); g += q.g + q.t3; s += q.n; }
        p.g += g; p.s += s; const b = p.by[m] || (p.by[m] = { g: 0, s: 0 }); b.g += g; b.s += s;
      };
      put(titleCase(myName()) || 'Sen', r.cells, true);
      for (const t of r.team || []) if (!isMe(t.n)) put(t.n, t.c, false);
    }
    return P;
  }
  function statsView(arg) {
    const now = new Date(), keys = Object.keys(V().months).sort();
    const S = ui.stat = ui.stat || { seg: 'year', sort: 't' };
    if (!keys.length) return topBar('Kim kaç gün çalıştı', { back: true }) + '<p class="foot">Henüz kayıtlı çizelge yok.</p>';
    if (!S.y || arg && S.arg !== arg) { const q = ymParse(arg || keys[keys.length - 1]); S.y = q.y; S.m = q.m; S.arg = arg; }
    const yr = S.seg === 'year';
    const list = keys.map((k) => ({ ...ymParse(k), r: V().months[k] })).filter((x) => x.y === S.y && (yr || x.m === S.m));
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const fut = list.some((x) => new Date(x.y, x.m, 0) > today);
    const upto = fut && S.today ? today : null;
    const rows = statRows(list, upto), ms = list.map((x) => x.m);
    const val = { g: (p) => p.g, s: (p) => p.s, t: (p) => p.g + p.s };
    if (S.sort === 'n') rows.sort((a, b) => a.n.localeCompare(b.n, 'tr')); else rows.sort((a, b) => val[S.sort](b) - val[S.sort](a) || a.n.localeCompare(b.n, 'tr'));
    let h = topBar('Kim kaç gün çalıştı', { back: true, over: yr ? String(S.y) : ymLabel(S.y, S.m) });
    h += `<div class="v-tabbar"><div class="seg2"><button class="tap${yr ? '' : ' on'}" onclick="A.vStat('seg','month')">Ay</button><button class="tap${yr ? ' on' : ''}" onclick="A.vStat('seg','year')">Yıl</button></div></div>`;
    h += `<div class="v-mbar">${iconBtn('chevL', 'A.vStat(\'go\',-1)', 'Önceki', 'soft2')}<div class="v-mlab"><b>${yr ? S.y : esc(ymLabel(S.y, S.m))}</b></div>${iconBtn('chevR', 'A.vStat(\'go\',1)', 'Sonraki', 'soft2')}</div>`;
    if (!list.length) return h + `<div class="card"><div class="empty">${tile('event', 'gray')}<b>Kayıtlı çizelge yok</b><span>${yr ? `${S.y} yılına` : 'Bu aya'} ait çizelge eklenmemiş.</span></div></div>`;
    if (fut) h += card(row({ icon: 'event', color: 'blue', title: 'Yalnız bugüne kadar olan günler', sub: S.today ? 'Açık: gelecek günler sayılmıyor' : 'Kapalı: listedeki gelecek günler de sayılıyor', trail: toggle(!!S.today, "A.vStat('today',this.checked)") }));
    const mx = Math.max(1, ...rows.map((p) => p.g + p.s));
    const th = (k, t) => `<button class="tap${S.sort === k ? ' on' : ''}" onclick="A.vStat('sort','${k}')">${t}</button>`;
    h += `<div class="card v-st"><div class="v-st-h">${th('n', 'İsim')}${th('g', 'Gündüz')}${th('s', 'Gece')}${th('t', 'Toplam')}</div>`
      + rows.map((p, i) => { const t = p.g + p.s; return `<button class="v-st-r tap${p.me ? ' me' : ''}${S.open === p.n ? ' open' : ''}" onclick="A.vStatP(${i})"><span><b>${esc(p.n)}${p.me ? ' <em class="you">sen</em>' : ''}</b><i class="v-st-b"><i class="k-day" style="width:${(p.g / mx) * 100}%"></i><i class="k-night" style="width:${(p.s / mx) * 100}%"></i></i></span><b class="g">${p.g}</b><b class="s">${p.s}</b><b>${t}</b></button>`
        + (yr && S.open === p.n ? `<div class="v-st-m">${ms.map((m) => { const b = p.by[m]; return `<div><span>${AYLAR[m - 1].slice(0, 3)}</span>${b ? `<b class="g">${b.g}</b><b class="s">${b.s}</b><b>${b.g + b.s}</b>` : '<b>–</b><b>–</b><b>–</b>'}</div>`; }).join('')}</div>` : ''); }).join('')
      + '</div>';
    ui.statRows = rows;
    return h + `<p class="foot">${yr ? `${S.y} yılından ${ms.length} ayın çizelgesi kayıtlı: ${ms.map((m) => AYLAR[m - 1]).join(', ')}. Yıl bitmeden de sayılır. Aylara bölmek için isme dokun. ` : ''}Gündüz: 1, 3 ve OR · Gece: 2 · 24 saat (1+2) ikisine de yazılır. Başlığa dokununca o sütuna göre sıralanır.</p>`;
  }
  function sub(v, arg) {
    if (v === 'v_swap') return swapView(arg);
    if (v === 'v_pers') return persView();
    if (v === 'v_pswap') return persSwapView();
    if (v === 'v_pswapd') return persSwapDay();
    if (v === 'v_talep') return talepView();
    if (v === 'v_stats') return statsView(arg);
    if (v === 'v_review') return reviewView();
    if (v === 'v_codes') return codesView();
    if (v === 'v_notif') return notifView();
    if (v === 'v_log') return logView();
    if (v === 'v_leave') return leaveView();
    if (v === 'v_team') return teamView(arg);
    if (v === 'v_photo' || v === 'v_chart') return chartView(arg);
    return null;
  }

  // Hesapla sayfasında görünen kısa bilgi (çizelge varsa)
  function calcBanner() {
    const c = X.calc();
    if (!monthOf(c.year, c.month)) return '';
    const sg = suggest(c.year, c.month);
    if (c.shifts === sg.shifts && c.izin === sg.izin && r2(c.bayram || 0) === r2(sg.bayram)) return '';
    setTimeout(() => autoSync(false), 0);
    return `<button class="v-ban tap" onclick="A.vBack(${c.year},${c.month})"><span>Elle değiştirildi</span><i>${ic('reset')}Çizelgeye dön</i></button>`;
  }

  // Aylık vardiyayı resim olarak çiz (paylaşmak için)
  // Paylaşılan / galeriye kaydedilen ayrıntılı vardiya resmi
  function drawImage(y, m) {
    const rec = monthOf(y, m); const N0 = C.daysIn(y, m);
    const sm = summary(y, m);
    const hol = C.holidays(y);
    const W = 1240, pad = 56, gap = 10, cw = Math.floor((W - pad * 2 - gap * 6) / 7), ch = 150;
    const off = (new Date(y, m - 1, 1).getDay() + 6) % 7, rows = Math.ceil((off + N0) / 7);
    const used = Object.keys(sm.by).sort((a, b) => codeList().indexOf(a) - codeList().indexOf(b));
    const holsM = Object.values(hol).filter((x) => x.m === m).sort((a, b) => a.d - b.d);
    const headH = 250, calTop = headH + 150;
    const legRows = Math.ceil(used.length / 2);
    const H = calTop + 60 + rows * (ch + gap) + 40 + 64 + legRows * 58 + (holsM.length ? 64 + holsM.length * 46 : 0) + 120;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const css = (n, f) => (getComputedStyle(document.documentElement).getPropertyValue(n).trim() || f);
    const F = (w, px) => `${w} ${px}px Inter, "InterDisplay", system-ui, -apple-system, sans-serif`;
    const rr = (x, yy, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, yy, w, h, r); else g.rect(x, yy, w, h); };
    const txt = (t, x, yy, font, color, align = 'left', max) => { g.font = font; g.fillStyle = color; g.textAlign = align; if (max) g.fillText(t, x, yy, max); else g.fillText(t, x, yy); g.textAlign = 'left'; };
    const COL = { day: ['#f6e7c4', '#7a5512'], night: ['#d9def3', '#2e3a78'], mid: ['#d6ece9', '#245e59'], off: ['#eceef1', '#5d6570'], leave: ['#dcefe3', '#2b6b45'], sick: ['#f6dedd', '#9c3a36'], unpaid: ['#f7e3d3', '#8a4a1c'], other: ['#ebe6f5', '#5a4a8f'], unk: ['#f6dedd', '#9c3a36'], h24: ['#f3dcc8', '#7a3d12'] };
    // zemin
    g.fillStyle = '#f3f5f8'; g.fillRect(0, 0, W, H);
    const h1 = css('--hero1', '#46699c'), h3 = css('--hero3', '#2a4265');
    const grd = g.createLinearGradient(0, 0, W, headH); grd.addColorStop(0, h1); grd.addColorStop(1, h3);
    g.fillStyle = grd; g.fillRect(0, 0, W, headH);
    // başlık
    txt('MG SECURITY PRO', pad, 70, F(700, 24), 'rgba(255,255,255,.72)');
    txt(`${AYLAR[m - 1]} ${y}`, pad, 140, F(800, 66), '#fff');
    txt('Vardiya Çizelgem', pad, 192, F(600, 32), 'rgba(255,255,255,.9)');
    const nm = titleCase(myName() || ''); const role = V().meRole || '';
    if (nm) txt(nm, W - pad, 140, F(700, 34), '#fff', 'right');
    if (role) txt(role, W - pad, 182, F(500, 26), 'rgba(255,255,255,.8)', 'right');
    txt(`Hazırlanma: ${new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}`, W - pad, 70, F(500, 22), 'rgba(255,255,255,.72)', 'right');
    // özet kutuları
    const hrs = (() => { let t = 0; for (let d = 1; d <= N0; d++) { const c = rec && rec.cells[d]; const tm = c && times(c); if (tm) t += (tm.e - tm.s) / 60; } return r2(t); })();
    const stats = [['Çalışılan', `${sm.shifts}`, 'vardiya'], ['Gündüz', `${sm.g + sm.t3}`, 'gün'], ['Gece', `${sm.n}`, 'gün'], ['OFF', `${sm.off}`, 'gün'], ...(sm.izin ? turler(sm, 'izin') : [['Yıllık izin', 0]]).map(([t, n]) => [t, `${n}`, 'gün']), ['Toplam', `${num(hrs)}`, 'saat']];
    if (sm.bayram) stats.push(['Bayram', `${num(sm.bayram)}`, 'saat']);
    const sw = (W - pad * 2 - (stats.length - 1) * 12) / stats.length;
    stats.forEach(([l, v, u], i) => {
      const x = pad + i * (sw + 12), yy = headH - 40;
      g.save(); g.shadowColor = 'rgba(16,24,40,.10)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.fillStyle = '#fff'; rr(x, yy, sw, 150, 26); g.fill(); g.restore();
      txt(l, x + sw / 2, yy + 42, F(600, 21), '#6a727d', 'center', sw - 16);
      txt(v, x + sw / 2, yy + 100, F(800, 46), '#1d2330', 'center', sw - 16);
      txt(u, x + sw / 2, yy + 132, F(500, 19), '#8a929d', 'center');
    });
    // takvim
    const today = new Date();
    DSH.forEach((x, i) => txt(x, pad + i * (cw + gap) + cw / 2, calTop + 30, F(700, 24), i >= 5 ? '#c0443c' : '#6a727d', 'center'));
    for (let d = 1; d <= N0; d++) {
      const k = off + d - 1, r0 = Math.floor(k / 7), c0 = k % 7;
      const x = pad + c0 * (cw + gap), yy = calTop + 56 + r0 * (ch + gap);
      const code = rec && rec.cells[d]; const dd = code ? def(code) : null; const col = COL[dd ? dd.c : 'off'] || COL.other;
      g.fillStyle = code ? col[0] : '#e9ecf0'; rr(x, yy, cw, ch, 22); g.fill();
      const hl = hol[`${m}-${d}`];
      if (hl) { g.strokeStyle = '#d39a2c'; g.lineWidth = 4; rr(x + 2, yy + 2, cw - 4, ch - 4, 20); g.stroke(); }
      if (today.getFullYear() === y && today.getMonth() + 1 === m && today.getDate() === d) { g.strokeStyle = h1; g.lineWidth = 5; rr(x + 2, yy + 2, cw - 4, ch - 4, 20); g.stroke(); }
      txt(String(d), x + 18, yy + 38, F(700, 26), c0 >= 5 ? '#c0443c' : '#59606b');
      if (hl) { g.fillStyle = '#d39a2c'; g.beginPath(); g.arc(x + cw - 22, yy + 28, 8, 0, Math.PI * 2); g.fill(); }
      const t = code ? short(code) : '–';
      txt(t, x + cw / 2, yy + 96, F(800, t.length > 2 ? 38 : 56), code ? col[1] : '#a2a9b3', 'center', cw - 16);
      const tm = code && times(code);
      if (tm && dd && dd.parts) txt(span(code, true), x + cw / 2, yy + 132, F(600, 18), col[1], 'center', cw - 10);
      else if (tm) txt(`${fmtHM(tm.s)}–${fmtHM(tm.e % 1440)}`, x + cw / 2, yy + 132, F(600, 20), col[1], 'center', cw - 10);
      else if (dd && dd.kind !== 'shift') txt(dd.t, x + cw / 2, yy + 132, F(500, 18), col[1], 'center', cw - 12);
    }
    let yy = calTop + 56 + rows * (ch + gap) + 40;
    // açıklama
    txt('Kodlar', pad, yy + 20, F(700, 28), '#1d2330'); yy += 50;
    used.forEach((k, i) => {
      const dd = def(k); const col = COL[dd.c] || COL.other;
      const x = pad + (i % 2) * ((W - pad * 2) / 2), y0 = yy + Math.floor(i / 2) * 58;
      g.fillStyle = col[0]; rr(x, y0, 70, 44, 12); g.fill();
      txt(short(k), x + 35, y0 + 31, F(800, k.length > 2 ? 18 : 24), col[1], 'center');
      txt(`${dd.t}${dd.kind === 'shift' && dd.s ? ` · ${span(k)}` : ''}`, x + 86, y0 + 30, F(600, 24), '#3a414b', 'left', (W - pad * 2) / 2 - 170);
      txt(`${sm.by[k]} gün`, x + (W - pad * 2) / 2 - 24, y0 + 30, F(700, 24), '#1d2330', 'right');
    });
    yy += legRows * 58 + 10;
    if (holsM.length) {
      txt('Resmî tatiller', pad, yy + 34, F(700, 28), '#1d2330'); yy += 64;
      holsM.forEach((x) => { g.fillStyle = '#d39a2c'; g.beginPath(); g.arc(pad + 8, yy - 8, 7, 0, Math.PI * 2); g.fill(); txt(`${x.d} ${AYLAR[m - 1]} · ${x.t}${x.k === 'h' ? ' (yarım gün)' : ''}`, pad + 28, yy, F(500, 24), '#3a414b', 'left', W - pad * 2 - 40); yy += 46; });
    }
    // alt bilgi
    g.fillStyle = '#e3e7ec'; g.fillRect(pad, H - 84, W - pad * 2, 2);
    txt('MG Security PRO · Özel Güvenlik Personeli Maaş ve Vardiya Yönetimi', pad, H - 40, F(500, 22), '#8a929d', 'left', W - pad * 2 - 160);
    txt('by MGLabs', W - pad, H - 40, F(700, 22), '#8a929d', 'right');
    return cv.toDataURL('image/png');
  }
  function textOf(y, m) {
    const rec = monthOf(y, m); const N0 = C.daysIn(y, m); const sm = summary(y, m);
    const lines = [`${AYLAR[m - 1]} ${y} vardiyalarım${myName() ? ` · ${titleCase(myName())}` : ''}`, ''];
    for (let d = 1; d <= N0; d++) { const c = rec.cells[d]; const dt = new Date(y, m - 1, d); lines.push(`${p2(d)} ${DSH[(dt.getDay() + 6) % 7]}  ${c ? label(c) : '–'}`); }
    lines.push('', Object.keys(sm.by).map((k) => `${def(k).t}: ${sm.by[k]}`).join(' · '));
    return lines.join('\n');
  }

  // =================== İŞLEMLER ===================
  const act = {
    vAdd: add,
    async vName() {
      const v = await textS({ icon: 'person', color: 'gold', title: 'Çizelgedeki adın', text: 'Çizelgede yazdığı gibi adını ve soyadını yaz.', label: 'Ad soyad', value: myName(), ph: 'Örn. Mehmet Yılmaz', validate: (x) => (x.trim().length < 3 ? 'Adını ve soyadını yaz.' : null) });
      if (!v) return; V().name = v; save(); X.rerender();
    },
    vGo(k) { ui.ym = k; haptic(); X.rerender(); },
    vShift(dl) { let { y, m } = curYm(); m += dl; if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; } ui.ym = ymKey(y, m); haptic(); X.rerender(); },
    async vPickMonth() { const { y, m } = curYm(); const s = await monthS(y, m); if (s) { ui.ym = ymKey(s.y, s.m); X.rerender(); } },
    vSwapDay(d) { ui.swapDay = d; haptic(); X.rerender(); },
    // ----- Personel işlemleri -----
    vPersSec(i) {
      const p = (ui.pers || [])[i]; if (!p) return; const n = new Date(), k = Object.keys(V().months).sort(), b = ymKey(n.getFullYear(), n.getMonth() + 1);
      ui.ps = { n: p.n, ym: V().months[b] ? b : k[k.length - 1], d: 0 }; X.push('v_pswapd');
    },
    vPersGun(d) { ui.ps.d = d; haptic(); X.rerender(); },
    vPersAy(k) { const p = ymParse(ui.ps.ym), d = new Date(p.y, p.m - 1 + k, 1); ui.ps.ym = ymKey(d.getFullYear(), d.getMonth() + 1); ui.ps.d = 0; haptic(); X.rerender(); },
    async vPersTalep() { const S = ui.ps, p = ymParse(S.ym); if (await talepForm({ id: Date.now().toString(36), n: S.n, tur: 'Nöbet değişimi', bas: ymd(new Date(p.y, p.m - 1, S.d)), olus: new Date().toISOString() }, true)) X.rerender(); },
    async vTalepYeni(i) {
      let n = i >= 0 && (ui.pers || [])[i] ? ui.pers[i].n : null;
      if (!n) { n = await textS({ icon: 'person', color: 'gold', title: 'Talep eden kişi', label: 'Ad soyad', validate: (v) => (v.trim().length < 3 ? 'Adını ve soyadını yaz.' : null) }); if (!n) return; n = titleCase(n.trim()); }
      let tur = await pickS({ title: `${n} ne istiyor?`, options: [...TALEP.map((x) => ({ v: x[0], t: x[0] })), { v: '__elle', t: 'Başka bir talep yaz' }] });
      if (!tur) return;
      if (tur === '__elle') { tur = await textS({ icon: 'edit', color: 'gold', title: 'Talep', label: 'Ne istiyor?', ph: 'Örn. Vardiya grubu değişikliği', validate: (v) => (v.trim().length < 2 ? 'Talebi yaz.' : v.trim().length > 60 ? 'En fazla 60 karakter.' : null) }); if (!tur) return; }
      if (await talepForm({ id: Date.now().toString(36), n, tur, bas: '', olus: new Date().toISOString() }, true)) X.rerender();
    },
    async vTalep(id) {
      const L = talepler(), t = L.find((x) => x.id === id); if (!t) return;
      const v = await pickS({ title: talepBaslik(t) + (t.not ? ` · ${t.not}` : ''), value: t.durum || undefined, options: [{ v: 'ok', t: 'Onaylandı' }, { v: 'red', t: 'Onaylanmadı' }, { v: 'duz', t: 'Düzenle' }, ...(t.durum ? [] : [{ v: 'test', t: 'Bu talebin alarmını test et' }]), { v: 'sil', t: 'Sil' }] });
      if (!v) return;
      if (v === 'test') { act.vTest('t', id); return; }
      if (v === 'duz') { if (await talepForm(t, false)) X.rerender(); return; }
      const eski = t.durum, i = L.indexOf(t);
      if (v === 'sil') L.splice(i, 1); else t.durum = v;
      X.persist(); sync(); X.rerender();
      snack(v === 'sil' ? 'Talep silindi' : v === 'ok' ? 'Onaylandı olarak işaretlendi' : 'Onaylanmadı olarak işaretlendi', 'Geri al', () => { if (v === 'sil') talepler().splice(i, 0, t); else t.durum = eski; X.persist(); sync(); X.rerender(); }, 'check');
    },
    vStat(k, v) {
      const S = ui.stat; if (!S) return; haptic();
      if (k === 'go') { if (S.seg === 'year') S.y += v; else { const dt = new Date(S.y, S.m - 1 + v, 1); S.y = dt.getFullYear(); S.m = dt.getMonth() + 1; } S.open = null; } else S[k] = v;
      X.rerender();
    },
    vStatP(i) { const S = ui.stat, p = ui.statRows && ui.statRows[i]; if (!S || !p || S.seg !== 'year') return; haptic(); S.open = S.open === p.n ? null : p.n; X.rerender(); },
    async vDay(y, m, d) {
      const rec = monthOf(y, m);
      if (!rec) return;
      const cur = rec.cells[d] || null;
      const dt = new Date(y, m - 1, d);
      const hol = C.holidays(y)[`${m}-${d}`];
      const tm = teamOn(y, m, d);
      const names = (rec.team || []).map((x) => x.n);
      const note = (rec.notes && rec.notes[d]) || '';
      const extra = `<div class="v-dx">${hol ? `<p class="v-hol">${ic('star')}${esc(hol.t)}${hol.k === 'h' ? ' (13:00’ten sonra)' : ''}</p>` : ''}${tm ? `<p class="v-with"><b>Seninle:</b> ${tm.list.length ? esc(tm.list.map((p) => p.n + (p.c !== tm.code ? ` (${p.c})` : '')).join(', ')) : 'kimse yok'}</p>` : ''}`
        + `<label class="row v-dr"><input type="checkbox" id="vd_fm" ${rec.fm && rec.fm[d] ? 'checked' : ''}><div class="row-t"><b>FM (fazla mesai) günü</b></div></label>`
        + `<label class="row v-dr"><input type="checkbox" id="vd_sw" onchange="this.closest('.sh-c').querySelector('#vd_swf').hidden=!this.checked"><div class="row-t"><b>Bu bir nöbet değişimi</b><span>Kiminle değiştiğini kaydet</span></div></label>`
        + `<div class="v-swf" id="vd_swf" hidden>${names.length ? `<label class="field"><span class="f-l">Kiminle</span><span class="inp"><select id="vd_with"><option value="">Seç…</option>${names.map((n) => `<option>${esc(n)}</option>`).join('')}<option value="__">Başka biri</option></select></span></label>` : ''}${field('vd_withT', names.length ? 'Ad (listede yoksa)' : 'Kiminle', '', '', 'text', 'Örn. Ahmet Yılmaz')}</div>`
        + field('vd_note', 'Not', note, '', 'text', 'İsteğe bağlı') + '</div>';
      const r = await codeSheet(cur, { title: `${d} ${AYLAR[m - 1]} ${DAYS[dt.getDay()]}`, text: cur ? `Şu an: ${label(cur)}` : 'Bu gün boş', clear: true, stay: true, extra, actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }] });
      if (!r) return;
      const box = r.box;
      const to = r.code === undefined ? cur : r.code;
      const fm = box.querySelector('#vd_fm').checked;
      const isSw = box.querySelector('#vd_sw').checked;
      const sel = box.querySelector('#vd_with');
      const w = ((sel && sel.value && sel.value !== '__') ? sel.value : box.querySelector('#vd_withT').value).trim();
      const nt = box.querySelector('#vd_note').value.trim();
      const changed = to !== cur;
      if (to) rec.cells[d] = to; else delete rec.cells[d];
      rec.fm = rec.fm || {}; if (fm) rec.fm[d] = true; else delete rec.fm[d];
      rec.notes = rec.notes || {}; if (nt) rec.notes[d] = nt; else delete rec.notes[d];
      if (changed) {
        rec.edited = rec.edited || {}; rec.edited[d] = true;
        if (isSw) { V().swaps.unshift({ at: new Date().toISOString(), ym: ymKey(y, m), d, from: cur, to, with: w, note: nt }); addLog('swap', ymKey(y, m), [{ d, from: cur, to }], w ? `${w} ile nöbet değişimi` : 'Nöbet değişimi'); }
        else addLog('edit', ymKey(y, m), [{ d, from: cur, to }], nt);
      }
      save(); X.rerender();
      if (changed) snack(`${d} ${AYLAR[m - 1]}: ${to ? label(to) : 'boş'}`, 'Geri al', () => { if (cur) rec.cells[d] = cur; else delete rec.cells[d]; delete rec.edited[d]; if (isSw) V().swaps.shift(); V().log.shift(); save(); X.rerender(); }, 'edit');
    },
    vReport() {
      if (!ui.ocrReport) return;
      const txt = JSON.stringify(ui.ocrReport);
      const name = `okuma-raporu-${ui.imp ? `${ui.imp.y}-${p2(ui.imp.m)}` : 'cizelge'}.txt`;
      if (N && typeof N.shareFile === 'function') nat('shareFile', name, 'text/plain', txt); else X.shareText(txt);
    },
    async vRvName(i) {
      const I = ui.imp; const t = I && I.team[i]; if (!t) return;
      const r = await sheet({ icon: 'person', color: 'blue', title: 'İsmi düzelt', text: t.ocr && t.ocr !== t.n ? `Çizelgeden okunan: ${t.ocr}` : 'Çizelgede yazdığı gibi yaz.',
        content: field('vn_n', 'Ad soyad', t.n, '', 'text', 'Ör. Mehmet Yılmaz') + `<label class="row v-dr"><input type="checkbox" id="vn_r" checked><div class="row-t"><b>Sonraki çizelgelerde hatırla</b><span>Bu isim aynı şekilde okunursa kendiliğinden düzeltilir</span></div></label><button class="v-link tap red" data-del="1">Bu satırı ekipten çıkar</button><div class="err"></div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
        init: (box, fire, close) => { const d0 = box.querySelector('[data-del]'); if (d0) d0.addEventListener('click', () => close(2)); },
        validate: (box) => (box.querySelector('#vn_n').value.trim().length < 2 ? 'İsmi yaz.' : null) });
      if (r.v === 2) { I.team.splice(i, 1); X.rerender(); snack('Satır ekipten çıkarıldı'); return; }
      if (r.v !== 1) return;
      const nm = r.box.querySelector('#vn_n').value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR');
      t.n = nm;
      if (r.box.querySelector('#vn_r').checked && t.ocr) { rememberName(t.ocr, nm); X.persist(); }
      X.rerender();
    },
    // Ekipten birinin okunan günleri: fotoğraftaki hücreyle birlikte gösterilir, dokununca düzeltilir
    async vRvTeam(i) {
      const I = ui.imp; const t = I && I.team[i]; if (!t) return;
      const N0 = C.daysIn(I.y, I.m); let pick = null;
      const days = t.q && t.q.g.length ? t.q.g.slice().sort((a, b) => a - b) : null, list = days && !(t.q.tot && !t.q.ok) ? days : Array.from({ length: N0 }, (_, k) => k + 1);
      const r = await sheet({ icon: 'person', color: 'purple', title: t.n, text: 'Fotoğraftaki hücreyle karşılaştır. Yanlışsa dokunup düzelt.',
        content: `<div class="v-rv">${list.map((d) => `<button class="v-rc tap${days && days.includes(d) ? ' gs' : ''}" data-d="${d}"><span class="v-rd">${d} <small>${DSH[(new Date(I.y, I.m - 1, d).getDay() + 6) % 7]}</small></span>${I.img && t.q.geo ? `<span class="v-crop" data-tc="${d}"></span>` : ''}${chip(t.c[d] || null)}</button>`).join('')}</div>`,
        actions: [{ t: 'Hepsi doğru', v: 1, primary: true }],
        init: (box, fire, close) => { if (t.q.geo) cropAll(box, t.q.geo, 'tc'); box.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { haptic(); pick = +b.dataset.d; close(3); })); } });

      if (r.v === 1) { t.q.g = []; t.q.ok = true; X.rerender(); return; }
      if (r.v !== 3 || !pick) return;
      const c = await codeSheet(t.c[pick] || null, { title: `${t.n} · ${pick} ${AYLAR[I.m - 1]}`, clear: true });
      if (c) { if (c.code) t.c[pick] = c.code; else delete t.c[pick]; t.q.g = t.q.g.filter((d) => d !== pick); X.rerender(); }
      if (c && !t.q.g.length) return;
      act.vRvTeam(i);
    },
    async vRvCell(d) {
      const I = ui.imp; if (!I) return;
      const r = await codeSheet(I.cells[d] || null, { title: `${d} ${AYLAR[I.m - 1]}`, text: I.raw[d] ? `Fotoğrafta okunan: “${I.raw[d]}”` : 'Bu gün okunamadı', clear: true });
      if (!r) return;
      if (r.code) I.cells[d] = r.code; else delete I.cells[d];
      I.edit = I.edit || {}; I.edit[d] = true;
      // öğrenme: bu hücrenin şekli düzeltilen kodla saklanır; sonraki okumalarda aynı görünen hücreler böyle okunur
      if (r.code && I.shapes && I.shapes[d]) learnShape(I.shapes[d], r.code);
      if (I.guess) delete I.guess[d];
      if (I.take) I.take[d] = true;
      X.rerender();
    },
    vTake(d, on) { if (ui.imp && ui.imp.take) ui.imp.take[d] = on; },
    vHoursTake(on) { if (ui.imp) ui.imp.applyHours = on; },
    vSaveImp() {
      const I = ui.imp; if (!I) return;
      const k = ymKey(I.y, I.m);
      const old = V().months[k];
      const N0 = C.daysIn(I.y, I.m);
      const items = [];
      let rec;
      if (old) {
        rec = old;
        for (let d = 1; d <= N0; d++) {
          const a = old.cells[d] || null, b = I.cells[d] || null;
          if (a === b) continue;
          if (!b && !(I.edit && I.edit[d])) continue; // okunamayan gün: eskisi kalır
          if (!I.take || I.take[d] !== true) continue;
          if (b) rec.cells[d] = b; else delete rec.cells[d];
          if (rec.edited) delete rec.edited[d];
          items.push({ d, from: a, to: b });
        }
        rec.fm = { ...(rec.fm || {}), ...I.fm };
      } else {
        rec = { y: I.y, m: I.m, cells: { ...I.cells }, fm: { ...I.fm }, edited: {}, notes: {} };
        for (const d of Object.keys(I.cells)) items.push({ d: +d, from: null, to: I.cells[d] });
      }
      rec.src = 'foto'; rec.at = new Date().toISOString();
      delete rec.check;
      if (I.team && I.team.length) rec.team = I.team.map(({ q, ...t }) => t);
      if (I.applyHours && I.hours) for (const c of Object.keys(I.hours).filter((k) => def(k).kind === 'shift')) { V().codes[c] = { ...(V().codes[c] || {}), s: I.hours[c][0], e: I.hours[c][1] }; }
      if (I.img) { rec.photo = { at: new Date().toISOString() }; photoSave(k, I.img); }
      if (ui.impMeRole != null) V().meRole = ui.impMeRole;
      V().months[k] = rec;
      addLog(old ? 'update' : 'import', k, items, old ? `${items.length} gün değişti` : `${items.length} gün okundu`);
      ui.imp = null; ui.ym = k;
      save();
      X.popAll();
      snack(old ? (items.length ? `${items.length} gün güncellendi` : 'Değişiklik yok') : `${AYLAR[I.m - 1]} çizelgesi kaydedildi`, null, null, 'check');
    },
    vGoCalc(y, m) { const c = X.calc(); if (c.year !== y || c.month !== m) window.A.setMonth(y, m); window.A.tab('calc'); },
    // Elle değiştirilen ayı çizelgedeki sayılara döndür (ek mesai, kesinti ve yatan maaş kalır)
    vBack(y, m) {
      const k = ymKey(y, m); let once = null;
      X.withMonth(y, m, (c) => { once = { shifts: c.shifts, izin: c.izin, bayram: c.bayram, auto: c.auto }; autoBusy = true; try { autoOne(c, k, true); } finally { autoBusy = false; } });
      haptic(); X.rerender();
      snack('Çizelgedeki değerlere dönüldü', 'Geri al', () => { X.withMonth(y, m, (c) => { Object.assign(c, once); X.saveDraft(); }); X.rerender(); }, 'reset');
    },
    async vMore(el, y, m) {
      const i = await X.menu(el, [{ t: 'Elle doldur', icon: 'edit' }, { t: `${AYLAR[m - 1]} çizelgesini sil`, icon: 'del', danger: true }]);
      if (i === 0) act.vManual(y, m); else if (i === 1) act.vDelMonth(y, m);
    },
    async vManual(y, m) {
      const t = await sheet({ icon: 'edit', color: 'blue', title: `${AYLAR[m - 1]} ${y} · elle doldur`, text: 'Tekrarlayan düzenini boşlukla yaz ve ayın 1’inde hangi sıradan başladığını seç. Sonra günleri tek tek düzeltebilirsin.',
        content: field('vm_p', 'Düzen', '2 2 OFF OFF 1 1', '', 'text', 'Örn. 2 2 OFF OFF 1 1') + field('vm_s', 'Ayın 1’i düzenin kaçıncı günü?', '1', '', 'numeric') + '<div class="err"></div>',
        actions: [CANCEL, { t: 'Doldur', v: 1, primary: true }],
        validate: (box) => { const p = box.querySelector('#vm_p').value.trim().split(/\s+/).filter(Boolean); if (!p.length) return 'Düzeni yaz.'; const s = +box.querySelector('#vm_s').value; if (!(s >= 1 && s <= p.length)) return `1 ile ${p.length} arasında olmalı.`; return null; } });
      if (t.v !== 1) return;
      const pat = t.box.querySelector('#vm_p').value.trim().split(/\s+/).map((x) => { const n = C.normCode(x); return n.code || x.toLocaleUpperCase('tr-TR'); });
      const s0 = +t.box.querySelector('#vm_s').value - 1;
      const cells = {};
      for (let d = 1; d <= C.daysIn(y, m); d++) cells[d] = pat[(s0 + d - 1) % pat.length];
      for (const c of new Set(pat)) if (!C.CODES[c] && !V().codes[c]) V().codes[c] = { t: c, kind: 'none', c: 'other' };
      ui.imp = { y, m, cells, orig: { ...cells }, raw: {}, fm: {}, geo: null, img: null, check: null, name: myName(), team: monthOf(y, m) ? monthOf(y, m).team : [], hours: {}, applyHours: false };
      X.push('v_review');
    },
    async vDelMonth(y, m) {
      if (!monthOf(y, m)) { snack('Bu ay için çizelge yok', null, null, 'info'); return; }
      if (!(await confirmS(`${ymLabel(y, m)} silinsin mi?`, 'Bu ayın vardiya çizelgesi silinir. Maaş hesabındaki değerler ve kayıtlı aylar etkilenmez.', 'Sil', true, 'del'))) return;
      const old = V().months[ymKey(y, m)]; delete V().months[ymKey(y, m)]; save(); X.popAll();
      if (old && old.photo) setTimeout(() => { if (!V().months[ymKey(y, m)]) photoDel(ymKey(y, m)); }, 6000);
      snack(`${ymLabel(y, m)} silindi`, 'Geri al', () => { V().months[ymKey(y, m)] = old; save(); X.rerender(); }, 'del');
    },
    vCode(k) { return codeEditSheet(k); },
    vCodeAdd() { return codeEditSheet(null); },
    vCodeRestore(k, prev) { if (prev && !C.CODES[k]) V().codes[k] = { t: prev.t, kind: prev.kind, c: prev.c, ...(prev.s ? { s: prev.s, e: prev.e } : {}) }; else delete V().codes[k]; save(); X.rerender(); },
    vNotifOn(on) {
      V().notif.on = on; X.persist();
      if (on) { window.__vardiyaPerm = (ok) => { if (ok === false || ok === 'false') { V().notif.on = false; X.persist(); X.rerender(); alertS('Bildirim izni yok', 'Telefonun Ayarlar › Bildirimler bölümünden MG Security PRO’ya izin ver, sonra tekrar aç.', 'info', 'red'); } else { sync(); X.rerender(); } }; nat('notifPerm'); }
      sync(); X.rerender();
    },
    vAlarmOn(on) {
      V().notif.alarmOn = on; X.persist();
      if (on) { window.__vardiyaPerm = (ok) => { if (ok === false || ok === 'false') { V().notif.alarmOn = false; X.persist(); X.rerender(); alertS('İzin verilmedi', 'Alarm kurabilmem için Ayarlar’dan izin ver, sonra tekrar aç.', 'info', 'red'); } else { sync(); X.rerender(); } }; nat('alarmPerm'); }
      sync(); X.rerender();
    },
    async vNotifCode(k) {
      ensureCode(k);
      const c = V().notif.codes[k];
      const opts = [{ v: 'off', t: 'Bildirim gönderme' }, { v: 'at0', t: 'Saatini kendim seçeyim (aynı gün)…' }, { v: 'at1', t: 'Saatini kendim seçeyim (önceki gün)…' }, ...[30, 60, 90, 120, 180, 240].map((x) => ({ v: 'b' + x, t: `Başlamadan ${minsT(x)} önce` })), { v: 'bx', t: 'Başka süre…' }];
      const v = await pickS({ title: `${def(k).t} vardiyası bildirimi`, options: opts, value: !c.on ? 'off' : c.mode === 'at' ? (c.prev ? 'at1' : 'at0') : 'b' + c.before });
      if (v === undefined) return;
      if (v === 'off') c.on = false;
      else if (v === 'bx') { const x = await X.numberS({ title: 'Kaç dakika önce?', value: String(c.before || 60), unit: 'dk', min: 0, max: 1440, label: 'Dakika' }); if (x == null) return; c.on = true; c.mode = 'before'; c.before = Math.round(x); }
      else if (v.startsWith('b')) { c.on = true; c.mode = 'before'; c.before = +v.slice(1); }
      else { const t = await timeS('Bildirim saati', c.at || '06:00'); if (!t) return; c.on = true; c.mode = 'at'; c.prev = v === 'at1'; c.at = t; }
      save(); X.rerender();
    },
    async vAlarmCode(k) {
      ensureCode(k);
      const c = V().notif.alarm[k];
      // Bu koddaki bugünden sonraki vardiya günleri (tek vardiya seçimi için)
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const days = [];
      for (const ym of Object.keys(V().months).sort()) {
        const p = ymParse(ym); const r = V().months[ym];
        for (const d of Object.keys(r.cells).map(Number).sort((a, b) => a - b)) {
          if (r.cells[d] !== k) continue;
          const dt = new Date(p.y, p.m - 1, d); if (dt < today) continue;
          days.push({ v: `${p.y}-${p2(p.m)}-${p2(d)}`, t: dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' }) });
        }
      }
      const dayOpts = (sel) => days.length ? days.map((x) => `<option value="${x.v}"${x.v === sel ? ' selected' : ''}>${esc(x.t)}</option>`).join('') : '<option value="">Yaklaşan vardiya yok</option>';
      const rowH = (it, i) => {
        const one = it.scope === 'one';
        return `<div class="v-al" data-i="${i}">
          <div class="v-al-h"><span class="v-al-n">${i + 1}. alarm</span><button class="tap v-al-del" data-del="1" aria-label="Alarmı sil">${ic('del')}</button></div>
          <div class="v-al-r"><input type="time" value="${esc(it.at)}" step="60" aria-label="Saat"><div class="seg v-seg sm" data-g="p"><button class="tap${!it.prev ? ' on' : ''}" data-v="0">Vardiya günü</button><button class="tap${it.prev ? ' on' : ''}" data-v="1">Önceki gün</button></div></div>
          <div class="seg v-seg sm" data-g="s"><button class="tap${!one ? " on" : ""}" data-v="all">Bütün vardiyalar</button><button class="tap${one ? ' on' : ''}" data-v="one">Tek vardiya</button></div>
          <label class="v-al-d"${one ? "" : " hidden"}><span class="f-l">Hangi vardiya?</span><select>${dayOpts(it.date)}</select></label>
        </div>`;
      };
      const r = await sheet({ icon: 'bolt', color: 'gold', title: `${def(k).t} vardiyası alarmları`, text: `“Bütün vardiyalar” seçilen alarm, çizelgedeki bütün ${label(k)} vardiyalarında (her ay) çalar. “Tek vardiya” yalnız seçtiğin günde çalar. En fazla 4 alarm.`,
        content: `<label class="row v-dr"><input type="checkbox" id="va_on" ${c.on ? 'checked' : ''}><div class="row-t"><b>Bu vardiya için alarm kur</b></div></label><div id="va_list">${c.list.map(rowH).join('')}</div><button class="v-link tap" id="va_add">+ Alarm ekle</button><div class="err"></div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
        init: (box) => {
          const list = box.querySelector('#va_list');
          const renum = () => list.querySelectorAll('.v-al-n').forEach((x, i) => { x.textContent = `${i + 1}. alarm`; });
          const bind = () => {
            list.querySelectorAll('.v-al').forEach((el) => {
              if (el.__b) return; el.__b = 1;
              el.querySelectorAll('[data-g]').forEach((g) => g.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
                haptic(); g.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === b));
                if (g.dataset.g === 's') el.querySelector('.v-al-d').hidden = b.dataset.v !== 'one';
              })));
              el.querySelector('[data-del]').addEventListener('click', () => { if (list.children.length > 1) { el.remove(); haptic(); upd(); renum(); } });
            });
          };
          const upd = () => { box.querySelector('#va_add').hidden = list.children.length >= 4; };
          box.querySelector('#va_add').addEventListener('click', () => { if (list.children.length >= 4) return; const last = list.lastElementChild; const t0 = last ? C.hm(last.querySelector('input').value) : null; const nt = t0 != null ? fmtHM(t0 + 10) : '05:30'; list.insertAdjacentHTML('beforeend', rowH({ at: nt, prev: false, scope: 'all' }, list.children.length)); bind(); upd(); haptic(); });
          bind(); upd();
        },
        validate: (box) => {
          for (const el of box.querySelectorAll('.v-al')) {
            if (C.hm(el.querySelector('input').value) == null) return 'Her alarm için saat seç.';
            if (el.querySelector('[data-g="s"] .on').dataset.v === 'one' && !el.querySelector('select').value) return 'Tek vardiya için bir gün seç.';
          }
          return null;
        } });
      if (r.v !== 1) return;
      c.on = r.box.querySelector('#va_on').checked;
      c.list = [...r.box.querySelectorAll('.v-al')].slice(0, 4).map((el) => {
        const one = el.querySelector('[data-g="s"] .on').dataset.v === 'one';
        return { at: fmtHM(C.hm(el.querySelector('input').value)), prev: el.querySelector('[data-g="p"] .on').dataset.v === '1', scope: one ? 'one' : 'all', ...(one ? { date: el.querySelector('select').value } : {}) };
      });
      c.mode = 'at';
      save(); X.rerender();
    },
    async vAlarmVol() {
      const n = V().notif;
      const v = await pickS({ title: 'Alarm ses seviyesi', options: [100, 90, 80, 70, 60, 50, 40].map((x) => ({ v: x, t: `%${x}${x === 100 ? ' (en yüksek)' : ''}` })), value: n.alarmVol });
      if (v === undefined) return; n.alarmVol = v; save(); X.rerender();
    },
    vAlarmRamp(on) { V().notif.alarmRamp = on; save(); X.rerender(); },
    vAlarmVib(on) { V().notif.alarmVib = on; save(); X.rerender(); },
    async vSnooze() {
      const n = V().notif;
      const v = await pickS({ title: 'Erteleme süresi', options: [{ v: 0, t: 'Erteleme yok' }, ...[3, 5, 9, 10, 15, 20, 30].map((x) => ({ v: x, t: `${x} dakika` }))], value: n.snooze || 0 });
      if (v === undefined) return; n.snooze = v; save(); X.rerender();
    },
    async vSound() {
      const n = V().notif;
      if (N && typeof N.pickAlarmSound === 'function') {
        window.__onAlarmSound = (r) => { const o = typeof r === 'string' ? JSON.parse(r) : r; if (o && o.id) { n.alarmSound = { id: o.id, t: o.t || 'Seçilen ses' }; save(); X.rerender(); } };
        nat('pickAlarmSound', n.alarmSound.id || '');
        return;
      }
      const list = (caps.sounds && caps.sounds.length ? caps.sounds : [{ id: 'default', t: 'Varsayılan' }]);
      const canPlay = N && typeof N.previewSound === 'function';
      let sel = n.alarmSound.id || 'default';
      // Dokununca ses kısa bir süre çalar (öncekini durdurarak); “Kaydet” ile seçilir
      const r = await sheet({ icon: 'bolt', color: 'gold', title: 'Alarm sesi', text: canPlay ? 'Dinlemek için bir sese dokun. “iPhone alarm sesi” iPhone’un kendi alarm sesidir ve en güvenilir olanıdır.' : '',
        content: `<div class="opts">${list.map((x) => `<button class="opt tap${x.id === sel ? ' on' : ''}" data-s="${esc(x.id)}"><span>${esc(x.t)}</span>${ic('check')}</button>`).join('')}</div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
        init: (box) => box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
          haptic(); sel = b.dataset.s; box.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b));
          if (canPlay) nat('previewSound', sel);
        })) });
      if (canPlay && typeof N.stopSound === 'function') nat('stopSound');
      if (r.v !== 1) return;
      n.alarmSound = { id: sel, t: (list.find((x) => x.id === sel) || {}).t || sel };
      save(); X.rerender();
    },
    async vRemindSet() {
      const n = V().notif;
      const r = await sheet({ icon: 'upload', color: 'teal', title: 'Yeni çizelge hatırlatması', text: 'Gelecek ayın çizelgesi eklenmediyse seçtiğin gün ve saatte hatırlatılır.',
        content: `<label class="row v-dr"><input type="checkbox" id="vr_on" ${n.remind !== false ? 'checked' : ''}><div class="row-t"><b>Hatırlat</b></div></label>`
          + `<label class="field"><span class="f-l">Ayın kaçında?</span><span class="inp"><select id="vr_d">${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}"${i + 1 === n.remindDay ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></span></label>`
          + `<label class="field"><span class="f-l">Saat</span><span class="inp"><input id="vr_t" type="time" value="${esc(n.remindAt)}" step="60"></span></label><div class="err"></div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }], validate: (box) => (C.hm(box.querySelector('#vr_t').value) == null ? 'Saat seç.' : null) });
      if (r.v !== 1) return;
      n.remind = r.box.querySelector('#vr_on').checked; n.remindDay = +r.box.querySelector('#vr_d').value || 25; n.remindAt = fmtHM(C.hm(r.box.querySelector('#vr_t').value));
      save(); X.rerender();
    },
    vCrop(on) { V().crop = on; save(); X.rerender(); },
    vLogDel(i) { V().log.splice(i, 1); save(); X.rerender(); },
    async vLogClear() {
      if (!(await confirmS('Geçmiş temizlensin mi?', 'Bütün değişiklik kayıtları silinir. Takvimdeki vardiyalar değişmez.', 'Temizle', true, 'del'))) return;
      V().log = []; V().swaps = []; save(); X.rerender();
    },
    vTest(kind, id) {
      const P = plan();
      if (kind === 't') {
        const b = new Date(), g = (k) => ymd(new Date(b.getFullYear(), b.getMonth() + 2, k)), at = Date.now() + 15000;
        const t = talepler().find((x) => x.id === id) || bekleyen()[0] || { id: 'x', n: (personel(false)[0] || { n: 'Örnek Personel' }).n, tur: 'Yıllık izin', bas: g(15), bit: g(24), olus: b.toISOString() };
        const son = `test${Date.now()}`;
        P.alarms = [{ ...talepAlarm(t, at), id: son }, ...P.alarms].slice(0, 40); if (alarmKit()) P.notifs.unshift({ ...talepBildirim(t, at), id: son });
        testCb = (o) => { if (o.alarmErr) alertS('Alarm kurulamadı', o.alarmErr, 'info', 'red'); else if (o.auth === 'denied') alertS('İzin kapalı', 'Telefonun Ayarlar › Bildirimler › MG Security PRO bölümünden bildirimlere izin ver.', 'info', 'red'); };
        nat('vardiyaSync', JSON.stringify(P));
        snack('15 saniye içinde talep alarmı çalmalı · ekranı kilitleyip bekleyebilirsin', null, null, 'bolt');
        setTimeout(sync, 45000);
        return;
      }
      const at = Date.now() + (kind === 'a' ? 15000 : 10000);
      const item = { id: 'test' + kind + Date.now(), at, title: kind === 'a' ? 'Deneme alarmı' : 'Yarın gündüz vardiyan var', sub: kind === 'a' ? 'Gündüz vardiyası · 07:00–19:00' : 'Deneme bildirimi · 07:00–19:00', body: kind === 'a' ? 'Vardiya alarmı çalışıyor. Ertelemek ya da kapatmak için düğmeleri kullan.' : 'Gündüz vardiyası 07:00–19:00 saatleri arasında.\nBildirimler bu şekilde görünecek.', code: '1', color: def('1').c || 'day', kind: 'shift', team: (() => { const s0 = status(); const x = s0.next || s0.cur; if (!x) return ''; const t = teamOn(x.y, x.m, x.d); return t ? t.list.map((p) => p.n).slice(0, 12).join(', ') : ''; })() , ...(kind === 'a' ? { snooze: V().notif.snooze || 0, sound: V().notif.alarmSound.id || 'default' } : {}) };
      if (kind === 'a') P.alarms.unshift(item); else P.notifs.unshift(item);
      testCb = (o) => {
        if (o.auth === 'denied') alertS('İzin kapalı', 'Telefonun Ayarlar › Bildirimler › MG Security PRO bölümünden bildirimlere izin ver.', 'info', 'red');
        else if (kind === 'a' && o.alarmErr) alertS('Alarm kurulamadı', o.alarmErr, 'info', 'red');
        else if (o.err) alertS('Kurulamadı', o.err, 'info', 'red');
      };
      nat('vardiyaSync', JSON.stringify(P));
      snack(kind === 'a' ? '15 saniye içinde deneme alarmı çalmalı' : '10 saniye içinde deneme bildirimi gelmeli · ekranı kilitleyip bekleyebilirsin', null, null, kind === 'a' ? 'bolt' : 'schedule');
      setTimeout(sync, 30000);
    },
    // izin eksikse telefonun ilgili ayar ekranını açar; dönünce durum kendiliğinden yenilenir
    vIzin(k) { nat('ayarAc', k); },
    vYenidenKur() { sync(); snack('Alarmlar yeniden kuruluyor…', null, null, 'bolt'); },
    vBayram(y, m) {
      const sm = summary(y, m);
      alertS(`Bayram mesaisi · ${num(sm.bayram)} saat`, sm.hol.map((x) => `${x.d} ${AYLAR[m - 1]} · ${def(x.code).t} · ${x.name}${x.half ? ' (13:00’ten sonrası)' : ''} · ${num(x.h)} sa`).join('\n')
        + '\n\nVardiyanın başladığı günün tatil saatleri sayılır. Vardiya tamamen tatildeyse 1 saat, kısmen denk geliyorsa yarım saat yemek molası düşülür. 31 Aralık sayılmaz.', 'star', 'gold');
    },
    async vExport(y, m) {
      const v = await pickS({ title: 'Paylaş', options: [{ v: 'ics', t: 'Telefonun takvimine ekle' }, { v: 'img', t: 'Resim olarak paylaş' }, { v: 'gal', t: 'Resmi galeriye kaydet' }, { v: 'txt', t: 'Yazı olarak paylaş' }] });
      if (v === 'ics') act.vIcs(y, m); else if (v) act.vShare(y, m, v);
    },
    async vEve() {
      const e = V().notif.eve;
      const v = await pickS({ title: 'Akşam özeti', options: [{ v: 'off', t: 'Kapalı' }, ...['20:00', '21:00', '22:00', '23:00'].map((x) => ({ v: x, t: `Her akşam ${x}` }))], value: e.on ? e.at : 'off' });
      if (v === undefined) return;
      if (v === 'off') e.on = false; else { e.on = true; e.at = v; }
      save(); X.rerender();
    },
    vSwapDel(i) {
      const s = V().swaps[i]; if (!s) return;
      confirmS('Nöbet değişimi kaydı silinsin mi?', 'Yalnızca kayıt silinir; takvimdeki gün değişmez.', 'Sil', true, 'del').then((ok) => { if (!ok) return; V().swaps.splice(i, 1); save(); X.rerender(); });
    },
    vLeaveYear(y) { ui.logYear = y; X.rerender(); },
    async vLeaveSet() {
      const L = leaveCfg();
      const P = leavePeriod();
      const same = L.priorFor === P.key;
      const yy = new Date().getFullYear();
      const r = await sheet({ icon: 'beach', color: 'green', title: 'Yıllık izin ayarları', text: 'Hakkın her yıl yenilenme tarihinde baştan başlar. Seçtiğin kodlardaki günler (Yİ gibi) kullanılan izinden kendiliğinden düşülür.',
        content: `<div class="f-l">Hak nasıl belirlensin?</div><div class="seg v-seg" data-g="m"><button class="tap${L.mode !== 'auto' ? ' on' : ''}" data-v="manual">Elle gireyim</button><button class="tap${L.mode === 'auto' ? ' on' : ''}" data-v="auto">İşe giriş tarihine göre</button></div>`
          + `<div data-s="manual"${L.mode === 'auto' ? ' hidden' : ''}>${field('vl_t', 'Yıllık izin hakkı', String(L.total || 14), 'gün', 'numeric')}<label class="field"><span class="f-l">Yenilenme tarihi (her yıl)</span><span class="inp"><input id="vl_r" type="date" value="${esc(`${yy}-${L.renew || '01-01'}`)}"></span></label></div>`
          + `<div data-s="auto"${L.mode === 'auto' ? '' : ' hidden'}><label class="field"><span class="f-l">İşe giriş tarihi</span><span class="inp"><input id="vl_s" type="date" value="${esc(L.start || '')}"></span></label><label class="row v-dr"><input type="checkbox" id="vl_a" ${L.age50 ? 'checked' : ''}><div class="row-t"><b>50 yaş ve üstüyüm (ya da 18 yaşından küçüğüm)</b><span>Hak en az 20 gün olur</span></div></label><p class="v-hint" id="vl_h"></p></div>`
          + `<div class="f-l" style="margin-top:6px">Bu dönem (${esc(fmtD(P.start))} – ${esc(fmtD(new Date(P.end.getTime() - 86400000)))})</div>`
          + field('vl_c', 'Önceki dönemden devreden', String(same ? L.carry || 0 : 0), 'gün', 'numeric')
          + field('vl_x', 'Ek izin hakkı (iş yerinin verdiği)', String(same ? L.extra || 0 : 0), 'gün', 'numeric')
          + field('vl_p', 'Uygulama dışında kullandığın', String(same ? L.prior || 0 : 0), 'gün', 'numeric') + '<div class="err"></div>',
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
        init: (box) => {
          const hint = () => {
            const st = parseYmd(box.querySelector('#vl_s').value); const h0 = box.querySelector('#vl_h');
            if (!st) { h0.textContent = ''; return; }
            const now = new Date(); let y = now.getFullYear() - st.getFullYear(); if (now < new Date(now.getFullYear(), st.getMonth(), st.getDate())) y--;
            let d = y < 1 ? 0 : y < 5 ? 14 : y < 15 ? 20 : 26; if (box.querySelector('#vl_a').checked && y >= 1) d = Math.max(d, 20);
            h0.textContent = y < 1 ? 'Kıdemin 1 yılı doldurmadığı için henüz yıllık izin hakkı oluşmaz.' : `${y} yıl kıdem: yılda ${d} gün yıllık izin. Her yıl ${st.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} tarihinde yenilenir.`;
          };
          box.querySelectorAll('[data-g="m"] [data-v]').forEach((b) => b.addEventListener('click', () => { haptic(); box.querySelectorAll('[data-g="m"] [data-v]').forEach((x) => x.classList.toggle('on', x === b)); box.querySelectorAll('[data-s]').forEach((x) => { x.hidden = x.dataset.s !== b.dataset.v; }); }));
          box.querySelector('#vl_s').addEventListener('input', hint); box.querySelector('#vl_a').addEventListener('change', hint); hint();
        },
        validate: (box) => {
          const auto = box.querySelector('[data-g="m"] .on').dataset.v === 'auto';
          if (auto) { if (!parseYmd(box.querySelector('#vl_s').value)) return 'İşe giriş tarihini seç.'; if (parseYmd(box.querySelector('#vl_s').value) > new Date()) return 'İşe giriş tarihi bugünden sonra olamaz.'; }
          else { const t = +box.querySelector('#vl_t').value; if (!(t >= 0 && t <= 90)) return 'Hak 0–90 gün arasında olmalı.'; if (!parseYmd(box.querySelector('#vl_r').value)) return 'Yenilenme tarihini seç.'; }
          for (const id of ['#vl_c', '#vl_x', '#vl_p']) { const v = +box.querySelector(id).value; if (!(v >= 0 && v <= 120)) return 'Gün sayıları 0–120 arasında olmalı.'; }
          return null;
        } });
      if (r.v !== 1) return;
      const B0 = r.box;
      L.mode = B0.querySelector('[data-g="m"] .on').dataset.v;
      if (L.mode === 'auto') { L.start = B0.querySelector('#vl_s').value; L.age50 = B0.querySelector('#vl_a').checked; }
      else { L.total = +B0.querySelector('#vl_t').value; L.renew = B0.querySelector('#vl_r').value.slice(5); }
      const np = leavePeriod();
      L.priorFor = np.key;
      L.carry = +B0.querySelector('#vl_c').value || 0; L.extra = +B0.querySelector('#vl_x').value || 0; L.prior = +B0.querySelector('#vl_p').value || 0;
      save(); X.rerender(); snack('İzin ayarları kaydedildi', null, null, 'check');
    },
    async vLeaveCodes() {
      const L = leaveCfg();
      const cand = codeList().filter((k) => def(k).kind !== 'shift');
      const r = await sheet({ icon: 'check', color: 'green', title: 'Yıllık izinden düşülen kodlar', text: 'Seçtiğin kodların olduğu günler kullanılan yıllık izne sayılır.',
        content: `<div class="opts">${cand.map((k) => `<button class="opt tap${L.codes.includes(k) ? ' on' : ''}" data-k="${esc(k)}"><span>${chip(k)} ${esc(def(k).t)}</span>${ic('check')}</button>`).join('')}</div><div class="err"></div>`,
        actions: [CANCEL, { t: 'Kaydet', v: 1, primary: true }],
        init: (box) => box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { haptic(); b.classList.toggle('on'); })),
        validate: (box) => (box.querySelector('[data-k].on') ? null : 'En az bir kod seç.') });
      if (r.v !== 1) return;
      L.codes = [...r.box.querySelectorAll('[data-k].on')].map((b) => b.dataset.k);
      save(); X.rerender();
    },
    vZoom(k) { const b = document.getElementById('v_ph'); if (b && b.__zoom) b.__zoom(k); },
    vChartTab(t) { ui.chartTab = t; haptic(); X.rerender(); },
    vTeamDay(d) { ui.teamDay = d; haptic(); X.rerender(); },
    vIcs(y, m) {
      const rec = monthOf(y, m); if (!rec) return;
      const n = V().notif;
      const evs = [];
      for (let d = 1; d <= C.daysIn(y, m); d++) {
        const c = rec.cells[d]; if (!c) continue;
        const t = times(c); const d0 = def(c);
        if (t) evs.push({ uid: `${ymKey(y, m)}-${d}`, y, m, d, s: t.s, e: t.e, title: `${d0.t} vardiyası`, note: rec.notes && rec.notes[d] ? rec.notes[d] : '', alarm: n.on && n.codes[c] && n.codes[c].on && n.codes[c].mode === 'before' ? n.codes[c].before : null });
        else if (d0.kind !== 'off') evs.push({ uid: `${ymKey(y, m)}-${d}`, y, m, d, allDay: true, title: d0.t });
      }
      const txt = C.ics(evs, 'Vardiyalarım');
      const name = `Vardiyalar_${AYLAR[m - 1]}_${y}.ics`.replace(/[^A-Za-z0-9_.]/g, (ch) => ({ 'ş': 's', 'Ş': 'S', 'ı': 'i', 'İ': 'I', 'ğ': 'g', 'ü': 'u', 'ö': 'o', 'ç': 'c' }[ch] || '_'));
      if (N && typeof N.openCalendar === 'function') { nat('openCalendar', name, txt); return; }
      const blob = new Blob([txt], { type: 'text/calendar' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
      snack('Takvim dosyası indirildi; açınca takvime eklenir', null, null, 'date');
    },
    async vShare(y, m, pre) {
      const v = pre || await pickS({ title: 'Nasıl paylaşılsın?', options: [{ v: 'img', t: 'Resim olarak paylaş' }, { v: 'gal', t: 'Resmi galeriye kaydet' }, { v: 'txt', t: 'Yazı olarak paylaş' }] });
      if (v === undefined) return;
      if (v === 'txt') { X.shareText(textOf(y, m)); return; }
      const url = drawImage(y, m);
      const b64 = url.split(',')[1];
      const name = `Vardiyalar_${y}_${p2(m)}.png`;
      if (v === 'gal') {
        if (N && typeof N.saveImage === 'function') {
          window.__onImgSaved = (ok, msg) => { if (ok === true || ok === 'true') snack('Resim galeriye kaydedildi', null, null, 'check'); else alertS('Kaydedilemedi', msg || 'Fotoğraflara erişim izni ver: Ayarlar › MG Security PRO › Fotoğraflar.', 'info', 'red'); };
          nat('saveImage', name, b64); return;
        }
        const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 2000); return;
      }
      if (N && typeof N.shareImage === 'function') { nat('shareImage', name, b64); return; }
      try {
        const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const f = new File([u], name, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 2000);
    },
  };

  // Uygulama açılınca ve her gün değişiminde planı cihaza yeniden gönder
  function boot() {
    V();
    sync();
    setTimeout(() => autoSync(false), 0);
    setInterval(tazele, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); tazele(); } else if (N && typeof N.siriSync === 'function') try { nat('siriSync', JSON.stringify(siriData())); } catch (e) { /* */ } });
    // Siri / widget gibi yerlerden "vardiya sekmesini aç" isteği
    window.__openShift = () => { try { X.goTab('shift'); } catch (e) {} };
  }

  return { view, sub, calcBanner, setRows, notifSub, hasSheet: (y, m) => !!monthOf(y, m), izinTur, autoSync: () => autoSync(false), boot, actions: act, sync, plan, summary, suggest, V, _t: { C, ui, plan, tazele, siriData, photoIssues, statRows, swapList, cellCanvas, shape, dist, loadImg, onOcr, findGrid } };
}
