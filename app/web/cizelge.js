// =====================================================================
//  NÖBET ÇİZELGESİ OKUYUCU
//  Fotoğraftaki yazılardan (telefonun metin tanıması: kelime + konum) ayı,
//  kişinin satırını ve her günün kodunu çıkarır. Hesap motoruna dokunmaz.
//  Girdi: words = [{ t: 'OFF', x, y, w, h }]  (x, y sol üst köşe; birim fark etmez)
// =====================================================================
function CIZELGE() {
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const MONTHS = ['OCAK', 'SUBAT', 'MART', 'NISAN', 'MAYIS', 'HAZIRAN', 'TEMMUZ', 'AGUSTOS', 'EYLUL', 'EKIM', 'KASIM', 'ARALIK'];
  const TRU = { 'ı': 'I', 'i': 'I', 'İ': 'I', 'ş': 'S', 'Ş': 'S', 'ğ': 'G', 'Ğ': 'G', 'ü': 'U', 'Ü': 'U', 'ö': 'O', 'Ö': 'O', 'ç': 'C', 'Ç': 'C', 'â': 'A', 'Â': 'A', 'î': 'I', 'û': 'U' };
  // Türkçe harfleri sadeleştirip büyük harfe çevirir (OCR'ın İ/I karışıklığına dayanıklı)
  // Kiril harfler Latin karşılığına (iPhone okuyucusu bazen BT'yi "ВТ", 3'ü "З" verir)
  const CYR = { 'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X', 'У': 'Y', 'Ү': 'Y', 'І': 'I', 'З': '3', 'а': 'A', 'в': 'B', 'е': 'E', 'к': 'K', 'м': 'M', 'н': 'H', 'о': 'O', 'р': 'P', 'с': 'C', 'т': 'T', 'х': 'X', 'у': 'Y', 'і': 'I', 'з': '3' };
  const up = (s) => String(s == null ? '' : s).replace(/[\u0400-\u04FF]/g, (c) => CYR[c] || c).replace(/[ıiİşŞğĞüÜöÖçÇâÂîû]/g, (c) => TRU[c]).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const median = (a) => { if (!a.length) return 0; const b = [...a].sort((p, q) => p - q); const k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const sim = (a, b) => (!a && !b ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length));

  // ----- Vardiya ve izin kodları -----
  // kind: shift = çalışılan vardiya, izin = izin günü (7,5 saat sayılır), off = izinli gün, none = hesaba girmez
  const CODES = {
    '1': { t: 'Gündüz', kind: 'shift', s: '07:00', e: '19:00', c: 'day' },
    '2': { t: 'Gece', kind: 'shift', s: '19:00', e: '07:00', c: 'night' },
    '3': { t: 'Sabit gündüz', kind: 'shift', s: '07:00', e: '17:00', c: 'mid' },
    // Oryantasyon: işe yeni başlayanlar; gündüz vardiyası gibi sayılır
    OR: { t: 'Oryantasyon', kind: 'shift', s: '07:00', e: '19:00', c: 'day', as: '1' },
    // Aynı gün hem gündüz hem gece (24 saat): iki vardiya sayılır
    '1+2': { t: '24 saat (gündüz + gece)', kind: 'shift', s: '07:00', e: '07:00', c: 'h24', n: 2, parts: ['1', '2'], po: [0, 0] },
    OFF: { t: 'OFF', kind: 'off', c: 'off' },
    'Yİ': { t: 'Yıllık izin', kind: 'izin', c: 'leave' },
    // Bayram tatili: çalışılmayan bayram günü, izin günü gibi 7,5 saat sayılır (yıllık izin hakkından düşmez)
    BT: { t: 'Bayram tatili', kind: 'izin', c: 'leave' },
    DR: { t: 'Doktor raporu', kind: 'none', c: 'sick' },
    'Üİ': { t: 'Ücretsiz izin', kind: 'none', c: 'unpaid' },
    'Öİ': { t: 'Ölüm izni', kind: 'izin', c: 'leave' },
    'Dİ': { t: 'Doğum izni', kind: 'izin', c: 'leave' },
    'Eİ': { t: 'Evlilik izni', kind: 'izin', c: 'leave' },
    'Bİ': { t: 'Babalık izni', kind: 'izin', c: 'leave' },
    MG: { t: 'Mazeretsiz gelmeme', kind: 'none', c: 'sick' },
    // Çizelgede böyle bir kod yok; Yİ bazen böyle okunur (sonuçta Yİ'ye çevrilip kontrol için işaretlenir). Listelerde görünmez,
    // eski sürümde elle girilmiş günler olduğu gibi sayılsın diye durur
    'Mİ': { t: 'Mazeret izni', kind: 'izin', c: 'leave', gizli: true },
  };
  // OCR'ın okuduğu ham metni koda çevirir; tanınmazsa ham metni döndürür (kullanıcıya sorulur)
  function normCode(raw) {
    const r = up(raw).replace(/[^A-Z0-9]/g, '');
    if (!r) return { code: null, fm: false };
    let s = r;
    const fm = /FM/.test(s) && s !== 'FM' ? true : s === 'FM';
    s = s.replace(/FM/g, '');
    if (!s) return { code: null, fm };
    // hücre kenar çizgisinden gelen baştaki / sondaki I, L, | kırıntıları (ör. "IVI", "2I", "OFFI")
    if (s.length >= 2 && !/^[IL1|]+$/.test(s)) { const t = s.replace(/^[IL|]+(?=[A-Z0-9]{1,3}$)/, '').replace(/^([A-Z0-9]{2,3})[IL|]$/, '$1').replace(/^([2-9Z])[IL|]+$/, '$1'); if (t && t !== s && normCode(t).known) s = t; }
    let code = null;
    if (/^(1|I|L|T|J|\|)$/.test(s)) code = '1';
    else if (/^(2|Z)$/.test(s)) code = '2';
    else if (/^3$/.test(s)) code = '3';
    else if (/^[O0DQCG][FEP][FEP]?$/.test(s) || s === 'OF' || s === 'FF' || s === 'OFFF' || s === 'OEF') code = 'OFF';
    else if (/^Y[I1LE]?$/.test(s) || s === 'YIZ' || s === 'YIZIN') code = 'Yİ';
    // Yİ'nin yeşil zeminde okunuşları: "vi", "Vİ", "VI" (Y'nin kolları V gibi görünür)
    else if (/^V[I1L]{1,2}$/.test(s)) code = 'Yİ';
    else if (/^[O0Q]R$/.test(s)) code = /[a-z]/.test(String(raw)) ? 'OFF' : 'OR'; // küçük harfli "or" çoğu zaman OFF'un kırıntısı
    else if (/^(BT|8T|UT)$/.test(s)) code = 'BT';
    else if (/^(DR|DK|DRP)$/.test(s)) code = 'DR';
    // Ü.İ / Ö.İ: noktalı İ çoğu zaman "J" okunur ("UJ", "UJJ", "OJ")
    else if (/^U[I1LJ]{1,2}$/.test(s) || s === 'UIZ') code = 'Üİ';
    else if (/^[O0Q][I1LJ]{1,2}$/.test(s)) code = 'Öİ';
    else if (/^M[I1L]$/.test(s)) code = 'Mİ';
    else if (/^D[I1LJ]{1,2}$/.test(s)) code = 'Dİ';
    else if (/^E[I1LJ]{1,2}$/.test(s)) code = 'Eİ';
    else if (/^B[I1LJ]{1,2}$/.test(s)) code = 'Bİ';
    else if (/^M[G6C]$/.test(s)) code = 'MG';
    else code = r.slice(0, 6);
    return { code, fm, known: !!CODES[code] };
  }

  // ----- Kelimeleri hazırla: boşluk ve çizgilerden böl, merkezleri hesapla -----
  function tokens(words) {
    const out = [];
    for (const w of words || []) {
      if (!w || w.t == null) continue;
      const txt = String(w.t).replace(/[|¦]/g, ' ').trim();
      if (!txt) continue;
      const parts = txt.split(/\s+/).filter(Boolean);
      const total = parts.reduce((a, p) => a + p.length, 0) + parts.length - 1;
      let off = 0;
      for (const p of parts) {
        const x = w.x + (w.w * off) / Math.max(1, total);
        const ww = (w.w * p.length) / Math.max(1, total);
        out.push({ s: p, u: up(p), x, y: w.y, w: ww, h: w.h, cx: x + ww / 2, cy: w.y + w.h / 2, ox: x + ww / 2, oy: w.y + w.h / 2 });
        off += p.length + 1;
      }
    }
    return out;
  }

  // ----- Gün başlığı: soldan sağa artan 1…31 sayıları -----
  const DAY_I = { PAZ: 0, PZT: 1, SAL: 2, CAR: 3, PER: 4, CUM: 5, CMT: 6 };
  // Başlık adayını ölç: gün numarası n'nin yeri a + b·n, satır eğimi m; altındaki gün adları ve vardiya kodları
  // sütunlara oturuyor mu?
  function headerScore(a, b, m, x0, y0, toks, hMed, codes) {
    let n = 0, ok = 0; const wd = {}; let wn = 0;
    for (const c of codes) { const y = y0 + m * (c.cx - x0); if (c.cy < y + hMed) continue; const d = (c.cx - a) / b; if (d < 0.5 || d > 31.5) continue; n++; if (Math.abs(d - Math.round(d)) < 0.28) ok++; }
    for (const t of toks) {
      const w = DAY_I[t.u.replace(/[^A-Z]/g, '')]; if (w == null) continue;
      const y = t.cy - (y0 + m * (t.cx - x0)); if (y < hMed * 0.5 || y > hMed * 4) continue;
      const d = (t.cx - a) / b; if (d < 0.5 || d > 31.5 || Math.abs(d - Math.round(d)) > 0.35) continue;
      const k = (((w - Math.round(d)) % 7) + 7) % 7; wd[k] = (wd[k] || 0) + 1; wn++;
    }
    const wt = Math.max(0, ...Object.values(wd));
    return { n, fit: n ? ok / n : 0, wd: wt >= 4 && wt / wn >= 0.6 ? wt : 0 };
  }
  function headerFit(nums, toks, hMed, codes) {
    if (codes.length < 40) return null;
    let best = null, bs = 0;
    for (const p of nums) for (const q of nums) {
      const dv = q.v - p.v, dx = q.cx - p.cx;
      if (dv < 3 || dx <= 0) continue;
      const b = dx / dv, m = (q.cy - p.cy) / dx;
      if (b < hMed * 1.2 || b > hMed * 8 || Math.abs(m) > 0.06) continue;
      const a = p.cx - b * p.v, inl = new Map();
      for (const t of nums) {
        const rx = Math.abs(t.cx - (a + b * t.v)), ry = Math.abs(t.cy - (p.cy + m * (t.cx - p.cx)));
        if (rx > b * 0.25 || ry > hMed * 0.75) continue;
        const o = inl.get(t.v); if (!o || rx < o.rx) inl.set(t.v, { t, rx });
      }
      if (inl.size < 3) continue;
      const v = [...inl.keys()]; if (Math.max(...v) - Math.min(...v) < 8) continue;
      const e = headerScore(a, b, m, p.cx, p.cy, toks, hMed, codes);
      if (e.n < 40 || e.fit < 0.7 || inl.size + e.wd * 0.5 < 5) continue;
      const sc = inl.size + e.wd * 0.5 + e.fit * 3;
      if (sc > bs) { bs = sc; best = [...inl.values()].map((o) => o.t).sort((x, y) => x.v - y.v); }
    }
    return best;
  }
  function findHeader(toks, hMed) {
    // (çizgi kırıntısıyla okunan "23!", "9," de sayılır)
    const nums = toks.map((t) => ({ t, q: t.s.replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, '') })).filter(({ q }) => /^\d{1,2}$/.test(q) && +q >= 1 && +q <= 31).map(({ t, q }) => ({ ...t, v: +q }));
    const rows = [];
    for (const t of [...nums].sort((a, b) => a.cy - b.cy)) {
      const r = rows.find((g) => Math.abs(g.cy - t.cy) < hMed * 1.4);
      if (r) { r.items.push(t); r.cy = median(r.items.map((x) => x.cy)); } else rows.push({ cy: t.cy, items: [t] });
    }
    let best = null;
    for (const r of rows) {
      const it = [...r.items].sort((a, b) => a.cx - b.cx);
      // en uzun artan dizi (değer ve konum birlikte artmalı)
      const L = it.map(() => 1), P = it.map(() => -1);
      for (let i = 0; i < it.length; i++) for (let j = 0; j < i; j++) {
        if (it[j].v < it[i].v && it[i].v - it[j].v <= 4 && L[j] + 1 > L[i]) { L[i] = L[j] + 1; P[i] = j; }
      }
      let k = L.indexOf(Math.max(...L));
      const seq = [];
      while (k >= 0) { seq.unshift(it[k]); k = P[k]; }
      if (!best || seq.length > best.length) best = seq;
    }
    // Numaraların çoğu okunamadıysa: iki numaradan geçen "x = a + b·gün" ve hafif eğik satır doğrusu denenir;
    // doğruya en çok numara oturan ve altındaki vardiya kodlarının sütunlarıyla en iyi uyuşan seçilir
    if (!best || best.length < 20) {
      const codes = toks.filter((t) => /^(OFF|[123]|DR|Y[İI]|[ÜU]\.?[İI])$/i.test(t.s));
      const alt = headerFit(nums, toks, hMed, codes);
      if (alt) {
        let good = 0;
        if (best && best.length >= 8) { const p = best[0], q = best[best.length - 1], b = (q.cx - p.cx) / (q.v - p.v); const e = headerScore(p.cx - b * p.v, b, (q.cy - p.cy) / (q.cx - p.cx), p.cx, p.cy, toks, hMed, codes); if (e.fit >= 0.7 && e.n >= 40) good = best.length; }
        if (alt.length > good) return headerLine(alt, hMed);
      }
    }
    if (!best || best.length < 8) return null;
    return headerLine(best, hMed);
  }
  function headerLine(best, hMed) {
    // x = a + b·gün doğrusu (aykırıları atarak iki kez)
    let pts = best;
    let fit = null;
    for (let pass = 0; pass < 3; pass++) {
      const n = pts.length;
      const mx = pts.reduce((s, p) => s + p.v, 0) / n, my = pts.reduce((s, p) => s + p.cx, 0) / n;
      let sxx = 0, sxy = 0;
      for (const p of pts) { sxx += (p.v - mx) ** 2; sxy += (p.v - mx) * (p.cx - my); }
      const b = sxx ? sxy / sxx : 0, a = my - b * mx;
      fit = { a, b };
      const keep = pts.filter((p) => Math.abs(p.cx - (a + b * p.v)) < Math.abs(b) * 0.45);
      if (keep.length === pts.length || keep.length < 6) break;
      pts = keep;
    }
    if (!(fit.b > 0)) return null;
    // fotoğrafın eğikliği: başlık satırındaki y'nin x'e göre eğimi
    // Eğim: yazı kutularının üst kenarına göre (bazı okuyucular birleşik hücrede kutuyu uzun verir) ve
    // aykırı değerlere dayanıklı (ikili eğimlerin ortancası)
    const n = pts.length;
    const yv = (p) => p.y + Math.min(p.h, hMed * 1.3) / 2;
    const mx = pts.reduce((s, p) => s + p.cx, 0) / n, my = pts.reduce((s, p) => s + yv(p), 0) / n;
    const sl = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = pts[j].cx - pts[i].cx; if (Math.abs(dx) > 20) sl.push((yv(pts[j]) - yv(pts[i])) / dx); }
    const slope = sl.length ? median(sl) : 0;
    return { a: fit.a, b: fit.b, slope, x0: mx, y0: my, maxDay: Math.max(...best.map((p) => p.v)), cells: pts };
  }

  // ----- Satırlar: eğikliği düzeltilmiş y'ye göre grupla -----
  function lines(toks, hd, hMed) {
    const ys = (t) => t.cy - hd.slope * (t.cx - hd.x0);
    const sorted = [...toks].map((t) => ({ ...t, yy: ys(t) })).sort((a, b) => a.yy - b.yy);
    const out = [];
    for (const t of sorted) {
      const g = out.length ? out[out.length - 1] : null;
      if (g && Math.abs(t.yy - g.yy) <= hMed * 0.62) { g.items.push(t); g.yy = median(g.items.map((x) => x.yy)); } else out.push({ yy: t.yy, items: [t] });
    }
    for (const g of out) g.items.sort((a, b) => a.cx - b.cx);
    return out;
  }

  // Satırları vardiya kodlarından bul: gün sütunlarına denk gelen kodların y'leri kümelenir (satır ortaları);
  // her yazı en yakın satıra, satır aralığının ~%38'i içindeyse bağlanır. Satır arasına düşen kırıntı yazılar
  // (ör. iki satırın arasından okunan "THUA") ayrı bir kişi satırı oluşturmaz. Az kodlu satırlar (ay ortasında
  // başlayan, tek gün gelen) isim yazısından bulunur.
  // Tablo çizgilerinden satır ve sütunlar: her yazı, ortası hangi hücrenin içindeyse o satıra ve o güne aittir.
  // grid: { t: eğim (tan), h: yatay çizgiler (y), v: dikey çizgiler (x) } — fotoğrafın özgün koordinatlarında
  function gridLines(toks, hd, hMed, N, grid) {
    const t = grid.t || 0;
    const H = [...grid.h].sort((a, b) => a - b), V = [...grid.v].sort((a, b) => a - b);
    const yq = (tk) => tk.oy - t * tk.ox, xq = (tk) => tk.ox + t * tk.oy;
    const find = (arr, v) => { let lo = 0, hi = arr.length - 1; if (v < arr[0] || v >= arr[hi]) return -1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] <= v) lo = m; else hi = m; } return lo; };
    // gün sütunları: başlıktaki gün numaralarından x = A + B·gün doğrusu (fazladan bulunan çizgiler günü kaydırmaz)
    const hc = (hd.cells || []).map((c) => ({ d: c.v, x: xq(c) }));
    if (hc.length < 6) return null;
    let A = 0, Bk = 0;
    { const n = hc.length, md = hc.reduce((q, c) => q + c.d, 0) / n, mx = hc.reduce((q, c) => q + c.x, 0) / n; let sdd = 0, sdx = 0; for (const c of hc) { sdd += (c.d - md) ** 2; sdx += (c.d - md) * (c.x - mx); } Bk = sdx / sdd; A = mx - Bk * md; }
    if (!(Bk > 0)) return null;
    // sütun ortası olarak çizgiler arası; çizgiler gün aralığıyla uyuşmuyorsa ızgara kullanılmaz
    const dayCols = [];
    for (let j = 0; j + 1 < V.length; j++) { const c = (V[j] + V[j + 1]) / 2, w = V[j + 1] - V[j]; const d = Math.round((c - A) / Bk); if (d >= 1 && d <= N && Math.abs(c - (A + Bk * d)) < Bk * 0.3 && w > Bk * 0.6 && w < Bk * 1.4) dayCols.push(d); }
    if (new Set(dayCols).size < N * 0.7) return null;
    // satırlar: ardışık yatay çizgiler arası (çok ince aralıklar — çift çizgi — atlanır)
    const gaps = []; for (let i = 1; i < H.length; i++) gaps.push(H[i] - H[i - 1]);
    const gm = median(gaps.filter((g) => g > hMed * 0.8));
    if (!(gm > 0)) return null;
    // satırı ortadan bölen sahte çizgi (karalanmış hücrelerin kenarı): iki yanı birlikte tam bir satır ediyorsa atılır
    for (let i = 1; i + 1 < H.length; i++) { const u = H[i] - H[i - 1], w = H[i + 1] - H[i]; if (u < gm * 0.75 && w < gm * 0.75 && Math.abs(u + w - gm) < gm * 0.25) { H.splice(i, 1); i--; } }
    const bands = [];
    for (let i = 1; i < H.length; i++) if (H[i] - H[i - 1] > gm * 0.45) bands.push([H[i - 1], H[i]]);
    // fotoğrafın altı kesikse son satırın alt çizgisi görünmeyebilir
    bands.push([H[H.length - 1], H[H.length - 1] + gm]);
    const hy = median((hd.cells || []).map(yq));
    const rows = bands.map((b) => ({ b, items: [] }));
    const B0 = bands.map((b) => b[0]);
    for (const tk of toks) {
      const y = yq(tk);
      let i = -1; for (let q = 0; q < bands.length; q++) if (y >= bands[q][0] && y < bands[q][1]) { i = q; break; }
      if (i < 0) continue;
      rows[i].items.push(tk);
    }
    // satırın ortasından uzak, hücre sınırına yakın kırıntılar (iki satır arasından okunan yazılar) atılır
    for (const r of rows) {
      if (!r.items.length) continue;
      const mid = median(r.items.map(yq)), bh = r.b[1] - r.b[0];
      r.items = r.items.filter((tk) => Math.abs(yq(tk) - mid) <= bh * 0.3);
    }
    const out = rows.filter((r) => r.b[0] > hy && r.items.length).map((r) => { r.items.sort((p, q) => p.cx - q.cx); return { yy: median(r.items.map((x) => x.cy)), items: r.items, band: r.b }; });
    if (out.length < 3) return null;
    void B0;
    // gün -> sütun (özgün koordinatta): yazının ortasının bulunduğu çizgi aralığının ortası en yakın gün
    const dayOf = (tk) => { const x = xq(tk), j = find(V, x); let c = x; if (j >= 0 && V[j + 1] - V[j] < Bk * 1.4) c = (V[j] + V[j + 1]) / 2; const d = Math.round((c - A) / Bk); return d >= 1 && d <= N && Math.abs(c - (A + Bk * d)) < Bk * 0.45 ? d : 0; };
    const cols = []; for (let d = 1; d <= N; d++) cols.push({ d, x: A + Bk * d });
    const j0 = 0;
    return { rows: out, dayOf, cols, j0 };
  }

  function anchorLines(toks, hd, hMed, N) {
    const ys = (t) => t.cy - hd.slope * (t.cx - hd.x0);
    const T = toks.map((t) => ({ ...t, yy: ys(t) })).filter((t) => t.yy > hd.y0 + hMed * 0.8);
    const clus = (vals, tol) => {
      const cs = [];
      for (const v of vals.sort((p, q) => p - q)) {
        let best = null, bd = 1e9;
        for (const c of cs) { const d = Math.abs(c.s / c.n - v); if (d < bd) { bd = d; best = c; } }
        if (best && bd <= tol) { best.s += v; best.n++; } else cs.push({ s: v, n: 1 });
      }
      return cs.map((c) => ({ y: c.s / c.n, n: c.n }));
    };
    const codeY = [];
    for (const t of T) {
      const d = Math.round((t.cx - hd.a) / hd.b);
      if (d < 1 || d > N || Math.abs(t.cx - (hd.a + hd.b * d)) > hd.b * 0.4) continue;
      const c = normCode(t.s);
      if (c.code && CODES[c.code]) codeY.push(t.yy);
    }
    let anchors = clus(codeY, hMed * 0.7).filter((c) => c.n >= Math.max(3, Math.min(8, N * 0.25))).map((c) => c.y).sort((p, q) => p - q);
    if (anchors.length < 3) return null;
    const dif = []; for (let i = 1; i < anchors.length; i++) dif.push(anchors[i] - anchors[i - 1]);
    const pitch = median(dif.filter((d) => d > hMed * 0.9));
    if (!(pitch > 0)) return null;
    // birbirine çok yakın iki satır ortası tek satırdır
    const A0 = [];
    for (const y of anchors) { const l = A0[A0.length - 1]; if (l != null && y - l < pitch * 0.5) A0[A0.length - 1] = (l + y) / 2; else A0.push(y); }
    anchors = A0;
    // isim yazısından gelen satırlar (kodu az olanlar)
    const nameY = T.filter((t) => t.cx < hd.a + hd.b * 0.3 && /[A-Za-zÇĞİÖŞÜçğıöşü]{3,}/.test(t.s)).map((t) => t.yy);
    const yMax = anchors[anchors.length - 1] + pitch * 8;
    for (const c of clus(nameY, hMed * 0.7)) {
      if (c.y > yMax) continue;
      if (anchors.every((y) => Math.abs(y - c.y) > pitch * 0.5)) anchors.push(c.y);
    }
    anchors.sort((p, q) => p - q);
    const out = anchors.map((y) => ({ yy: y, items: [] }));
    for (const t of T) {
      let best = null, bd = 1e9;
      for (const g of out) { const d = Math.abs(g.yy - t.yy); if (d < bd) { bd = d; best = g; } }
      const nameSide = t.cx < hd.a + hd.b * 0.3;
      if (best && bd <= pitch * (nameSide ? 0.3 : 0.38)) best.items.push(t);
    }
    for (const g of out) { g.items.sort((p, q) => p.cx - q.cx); if (g.items.length) g.yy = median(g.items.map((x) => x.yy)); }
    return out.filter((g) => g.items.length);
  }

  const ROLE = new Set(['GOREV', 'VARDIVA', 'VARDIYA', 'AMIRI', 'AMIR', 'GUVENLIK', 'MUDURU', 'MUDUR', 'SABIT', 'GOREVI', 'GOREVLISI', 'GOREVLI', 'SEFI', 'SEF', 'ADI', 'SOYADI', 'PERSONEL', 'ISIM', 'OZEL', 'KORUMA', 'TEKNISYEN', 'SOFOR', 'YARDIMCISI', 'ASISTAN', 'KONTROL', 'BEKCI', 'DESTEK']);
  const SKIP = /TOPLAM|SAYISI|CALISAN|MUSTER|ISTEKL|MÜŞTER|NOBET|CIZELGE|GUNDUZ|GECE\b/;
  // Satırın en solundaki ad soyad (görev sütununu ayır)
  function nameOf(line, hd, hMed) {
    const left = line.items.filter((t) => t.cx < hd.a + hd.b * 1 - hd.b * 0.7);
    if (!left.length) return null;
    const groups = [];
    for (const t of left) {
      const g = groups[groups.length - 1];
      if (g && t.x - (g.end) < hMed * 2.2) { g.items.push(t); g.end = t.x + t.w; } else groups.push({ items: [t], end: t.x + t.w });
    }
    const roleOf = (gi) => groups.slice(gi + 1).map((g) => g.items.map((t) => t.s).join(' ')).join(' ');
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const words = g.items.map((t) => t.s.replace(/[^A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû.'-]/g, '')).filter((w) => w.replace(/[.'-]/g, '').length >= 2);
      // ("GÜNDÜZ SABİT" görevi, bir harfi yanlış okunsa da isimden ayrılır)
      const sabit = words.some((w) => sim(up(w).replace(/[^A-Z]/g, ''), 'SABIT') >= 0.75);
      const clean = words.filter((w) => { const u = up(w).replace(/[^A-Z]/g, ''); return !ROLE.has(u) && !(sabit && (/^GUNDUZ/.test(u) || sim(u, 'SABIT') >= 0.75)); });
      if (!clean.length) continue;
      const text = clean.join(' ');
      if (SKIP.test(up(text))) return null;
      if (text.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').length < 4) continue;
      const role = up(roleOf(gi) + ' ' + words.filter((w) => ROLE.has(up(w).replace(/[^A-Z]/g, ''))).join(' ')).replace(/\s+/g, ' ').trim();
      return { text, words: clean.map((w) => up(w).replace(/[^A-Z]/g, '')).filter(Boolean), x: g.items[0].x, x1: g.end, role };
    }
    return null;
  }

  // Ad benzerliği (0…1): her kelime en yakın kelimeyle eşleşir; bitişik okunmuş adlar da denenir
  function nameScore(target, words) {
    const T = up(target).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
    if (!T.length || !words.length) return 0;
    let tot = 0, min = 1;
    for (const w of T) {
      const s = Math.max(...words.map((x) => sim(w, x)));
      tot += s; min = Math.min(min, s);
    }
    const each = tot / T.length;
    const joined = sim(T.join(''), words.join(''));
    const sc = Math.max(min < 0.5 ? each * 0.6 : each, joined);
    return sc;
  }

  // Çizelgenin altındaki günlük sayım satırları: "1) VARDİYA (07:00-19:00)" → o gün 1 yazan kişi sayısı
  function countRowOf(line, hd) {
    const txt = up(line.items.filter((t) => t.cx < hd.a + hd.b * 0.4).map((t) => t.s).join(' '));
    const m = txt.match(/(?:^|[^0-9:.])([123])\s*[).]\s*VARD/);
    return m ? m[1] : null;
  }
  // Satır sonundaki toplam sütunları (GÜNDÜZ, GECE, TOPLAM, TOPLAM SAAT): başlıklarının yerinden bulunur.
  // Bazı sayılar okunamasa da (ör. 0) okunanlar doğru sütuna yerleşir.
  function findTotalCols(toks, hd, N, hMed) {
    const xR = hd.a + hd.b * (N + 0.5);
    const R = toks.filter((t) => t.cx > xR && t.cy < hd.y0 + hMed * 4);
    const isW = (t, w, m) => sim(t.u.replace(/[^A-Z]/g, ''), w) >= m;
    const G = R.filter((t) => isW(t, 'GUNDUZ', 0.7)).sort((p, q) => p.cx - q.cx)[0];
    if (!G) return null;
    const same = (t) => Math.abs(t.cy - G.cy) < hMed * 2;
    const E = R.filter((t) => same(t) && t.cx > G.cx && isW(t, 'GECE', 0.74)).sort((p, q) => p.cx - q.cx)[0];
    if (!E) return null;
    const cols = [{ k: 'g', x: G.cx }, { k: 'n', x: E.cx }];
    const T = R.filter((t) => same(t) && t.cx > E.cx && isW(t, 'TOPLAM', 0.66)).sort((p, q) => p.cx - q.cx)[0];
    if (T) cols.push({ k: 't', x: T.cx });
    const S = R.filter((t) => t.cx > (T || E).cx + hMed && isW(t, 'SAAT', 0.74)).sort((p, q) => p.cx - q.cx)[0];
    if (S) { const L = R.filter((t) => isW(t, 'TOPLAM', 0.66) && Math.abs(t.cy - S.cy) < hMed && t.x + t.w <= S.x + hMed * 0.5 && S.x - (t.x + t.w) < hMed * 1.6)[0]; cols.push({ k: 'h', x: L ? (L.x + S.x + S.w) / 2 : S.cx }); }
    const gaps = []; for (let i = 1; i < cols.length; i++) gaps.push(cols[i].x - cols[i - 1].x);
    if (gaps.some((g) => g < hMed * 1.5)) return null;
    return { cols, xR, gap: Math.min(...gaps) };
  }
  function rowTotals(items, hd, N, inDay) {
    const TC = hd.tcols;
    if (TC) {
      const o = {};
      for (const t of items) {
        if (t.cx < TC.xR || !/^\d{1,3}$/.test(t.s)) continue;
        let best = null, bd = 1e9; for (const c of TC.cols) { const d = Math.abs(c.x - t.cx); if (d < bd) { bd = d; best = c; } }
        if (best && bd < TC.gap * 0.45 && o[best.k] == null) o[best.k] = +t.s;
      }
      if (o.g != null && o.g > 31) delete o.g; if (o.n != null && o.n > 31) delete o.n; if (o.t != null && o.t > 62) delete o.t;
      if (o.g == null && o.n == null && o.t == null && o.h == null) return null;
      return { g: o.g != null ? o.g : null, n: o.n != null ? o.n : null, t: o.t != null ? o.t : null, h: o.h != null ? o.h : null };
    }
    const right = items.filter((t) => !inDay(t) && t.cx > hd.a + hd.b * (N + 0.6) && /^\d{1,2}$/.test(t.s)).map((t) => +t.s);
    // (başlıklar bulunamadıysa sıraya güvenilmez: yalnız gündüz + gece = toplam sağlanıyorsa kullanılır)
    return right.length >= 3 && right[0] + right[1] === right[2] ? { g: right[0], n: right[1], t: right[2], h: null } : null;
  }

  // Bitişik iki-üç hücrenin tek kelime okunması ("YEYI" = Yİ Yİ, "OFFOFF"): kelime birkaç sütun genişliğindeyse
  // ve eşit parçaların her biri bilinen bir kodsa, parçalar ayrı hücrelere dağıtılır
  function splitWide(items, colW) {
    if (!(colW > 0)) return items;
    const out = [];
    for (const t of items) {
      const k = Math.round(t.w / colW), s0 = String(t.s).replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9.]/g, '');
      if (t.w > colW * 1.45 && k >= 2 && k <= 6 && s0.length >= k * 2 && s0.length % k === 0) {
        const L = s0.length / k, parts = [];
        for (let i = 0; i < k; i++) parts.push(s0.slice(i * L, (i + 1) * L));
        if (parts.every((p) => normCode(p).known)) {
          parts.forEach((p, i) => { const f = (i + 0.5) / k - 0.5; out.push({ ...t, s: p, u: up(p), x: t.x + (t.w * i) / k, w: t.w / k, cx: t.cx + f * t.w, ox: t.ox + f * t.w }); });
          continue;
        }
      }
      out.push(t);
    }
    return out;
  }
  // Bir satırdaki her günün hücresini oku (sütun konumu satıra göre ince ayarlanır)
  function readRow(line, hd, N) {
    if (hd.grid) {
      const G = hd.grid;
      const cells = {}, raw = {}, fm = {}, bucket = {};
      const cw = G.cols.length > 1 ? G.cols[1].x - G.cols[0].x : 0;
      for (const t of splitWide(line.items, cw)) { const d = G.dayOf(t); if (d) (bucket[d] = bucket[d] || []).push(t); }
      for (let d = 1; d <= N; d++) {
        const it = bucket[d]; if (!it) continue;
        const txt = it.sort((p, q) => p.cx - q.cx).map((t) => t.s).join('');
        raw[d] = txt;
        const c = normCode(txt);
        if (c.code) cells[d] = c.code;
        if (c.fm) fm[d] = true;
      }
      // satır geometrisi (hücre kesitleri için): her günün hücre ortası özgün koordinata, oradan ayrıştırma açısına çevrilir
      const tt = hd.gridT || 0, th = hd.theta || 0, co = Math.cos(th), si = Math.sin(th);
      const Y = (line.band[0] + line.band[1]) / 2;
      const pts = G.cols.map((c) => { const x = (c.x - tt * Y) / (1 + tt * tt), y = (Y + tt * c.x) / (1 + tt * tt); return { d: c.d, xr: x * co + y * si, yr: -x * si + y * co }; });
      const n = pts.length, md = pts.reduce((s0, p) => s0 + p.d, 0) / n, mc = pts.reduce((s0, p) => s0 + p.xr, 0) / n;
      let sdd = 0, sdc = 0; for (const p of pts) { sdd += (p.d - md) ** 2; sdc += (p.d - md) * (p.xr - mc); }
      const gb = sdc / sdd, ga = mc - gb * md, yr = pts.reduce((s0, p) => s0 + p.yr, 0) / n;
      const totals = rowTotals(line.items, hd, N, (t) => G.dayOf(t) !== 0);
      return { cells, raw, fm, totals, geo: { a: ga, b: gb, y: yr } };
    }
    let a = hd.a, b = hd.b;
    const inRange = (t) => t.cx > a + b * 0.4 && t.cx < a + b * (N + 0.6);
    for (let pass = 0; pass < 2; pass++) {
      const pts = [];
      for (const t of line.items) {
        if (!inRange(t)) continue;
        const d = Math.round((t.cx - a) / b);
        if (d < 1 || d > N) continue;
        const r = t.cx - (a + b * d);
        if (Math.abs(r) < b * 0.4) pts.push({ d, cx: t.cx });
      }
      if (pts.length < 6) break;
      const n = pts.length;
      const md = pts.reduce((s, p) => s + p.d, 0) / n, mc = pts.reduce((s, p) => s + p.cx, 0) / n;
      let sdd = 0, sdc = 0;
      for (const p of pts) { sdd += (p.d - md) ** 2; sdc += (p.d - md) * (p.cx - mc); }
      const nb = sdd ? sdc / sdd : b;
      if (nb > b * 0.85 && nb < b * 1.15) { b = nb; a = mc - b * md; }
    }
    const cells = {}, raw = {}, fm = {};
    const bucket = {};
    for (const t of splitWide(line.items, b)) {
      const d = Math.round((t.cx - a) / b);
      if (d < 1 || d > N) continue;
      if (Math.abs(t.cx - (a + b * d)) > b * 0.5) continue;
      (bucket[d] = bucket[d] || []).push(t);
    }
    for (let d = 1; d <= N; d++) {
      const it = bucket[d];
      if (!it) continue;
      const txt = it.sort((p, q) => p.cx - q.cx).map((t) => t.s).join('');
      raw[d] = txt;
      const c = normCode(txt);
      if (c.code) cells[d] = c.code;
      if (c.fm) fm[d] = true;
    }
    // satır sonundaki toplamlar (gündüz, gece, toplam)
    const totals = rowTotals(line.items, { ...hd, a, b }, N, () => false);
    return { cells, raw, fm, totals, geo: { a, b, y: line.yy } };
  }

  function counts(cells) {
    const c = { g: 0, n: 0 };
    for (const k of Object.keys(cells)) { const v = cells[k]; if (v === '1' || v === '3') c.g++; else if (v === '2') c.n++; else if (v === '1+2' || v === '2+1') { c.g++; c.n++; } }
    return c;
  }

  // Ay ve yıl: başlıktaki "2026 ARALIK" gibi yazılardan
  function findMonth(toks, hd) {
    let month = null, year = null, best = 0;
    const top = hd ? toks.filter((t) => t.cy < hd.y0 + 10) : toks;
    for (const t of (top.length ? top : toks)) {
      const u = t.u.replace(/[^A-Z]/g, '');
      if (u.length < 4) continue;
      MONTHS.forEach((m, i) => { const s = sim(u, m); if (s > best && s >= 0.75) { best = s; month = i + 1; } });
    }
    if (!month) for (const t of toks) {
      const u = t.u.replace(/[^A-Z]/g, '');
      if (u.length < 4) continue;
      MONTHS.forEach((m, i) => { const s = sim(u, m); if (s > best && s >= 0.8) { best = s; month = i + 1; } });
    }
    const ys = toks.map((t) => t.s.match(/^(20[2-4]\d)$/)).filter(Boolean).map((m) => +m[1]);
    if (ys.length) year = ys[0];
    return { month, year };
  }

  // Yıl okunamadıysa: başlığın altındaki gün adları (Pzt, Sal, Çar …) hangi yılla uyuşuyor?
  function yearByDays(toks, hd, hMed, month, y0) {
    const DN = { PAZ: 0, PZT: 1, SAL: 2, CAR: 3, PER: 4, CUM: 5, CMT: 6 };
    const pts = [];
    for (const t of toks) { const w = DN[t.u.replace(/[^A-Z]/g, '')]; if (w == null) continue; const y = t.cy - hd.slope * (t.cx - hd.x0) - hd.y0; if (y < 0 || y > hMed * 5) continue; const d = (t.cx - hd.a) / hd.b; if (Math.abs(d - Math.round(d)) < 0.35) pts.push({ d: Math.round(d), w }); }
    if (pts.length < 4) return null;
    let best = null, bs = 0;
    for (const y of [y0, y0 - 1, y0 + 1, y0 - 2, y0 + 2]) { const n = pts.filter((p) => new Date(y, month - 1, p.d).getDay() === p.w).length; if (n > bs) { bs = n; best = y; } }
    return bs >= pts.length * 0.6 ? best : null;
  }

  // Lejanttan vardiya saatleri: "1) VARDİYA (07:00-19:00)"
  function findHours(lns) {
    const hours = {};
    for (const g of lns) {
      const txt = up(g.items.map((t) => t.s).join(' '));
      const m = txt.match(/(\d)\s*\)?\s*\.?\s*VARD\w*[^0-9]*(\d{1,2})[:.,](\d{2})\s*[-–—]+\s*(\d{1,2})[:.,](\d{2})/);
      if (m && +m[1] >= 1 && +m[1] <= 9) {
        const p = (h, mm) => `${String(+h).padStart(2, '0')}:${mm}`;
        if (+m[2] < 24 && +m[4] < 24) hours[m[1]] = [p(m[2], m[3]), p(m[4], m[5])];
      }
    }
    return hours;
  }

  // Yedek: gün numaraları okunamadı ama tablo çizgileri bulundu. Gün sütunları yan yana, eşit genişlikte 28–31 sütundur;
  // hangi sütunun hangi gün olduğu gün adlarıyla (Pzt, Sal …) ve okunabilen birkaç numarayla doğrulanır. Doğrulanamazsa null.
  // V: dikey çizgiler (düzeltilmiş x), pitch: satır aralığı
  function gridHeader(toks, hMed, V, pitch, mo) {
    const gaps = []; for (let i = 1; i < V.length; i++) { const g = V[i] - V[i - 1]; if (g > hMed * 1.2 && g < hMed * 8) gaps.push(g); }
    if (gaps.length < 15) return null;
    const p = median(gaps); let best = null, bs = 0;
    for (let i = 0; i < V.length; i++) {
      // çizgileri soldan sağa izle: beklenen yerin çevresindeki en yakın çizgi; en çok iki çizgi eksik olabilir
      const L = [V[i]]; let last = V[i], q = p, miss = 0, hit = 1, sk = 0;
      while (L.length < 34) {
        const want = last + q * (miss + 1); let c = null;
        for (const x of V) if (Math.abs(x - want) < q * 0.16 && (c == null || Math.abs(x - want) < Math.abs(c - want))) c = x;
        if (c == null) { if (++miss > 2) break; continue; }
        const step = (c - last) / (miss + 1); for (let k = 1; k <= miss + 1; k++) L.push(last + step * k);
        q = q * 0.7 + step * 0.3; last = c; sk += miss; miss = 0; hit++;
        // sağdaki daha geniş toplam sütunlarına taşan kısım sayılmaz: atlanan çizgi puan düşürür
        if (hit >= 20 && hit - sk * 2 > bs) { bs = hit - sk * 2; best = L.slice(); }
      }
    }
    if (!best) return null;
    const cols = best.length - 1, col = (x) => { for (let i = 0; i < cols; i++) if (x >= best[i] && x < best[i + 1]) return i; return -1; };
    const wd = toks.map((t) => ({ t, w: DAY_I[t.u.replace(/[^A-Z]/g, '')], c: col(t.cx) })).filter((o) => o.w != null && o.c >= 0);
    if (wd.length < 4) return null;
    const wy = median(wd.map((o) => o.t.cy)), W = wd.filter((o) => Math.abs(o.t.cy - wy) < pitch * 0.6);
    const ny = wy - pitch, num = toks.map((t) => ({ v: +t.s.replace(/[^0-9]/g, '') || 0, c: col(t.cx), y: t.cy })).filter((o) => o.v >= 1 && o.v <= 31 && o.c >= 0 && Math.abs(o.y - ny) < pitch * 0.6);
    let R = null;
    for (const N of mo.year && mo.month ? [daysIn(mo.year, mo.month)] : [31, 30, 28, 29]) for (let s = 0; s + N <= cols; s++) {
      const day = (c) => c - s + 1, inR = (o) => day(o.c) >= 1 && day(o.c) <= N;
      let ok = 0, n = 0;
      if (mo.year && mo.month) for (const o of W) { if (!inR(o)) continue; n++; if (new Date(mo.year, mo.month - 1, day(o.c)).getDay() === o.w) ok++; }
      else { const f = {}; for (const o of W) { if (!inR(o)) continue; n++; const k = (((o.w - day(o.c)) % 7) + 7) % 7; f[k] = (f[k] || 0) + 1; } ok = Math.max(0, ...Object.values(f)); }
      const nm = num.filter((o) => inR(o) && day(o.c) === o.v).length;
      if (ok < 4 || ok < n * 0.7) continue;
      if (cols !== N && nm < 3) continue; // sütun sayısı aya uymuyorsa numaralar da doğrulamalı
      const sc = ok + nm * 1.5 - Math.abs(cols - N) * 2;
      if (!R || sc > R.sc) R = { sc, s, N };
    }
    if (!R) return null;
    const cells = []; for (let d = 1; d <= R.N; d++) cells.push({ v: d, cx: (best[R.s + d - 1] + best[R.s + d]) / 2, cy: ny, x: best[R.s + d - 1], y: ny - hMed / 2, w: hMed, h: hMed });
    const h = headerLine(cells, hMed);
    return h ? { ...h, slope: 0 } : null;
  }

  // ----- Ana işlev -----
  function parseSheet(words, opt = {}) {
    const toks = tokens(words);
    if (!toks.length) return { ok: false, err: 'Fotoğrafta yazı bulunamadı. Daha net ve düz bir fotoğraf dene.' };
    const hMed = median(toks.filter((t) => /[A-Za-z0-9]/.test(t.s)).map((t) => t.h)) || 10;
    let hd = findHeader(toks, hMed);
    // Fotoğraf eğikse tüm yazıları başlık satırı yatay olacak şekilde döndür, sonra başlığı yeniden bul
    let theta = 0;
    // (az numara okunduysa eğim, tablo çizgilerinden alınır: birkaç noktadan bulunan eğim güvenilmez)
    if (hd && hd.cells.length < 20 && opt.grid && Number.isFinite(opt.grid.t)) hd.slope = opt.grid.t;
    if (hd && Math.abs(hd.slope) > 0.0005) {
      const th = Math.atan(hd.slope), co = Math.cos(th), si = Math.sin(th);
      theta = th;
      for (const t of toks) {
        const x = t.cx * co + t.cy * si, y = -t.cx * si + t.cy * co;
        t.x += x - t.cx; t.y += y - t.cy; t.cx = x; t.cy = y;
      }
      hd = findHeader(toks, hMed) || hd;
    }
    const mo = findMonth(toks, hd);
    if (!hd && opt.grid && opt.grid.h && opt.grid.h.length > 5) {
      const th = Math.atan(opt.grid.t || 0), co = Math.cos(th), si = Math.sin(th);
      const T = toks.map((t) => ({ ...t, x: t.x + (t.cx * co + t.cy * si - t.cx), y: t.y + (-t.cx * si + t.cy * co - t.cy), cx: t.cx * co + t.cy * si, cy: -t.cx * si + t.cy * co }));
      const hs = [...opt.grid.h].sort((a, b) => a - b), pitch = median(hs.slice(1).map((y, i) => y - hs[i])) * co;
      const g = gridHeader(T, hMed, [...opt.grid.v].sort((a, b) => a - b).map((x) => x * co), pitch, mo);
      if (g) { for (const c of g.cells) { c.ox = c.cx * co - c.cy * si; c.oy = c.cx * si + c.cy * co; } toks.forEach((t, i) => Object.assign(t, T[i])); hd = g; theta = th; }
    }
    const now = opt.now ? new Date(opt.now) : new Date();
    let year = mo.year, month = mo.month;
    if (month && !year && hd) year = yearByDays(toks, hd, hMed, month, now.getFullYear());
    if (month && !year) { year = now.getFullYear(); if (month - (now.getMonth() + 1) > 6) year--; else if ((now.getMonth() + 1) - month > 6) year++; }
    if (!hd) return { ok: false, err: 'Gün numaraları (1, 2, 3 … 31) okunamadı. Çizelgenin tamamı görünecek şekilde, düz ve net bir fotoğraf çek.', month, year };
    const N = year && month ? daysIn(year, month) : Math.min(31, Math.max(28, hd.maxDay));
    const lns = lines(toks, hd, hMed);
    const gl = opt.grid ? gridLines(toks, hd, hMed, N, opt.grid) : null;
    hd.theta = theta; hd.gridT = opt.grid ? opt.grid.t || 0 : 0;
    const rowLines = (gl && gl.rows) || anchorLines(toks, hd, hMed, N) || lns;
    if (gl) hd.grid = gl;
    hd.tcols = findTotalCols(toks, hd, N, hMed);
    const people = [], dayCounts = [];
    // satırı günlük sayım satırıysa sayılarını al (geo: rakam hücreleri sonradan tek tek de okunur)
    const addCount = (g) => {
      const ck = countRowOf(g, hd);
      if (!ck) return false;
      if (!dayCounts.some((x) => x.k === ck)) {
        // az rakamı okunmuş satırda sütun yerleri, bulunan son satırdan alınır (fotoğraf perspektifi satırlar arasında az değişir)
        const ref = dayCounts.length ? dayCounts[dayCounts.length - 1].geo : null;
        const few = !g.band && ref && g.items.filter((t) => t.cx > hd.a + hd.b * 0.5 && t.cx < hd.a + hd.b * (N + 0.5)).length < 8;
        const r = readRow(g, g.band ? hd : { ...hd, grid: null, ...(few ? { a: ref.a, b: ref.b } : {}) }, N), vals = {};
        for (const d of Object.keys(r.raw)) if (/^\d{1,2}$/.test(r.raw[d])) vals[d] = +r.raw[d];
        dayCounts.push({ k: ck, vals, geo: { ...r.geo, theta, h: hMed } });
      }
      return true;
    };
    for (const g of rowLines) {
      if (g.yy < hd.y0 + hMed * 0.8) continue; // başlığın altındaki satırlar
      if (addCount(g)) continue;
      const nm = nameOf(g, hd, hMed);
      if (!nm) continue;
      const row = readRow(g, hd, N);
      const n = Object.keys(row.cells).length;
      const known = Object.values(row.cells).filter((c) => CODES[c]).length;
      // gün adları (Pzt, Sal …) satırı kişi değildir. Kod olmayan yazıların çokluğu ise satırı elemez: ekran deseni
      // harf gibi okunabiliyor; o hücreler boşaltılır, sonradan tek tek okunur
      if (Object.values(row.raw).filter((x) => DAY_I[up(x).replace(/[^A-Z]/g, '')] != null).length >= 4) continue;
      if (n >= 6 && known < n * 0.4) for (const d of Object.keys(row.cells)) if (!CODES[row.cells[d]]) delete row.cells[d];
      people.push({ name: nm.text, words: nm.words, ...row, found: n, nx: nm.x, nx1: nm.x1, role: nm.role || '' });
    }
    for (const g of lns) if (g.yy > hd.y0 + hMed * 0.8) addCount(g); // ızgarada satır olarak bulunamayan sayım satırları
    // tablonun altındaki açıklama ve sayım satırlarından aşağısı kişi değildir
    { const low = [...dayCounts.map((x) => x.geo.y), ...lns.filter((g) => g.yy > hd.y0 + hMed * 6 && /VARD\w*\s*\(?\s*\d{2}[:.]\d{2}|CALISAN\s+SAY|MUSTER|BAYRAM TAT/.test(up(g.items.filter((t) => t.cx < hd.a + hd.b * 0.4).map((t) => t.s).join(' ')))).map((g) => g.yy)];
      if (low.length) { const y = Math.min(...low); for (let i = people.length - 1; i >= 0; i--) if (people[i].geo.y > y - hMed * 0.5) people.splice(i, 1); } }
    const hours = findHours(lns);
    const label = month ? `${AYLAR[month - 1]} ${year}` : null;
    const res = { ok: true, year, month, label, days: N, people: people.map((p) => ({ name: p.name, role: p.role, cells: p.cells, raw: p.raw, fm: p.fm, totals: p.totals, found: p.found, geo: { ...p.geo, theta, h: hMed, nx: p.nx, nx1: p.nx1 } })), hours, dayCounts };
    if (opt.name) {
      let best = null, bs = 0;
      for (const p of people) { const s = nameScore(opt.name, p.words); if (s > bs) { bs = s; best = p; } }
      if (best && bs >= 0.72) {
        const c = counts(best.cells);
        const missing = [];
        for (let d = 1; d <= N; d++) if (!best.cells[d]) missing.push(d);
        const unknown = Object.keys(best.cells).filter((d) => !CODES[best.cells[d]]).map(Number);
        const t = best.totals;
        const check = checkTotals(best.cells, t);
        res.me = { name: best.name, score: Math.round(bs * 100) / 100, cells: best.cells, raw: best.raw, fm: best.fm, totals: t, missing, unknown, check, geo: { ...best.geo, theta, h: hMed, nx: best.nx, nx1: best.nx1 } };
      } else res.me = null;
    }
    return res;
  }

  // ----- Resmî tatiller (bayram mesaisi önerisi için) -----
  // Yarım gün arifeler 13:00'te başlar. Dini bayramlar Diyanet takvimine göredir.
  // Bayramın ilk günü: "Ramazan Kurban" (bir yılda iki kez denk gelirse virgülle). 2024–2027 Diyanet'in açıkladığı tarihler;
  // 2028–2050 hilalin görülebilirliğine göre (Diyanet'in kullandığı ölçüt: 8° uzaklık, 5° yükseklik) hesaplandı ve
  // Diyanet o yılın takvimini açıklayınca bir gün oynayabilir.
  const DINI_ILK = {
    2024: '04-10 06-16', 2025: '03-30 06-06', 2026: '03-20 05-27', 2027: '03-09 05-16',
    2028: '02-26 05-05', 2029: '02-14 04-24', 2030: '02-04 04-13', 2031: '01-24 04-02',
    2032: '01-14 03-22', 2033: '01-02,12-23 03-11', 2034: '12-12 03-01', 2035: '12-01 02-18',
    2036: '11-19 02-08', 2037: '11-08 01-27', 2038: '10-29 01-16', 2039: '10-19 01-05,12-26',
    2040: '10-07 12-14', 2041: '09-26 12-04', 2042: '09-15 11-23', 2043: '09-05 11-12',
    2044: '08-24 10-31', 2045: '08-14 10-20', 2046: '08-03 10-10', 2047: '07-24 09-30',
    2048: '07-12 09-18', 2049: '07-01 09-07', 2050: '06-20 08-27',
  };
  const DINI_KESIN = 2027;
  const DINI = {};
  for (const y of Object.keys(DINI_ILK)) {
    const [r, k] = DINI_ILK[y].split(' ').map((t) => t.split(','));
    const add = (first, n, t) => { for (let i = -1; i < n; i++) { const dt = new Date(Date.UTC(+y, +first.slice(0, 2) - 1, +first.slice(3) + i)); const Y = dt.getUTCFullYear(); (DINI[Y] = DINI[Y] || []).push([dt.toISOString().slice(5, 10), i < 0 ? 'h' : 'f', i < 0 ? `${t} arifesi` : t]); } };
    r.forEach((d) => add(d, 3, 'Ramazan Bayramı')); k.forEach((d) => add(d, 4, 'Kurban Bayramı'));
  }
  const MILLI = [['01-01', 'f', 'Yılbaşı'], ['04-23', 'f', 'Ulusal Egemenlik ve Çocuk Bayramı'], ['05-01', 'f', 'Emek ve Dayanışma Günü'], ['05-19', 'f', 'Gençlik ve Spor Bayramı'],
    ['07-15', 'f', 'Demokrasi ve Millî Birlik Günü'], ['08-30', 'f', 'Zafer Bayramı'], ['10-28', 'h', 'Cumhuriyet Bayramı arifesi'], ['10-29', 'f', 'Cumhuriyet Bayramı']];
  function holidays(y) {
    const map = {};
    for (const [md, k, t] of [...MILLI, ...(DINI[y] || [])]) {
      const [m, d] = md.split('-').map(Number);
      const key = `${m}-${d}`;
      const cur = map[key];
      if (!cur || (cur.k === 'h' && k === 'f')) map[key] = { m, d, k, t: cur && cur.t !== t ? `${t} · ${cur.t}` : t };
    }
    return map;
  }
  const hasDini = (y) => !!DINI_ILK[y];
  const diniTahmin = (y) => !!DINI_ILK[y] && y > DINI_KESIN;
  const hm = (s) => { const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
  // Bir vardiyanın resmî tatile denk gelen saatleri (dakika hassasiyetinde)
  function holidayOverlap(y, m, d, start, end) {
    const s = hm(start), e0 = hm(end);
    if (s == null || e0 == null) return { min: 0, len: 0, names: [] };
    const e = e0 <= s ? e0 + 1440 : e0;
    let min = 0;
    const names = [];
    for (let k = 0; k <= 1; k++) {
      const dt = new Date(Date.UTC(y, m - 1, d + k));
      const yy = dt.getUTCFullYear(), mm = dt.getUTCMonth() + 1, dd = dt.getUTCDate();
      const h = holidays(yy)[`${mm}-${dd}`];
      if (!h) continue;
      const hs = k * 1440 + (h.k === 'h' ? 13 * 60 : 0), he = (k + 1) * 1440;
      const o = Math.max(0, Math.min(e, he) - Math.max(s, hs));
      if (o > 0) { min += o; names.push(h.t); }
    }
    return { min, len: e - s, names };
  }

  // Bayram mesaisi saati (vardiyanın BAŞLADIĞI günün resmî tatil saatleri; ertesi güne geçen kısım sayılmaz):
  //  - Vardiya tamamen tatilin içindeyse 1 saat yemek molası düşülür: 1 Ocak gündüz 07–19 → 11 · sabit 07–17 → 9
  //  - Tatile kısmen denk geliyorsa yarım saat düşülür: 1 Ocak gece 19–24 → 4,5 · arife gündüz 13–19 → 5,5 · arife sabit 13–17 → 3,5
  //  - 31 Aralık hiçbir zaman sayılmaz (yılbaşı arifesi ücretli değil)
  function bayramHours(y, m, d, start, end, o = {}) {
    const full = o.fullMeal != null ? o.fullMeal : 1, part = o.partMeal != null ? o.partMeal : 0.5;
    const s = hm(start), e0 = hm(end);
    if (s == null || e0 == null) return { h: 0, name: null, half: false };
    if (m === 12 && d === 31) return { h: 0, name: null, half: false };
    const h = holidays(y)[`${m}-${d}`];
    if (!h) return { h: 0, name: null, half: false };
    const e = e0 <= s ? e0 + 1440 : e0;
    const hs = h.k === 'h' ? 13 * 60 : 0;
    const mins = Math.max(0, Math.min(e, 1440) - Math.max(s, hs));
    if (mins <= 0) return { h: 0, name: h.t, half: h.k === 'h' };
    const inside = s >= hs && e <= 1440;
    const hours = Math.max(0, mins / 60 - (inside ? full : part));
    return { h: Math.round(hours * 2) / 2, name: h.t, half: h.k === 'h' };
  }

  // Takvim dosyası (.ics) — iPhone Takvim / Google Takvim içe aktarır
  function ics(events, cal) {
    const p = (n) => String(n).padStart(2, '0');
    const stamp = (dt) => `${dt.getUTCFullYear()}${p(dt.getUTCMonth() + 1)}${p(dt.getUTCDate())}T${p(dt.getUTCHours())}${p(dt.getUTCMinutes())}00Z`;
    const local = (y, m, d, mins) => { const dt = new Date(y, m - 1, d, 0, 0, 0); dt.setMinutes(mins); return `${dt.getFullYear()}${p(dt.getMonth() + 1)}${p(dt.getDate())}T${p(dt.getHours())}${p(dt.getMinutes())}00`; };
    const escI = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MGLabs//Maas Hesapla//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escI(cal || 'Vardiyalarım')}`, 'X-WR-TIMEZONE:Europe/Istanbul',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Istanbul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0300', 'TZNAME:+03', 'END:STANDARD', 'END:VTIMEZONE'];
    const now = stamp(new Date());
    for (const ev of events) {
      L.push('BEGIN:VEVENT', `UID:${ev.uid}@maashesapla.mglabs`, `DTSTAMP:${now}`);
      if (ev.allDay) {
        const dt = new Date(Date.UTC(ev.y, ev.m - 1, ev.d)), nx = new Date(Date.UTC(ev.y, ev.m - 1, ev.d + 1));
        const f = (x) => `${x.getUTCFullYear()}${p(x.getUTCMonth() + 1)}${p(x.getUTCDate())}`;
        L.push(`DTSTART;VALUE=DATE:${f(dt)}`, `DTEND;VALUE=DATE:${f(nx)}`, 'TRANSP:TRANSPARENT');
      } else {
        let e = ev.e; if (e <= ev.s) e += 1440;
        L.push(`DTSTART;TZID=Europe/Istanbul:${local(ev.y, ev.m, ev.d, ev.s)}`, `DTEND;TZID=Europe/Istanbul:${local(ev.y, ev.m, ev.d, e)}`);
        if (ev.alarm != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(ev.title)}`, `TRIGGER:-PT${Math.max(0, Math.round(ev.alarm))}M`, 'END:VALARM');
      }
      L.push(`SUMMARY:${escI(ev.title)}`);
      if (ev.note) L.push(`DESCRIPTION:${escI(ev.note)}`);
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  // Gün hücresinin fotoğraftaki yeri (önizleme için, özgün koordinatlarda)
  function cellBox(geo, d) {
    const co = Math.cos(geo.theta || 0), si = Math.sin(geo.theta || 0);
    const xr = geo.a + geo.b * d, yr = geo.y;
    return { cx: xr * co - yr * si, cy: xr * si + yr * co, w: geo.b, h: geo.h * 2.1 };
  }
  function nameBox(geo) {
    const co = Math.cos(geo.theta || 0), si = Math.sin(geo.theta || 0);
    const x0 = geo.nx != null ? geo.nx - geo.h * 0.6 : geo.a - geo.b * 8, x1 = geo.nx1 != null ? geo.nx1 + geo.h * 0.6 : geo.a + geo.b * 0.45, yr = geo.y;
    const xm = (x0 + x1) / 2;
    return { cx: xm * co - yr * si, cy: xm * si + yr * co, w: x1 - x0, h: geo.h * 2.1 };
  }
  // Satırdaki sayıları çizelge toplamlarıyla karşılaştır
  function checkTotals(cells, totals) {
    if (!totals) return null;
    const c = counts(cells);
    const T = totalOf(totals);
    const ok = fits(cells, totals);
    return { ok, sheet: totals, read: c };
  }
  // Okunan vardiyalar satırın toplamlarıyla tutuyor mu? Oryantasyon (OR) günleri bazı çizelgelerde gündüz toplamına
  // katılır, bazılarında katılmaz: ikisi de kabul edilir
  function fits(cells, totals) {
    if (!totals) return false;
    const c = counts(cells), T = totalOf(totals), or = Object.values(cells).filter((v) => v === 'OR').length;
    return (or ? [0, or] : [0]).some((q) => (totals.g == null || totals.g === c.g + q) && (totals.n == null || totals.n === c.n) && (T == null || T === c.g + q + c.n));
  }
  // Satırın toplam vardiya sayısı: TOPLAM sütunu; okunamadıysa gündüz + gece; o da yoksa TOPLAM SAAT / 11
  function totalOf(tt) {
    if (!tt) return null;
    if (tt.t != null) return tt.t;
    if (tt.g != null && tt.n != null) return tt.g + tt.n;
    if (tt.h != null && tt.h % 11 === 0) return tt.h / 11;
    return null;
  }
  return { bayramHours, cellBox, nameBox, checkTotals, totalOf, fits, counts, CODES, AYLAR, normCode, parseSheet, holidays, hasDini, diniTahmin, holidayOverlap, hm, daysIn, nameScore, up, ics, sim };
}
