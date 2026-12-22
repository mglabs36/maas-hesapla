// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: money-bill-alt;

// =====================================================================
//  MAAŞ HESAPLAMA — Scriptable (iPhone) sürümü
//  Telegram botundaki hesap motoru, rapor ve PDF aynen korunmuştur.
//  Veriler: iCloud açıksa iCloud Drive, kapalıysa iPhone’umda › Scriptable › MaasHesap
// =====================================================================

// ---------------- 1) AYARLAR — İstersen burayı düzenle ----------------
// (Bu değerler sadece İLK açılışta kullanılır. Sonra her şeyi uygulama
//  içinden "💰 Maaş ve ücretler" ve "⚙️ Ayarlar" menülerinden değiştirirsin.)

const ROLES = ['Güvenlik Görevlisi', 'Vardiya Amiri', 'Güvenlik Müdürü', 'Özel Güvenlik'];

const DEFAULTS = {
  net: 37331,          // Aylık sabit net maaş (TL)
  fmRate: 248.86,      // Fazla mesai saat ücreti (TL)
  bayramRate: 165.9,   // Bayram mesaisi saat ücreti (TL)
  shiftHours: 11,      // Bir vardiya kaç saat sayılıyor
  leaveHours: 7.5,     // Bir yıllık izin günü kaç saat sayılıyor
  bonusOnLeave: false, // Yıllık / ücretsiz izin olan ayda şirket eki verilsin mi?
  payday: 0,           // Maaşın yattığı gün (widget'taki geri sayım için; 0 = kapalı)
  // Ayın gün sayısına göre kurallar:
  //   limit: bu saatin üzeri fazla mesai sayılır
  //   bonus: şirketin eklediği saat
  //   drop : (kullanılmıyor) o ay kesilen saat
  rules: {
    28: { limit: 180, bonus: 2 },
    29: { limit: 187.5, bonus: 2 },
    30: { limit: 195, bonus: 5.5 },
    31: { limit: 202.5, bonus: 2 },
  },
};

// ---------------- 2) HESAP MOTORU, RAPOR, PDF ----------------
// (Bu fonksiyon hem telefonda hem ekran içinde çalışır.)
function CORE(DEFAULTS) {
// ---------------- 2) HESAPLAMA MOTORU (bottaki calc.js) ----------------
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

function r2(x) { return Math.round((Number(x) + Number.EPSILON) * 100) / 100; }

function tl(x) {
  const v = r2(x);
  const [i, d] = Math.abs(v).toFixed(2).split('.');
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 ? '−' : '') + ii + ',' + d;
}

function num(x) {
  const v = r2(x);
  return (v < 0 ? '−' : '') + String(Math.abs(v)).replace('.', ',');
}

function parseNum(text) {
  let t = String(text || '').trim().replace(/\s/g, '').replace(/(tl|₺|saat|sa|gün|gun)$/i, '');
  if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return NaN;
  return parseFloat(t);
}

const TR_LOWER = { 'İ': 'i', 'I': 'ı', 'Ş': 'ş', 'Ğ': 'ğ', 'Ü': 'ü', 'Ö': 'ö', 'Ç': 'ç' };
const PLAIN = { 'ş': 's', 'ğ': 'g', 'ü': 'u', 'ö': 'o', 'ç': 'c', 'ı': 'i' };
const plain = (s) => String(s).replace(/[İIŞĞÜÖÇ]/g, (c) => TR_LOWER[c]).toLowerCase().replace(/[şğüöçı]/g, (c) => PLAIN[c]);
const MONTH_KEYS = ['oca', 'sub', 'mar', 'nis', 'may', 'haz', 'tem', 'agu', 'eyl', 'eki', 'kas', 'ara'];

function parseMonth(text, fallbackYear) {
  const raw = String(text || '').trim().replace(/\s+/g, ' ');
  const t = plain(raw);
  let month = null;
  let year = null;
  const ym = t.match(/(20\d{2})\D{1,2}(\d{1,2})(?!\d)/);
  const my = t.match(/(?:^|\D)(\d{1,2})\D{1,2}(20\d{2})/);
  if (ym && +ym[2] >= 1 && +ym[2] <= 12) { year = +ym[1]; month = +ym[2]; }
  else if (my && +my[1] >= 1 && +my[1] <= 12) { year = +my[2]; month = +my[1]; }
  else {
    const y = t.match(/20\d{2}/);
    if (y) year = +y[0];
    for (const w of t.split(/[^a-z]+/)) {
      const k = MONTH_KEYS.findIndex((p) => w.startsWith(p));
      if (k >= 0) { month = k + 1; break; }
    }
  }
  if (month && !year) year = fallbackYear;
  const label = month ? `${AYLAR[month - 1]} ${year}` : raw;
  return { year, month, label };
}

function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

function ruleFor(s, days) {
  const base = DEFAULTS.rules[days] || DEFAULTS.rules[30];
  const saved = (s.rules && (s.rules[days] || s.rules[String(days)])) || {};
  const r = { limit: 0, bonus: 0, drop: 0, ...base, ...saved };
  for (const k of ['limit', 'bonus', 'drop']) { const v = parseFloat(String(r[k]).replace(',', '.')); r[k] = isFinite(v) ? v : (base[k] || 0); }
  return r;
}

function calculate(d0, s) {
  // Eksik alanlar hesabı bozmasın
  const d = { ...d0, shifts: Number(d0.shifts) || 0, izin: Number(d0.izin) || 0, ucretsiz: Number(d0.ucretsiz) || 0, bayram: Number(d0.bayram) || 0, ekfm: Number(d0.ekfm) || 0 };
  const rule = ruleFor(s, d.days);
  const worked = r2(d.shifts * s.shiftHours);
  const leaveCredit = r2((d.izin + d.ucretsiz) * s.leaveHours);
  const drop = rule.drop || 0; // 31 çeken ayda izin olsa da olmasa da düşülür
  const kes = r2(Number(d.kesSaat) || 0); // elle girilen saat kesintileri (geç kalma vb.)
  const counted = r2(worked - drop - kes + leaveCredit);
  const hasLeave = d.izin > 0 || d.ucretsiz > 0;
  const bonus = hasLeave && !s.bonusOnLeave ? 0 : rule.bonus;
  const fmRaw = r2(counted - rule.limit + bonus);
  const manual = d.fmManual != null && d.fmManual !== '';
  const fm = manual ? r2(d.fmManual) : Math.max(0, fmRaw);
  const kesinti = r2((s.net / 30) * d.ucretsiz);
  const fmPay = r2(fm * s.fmRate);
  const bayramPay = r2(d.bayram * s.bayramRate);
  const ekfmPay = r2((d.ekfm || 0) * s.fmRate);
  const total = r2(s.net - kesinti + fmPay + bayramPay + ekfmPay);
  return {
    rule, drop, kes, worked, leaveCredit, counted, hasLeave, bonus, fmRaw, fm, manual,
    kesinti, fmPay, bayramPay, ekfmPay, total, totalFmHours: r2(fm + (d.ekfm || 0)),
  };
}

// ---------------- 3) RAPOR (bottaki report.js) ----------------
const ASCII = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'Ç': 'C', 'Ğ': 'G', 'İ': 'I', 'Ö': 'O', 'Ş': 'S', 'Ü': 'U' };
const ascii = (s) => String(s).replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => ASCII[c]);
const fileSafe = (s) => ascii(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Hesap';

function buildReport(d, st) {
  const r = calculate(d, st);
  const rule = r.rule;
  const ayRows = [
    ['Ay', d.label],
    ['Ayın gün sayısı', `${d.days} gün`],
    ['Fazla mesai sınırı', `${num(rule.limit)} saat`],
  ];
  if (rule.drop) ayRows.push([`${d.days} çeken ay kesintisi`, `${num(r.drop)} saat`]);

  const saatRows = [['Çalışılan vardiya', `${num(d.shifts)} × ${num(st.shiftHours)} = ${num(r.worked)} sa`]];
  if (r.drop) saatRows.push([`${d.days} çeken ay kesintisi`, `−${num(r.drop)} sa`]);
  if (r.kes) saatRows.push(['Saat kesintisi', `−${num(r.kes)} sa`]);
  if (d.izin) saatRows.push(['Yıllık izin', `${num(d.izin)} gün × ${num(st.leaveHours)} = ${num(d.izin * st.leaveHours)} sa`]);
  if (d.ucretsiz) saatRows.push(['Ücretsiz izin', `${num(d.ucretsiz)} gün × ${num(st.leaveHours)} = ${num(d.ucretsiz * st.leaveHours)} sa`]);
  saatRows.push(
    ['Toplam sayılan saat', `${num(r.counted)} sa`],
    ['Fazla mesai', `${num(r.counted)} − ${num(rule.limit)} = ${num(r.counted - rule.limit)} sa`],
    ['Şirket eki', r.bonus ? `+${num(r.bonus)} sa` : (r.hasLeave ? 'yok (izinli ay)' : 'yok')],
    ['Ödenecek fazla mesai', r.manual ? `${num(r.fm)} sa (elle girildi)` : `${num(r.fm)} sa`, true],
  );
  if (d.ekfm) saatRows.push(['Ek fazla mesai', `${num(d.ekfm)} sa`]);
  if (d.bayram) saatRows.push(['Bayram mesaisi', `${num(d.bayram)} sa`]);

  const odemeRows = [['Sabit net maaş', `${tl(st.net)} TL`]];
  if (r.kesinti) odemeRows.push(['Ücretsiz izin kesintisi', `−${tl(r.kesinti)} TL`]);
  odemeRows.push(['Fazla mesai', `${num(r.fm)} × ${tl(st.fmRate)} = ${tl(r.fmPay)} TL`]);
  if (d.ekfm) odemeRows.push(['Ek fazla mesai', `${num(d.ekfm)} × ${tl(st.fmRate)} = ${tl(r.ekfmPay)} TL`]);
  if (d.bayram) odemeRows.push(['Bayram mesaisi', `${num(d.bayram)} × ${tl(st.bayramRate)} = ${tl(r.bayramPay)} TL`]);

  let compare = null;
  if (d.actual) {
    const diff = Math.round((d.actual - r.total) * 100) / 100;
    const hrs = diff / st.fmRate;
    compare = {
      diff,
      rows: [
        ['Hesaplanan', `${tl(r.total)} TL`],
        ['Hesaba yatan', `${tl(d.actual)} TL`],
        ['Fark', `${diff > 0 ? '+' : ''}${tl(diff)} TL`, true],
        ['FM saati karşılığı', `${hrs > 0 ? '+' : ''}${num(hrs)} sa`],
        ['Durum', Math.abs(diff) < 5 ? 'Birebir uyumlu' : diff > 0 ? 'Hesaplanandan fazla yatmış' : 'Hesaplanandan az yatmış'],
      ],
    };
  }

  const notes = [];
  if (r.manual) notes.push(`Fazla mesai elle ${num(r.fm)} saat girildi; formülle hesaplanan ${num(Math.max(0, r.fmRaw))} saat yerine bu kullanıldı.`);
  if (!r.manual && r.fmRaw < 0) notes.push(`Sayılan saat fazla mesai sınırının altında kaldı (${num(r.fmRaw)} sa); fazla mesai 0 kabul edildi.`);
  if (d.ucretsiz > 0) notes.push('Ücretsiz izin kesintisi tahminidir (net maaş ÷ 30 × gün).');
  if (d.days === 29) notes.push('29 çeken Şubat için bordro örneği yok; kural ⚙️ Ayarlar → Ay kuralları’ndan değiştirilebilir.');
  if (compare && Math.abs(compare.diff) >= 5) notes.push('Fark varsa bordrodaki fazla mesai saatini ve yıllık izin gün sayısını kontrol et.');
  notes.push('Bu döküm tahmini bir hesaplamadır; kesin tutar bordroda yazar.');

  return {
    title: d.label, titleAscii: ascii(d.label), r,
    sections: [
      { title: 'Ay bilgisi', icon: '📅', rows: ayRows },
      { title: 'Saatler', icon: '⏱', rows: saatRows },
      { title: 'Ödemeler', icon: '💰', rows: odemeRows },
    ],
    total: tl(r.total), compare, notes, cal: null,
  };
}

function reportText(rep) {
  const L = [`📊 ${rep.title} — Tahmini Net Maaş`];
  for (const s of rep.sections) {
    L.push('', `${s.icon} ${s.title}`);
    for (const [l, v] of s.rows) L.push(`• ${l}: ${v}`);
  }
  L.push('━━━━━━━━━━━━━━', `💵 TAHMİNİ NET: ${rep.total} TL`);
  if (rep.compare) {
    L.push('', '🧾 Yatan maaş ile karşılaştırma');
    for (const [l, v] of rep.compare.rows) L.push(`• ${l}: ${v}`);
  }
  if (rep.notes.length) L.push('', 'ℹ️ Notlar', ...rep.notes.map((x) => '• ' + x));
  return L.join('\n');
}

function parseRow(row) {
  try {
    const x = typeof row.input === 'string' ? JSON.parse(row.input) : row.input;
    if (x && x.d && x.r) return x;
  } catch (e) {}
  return null;
}

function buildYear(rows, year) {
  const byMonth = new Map();
  for (const row of rows) {
    const x = parseRow(row);
    if (!x || x.d.year !== year || !x.d.month) continue;
    if (!byMonth.has(x.d.month)) byMonth.set(x.d.month, x);
  }
  const months = [...byMonth.keys()].sort((a, b) => a - b);
  const items = [];
  let sShifts = 0, sFm = 0, sBay = 0, sTotal = 0, sActual = 0, sDiff = 0, nActual = 0;
  for (const m of months) {
    const { d, r } = byMonth.get(m);
    const diff = d.actual ? Math.round((d.actual - r.total) * 100) / 100 : null;
    items.push({
      month: d.label.split(' ')[0], shifts: num(d.shifts), fm: num(r.totalFmHours), bayram: num(d.bayram),
      total: tl(r.total), actual: d.actual ? tl(d.actual) : null,
      diff, diffText: diff == null ? null : `${diff > 0 ? '+' : ''}${tl(diff)}`,
    });
    sShifts += d.shifts; sFm += r.totalFmHours; sBay += d.bayram; sTotal += r.total;
    if (d.actual) { sActual += d.actual; sDiff += diff; nActual++; }
  }
  const avg = months.length ? sTotal / months.length : 0;
  return {
    year, items,
    sums: {
      shifts: num(sShifts), fm: num(sFm), bayram: num(sBay), total: tl(sTotal),
      actual: nActual ? tl(sActual) : '—', diffText: nActual ? `${sDiff > 0 ? '+' : ''}${tl(sDiff)}` : '—',
      summaryRows: [
        ['Kayıtlı ay sayısı', String(months.length)],
        ['Toplam tahmini net', `${tl(sTotal)} TL`, true],
        ['Aylık ortalama', `${tl(avg)} TL`],
        ['Toplam fazla mesai (tümü)', `${num(sFm)} sa`],
        ['Toplam bayram mesaisi', `${num(sBay)} sa`],
        ['Yatan tutarı girilen ay', String(nActual)],
        ['Toplam yatan (girilen aylar)', nActual ? `${tl(sActual)} TL` : '—'],
        ['Toplam fark (girilen aylar)', nActual ? `${sDiff > 0 ? '+' : ''}${tl(sDiff)} TL` : '—', true],
      ],
      notes: [
        'Her ay için en son kaydedilen hesap kullanılır; tutarlar kaydedildiği andaki ücretlerle hesaplanmıştır.',
        'Fark yalnızca “yatan maaş” girilen aylarda hesaplanır.',
        'Yıllık özete sadece ay adı ve yılı tanınan kayıtlar girer (ör. “Aralık 2026”).',
        'Bu özet tahmini bir hesaplamadır; kesin tutarlar bordrolarda yazar.',
      ],
    },
  };
}


function base64(bytes) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += A[a >> 2] + A[((a & 3) << 4) | ((b === undefined ? 0 : b) >> 4)]
      + (b === undefined ? '=' : A[((b & 15) << 2) | ((c === undefined ? 0 : c) >> 6)])
      + (c === undefined ? '=' : A[c & 63]);
  }
  return out;
}

const PDF = (() => {

const EXTRA = [['Ş', 'Scedilla'], ['ş', 'scedilla'], ['Ğ', 'Gbreve'], ['ğ', 'gbreve'], ['İ', 'Idotaccent'],
  ['ı', 'dotlessi'], ['Ç', 'Ccedilla'], ['ç', 'ccedilla'], ['Ö', 'Odieresis'], ['ö', 'odieresis'],
  ['Ü', 'Udieresis'], ['ü', 'udieresis'], ['â', 'acircumflex'], ['Â', 'Acircumflex'], ['î', 'icircumflex'],
  ['û', 'ucircumflex'], ['•', 'bullet'], ['–', 'endash'], ['—', 'emdash'], ['−', 'minus'], ['×', 'multiply'],
  ['·', 'periodcentered'], ['’', 'quoteright'], ['‘', 'quoteleft'], ['“', 'quotedblleft'],
  ['”', 'quotedblright'], ['…', 'ellipsis'], ['°', 'degree'], ['½', 'onehalf']];
const W_REG = [278, 278, 355, 556, 556, 889, 667, 222, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 222, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 667, 500, 778, 556, 278, 278, 722, 500, 778, 556, 722, 556, 556, 667, 278, 556, 350, 556, 1000, 584, 584, 278, 222, 222, 333, 333, 1000, 400, 834];
const W_BOLD = [278, 333, 474, 556, 556, 889, 722, 278, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 278, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 667, 556, 778, 611, 278, 278, 722, 556, 778, 611, 722, 611, 556, 722, 278, 611, 350, 556, 1000, 584, 584, 278, 278, 278, 500, 500, 1000, 400, 834];

const CODE = new Map();
for (let i = 32; i <= 126; i++) CODE.set(String.fromCharCode(i), i);
EXTRA.forEach(([c], k) => CODE.set(c, 128 + k));
const ALT = { '÷': '/', '→': '->', '←': '<-', '≈': '~', '₺': 'TL', '✓': '+', ' ': ' ', '’': "'" };

function enc(str) {
  const out = [];
  for (const ch of String(str ?? '')) {
    if (CODE.has(ch)) out.push(CODE.get(ch));
    else if (ALT[ch]) for (const c of ALT[ch]) out.push(CODE.get(c));
    else {
      const cp = ch.codePointAt(0);
      if (cp >= 0x2000 || (cp >= 0x0300 && cp <= 0x036f)) continue; // emoji vb. atlanır
      out.push(63); // '?'
    }
  }
  return out;
}

function widthOf(codes, size, bold) {
  const W = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const c of codes) w += W[c < 128 ? c - 32 : 95 + (c - 128)] ?? 556;
  return (w * size) / 1000;
}

const n = (v) => String(Math.round(v * 100) / 100);
const hx = (c) => c.toString(16).padStart(2, '0');

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 40;
const C = {
  navy: [0.06, 0.17, 0.4], navy2: [0.16, 0.38, 0.79], gold: [0.95, 0.72, 0.02], goldBg: [1, 0.96, 0.84],
  gray: [0.42, 0.45, 0.52], light: [0.957, 0.965, 0.984], line: [0.87, 0.89, 0.93], soft: [0.9, 0.93, 0.99],
  green: [0.06, 0.55, 0.29], greenBg: [0.9, 0.97, 0.93], red: [0.82, 0.18, 0.2], redBg: [0.99, 0.92, 0.92],
  purple: [0.49, 0.23, 0.93], yellow: [1, 0.95, 0.78], sun: [0.92, 0.92, 0.94], white: [1, 1, 1], black: [0.08, 0.11, 0.17],
  blueBg: [0.91, 0.94, 0.99], pale: [0.78, 0.85, 1],
};

function unb64(str) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '', buf = 0, bits = 0;
  for (let i = 0; i < str.length; i++) {
    const v = A.indexOf(str[i]);
    if (v < 0) continue;
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); buf &= (1 << bits) - 1; }
  }
  return out;
}

class Doc {
  constructor(footer, logo) {
    this.footer = footer || '';
    this.logo = logo && logo.b64 ? logo : null;
    this.pages = [];
    this.add();
  }

  add() {
    this.ops = [];
    this.pages.push(this.ops);
    this.y = PAGE_H - M;
  }

  ensure(h) {
    if (this.y - h < M + 34) this.add();
  }

  text(x, y, s, o = {}) {
    let size = o.size || 10;
    const bold = !!o.bold;
    let c = enc(s);
    if (o.fit) while (size > 6 && widthOf(c, size, bold) > o.fit) size -= 0.5;
    if (o.maxW) while (c.length && widthOf(c, size, bold) > o.maxW) c = c.slice(0, -1);
    const w = widthOf(c, size, bold);
    if (o.align === 'right') x -= w;
    else if (o.align === 'center') x -= w / 2;
    const col = (o.color || C.black).map(n).join(' ');
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${col} rg ${n(x)} ${n(y)} Td <${c.map(hx).join('')}> Tj ET`);
    return w;
  }

  width(s, size = 10, bold = false) {
    return widthOf(enc(s), size, bold);
  }

  rect(x, y, w, h, fill) {
    this.ops.push(`${fill.map(n).join(' ')} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`);
  }

  rpath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const k = 0.5523 * r;
    return [`${n(x + r)} ${n(y)} m`, `${n(x + w - r)} ${n(y)} l`, `${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y + r - k)} ${n(x + w)} ${n(y + r)} c`,
      `${n(x + w)} ${n(y + h - r)} l`, `${n(x + w)} ${n(y + h - r + k)} ${n(x + w - r + k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c`,
      `${n(x + r)} ${n(y + h)} l`, `${n(x + r - k)} ${n(y + h)} ${n(x)} ${n(y + h - r + k)} ${n(x)} ${n(y + h - r)} c`,
      `${n(x)} ${n(y + r)} l`, `${n(x)} ${n(y + r - k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c`, 'h'].join(' ');
  }

  rrect(x, y, w, h, r, fill, stroke, lw = 0.7) {
    const p = this.rpath(x, y, w, h, r);
    if (fill && stroke) this.ops.push(`${fill.map(n).join(' ')} rg ${stroke.map(n).join(' ')} RG ${n(lw)} w ${p} B`);
    else if (fill) this.ops.push(`${fill.map(n).join(' ')} rg ${p} f`);
    else if (stroke) this.ops.push(`${stroke.map(n).join(' ')} RG ${n(lw)} w ${p} S`);
  }

  image(x, y, w, h, r) {
    if (!this.logo) return false;
    this.ops.push(`q ${r ? this.rpath(x, y, w, h, r) : `${n(x)} ${n(y)} ${n(w)} ${n(h)} re`} W n ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y)} cm /Im1 Do Q`);
    return true;
  }

  box(x, y, w, h, color, lw = 0.6) {
    this.ops.push(`${color.map(n).join(' ')} RG ${n(lw)} w ${n(x)} ${n(y)} ${n(w)} ${n(h)} re S`);
  }

  line(x1, y1, x2, y2, color = C.line, lw = 0.6) {
    this.ops.push(`${color.map(n).join(' ')} RG ${n(lw)} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  }

  wrap(s, maxW, size = 10, bold = false) {
    const words = String(s ?? '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (this.width(t, size, bold) <= maxW || !cur) cur = t;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  build(title) {
    const total = this.pages.length;
    this.pages.forEach((ops, i) => {
      const save = this.ops;
      this.ops = ops;
      this.line(M, M + 16, PAGE_W - M, M + 16, C.line, 0.5);
      this.text(M, M + 4, this.footer, { size: 7.5, color: C.gray, maxW: PAGE_W - 2 * M - 60 });
      this.text(PAGE_W - M, M + 4, `Sayfa ${i + 1}/${total}`, { size: 7.5, color: C.gray, align: 'right' });
      this.ops = save;
    });

    const objs = [];
    const diff = '[128 ' + EXTRA.map(([, g]) => '/' + g).join(' ') + ']';
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding 5 0 R >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding 5 0 R >>';
    objs[5] = `<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences ${diff} >>`;
    const safeTitle = String(title || 'Rapor').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '');
    objs[6] = `<< /Title (${safeTitle}) /Producer (Guvenlik Maas Hesaplama) >>`;
    let id = 7;
    let xobj = '';
    if (this.logo) {
      const bin = unb64(this.logo.b64);
      objs[id] = `<< /Type /XObject /Subtype /Image /Width ${this.logo.w} /Height ${this.logo.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bin.length} >>\nstream\n${bin}\nendstream`;
      xobj = ` /XObject << /Im1 ${id} 0 R >>`;
      id++;
    }
    const kids = [];
    for (const ops of this.pages) {
      const stream = ops.join('\n');
      const pid = id++;
      const cid = id++;
      kids.push(`${pid} 0 R`);
      objs[pid] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(PAGE_W)} ${n(PAGE_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobj} >> /Contents ${cid} 0 R >>`;
      objs[cid] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    }
    objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;

    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets = [];
    for (let i = 1; i < objs.length; i++) {
      offsets[i] = out.length;
      out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objs.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}

// ---------- Ortak parçalar ----------
function header(doc, title, sub, meta) {
  const H = 116;
  doc.rect(0, PAGE_H - H, PAGE_W, H, C.navy);
  doc.rect(PAGE_W * 0.62, PAGE_H - H, PAGE_W * 0.38, H, [0.09, 0.22, 0.5]);
  doc.rect(0, PAGE_H - H - 4, PAGE_W, 4, C.gold);
  let tx = M;
  if (doc.image(M, PAGE_H - H + 22, 72, 72, 16)) tx = M + 88;
  doc.text(tx, PAGE_H - 52, title, { size: 21, bold: true, color: C.white, maxW: 250 });
  doc.text(tx, PAGE_H - 74, sub, { size: 13, color: C.pale, maxW: 250 });
  doc.text(tx, PAGE_H - 94, 'GÜVENLİK MAAŞ HESAPLAMA', { size: 7.5, bold: true, color: C.gold });
  const rx = PAGE_W - M;
  if (meta.name) doc.text(rx, PAGE_H - 50, meta.name, { size: 11.5, bold: true, color: C.white, align: 'right', maxW: 180 });
  if (meta.role) doc.text(rx, PAGE_H - 66, meta.role, { size: 9, color: C.pale, align: 'right', maxW: 180 });
  doc.text(rx, PAGE_H - 88, `Rapor tarihi: ${meta.date}`, { size: 8.5, color: C.pale, align: 'right' });
  doc.y = PAGE_H - H - 4 - 24;
}

function sectionTitle(doc, title) {
  doc.ensure(52);
  doc.rrect(M, doc.y - 13, 4, 15, 2, C.gold);
  doc.text(M + 11, doc.y - 10.5, title, { size: 12, bold: true, color: C.navy });
  doc.y -= 24;
}

function kvRows(doc, rows) {
  const W = PAGE_W - 2 * M;
  const RH = 21;
  rows.forEach(([label, value, bold], i) => {
    doc.ensure(RH + 2);
    if (bold) doc.rrect(M, doc.y - RH, W, RH, 6, C.soft);
    else if (i % 2 === 0) doc.rrect(M, doc.y - RH, W, RH, 6, C.light);
    const neg = /^[−-]/.test(String(value));
    doc.text(M + 10, doc.y - 14.2, label, { size: 9.5, bold, color: bold ? C.navy : C.black, maxW: 250 });
    doc.text(PAGE_W - M - 10, doc.y - 14.2, value, { size: 9.5, bold, align: 'right', maxW: W - 272, color: neg ? C.red : bold ? C.navy : C.black });
    doc.y -= RH;
  });
  doc.y -= 14;
}

function statBoxes(doc, items) {
  const gap = 10, W = PAGE_W - 2 * M, bw = (W - gap * (items.length - 1)) / items.length, bh = 62;
  doc.ensure(bh + 20);
  items.forEach((it, i) => {
    const x = M + i * (bw + gap), y = doc.y - bh;
    if (it.main) doc.rrect(x, y, bw, bh, 12, C.navy);
    else doc.rrect(x, y, bw, bh, 12, C.light, C.line, 0.6);
    if (it.main) doc.rrect(x + 12, y + bh - 14, 18, 3, 1.5, C.gold);
    doc.text(x + 12, y + bh - (it.main ? 27 : 21), it.label, { size: 7.8, bold: true, color: it.main ? C.pale : C.gray, maxW: bw - 20 });
    doc.text(x + 12, y + 14, it.value, { size: 15, bold: true, color: it.main ? C.white : C.navy, fit: bw - 22 });
  });
  doc.y -= bh + 20;
}

function compBar(doc, parts) {
  const W = PAGE_W - 2 * M;
  const sum = parts.reduce((a, p) => a + p.v, 0);
  if (!(sum > 0)) return;
  doc.ensure(24 + Math.ceil(parts.length / 2) * 17 + 16);
  const y = doc.y - 14;
  doc.ops.push(`q ${doc.rpath(M, y, W, 14, 7)} W n`);
  let x = M;
  for (const p of parts) { const w = (W * p.v) / sum; doc.rect(x, y, w + 0.5, 14, p.c); x += w; }
  doc.ops.push('Q');
  doc.y = y - 12;
  parts.forEach((p, i) => {
    const col = i % 2, cx = M + col * (W / 2 + 6);
    if (col === 0 && i > 0) doc.y -= 17;
    doc.rrect(cx, doc.y - 9.5, 9, 9, 2.5, p.c);
    doc.text(cx + 15, doc.y - 8.5, p.label, { size: 9, color: C.black });
    doc.text(cx + W / 2 - 12, doc.y - 8.5, `${tl(p.v)} TL · %${num(r2((p.v / sum) * 100))}`, { size: 9, bold: true, color: C.navy, align: 'right' });
  });
  doc.y -= 30;
}

function bigBox(doc, label, value, sub) {
  const W = PAGE_W - 2 * M, h = 64;
  doc.ensure(h + 22);
  const y = doc.y - h;
  doc.rrect(M, y, W, h, 14, C.navy);
  doc.rrect(PAGE_W - M - 6, y + 14, 3, h - 28, 1.5, C.gold);
  doc.text(M + 18, y + h - 24, label, { size: 10, bold: true, color: C.gold });
  if (sub) doc.text(M + 18, y + 15, sub, { size: 8.3, color: C.pale, maxW: W - 230 });
  doc.text(PAGE_W - M - 20, y + h / 2 - 8, value, { size: 22, bold: true, color: C.white, align: 'right', fit: 230 });
  doc.y = y - 22;
}

function notesBlock(doc, title, notes) {
  if (!notes || !notes.length) return;
  sectionTitle(doc, title);
  for (const note of notes) {
    const lines = doc.wrap(note, PAGE_W - 2 * M - 20, 9);
    doc.ensure(lines.length * 13 + 4);
    lines.forEach((ln, i) => {
      if (i === 0) doc.rrect(M + 3, doc.y - 7.5, 4, 4, 2, C.gold);
      doc.text(M + 16, doc.y - 9, ln, { size: 9, color: C.black });
      doc.y -= 13;
    });
    doc.y -= 3;
  }
  doc.y -= 10;
}

// ---------- Aylık rapor ----------
// rep: { title, sections:[{title, rows:[[l,v,bold]]}], total, compare?, notes, cal?, r?, d?, icra? }
function monthlyPdf(rep, meta) {
  const doc = new Doc(meta.footer, meta.logo);
  header(doc, 'Maaş Hesap Raporu', rep.title, meta);
  const r = rep.r || {}, d = rep.d || {};
  const boxes = [{ label: 'TAHMİNİ NET ÖDEME', value: `${rep.total} TL`, main: true }, { label: 'FAZLA MESAİ', value: `${num(r.totalFmHours || 0)} sa` }];
  if (d.shifts != null) boxes.push({ label: 'ÇALIŞILAN VARDİYA', value: num(d.shifts) });
  boxes.push({ label: 'BAYRAM MESAİSİ', value: `${num(d.bayram || 0)} sa` });
  statBoxes(doc, boxes);
  if (r.total > 0) {
    const pays = (r.fmPay || 0) + (r.bayramPay || 0) + (r.ekfmPay || 0);
    const parts = [
      { label: 'Sabit net maaş', v: r2(r.total - pays), c: C.navy },
      { label: 'Fazla mesai', v: r.fmPay || 0, c: C.navy2 },
      { label: 'Ek mesai', v: r.ekfmPay || 0, c: C.purple },
      { label: 'Bayram mesaisi', v: r.bayramPay || 0, c: C.gold },
    ].filter((p) => p.v > 0);
    sectionTitle(doc, 'Ödeme dağılımı');
    compBar(doc, parts);
  }
  for (const s of rep.sections) {
    sectionTitle(doc, s.title);
    kvRows(doc, s.rows);
  }
  bigBox(doc, 'TAHMİNİ NET ÖDEME', `${rep.total} TL`,
    rep.icra ? `İcra öncesi ${tl(rep.icra.gross)} TL · İcra kesintisi (${rep.icra.label}) −${tl(rep.icra.cut)} TL` : 'Sabit maaş + fazla mesai + ek mesai + bayram mesaisi');
  if (rep.compare) {
    sectionTitle(doc, 'Yatan maaş ile karşılaştırma');
    kvRows(doc, rep.compare.rows);
  }
  if (rep.cal) calendarBlock(doc, rep.cal);
  notesBlock(doc, 'Notlar', rep.notes);
  return doc.build(`Maas Raporu ${rep.titleAscii || ''}`);
}

function calendarBlock(doc, cal) {
  const rowsNeeded = Math.ceil((cal.offset + cal.days) / 7);
  const cw = (PAGE_W - 2 * M) / 7;
  const ch = 30;
  doc.ensure(60 + rowsNeeded * ch + 30);
  sectionTitle(doc, 'Nöbet çizelgesi');
  doc.y -= 4;
  ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].forEach((g, i) => {
    doc.rect(M + i * cw, doc.y - 18, cw, 18, C.navy);
    doc.text(M + i * cw + cw / 2, doc.y - 12.5, g, { size: 8.5, bold: true, color: C.white, align: 'center' });
  });
  doc.y -= 18;
  const LBL = { D: 'Gündüz', N: 'Gece', Y: 'Yıllık İzin', U: 'Ücretsiz', O: '—' };
  const COL = { D: C.black, N: C.navy, Y: C.green, U: C.red, O: C.gray };
  for (let r = 0; r < rowsNeeded; r++) {
    for (let c = 0; c < 7; c++) {
      const day = r * 7 + c - cal.offset + 1;
      const x = M + c * cw;
      const y = doc.y - ch;
      if (day < 1 || day > cal.days) { doc.box(x, y, cw, ch, C.line, 0.4); continue; }
      const info = cal.cells[day - 1];
      if (info.holiday) doc.rect(x, y, cw, ch, C.yellow);
      else if (c === 6) doc.rect(x, y, cw, ch, C.sun);
      doc.box(x, y, cw, ch, C.line, 0.4);
      doc.text(x + 4, y + ch - 9, String(day), { size: 7, color: C.gray });
      doc.text(x + cw / 2, y + 9, LBL[info.s], { size: 8.5, bold: info.s !== 'O', color: COL[info.s], align: 'center' });
    }
    doc.y -= ch;
  }
  doc.y -= 8;
  doc.text(M, doc.y - 8, 'Sarı: resmi tatil / bayram · Gri: Pazar', { size: 8, color: C.gray });
  doc.y -= 26;
}

// ---------- Yıllık rapor ----------
function yearlyPdf(year, items, sums, meta) {
  const doc = new Doc(meta.footer, meta.logo);
  header(doc, 'Yıllık Maaş Özeti', `${year} yılı`, meta);
  const sr = sums.summaryRows || [];
  statBoxes(doc, [
    { label: 'TOPLAM TAHMİNİ NET', value: `${sums.total} TL`, main: true },
    { label: 'AYLIK ORTALAMA', value: sr[2] ? sr[2][1] : '—' },
    { label: 'TOPLAM FAZLA MESAİ', value: `${sums.fm} sa` },
    { label: 'KAYITLI AY', value: String(items.length) },
  ]);

  // Aylık grafik
  sectionTitle(doc, 'Aylık tahmini net');
  const W = PAGE_W - 2 * M, CH = 120;
  doc.ensure(CH + 40);
  const byM = {};
  for (const it of items) byM[it.month] = parseNum(it.total) || 0;
  const vals = AYLAR.map((a) => byM[a] || 0);
  const max = Math.max(1, ...vals);
  const top = Math.max(...vals);
  const top0 = doc.y, base = doc.y - CH - 4;
  doc.rrect(M, base - 22, W, CH + 30, 12, C.light);
  const bw = (W - 24) / 12;
  vals.forEach((v, i) => {
    const x = M + 12 + i * bw + bw * 0.18, w = bw * 0.64;
    const h = v ? Math.max(4, (v / max) * (CH - 24)) : 3;
    doc.rrect(x, base, w, h, Math.min(4, w / 2), v ? (v === top ? C.gold : C.navy2) : C.line);
    if (v) doc.text(x + w / 2, base + h + 4, `${Math.round(v / 1000)}b`, { size: 7, bold: true, color: C.gray, align: 'center' });
    doc.text(x + w / 2, base - 13, AYLAR[i].slice(0, 3), { size: 7.5, color: C.gray, align: 'center' });
  });
  doc.y = Math.min(top0, base - 22) - 18;

  const cols = [
    { t: 'Ay', w: 68, a: 'left' }, { t: 'Vardiya', w: 48, a: 'right' }, { t: 'FM (sa)', w: 52, a: 'right' },
    { t: 'Bayram (sa)', w: 62, a: 'right' }, { t: 'Tahmini net', w: 96, a: 'right' },
    { t: 'Yatan', w: 96, a: 'right' }, { t: 'Fark', w: 93.28, a: 'right' },
  ];
  const drawRow = (vals2, opt = {}) => {
    doc.ensure(22);
    let x = M;
    if (opt.bg) doc.rrect(M, doc.y - 20, PAGE_W - 2 * M, 20, 6, opt.bg);
    cols.forEach((c, i) => {
      const v = vals2[i] ?? '';
      const color = opt.color || (opt.colors && opt.colors[i]) || C.black;
      if (c.a === 'right') doc.text(x + c.w - 8, doc.y - 13.5, v, { size: 9, bold: opt.bold, color, align: 'right' });
      else doc.text(x + 8, doc.y - 13.5, v, { size: 9, bold: opt.bold, color });
      x += c.w;
    });
    doc.y -= 20;
  };

  sectionTitle(doc, 'Aylık döküm');
  drawRow(cols.map((c) => c.t), { bold: true, color: C.white, bg: C.navy });
  items.forEach((it, i) => {
    const dc = it.diff == null ? C.gray : it.diff < 0 ? C.red : C.green;
    drawRow([it.month, it.shifts, it.fm, it.bayram, it.total, it.actual ?? '—', it.diffText ?? '—'],
      { bg: i % 2 ? null : C.light, colors: [null, null, null, null, null, null, dc] });
  });
  drawRow(['TOPLAM', sums.shifts, sums.fm, sums.bayram, sums.total, sums.actual, sums.diffText], { bold: true, bg: C.soft, color: C.navy });
  doc.y -= 18;

  sectionTitle(doc, 'Özet');
  kvRows(doc, sr);
  bigBox(doc, `${year} TOPLAM TAHMİNİ NET`, `${sums.total} TL`, `${items.length} kayıtlı ay · aylık ortalama ${sr[2] ? sr[2][1] : '—'}`);
  notesBlock(doc, 'Notlar', sums.notes);
  return doc.build(`Yillik Ozet ${year}`);
}

  return { monthlyPdf, yearlyPdf };
})();

return { DEFAULTS, AYLAR, r2, tl, num, parseNum, parseMonth, daysInMonth, ruleFor, calculate, ascii, fileSafe,
  buildReport, reportText, parseRow, buildYear, base64, PDF };
}

// ---------------- 3) EKRAN (iPhone tarzı arayüz) ----------------
// Bu fonksiyon Scriptable'ın web görünümünün içinde çalışır.
function WEBAPP(core, BOOT, ROLES) {
  const { AYLAR, r2, tl, num, parseNum, daysInMonth, ruleFor, calculate, buildReport, reportText, parseRow, buildYear, PDF, fileSafe, base64, DEFAULTS } = core;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ----- Telefona mesaj gönderme (Scriptable her 0,3 sn'de bir okur) -----
  const outbox = [];
  function post(m) {
    if (m.t === 'save') for (let i = outbox.length - 1; i >= 0; i--) if (outbox[i].t === 'save') outbox.splice(i, 1);
    outbox.push(m);
  }
  window.__take = () => { const s = JSON.stringify(outbox); outbox.length = 0; return s; };

  // ----- Veri -----
  let db = BOOT.db || {};
  db.settings = db.settings || {};
  db.history = Array.isArray(db.history) ? db.history : [];
  db.nextId = db.nextId || 1;
  const persist = () => post({ t: 'save', db });

  function getSettings() {
    const saved = db.settings || {};
    const s = { ...DEFAULTS, ...saved };
    s.rules = { ...DEFAULTS.rules, ...(saved.rules || {}) };
    s.profile = saved.profile || {};
    return s;
  }
  let st = getSettings();
  const saveSettings = () => { db.settings = JSON.parse(JSON.stringify(st)); persist(); };

  const today = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
  const dateTR = (iso) => { const d = iso ? new Date(iso) : new Date(); const p = (x) => String(x).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`; };
  function newCalc() {
    const n = today();
    return { label: `${AYLAR[n.m - 1]} ${n.y}`, year: n.y, month: n.m, days: daysInMonth(n.y, n.m),
      shifts: 0, izin: 0, bayram: 0, ucretsiz: 0, ekfm: 0, actual: null, fmManual: null, hasU: false };
  }
  let calc = db.draft || newCalc();
  const saveDraft = () => { db.draft = calc; persist(); };

  const listHistory = () => [...db.history].sort((a, b) => b.id - a.id);
  const getRec = (id) => db.history.find((r) => r.id === id);

  // ----- Arayüz durumu -----
  const ui = { tab: 'calc', stacks: { calc: [], hist: [], set: [] }, seg: 'month', year: today().y };
  const meta = () => ({
    name: st.profile.name || '', role: st.profile.role || '', date: dateTR(),
    footer: 'Kişisel kullanım içindir · Tahmini hesaplamadır, kesin tutar bordroda yazar · Maaş Hesaplama',
  });

  // ----- Küçük parçalar -----
  const icon = {
    calc: '<svg viewBox="0 0 24 24"><rect x="5" y="2.5" width="14" height="19" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="8" y="5.5" width="8" height="3.5" rx="1" fill="currentColor"/><circle cx="9" cy="12.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12.5" r="1.2" fill="currentColor"/><circle cx="15" cy="12.5" r="1.2" fill="currentColor"/><circle cx="9" cy="16.5" r="1.2" fill="currentColor"/><circle cx="12" cy="16.5" r="1.2" fill="currentColor"/><circle cx="15" cy="16.5" r="1.2" fill="currentColor"/></svg>',
    hist: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    set: '<svg viewBox="0 0 24 24"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-1.8 1l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-1.8-1l-1.9.7-1.8-3.1 1.6-1.2a7.4 7.4 0 0 1 0-2.1L3.8 10.2 5.6 7.1l1.9.7a7.6 7.6 0 0 1 1.8-1l.3-2h3.6l.3 2a7.6 7.6 0 0 1 1.8 1l1.9-.7 1.8 3.1-1.6 1.2a7.4 7.4 0 0 1 0 2.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  };
  const group = (head, rows, foot) => `<div class="group">${head ? `<div class="gh">${esc(head)}</div>` : ''}<div class="card">${rows.filter(Boolean).join('')}</div>${foot ? `<div class="gf">${foot}</div>` : ''}</div>`;
  const kv = (l, v, o = {}) => `<div class="row${o.bold ? ' bold' : ''}"><div class="lbl">${esc(l)}</div><div class="val${o.cls ? ' ' + o.cls : ''}">${esc(v)}</div></div>`;
  const link = (l, act, o = {}) => `<div class="row tap" onclick="${act}">${o.ic ? `<span class="ic" style="background:${o.ic[1]}">${o.ic[0]}</span>` : ''}<div class="lbl${o.cls ? ' ' + o.cls : ''}">${esc(l)}</div>${o.val != null ? `<div class="val">${esc(o.val)}</div>` : ''}${o.noChev ? '' : '<span class="chev"></span>'}</div>`;
  const btnRow = (l, act, cls = '') => `<div class="row tap center ${cls}" onclick="${act}"><div class="lbl">${esc(l)}</div></div>`;
  const toggle = (l, on, act, sub) => `<div class="row"><div class="lbl">${esc(l)}${sub ? `<small>${esc(sub)}</small>` : ''}</div><label class="switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="${act}"><span></span></label></div>`;
  const numInput = (id, v, act, unit, ph = '0') => `<span class="inwrap"><input class="num" id="${id}" inputmode="decimal" placeholder="${ph}" value="${v == null ? '' : esc(unit === 'TL' || unit === 'TL/sa' ? tl(v) : num(v))}" onfocus="A.sel(this)" oninput="A.live(this)" onchange="${act}">${unit ? `<span class="unit">${unit}</span>` : ''}</span>`;
  const navBar = (back, right) => `<div class="nav">${back ? `<button class="back" onclick="A.pop()"><svg viewBox="0 0 12 20"><path d="M10 2L2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(back)}</button>` : ''}<span style="flex:1"></span>${right || ''}</div>`;

  // ----- Pencereler (iOS benzeri) -----
  function modal(html, kind) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'overlay ' + kind;
      wrap.innerHTML = html;
      document.body.appendChild(wrap);
      requestAnimationFrame(() => wrap.classList.add('show'));
      const close = (v) => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 250); resolve(v); };
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) close(+b.dataset.i);
        else if (e.target === wrap && kind === 'sheet') close(-1);
      });
      wrap._close = close;
      const inp = wrap.querySelector('input');
      if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 280);
    });
  }
  // Alt menü: actions = [{text, red}]
  function sheet(title, msg, actions) {
    return modal(`<div class="sh"><div class="shg">${title || msg ? `<div class="sht">${title ? `<b>${esc(title)}</b>` : ''}${msg ? `<span>${esc(msg)}</span>` : ''}</div>` : ''}${actions.map((a, i) => `<button data-i="${i}" class="${a.red ? 'red' : ''}">${esc(a.text)}</button>`).join('')}</div><div class="shg"><button data-i="-1" class="bold">Vazgeç</button></div></div>`, 'sheet');
  }
  function confirmBox(title, msg, okText = 'Evet', red = true) {
    return modal(`<div class="al"><div class="alb"><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}</div><div class="alr"><button data-i="-1">Vazgeç</button><button data-i="0" class="bold ${red ? 'red' : ''}">${esc(okText)}</button></div></div>`, 'alert').then((i) => i === 0);
  }
  function infoBox(title, msg) {
    return modal(`<div class="al"><div class="alb"><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}</div><div class="alr"><button data-i="0" class="bold">Tamam</button></div></div>`, 'alert');
  }
  async function promptBox(title, msg, value, mode = 'decimal', ph = '') {
    let val = null;
    const p = modal(`<div class="al"><div class="alb"><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}<input id="pb" ${mode === 'text' ? '' : `inputmode="${mode}"`} placeholder="${esc(ph)}" value="${esc(value || '')}"></div><div class="alr"><button data-i="-1">Vazgeç</button><button data-i="0" class="bold">Tamam</button></div></div>`, 'alert');
    const inp = $('pb');
    inp.addEventListener('input', () => { val = inp.value; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.closest('.overlay')._close(0); });
    val = inp.value;
    const i = await p;
    return i === 0 ? String(val).trim() : null;
  }
  async function textBox(title, msg) {
    let val = '';
    const p = modal(`<div class="al wide"><div class="alb"><b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}<textarea id="tb" rows="6" placeholder="Buraya yapıştır"></textarea></div><div class="alr"><button data-i="-1">Vazgeç</button><button data-i="0" class="bold">Yükle</button></div></div>`, 'alert');
    const ta = $('tb');
    ta.addEventListener('input', () => { val = ta.value; });
    setTimeout(() => ta.focus(), 280);
    const i = await p;
    return i === 0 ? val.trim() : null;
  }
  let toastTimer;
  function toast(text, action, onAction) {
    let t = $('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
    if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); onAction(); };
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), action ? 4500 : 1800);
  }

  // ----- Paylaşma / PDF -----
  async function shareText(text) {
    try { if (navigator.share) { await navigator.share({ text }); return; } }
    catch (e) { if (e && e.name === 'AbortError') return; }
    post({ t: 'share', text });
  }
  async function sharePdf(bytes, name) {
    try {
      if (navigator.canShare && typeof File !== 'undefined') {
        const file = new File([bytes], name + '.pdf', { type: 'application/pdf' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    post({ t: 'pdf', name, b64: base64(bytes) });
    toast('PDF açılıyor…');
  }

  // ================= EKRANLAR =================
  function summaryCard() {
    const r = calculate(calc, st);
    return `<div class="hero" id="hero"><div class="hl">Tahmini net maaş · <span id="h_lab">${esc(calc.label)}</span></div><div class="hv"><span id="h_tot">${tl(r.total)}</span> <small>TL</small></div><div class="hs" id="h_sub">${heroSub(r)}</div></div>`;
  }
  function heroSub(r) {
    const p = [`Fazla mesai ${num(r.totalFmHours)} sa`];
    if (calc.bayram) p.push(`Bayram ${num(calc.bayram)} sa`);
    if (r.kesinti) p.push(`Kesinti −${tl(r.kesinti)}`);
    return esc(p.join(' · '));
  }
  function refreshHero() {
    const r = calculate(calc, st);
    if ($('h_tot')) { $('h_tot').textContent = tl(r.total); $('h_sub').innerHTML = heroSub(r); $('h_lab').textContent = calc.label; }
    if ($('fm_formula')) $('fm_formula').textContent = `Formülle hesaplanan: ${num(Math.max(0, r.fmRaw))} sa`;
    if ($('save_lbl')) { const sv = saveState(); $('save_lbl').textContent = sv.text; $('save_row').classList.toggle('done', sv.done); }
  }
  // Hesap kayıtlı mı? (aynı ay, aynı değerler, aynı ücretler)
  const KEYS = ['label', 'days', 'shifts', 'izin', 'bayram', 'ucretsiz', 'ekfm', 'actual', 'fmManual'];
  const sig = (d, rt) => JSON.stringify(KEYS.map((k) => (d[k] == null ? null : d[k]))) + JSON.stringify(rt ? [rt.net, rt.fmRate, rt.bayramRate] : []);
  function saveState() {
    const rec = db.history.find((x) => x.title === calc.label);
    const x = rec && parseRow(rec);
    if (!x) return { text: 'Kaydet', done: false };
    if (sig(x.d, x.rates) === sig(calc, st)) return { text: 'Kaydedildi', done: true };
    return { text: `Kaydet (${calc.label} kaydını günceller)`, done: false };
  }

  const FIELDS = {
    shifts: { l: 'Çalıştığın gün', sub: 'Vardiya sayısı', step: 1, max: () => calc.days, unit: 'gün', int: true },
    izin: { l: 'Yıllık izin', sub: 'Yoksa 0', step: 1, max: () => calc.days, unit: 'gün' },
    bayram: { l: 'Bayram mesaisi', sub: 'Vardiya 11 · arife 5,5', step: 5.5, max: () => 400, unit: 'sa' },
    ekfm: { l: 'Ek fazla mesai', sub: 'Çizelge dışı', step: 0.5, max: () => 400, unit: 'sa' },
    ucretsiz: { l: 'Ücretsiz izin günü', sub: 'Yol izni dahil', step: 1, max: () => calc.days, unit: 'gün' },
  };
  const stepRow = (k) => {
    const f = FIELDS[k];
    return `<div class="row step"><div class="lbl">${f.l}<small>${f.sub}</small></div>${numInput('f_' + k, calc[k], `A.setF('${k}',this.value)`, f.unit)}<div class="stepper"><button onclick="A.step('${k}',-1)">−</button><i></i><button onclick="A.step('${k}',1)">+</button></div></div>`;
  };

  function calcView() {
    const ym = `${calc.year}-${String(calc.month).padStart(2, '0')}`;
    const r = calculate(calc, st);
    return navBar(null, '<button class="navbtn" onclick="A.resetCalc()">Sıfırla</button>') + '<h1 class="lt">Hesapla</h1>'
      + summaryCard()
      + group('Ay', [
        `<div class="row"><div class="lbl">Ay</div><label class="pill">${esc(calc.label)}<input type="month" class="hidden-input" value="${ym}" onchange="A.setMonth(this.value)"></label></div>`,
        `<div class="row"><div class="lbl">Gün sayısı</div><div class="seg small">${[28, 29, 30, 31].map((v) => `<button class="${calc.days === v ? 'on' : ''}" onclick="A.setDays(${v})">${v}</button>`).join('')}</div></div>`,
      ], `Kural: ${num(ruleFor(st, calc.days).limit)} saatin üzeri fazla mesai, şirket eki +${num(ruleFor(st, calc.days).bonus)} sa`)
      + group('Bu ay', [stepRow('shifts'), stepRow('izin'), stepRow('bayram'), stepRow('ekfm')])
      + group('', [toggle('Ücretsiz izin var', calc.hasU, 'A.toggleU(this.checked)', 'Yol izni dahil'), calc.hasU ? stepRow('ucretsiz') : ''])
      + group('İsteğe bağlı', [
        toggle('Fazla mesaiyi elle gir', calc.fmManual != null, 'A.toggleFm(this.checked)', 'Bordrodaki saati yazmak için'),
        calc.fmManual != null ? `<div class="row"><div class="lbl">Fazla mesai<small id="fm_formula">Formülle hesaplanan: ${num(Math.max(0, r.fmRaw))} sa</small></div>${numInput('f_fm', calc.fmManual, 'A.setFm(this.value)', 'sa')}</div>` : '',
        `<div class="row"><div class="lbl">Hesaba yatan<small>Karşılaştırmak için (boş bırakabilirsin)</small></div>${numInput('f_act', calc.actual, 'A.setActual(this.value)', 'TL', '—')}</div>`,
      ])
      + group('', [
        link('Ayrıntılı dökümü göster', "A.push('detail',{draft:1})", { ic: ['≡', '#5856d6'] }),
        (() => { const sv = saveState(); return `<div class="row tap${sv.done ? ' done' : ''}" id="save_row" onclick="A.save()"><span class="ic" style="background:#34c759">✓</span><div class="lbl" id="save_lbl">${esc(sv.text)}</div></div>`; })(),
        link('PDF oluştur', 'A.pdfDraft()', { ic: ['⎙', '#ff3b30'], noChev: true }),
        link('Metin olarak paylaş', 'A.shareDraft()', { ic: ['↑', '#007aff'], noChev: true }),
      ], 'Kaydettiğin aylar Geçmiş ve Yıllık rapora eklenir. Aynı ayı tekrar kaydedersen güncellenir.');
  }

  function reportGroups(rep) {
    let h = '';
    for (const s of rep.sections) h += group(s.title, s.rows.map(([l, v, b]) => kv(l, v, { bold: b })));
    if (rep.compare) {
      const c = rep.compare;
      const cls = Math.abs(c.diff) < 5 ? 'green' : c.diff < 0 ? 'redt' : 'green';
      h += group('Yatan maaş ile karşılaştırma', c.rows.map(([l, v, b]) => kv(l, v, { bold: b, cls: l === 'Fark' || l === 'Durum' ? cls : '' })));
    }
    h += `<div class="notes">${rep.notes.map((x) => `<p>${esc(x)}</p>`).join('')}</div>`;
    return h;
  }

  function detailView(arg, backTitle) {
    let d, rates, rec;
    if (arg.draft) { d = calc; rates = st; }
    else {
      rec = getRec(arg.id);
      const x = rec && parseRow(rec);
      if (!x) return navBar(backTitle) + '<h1 class="lt">Kayıt yok</h1>';
      d = x.d; rates = { ...st, ...(x.rates || {}) };
    }
    const rep = buildReport(d, rates);
    return navBar(backTitle) + `<h1 class="lt">${esc(d.label)}</h1>`
      + `<div class="hero"><div class="hl">Tahmini net maaş${rec ? ' · kaydedildi ' + dateTR(rec.created_at) : ''}</div><div class="hv">${rep.total} <small>TL</small></div><div class="hs">Fazla mesai ${num(rep.r.totalFmHours)} sa${d.bayram ? ' · Bayram ' + num(d.bayram) + ' sa' : ''}</div></div>`
      + group('', [
        link('PDF oluştur', arg.draft ? 'A.pdfDraft()' : `A.pdfRec(${rec.id})`, { ic: ['⎙', '#ff3b30'], noChev: true }),
        link('Metin olarak paylaş', arg.draft ? 'A.shareDraft()' : `A.shareRec(${rec.id})`, { ic: ['↑', '#007aff'], noChev: true }),
        rec ? link('Hesapla ekranında düzenle', `A.editRec(${rec.id})`, { ic: ['✎', '#ff9500'], noChev: true }) : '',
      ])
      + reportGroups(rep)
      + (rec ? group('', [btnRow('Bu kaydı sil', `A.delRec(${rec.id})`, 'red')]) : '');
  }

  function histRow(r) {
    const x = parseRow(r);
    const d = x && x.d;
    const sub = d ? `${num(d.shifts)} gün${d.izin ? ' · ' + num(d.izin) + ' izin' : ''} · FM ${num(x.r.totalFmHours)} sa` : '';
    let diff = '';
    if (d && d.actual) { const df = r2(d.actual - r.total); diff = `<small class="${Math.abs(df) < 5 ? 'green' : df < 0 ? 'redt' : 'green'}">yatan ${df > 0 ? '+' : ''}${tl(df)}</small>`; }
    return `<div class="swipe${ui.edit ? ' editing' : ''}" data-id="${r.id}"><button class="swdel" onclick="A.del(${r.id})">Sil</button>`
      + `<div class="row tap swrow" onclick="A.openRec(this,${r.id})">${ui.edit ? `<button class="minus" onclick="event.stopPropagation();A.del(${r.id})"></button>` : ''}`
      + `<div class="lbl">${esc(r.title)}<small>${esc(sub)}</small></div><div class="val strong">${tl(r.total)} TL${diff}</div>${ui.edit ? '' : '<span class="chev"></span>'}</div></div>`;
  }

  function histView() {
    const seg = `<div class="segwrap"><div class="seg">${[['month', 'Aylar'], ['year', 'Yıllık rapor']].map(([k, t]) => `<button class="${ui.seg === k ? 'on' : ''}" onclick="A.seg('${k}')">${t}</button>`).join('')}</div></div>`;
    let body = '';
    const rows = listHistory();
    if (ui.seg === 'month') {
      if (!rows.length) body = `<div class="empty"><div class="eic">${icon.hist}</div><b>Henüz kayıt yok</b><span>Hesapla ekranında “Kaydet”e bastığın aylar burada görünür.</span></div>`;
      else {
        const byYear = {};
        for (const r of rows) { const x = parseRow(r); const y = (x && x.d.year) || 'Diğer'; (byYear[y] = byYear[y] || []).push(r); }
        for (const y of Object.keys(byYear).sort((a, b) => (+b || 0) - (+a || 0))) {
          body += group(String(y), byYear[y].sort((a, b) => ((parseRow(b) || {}).d || {}).month - ((parseRow(a) || {}).d || {}).month)
            .map(histRow), y === Object.keys(byYear).sort((a, b) => b - a)[0] && !ui.edit ? 'İpucu: Silmek için kaydı sola kaydır ya da sağ üstteki “Düzenle”ye bas.' : '');
        }
        if (ui.edit) body += group('', [btnRow('Tüm geçmişi sil', 'A.clearHist()', 'red')]);
      }
    } else {
      const years = [...new Set(rows.map((r) => { const x = parseRow(r); return x && x.d.year; }).filter(Boolean))].sort((a, b) => b - a);
      if (!years.includes(ui.year)) { if (years.length) ui.year = years[0]; }
      const y = buildYear(rows, ui.year);
      body += years.length > 1 ? `<div class="chips">${years.map((yy) => `<button class="${yy === ui.year ? 'on' : ''}" onclick="A.year(${yy})">${yy}</button>`).join('')}</div>` : '';
      if (!y.items.length) body += `<div class="empty"><div class="eic">${icon.hist}</div><b>${ui.year} için kayıt yok</b><span>Yıllık rapor, kaydettiğin aylardan oluşur.</span></div>`;
      else {
        body += `<div class="hero blue"><div class="hl">${ui.year} toplam tahmini net</div><div class="hv">${y.sums.total} <small>TL</small></div><div class="hs">${y.items.length} ay · Ortalama ${y.sums.summaryRows[2][1]}</div></div>`;
        const maxT = Math.max(...y.items.map((it) => parseNum(it.total)));
        const byM = {}; for (const it of y.items) byM[it.month] = it;
        body += group('Aylık net (TL)', [`<div class="chart">${AYLAR.map((mn) => { const it = byM[mn]; const v = it ? parseNum(it.total) : 0; return `<div class="bar"><span class="bv">${it ? Math.round(v / 1000) + 'b' : ''}</span><i style="height:${it ? Math.max(4, (v / maxT) * 72) : 0}%"></i><span class="bl">${mn.slice(0, 3)}</span></div>`; }).join('')}</div>`]);
        body += group('Aylar', y.items.map((it) => `<div class="row"><div class="lbl">${esc(it.month)}<small>${it.shifts} gün · FM ${it.fm} sa${it.bayram !== '0' ? ' · Bayram ' + it.bayram + ' sa' : ''}</small></div><div class="val strong">${it.total}${it.actual ? `<small class="${it.diff < 0 ? 'redt' : 'green'}">${it.diffText}</small>` : ''}</div></div>`));
        body += group('Özet', y.sums.summaryRows.map(([l, v, b]) => kv(l, v, { bold: b })));
        body += group('', [link('Yıllık PDF oluştur', `A.pdfYear(${ui.year})`, { ic: ['⎙', '#ff3b30'], noChev: true })]);
        body += `<div class="notes">${y.sums.notes.map((x) => `<p>${esc(x)}</p>`).join('')}</div>`;
      }
    }
    const editBtn = ui.seg === 'month' && rows.length ? `<button class="navbtn${ui.edit ? ' bold' : ''}" onclick="A.toggleEdit()">${ui.edit ? 'Bitti' : 'Düzenle'}</button>` : '';
    return navBar(null, editBtn) + `<h1 class="lt">Geçmiş</h1>` + seg + body;
  }

  const RATES = [
    ['net', 'Net maaş', 'TL', 1000, 10000000],
    ['fmRate', 'Fazla mesai ücreti', 'TL/sa', 1, 100000],
    ['bayramRate', 'Bayram ücreti', 'TL/sa', 1, 100000],
  ];
  const GENERAL = [
    ['shiftHours', 'Vardiya saati', 'sa', 1, 24],
    ['leaveHours', 'İzin günü saati', 'sa', 1, 24],
  ];
  const WIDGET = [['payday', 'Maaş günü', '', 0, 31]];
  const setRow = ([k, l, unit]) => `<div class="row"><div class="lbl">${l}</div>${numInput('s_' + k, st[k], `A.setS('${k}',this)`, unit)}</div>`;

  function settingsView() {
    const pr = st.profile || {};
    return navBar() + `<h1 class="lt">Ayarlar</h1>`
      + group('Profil', [
        `<div class="row"><div class="lbl">Ad soyad</div><input class="txt" placeholder="Adını yaz" value="${esc(pr.name || '')}" onchange="A.setProfile('name',this.value)"></div>`,
        link('Görev', 'A.pickRole()', { val: pr.role || 'Seç' }),
      ], 'PDF raporlarının başlığında görünür.')
      + group('Maaş ve ücretler', [...RATES.map(setRow),
        link('Zam uygula', 'A.raise()', { ic: ['%', '#34c759'] }),
        link('Ücretleri nete göre hesapla', 'A.autoRates()', { ic: ['⟳', '#8e8e93'], noChev: true }),
      ], 'Değere dokunup yeni rakamı yaz. Kayıtlı eski hesaplar değişmez.')
      + group('Hesap kuralları', [...GENERAL.map(setRow),
        toggle('İzinli ayda şirket eki', st.bonusOnLeave, 'A.toggleBonus(this.checked)', 'Bordrolara göre kapalı'),
        link('Ay kuralları', "A.push('rules')", { val: 'Sınır, ek, kesinti' }),
      ])
      + group('Widget', WIDGET.map(setRow), 'Maaşın ayın kaçında yatıyorsa yaz (örn. 15). Widget “Maaşa 3 gün” diye geri sayar. 0 yazarsan sayaç kapanır. Hafta sonuna denk gelirse önceki iş günü sayılır.')
      + group('', [
        link('Nasıl hesaplanır?', "A.push('info')", { ic: ['?', '#007aff'] }),
        link('Verileri yedekle', 'A.backup()', { ic: ['⇪', '#5856d6'], noChev: true }),
        link('Yedekten geri yükle', 'A.restore()', { ic: ['⇩', '#ff9500'], noChev: true }),
      ])
      + group('', [btnRow('Varsayılanlara dön', 'A.resetSettings()', 'red')], `Verilerin: ${esc(BOOT.place || '')}`);
  }

  function rulesView(back) {
    const NAMES = [['limit', 'Fazla mesai sınırı'], ['bonus', 'Şirket eki'], ['drop', 'Kesinti (her ay)']];
    let h = navBar(back) + '<h1 class="lt">Ay kuralları</h1>';
    for (const days of [28, 29, 30, 31]) {
      const r = ruleFor(st, days);
      h += group(`${days} gün çeken ay`, NAMES.map(([k, l]) => `<div class="row"><div class="lbl">${l}</div>${numInput(`r_${days}_${k}`, r[k], `A.setRule(${days},'${k}',this)`, 'sa')}</div>`));
    }
    return h + '<div class="notes"><p>Sınır: bu saatin üzeri fazla mesai sayılır. Şirket eki: şirketin eklediği saat. Kesinti: o ay her durumda düşülen saat.</p></div>';
  }

  function infoView(back) {
    const r30 = ruleFor(st, 30), r31 = ruleFor(st, 31), r28 = ruleFor(st, 28), r29 = ruleFor(st, 29);
    const ex = (t, f, v) => `<div class="row col"><div class="lbl">${esc(t)}</div><small>${esc(f)}</small><b class="green">${v} TL</b></div>`;
    return navBar(back) + '<h1 class="lt">Nasıl hesaplanır?</h1>'
      + group('1 · Sayılan saat', [`<div class="row col"><div>Çalıştığın gün × ${num(st.shiftHours)} + yıllık izin günü × ${num(st.leaveHours)}</div><small>31 çeken ayda −${num(r31.drop)} saat düşülür (yıllık izin olsa da olmasa da).</small></div>`])
      + group('2 · Fazla mesai', [`<div class="row col"><div>Sayılan saat − sınır + şirket eki</div></div>`,
        kv('30 gün', `sınır ${num(r30.limit)} · ek +${num(r30.bonus)}`), kv('31 gün', `sınır ${num(r31.limit)} · ek +${num(r31.bonus)}`),
        kv('28 gün', `sınır ${num(r28.limit)} · ek +${num(r28.bonus)}`), kv('29 gün', `sınır ${num(r29.limit)} · ek +${num(r29.bonus)}`),
        kv('İzinli ayda şirket eki', st.bonusOnLeave ? 'verilir' : 'verilmez')])
      + group('3 · Net maaş', [`<div class="row col"><div>${tl(st.net)} + fazla mesai × ${tl(st.fmRate)} + bayram saati × ${tl(st.bayramRate)}</div></div>`])
      + group('Örnekler', [
        ex('30 gün · 21 gün çalışma, izin yok', '21 × 11 = 231 · 231 − 195 + 5,5 = 41,5 sa', tl(st.net + 41.5 * st.fmRate)),
        ex('30 gün · 15 gün çalışma, 7 gün izin', '165 + 52,5 = 217,5 · 217,5 − 195 = 22,5 sa', tl(st.net + 22.5 * st.fmRate)),
        ex('31 gün · 24 gün çalışma, 11 sa bayram', '264 − 11 = 253 · 253 − 202,5 + 2 = 52,5 sa', tl(st.net + 52.5 * st.fmRate + 11 * st.bayramRate)),
        ex('31 gün · 10 gün çalışma, 15 gün izin, 38,5 sa bayram', '110 − 11 + 112,5 = 211,5 · 211,5 − 202,5 = 9 sa', tl(st.net + 9 * st.fmRate + 38.5 * st.bayramRate)),
      ], 'Sonuçlar tahminidir; kesin tutar bordroda yazar.');
  }

  const TITLES = { calc: 'Hesapla', hist: 'Geçmiş', set: 'Ayarlar' };
  function render(anim) {
    const stack = ui.stacks[ui.tab];
    const top = stack[stack.length - 1];
    const back = stack.length > 1 ? (stack[stack.length - 2].title || TITLES[ui.tab]) : TITLES[ui.tab];
    let html;
    if (!top) html = ui.tab === 'calc' ? calcView() : ui.tab === 'hist' ? histView() : settingsView();
    else if (top.v === 'detail') html = detailView(top.arg, back);
    else if (top.v === 'rules') html = rulesView(back);
    else if (top.v === 'info') html = infoView(back);
    const main = $('main');
    main.innerHTML = `<div class="page ${anim || ''}">${html}</div>`;
    if (anim !== 'keep') window.scrollTo(0, 0);
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === ui.tab));
    bindSwipes();
  }
  function closeSwipes(except) {
    document.querySelectorAll('.swipe.open').forEach((s) => { if (s !== except) { s.classList.remove('open'); s.querySelector('.swrow').style.transform = ''; } });
  }
  // Kaydı sola kaydırınca "Sil" düğmesi çıkar; sonuna kadar kaydırınca direkt siler
  function bindSwipes() {
    document.querySelectorAll('.swipe:not(.editing)').forEach((sw) => {
      const row = sw.querySelector('.swrow');
      let x0 = 0, y0 = 0, dx = 0, base = 0, horiz = null;
      sw.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; horiz = null; base = sw.classList.contains('open') ? -88 : 0; row.style.transition = 'none'; closeSwipes(sw); }, { passive: true });
      sw.addEventListener('touchmove', (e) => {
        const t = e.touches[0]; const mx = t.clientX - x0, my = t.clientY - y0;
        if (horiz === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) horiz = Math.abs(mx) > Math.abs(my);
        if (!horiz) return;
        e.preventDefault();
        dx = Math.min(0, base + mx);
        row.style.transform = `translateX(${dx}px)`;
      }, { passive: false });
      sw.addEventListener('touchend', () => {
        row.style.transition = '';
        if (!horiz) return;
        if (dx < -sw.offsetWidth * 0.6) { row.style.transform = `translateX(-100%)`; setTimeout(() => A.del(+sw.dataset.id), 180); return; }
        if (dx < -44) { sw.classList.add('open'); row.style.transform = 'translateX(-88px)'; }
        else { sw.classList.remove('open'); row.style.transform = ''; }
      });
    });
  }
  // Ekranın sol kenarından sağa kaydırınca geri git (iPhone gibi)
  let edge = null;
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; edge = t.clientX < 22 && ui.stacks[ui.tab].length ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!edge) return; const t = e.changedTouches[0];
    if (t.clientX - edge.x > 80 && Math.abs(t.clientY - edge.y) < 60) A.pop();
    edge = null;
  });
  function rerenderKeep() { const y = window.scrollY; render('keep'); window.scrollTo(0, y); }

  // ================= İŞLEMLER =================
  const clamp = (k, v) => Math.min(FIELDS[k].max(), Math.max(0, v));
  window.A = {
    tab(t) { if (ui.tab === t) ui.stacks[t] = []; ui.tab = t; render('fade'); },
    push(v, arg) {
      const titles = { detail: arg && arg.draft ? calc.label : 'Kayıt', rules: 'Ay kuralları', info: 'Nasıl hesaplanır?' };
      const stack = ui.stacks[ui.tab];
      if (stack.length === 0) stack.push({ v: 'root', title: TITLES[ui.tab] });
      stack.push({ v, arg, title: titles[v] });
      render('push');
    },
    pop() { const s = ui.stacks[ui.tab]; s.pop(); if (s.length === 1) s.pop(); render('pop'); },

    setMonth(val) {
      const m = /^(\d{4})-(\d{2})$/.exec(val || '');
      if (!m) return;
      calc.year = +m[1]; calc.month = +m[2];
      calc.label = `${AYLAR[calc.month - 1]} ${calc.year}`;
      A.setDays(daysInMonth(calc.year, calc.month));
    },
    setDays(v) {
      calc.days = v;
      for (const k of ['shifts', 'izin', 'ucretsiz']) if (calc[k] > v) calc[k] = v;
      saveDraft(); rerenderKeep();
    },
    setF(k, raw) {
      const f = FIELDS[k];
      let v = String(raw).trim() === '' ? 0 : parseNum(raw);
      if (Number.isNaN(v) || v < 0) { toast('Geçersiz sayı'); v = calc[k]; }
      if (f.int) v = Math.round(v);
      if (v > f.max()) toast(`En fazla ${num(f.max())} olabilir`);
      calc[k] = r2(clamp(k, v));
      $('f_' + k).value = num(calc[k]);
      saveDraft(); refreshHero();
    },
    step(k, dir) {
      const f = FIELDS[k];
      let v = r2((calc[k] || 0) + dir * f.step);
      if (k === 'bayram' && dir > 0 && calc[k] % 5.5) v = Math.ceil(calc[k] / 5.5) * 5.5;
      if (k === 'bayram' && dir < 0 && calc[k] % 5.5) v = Math.floor(calc[k] / 5.5) * 5.5;
      calc[k] = r2(clamp(k, v));
      $('f_' + k).value = num(calc[k]);
      saveDraft(); refreshHero();
    },
    toggleU(on) { calc.hasU = on; if (!on) calc.ucretsiz = 0; else if (!calc.ucretsiz) calc.ucretsiz = 1; saveDraft(); rerenderKeep(); },
    toggleFm(on) { calc.fmManual = on ? Math.max(0, calculate({ ...calc, fmManual: null }, st).fmRaw) : null; saveDraft(); rerenderKeep(); },
    setFm(raw) {
      const v = parseNum(raw);
      if (Number.isNaN(v) || v < 0 || v > 400) { toast('Geçersiz saat'); $('f_fm').value = num(calc.fmManual); return; }
      calc.fmManual = r2(v); $('f_fm').value = num(calc.fmManual); saveDraft(); refreshHero();
    },
    setActual(raw) {
      const t = String(raw).trim();
      const v = t === '' ? 0 : parseNum(t);
      if (Number.isNaN(v) || v < 0 || v > 10000000) { toast('Geçersiz tutar'); $('f_act').value = calc.actual ? num(calc.actual) : ''; return; }
      calc.actual = v > 0 ? r2(v) : null;
      $('f_act').value = calc.actual ? tl(calc.actual) : '';
      saveDraft();
    },
    async resetCalc() {
      if (!(await confirmBox('Hesap sıfırlansın mı?', 'Girdiğin değerler temizlenir. Kayıtlı aylar silinmez.', 'Sıfırla'))) return;
      calc = newCalc(); saveDraft(); render();
    },
    save() {
      if (!calc.shifts && !calc.izin) { infoBox('Önce değerleri gir', 'Çalıştığın gün ya da yıllık izin sayısını yazmadın.'); return; }
      const r = calculate(calc, st);
      const d = JSON.parse(JSON.stringify(calc));
      db.history = db.history.filter((x) => x.title !== d.label);
      db.history.push({ id: db.nextId++, title: d.label, total: r.total, created_at: new Date().toISOString(),
        input: { d, r: { fm: r.fm, totalFmHours: r.totalFmHours, total: r.total }, rates: { net: st.net, fmRate: st.fmRate, bayramRate: st.bayramRate } } });
      db.history = listHistory().slice(0, 120);
      persist(); refreshHero();
      toast(`✓ ${d.label} kaydedildi`);
    },
    pdfDraft() { const rep = buildReport(calc, st); sharePdf(PDF.monthlyPdf(rep, meta()), `Maas_Raporu_${fileSafe(calc.label)}`); },
    shareDraft() { shareText(reportText(buildReport(calc, st))); },
    _rec(id) { const rec = getRec(id); const x = rec && parseRow(rec); return x && { x, rep: buildReport(x.d, { ...st, ...(x.rates || {}) }) }; },
    pdfRec(id) { const o = A._rec(id); if (o) sharePdf(PDF.monthlyPdf(o.rep, meta()), `Maas_Raporu_${fileSafe(o.x.d.label)}`); },
    shareRec(id) { const o = A._rec(id); if (o) shareText(reportText(o.rep)); },
    editRec(id) {
      const o = A._rec(id); if (!o) return;
      calc = { ...newCalc(), ...JSON.parse(JSON.stringify(o.x.d)) };
      calc.hasU = calc.ucretsiz > 0;
      saveDraft();
      ui.stacks.hist = []; ui.stacks.calc = []; ui.tab = 'calc'; render('fade');
      toast('Güncel ücretlerle düzenleniyor');
    },
    async delRec(id) {
      const rec = getRec(id);
      const i = await sheet(`${rec.title} silinsin mi?`, null, [{ text: 'Kaydı sil', red: true }]);
      if (i !== 0) return;
      A.pop(); A.del(id);
    },
    // Tek kaydı sil + "Geri al"
    del(id) {
      const rec = getRec(id);
      if (!rec) return;
      db.history = db.history.filter((r) => r.id !== id); persist();
      rerenderKeep();
      toast(`${rec.title} silindi`, 'Geri al', () => { db.history.push(rec); persist(); rerenderKeep(); });
    },
    openRec(el, id) {
      const sw = el.closest('.swipe');
      if (sw && sw.classList.contains('open')) { closeSwipes(); return; }
      if (ui.edit) return;
      A.push('detail', { id });
    },
    toggleEdit() { ui.edit = !ui.edit; closeSwipes(); rerenderKeep(); },
    async clearHist() {
      const i = await sheet('Tüm geçmiş silinsin mi?', `${db.history.length} kayıt silinecek.`, [{ text: 'Tümünü sil', red: true }]);
      if (i !== 0) return;
      const old = db.history;
      db.history = []; ui.edit = false; persist(); render();
      toast('Tüm geçmiş silindi', 'Geri al', () => { db.history = old; persist(); render(); });
    },
    seg(k) { ui.seg = k; ui.edit = false; rerenderKeep(); },
    sel(el) { setTimeout(() => { try { el.setSelectionRange(0, el.value.length); } catch (e) {} }, 30); },
    // Yazarken sonucu anında güncelle
    live(el) {
      const m = /^f_(shifts|izin|bayram|ekfm|ucretsiz|fm)$/.exec(el.id);
      if (!m) return;
      const t = el.value.trim();
      const v = t === '' ? 0 : parseNum(t);
      if (Number.isNaN(v) || v < 0) return;
      if (m[1] === 'fm') { if (v <= 400) calc.fmManual = r2(v); }
      else if (v <= FIELDS[m[1]].max()) calc[m[1]] = r2(v);
      refreshHero();
    },
    async restore() {
      const t = await textBox('Yedekten geri yükle', '“Verileri yedekle” ile kaydettiğin metni buraya yapıştır. Mevcut kayıtların yerine geçer.');
      if (!t) return;
      let x;
      try { x = JSON.parse(t); } catch (e) { return infoBox('Okunamadı', 'Yapıştırdığın metin geçerli bir yedek değil. Metnin tamamını kopyaladığından emin ol.'); }
      if (!x || !Array.isArray(x.history)) return infoBox('Okunamadı', 'Bu metinde kayıt bulunamadı.');
      for (const r of x.history) { if (typeof r.input === 'string') { try { r.input = JSON.parse(r.input); } catch (e) {} } }
      if (!(await confirmBox('Yedek yüklensin mi?', `${x.history.length} kayıt ve ayarlar yüklenecek. Şu anki kayıtların yerine geçer.`, 'Yükle'))) return;
      db.settings = x.settings || {}; db.history = x.history;
      db.nextId = Math.max(x.nextId || 1, ...x.history.map((r) => (r.id || 0) + 1));
      st = getSettings(); persist(); render();
      toast(`✓ ${x.history.length} kayıt yüklendi`);
    },
    year(y) { ui.year = y; rerenderKeep(); },
    pdfYear(year) { const y = buildYear(listHistory(), year); sharePdf(PDF.yearlyPdf(year, y.items, y.sums, meta()), `Yillik_Maas_Ozeti_${year}`); },

    setS(k, el) {
      const spec = [...RATES, ...GENERAL, ...WIDGET].find((x) => x[0] === k);
      const v = parseNum(el.value);
      if (Number.isNaN(v) || v < spec[3] || v > spec[4]) { toast(`Geçersiz (${num(spec[3])}–${num(spec[4])})`); el.value = spec[2].startsWith('TL') ? tl(st[k]) : num(st[k]); return; }
      st[k] = r2(v); el.value = spec[2].startsWith('TL') ? tl(st[k]) : num(st[k]); saveSettings(); toast('✓ Kaydedildi');
    },
    setProfile(k, v) { v = String(v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60); st.profile = { ...st.profile, [k]: v, set: true }; saveSettings(); },
    async pickRole() {
      const i = await sheet('Görevin', null, [...ROLES.map((r) => ({ text: (st.profile.role === r ? '✓ ' : '') + r })), { text: 'Kendim yazayım…' }]);
      if (i < 0) return;
      let role = ROLES[i];
      if (i === ROLES.length) { role = await promptBox('Görev', 'Görevini yaz.', st.profile.role, 'text', 'Güvenlik Görevlisi'); if (!role) return; }
      A.setProfile('role', role); rerenderKeep();
    },
    async raise() {
      const t = await promptBox('Zam uygula', `Şu anki net: ${tl(st.net)} TL\nZam yüzdesini (örn. %27) ya da yeni net maaşı (örn. 47.410) yaz. Saat ücretleri de aynı oranda artar.`, '', 'text', '%27');
      if (!t) return;
      let factor;
      if (t.includes('%')) {
        const p = parseNum(t.replace(/%/g, ''));
        if (Number.isNaN(p) || p <= -90 || p > 500) return infoBox('Geçersiz yüzde', 'Örn: %27');
        factor = 1 + p / 100;
      } else {
        const v = parseNum(t);
        if (Number.isNaN(v) || v < 1000 || v > 10000000) return infoBox('Geçersiz değer', 'Yüzde (%27) ya da yeni net maaş (47.410) yaz.');
        factor = v / st.net;
      }
      st.net = r2(st.net * factor); st.fmRate = r2(st.fmRate * factor); st.bayramRate = r2(st.bayramRate * factor);
      saveSettings(); rerenderKeep();
      infoBox('Zam uygulandı', `Yeni net: ${tl(st.net)} TL\nFazla mesai: ${tl(st.fmRate)} TL/sa\nBayram: ${tl(st.bayramRate)} TL/sa`);
    },
    async autoRates() {
      if (!(await confirmBox('Ücretler nete göre hesaplansın mı?', 'Fazla mesai = net ÷ 225 × 1,5\nBayram = net ÷ 225', 'Hesapla', false))) return;
      st.fmRate = r2((st.net / 225) * 1.5); st.bayramRate = r2(st.net / 225); saveSettings(); rerenderKeep();
    },
    toggleBonus(on) { st.bonusOnLeave = on; saveSettings(); },
    setRule(days, k, el) {
      const v = parseNum(el.value);
      if (Number.isNaN(v) || v < 0 || v > 400) { toast('Geçersiz değer'); el.value = num(ruleFor(st, days)[k]); return; }
      st.rules = { ...st.rules, [days]: { ...ruleFor(st, days), [k]: r2(v) } };
      el.value = num(r2(v)); saveSettings(); toast('✓ Kaydedildi');
    },
    backup() { shareText(JSON.stringify({ app: 'maas-hesapla', date: dateTR(), settings: db.settings, history: db.history, nextId: db.nextId })); },
    async resetSettings() {
      const i = await sheet('Ücretler, kurallar ve ayarlar varsayılana dönsün mü?', 'Profilin ve kayıtlı hesapların silinmez.', [{ text: 'Varsayılanlara dön', red: true }]);
      if (i !== 0) return;
      db.settings = { profile: st.profile }; st = getSettings(); persist(); render();
    },
  };

  // ----- Başlat -----
  document.body.insertAdjacentHTML('beforeend', `<div class="tabbar">${['calc', 'hist', 'set'].map((t) => `<button class="tab" data-tab="${t}" onclick="A.tab('${t}')">${icon[t]}<span>${TITLES[t]}</span></button>`).join('')}</div>`);
  if (!st.profile.set) { ui.tab = 'set'; setTimeout(() => toast('Önce adını ve maaşını ayarla'), 400); }
  render();
}

const CSS = `
:root{--bg:#f2f2f7;--card:#fff;--text:#000;--sec:#8a8a8e;--sep:rgba(60,60,67,.29);--blue:#007aff;--green:#248a3d;--greenbg:#34c759;--red:#ff3b30;--fill:rgba(118,118,128,.12);--bar:rgba(249,249,249,.94);--hero1:#34c759;--hero2:#248a3d}
@media (prefers-color-scheme:dark){:root{--bg:#000;--card:#1c1c1e;--text:#fff;--sec:#98989f;--sep:rgba(84,84,88,.65);--blue:#0a84ff;--green:#30d158;--red:#ff453a;--fill:rgba(118,118,128,.24);--bar:rgba(22,22,24,.94);--hero1:#1f7a37;--hero2:#145227}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:17px/1.29 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}
body{-webkit-user-select:none;user-select:none;overscroll-behavior-y:none}
button{font:inherit;color:inherit;-webkit-appearance:none;appearance:none}
.page{padding:calc(env(safe-area-inset-top) + 6px) 0 calc(96px + env(safe-area-inset-bottom));min-height:100vh}
.page.push{animation:pin .32s cubic-bezier(.2,.8,.2,1)}.page.pop{animation:pout .32s cubic-bezier(.2,.8,.2,1)}.page.fade{animation:fade .2s}
@keyframes pin{from{transform:translateX(40%);opacity:.3}}@keyframes pout{from{transform:translateX(-30%);opacity:.3}}@keyframes fade{from{opacity:.4}}
.nav{height:44px;display:flex;align-items:center;padding:0 8px}
.back{display:flex;align-items:center;gap:4px;border:0;background:none;color:var(--blue);font-size:17px;padding:6px 8px}
.back svg{width:12px;height:20px}
.navbtn{border:0;background:none;color:var(--blue);font-size:17px;padding:6px 12px}
h1.lt{font-size:34px;line-height:41px;font-weight:700;letter-spacing:.37px;margin:0 20px 10px}
.group{margin:0 16px 24px}
.gh{font-size:13px;color:var(--sec);text-transform:uppercase;letter-spacing:-.08px;margin:0 16px 7px}
.gf{font-size:13px;color:var(--sec);margin:7px 16px 0;line-height:1.35}
.card{background:var(--card);border-radius:12px;overflow:hidden}
.row{display:flex;align-items:center;gap:10px;min-height:46px;padding:7px 16px;position:relative}
.row+.row::before{content:"";position:absolute;top:0;left:16px;right:0;height:.5px;background:var(--sep);transform:scaleY(.66)}
.row.tap{cursor:pointer}.row.tap:active{background:var(--fill)}
.row .lbl{flex:1;min-width:0}.row .lbl small,.row.col small{display:block;font-size:13px;color:var(--sec);margin-top:1px}
.row .val{color:var(--sec);text-align:right;max-width:62%}
.row .val small{display:block;font-size:13px}
.row .val.strong{color:var(--text);font-weight:600}
.row.bold .lbl,.row.bold .val{font-weight:600;color:var(--text)}
.row.col{flex-direction:column;align-items:flex-start;gap:2px;padding:10px 16px}
.row.center .lbl{text-align:center;color:var(--blue)}.row.red .lbl{color:var(--red)}
.green{color:var(--green)!important}.redt{color:var(--red)!important}
.chev{width:8px;height:13px;border:solid #c4c4c7;border-width:2.2px 2.2px 0 0;transform:rotate(45deg) scale(.7);margin-left:2px;flex:none}
.ic{width:29px;height:29px;border-radius:7px;color:#fff;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;flex:none}
.inwrap{display:flex;align-items:baseline;gap:4px;flex:none}
input.num{width:84px;text-align:right;border:0;background:transparent;font:inherit;color:var(--text);padding:4px 0;outline:none;-webkit-user-select:text;user-select:text}
input.num::placeholder{color:var(--sec)}
.unit{color:var(--sec);font-size:15px;min-width:14px}
.row.step{gap:8px}.row.step input.num{width:46px}.row.step .lbl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.row.step .lbl small{white-space:nowrap}
input.txt{flex:1;text-align:right;border:0;background:transparent;font:inherit;color:var(--sec);outline:none;min-width:0;-webkit-user-select:text;user-select:text}
input.txt:focus{color:var(--text)}
.stepper{display:flex;align-items:center;background:var(--fill);border-radius:9px;flex:none}
.stepper button{width:44px;height:32px;border:0;background:none;font-size:24px;line-height:1;color:var(--text);border-radius:9px}
.stepper button:active{background:var(--fill)}
.stepper i{width:1px;height:18px;background:var(--sep)}
.seg{display:flex;background:var(--fill);border-radius:9px;padding:2px;gap:2px}
.seg button{flex:1;border:0;background:none;padding:6px 10px;border-radius:7px;font-size:14px;font-weight:500;transition:background .2s}
.seg button.on{background:var(--card);box-shadow:0 3px 8px rgba(0,0,0,.12),0 3px 1px rgba(0,0,0,.04);font-weight:600}
.seg.small button{padding:5px 12px}
.segwrap{margin:0 16px 20px}
.chips{display:flex;gap:8px;margin:0 16px 18px;overflow-x:auto}
.chips button{border:0;background:var(--fill);border-radius:16px;padding:6px 14px;font-size:15px}
.chips button.on{background:var(--blue);color:#fff}
.pill{position:relative;background:var(--fill);color:var(--blue);border-radius:8px;padding:6px 12px;font-size:17px;overflow:hidden}
.hidden-input{position:absolute;inset:0;opacity:0;width:100%;height:100%;font-size:16px}
.switch{position:relative;width:51px;height:31px;flex:none}
.switch input{opacity:0;width:0;height:0}
.switch span{position:absolute;inset:0;background:rgba(120,120,128,.16);border-radius:16px;transition:.25s}
.switch span::after{content:"";position:absolute;width:27px;height:27px;left:2px;top:2px;background:#fff;border-radius:50%;box-shadow:0 3px 8px rgba(0,0,0,.15),0 3px 1px rgba(0,0,0,.06);transition:.25s}
.switch input:checked+span{background:#34c759}.switch input:checked+span::after{transform:translateX(20px)}
.hero{margin:0 16px 24px;padding:16px 18px;border-radius:16px;color:#fff;background:linear-gradient(135deg,var(--hero1),var(--hero2));box-shadow:0 6px 18px rgba(36,138,61,.25)}
.hero.blue{background:linear-gradient(135deg,#0a84ff,#0050c8);box-shadow:0 6px 18px rgba(0,80,200,.25)}
.hero .hl{font-size:13px;opacity:.9}
.hero .hv{font-size:38px;font-weight:700;letter-spacing:-.5px;margin:2px 0;font-variant-numeric:tabular-nums}
.hero .hv small{font-size:20px;font-weight:600}
.hero .hs{font-size:14px;opacity:.92}
.notes{margin:-8px 32px 26px;font-size:13px;color:var(--sec)}.notes p{margin:0 0 6px}
.empty{text-align:center;padding:50px 40px;color:var(--sec);display:flex;flex-direction:column;gap:6px;align-items:center}
.empty b{color:var(--text);font-size:20px}.eic svg{width:54px;height:54px;color:#c4c4c7}
.tabbar{position:fixed;left:0;right:0;bottom:0;display:flex;background:var(--bar);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-top:.5px solid var(--sep);padding-bottom:env(safe-area-inset-bottom);z-index:5}
.tab{flex:1;border:0;background:none;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 0 5px;color:#999;font-size:10px;font-weight:500}
.tab svg{width:27px;height:27px}.tab.on{color:var(--blue)}
.overlay{position:fixed;inset:0;z-index:20;background:rgba(0,0,0,0);transition:background .25s;display:flex}
.overlay.show{background:rgba(0,0,0,.4)}
.overlay.sheet{align-items:flex-end}
.sh{width:100%;padding:0 8px calc(8px + env(safe-area-inset-bottom));transform:translateY(100%);transition:transform .28s cubic-bezier(.2,.8,.2,1)}
.overlay.show .sh{transform:none}
.shg{background:var(--bar);-webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px);border-radius:14px;overflow:hidden;margin-bottom:8px}
.shg:last-child{background:var(--card)}
.sht{padding:14px 16px;text-align:center;font-size:13px;color:var(--sec);border-bottom:.5px solid var(--sep);display:flex;flex-direction:column;gap:3px}
.shg button{display:block;width:100%;border:0;background:none;color:var(--blue);font-size:20px;padding:16px;border-top:.5px solid var(--sep)}
.shg button:first-child{border-top:0}.shg .sht+button{border-top:0}
.shg button.red{color:var(--red)}.bold{font-weight:600}
.overlay.alert{align-items:center;justify-content:center}
.al{width:270px;background:var(--bar);-webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px);border-radius:14px;overflow:hidden;transform:scale(1.15);opacity:0;transition:.22s}
.overlay.show .al{transform:none;opacity:1}
.alb{padding:19px 16px 16px;text-align:center;display:flex;flex-direction:column;gap:4px}
.alb b{font-size:17px}.alb span{font-size:13px;white-space:pre-line}
.alb input{margin-top:10px;border:.5px solid var(--sep);border-radius:7px;padding:7px 8px;font-size:15px;background:var(--card);color:var(--text);outline:none;-webkit-user-select:text;user-select:text}
.alr{display:flex;border-top:.5px solid var(--sep)}
.alr button{flex:1;border:0;background:none;color:var(--blue);font-size:17px;padding:11px}
.alr button+button{border-left:.5px solid var(--sep)}.alr .red{color:var(--red)}
#toast{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 12px);transform:translate(-50%,-80px);background:var(--card);color:var(--text);padding:10px 18px;border-radius:22px;font-size:15px;font-weight:500;box-shadow:0 8px 30px rgba(0,0,0,.18);transition:transform .35s cubic-bezier(.2,.8,.2,1);z-index:30;white-space:nowrap}
#toast.show{transform:translate(-50%,0)}
#toast{display:flex;align-items:center;gap:12px;width:max-content;max-width:92vw;white-space:normal}
#toast button{border:0;background:none;color:var(--blue);font-weight:600;font-size:15px;padding:0;white-space:nowrap}
.swipe{position:relative;overflow:hidden}
.swipe+.swipe .swrow::before{content:"";position:absolute;top:0;left:16px;right:0;height:.5px;background:var(--sep);transform:scaleY(.66)}
.swrow{background:var(--card);transition:transform .25s cubic-bezier(.2,.8,.2,1);z-index:1}
.swdel{position:absolute;top:0;right:0;bottom:0;width:88px;border:0;background:var(--red);color:#fff;font-size:17px}
.minus{width:22px;height:22px;border-radius:50%;border:0;background:var(--red);position:relative;flex:none;padding:0}
.minus::after{content:"";position:absolute;left:5px;right:5px;top:10px;height:2px;background:#fff;border-radius:1px}
.row.done .lbl{color:var(--sec)}.row.done .ic{background:#8e8e93!important}
.chart{display:flex;align-items:flex-end;gap:3px;height:150px;padding:14px 12px 8px}
.bar{flex:1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px}
.bar i{display:block;width:100%;max-width:18px;background:linear-gradient(180deg,#34c759,#248a3d);border-radius:4px 4px 2px 2px}
.bv{font-size:9px;color:var(--sec)}.bl{font-size:10px;color:var(--sec)}
.al.wide{width:min(340px,92vw)}
.alb textarea{margin-top:10px;border:.5px solid var(--sep);border-radius:7px;padding:8px;font-size:13px;background:var(--card);color:var(--text);outline:none;resize:none;-webkit-user-select:text;user-select:text;font-family:ui-monospace,monospace}
`;

function buildHtml(boot) {
  const json = JSON.stringify(boot).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="color-scheme" content="light dark"><style>${CSS}</style></head>
<body><div id="main"></div>
<script>
const __core = (${CORE.toString()})(${JSON.stringify(DEFAULTS)});
(${WEBAPP.toString()})(__core, ${json}, ${JSON.stringify(ROLES)});
</script></body></html>`;
}

// ---------------- 4) TELEFON TARAFI (kaydetme, PDF, widget) ----------------
let USING_ICLOUD = false;
const FILES = (() => {
  try {
    const f = FileManager.iCloud();
    const dir = f.documentsDirectory();
    if (dir && f.fileExists(dir)) {
      const test = f.joinPath(dir, '.maas_test');
      f.writeString(test, '1');
      f.remove(test);
      USING_ICLOUD = true;
      return f;
    }
  } catch (e) {}
  return FileManager.local();
})();
const PLACE = USING_ICLOUD ? 'Dosyalar › iCloud Drive › Scriptable › MaasHesap' : 'Dosyalar › iPhone’umda › Scriptable › MaasHesap';
const DIR = FILES.joinPath(FILES.documentsDirectory(), 'MaasHesap');
const DATA_PATH = FILES.joinPath(DIR, 'veriler.json');

async function loadDB() {
  if (!FILES.fileExists(DIR)) FILES.createDirectory(DIR, true);
  if (!FILES.fileExists(DATA_PATH)) return { settings: {}, history: [], nextId: 1 };
  try {
    if (USING_ICLOUD && !FILES.isFileDownloaded(DATA_PATH)) await FILES.downloadFileFromiCloud(DATA_PATH);
  } catch (e) {}
  try {
    const x = JSON.parse(FILES.readString(DATA_PATH));
    // Eski sürüm kayıtlarını yeni biçime çevir
    for (const r of x.history || []) {
      if (typeof r.input === 'string') { try { r.input = JSON.parse(r.input); } catch (e) {} }
      const d = r.input && r.input.d;
      if (d && d.hasU === undefined) d.hasU = d.ucretsiz > 0;
    }
    return { settings: x.settings || {}, history: Array.isArray(x.history) ? x.history : [], nextId: x.nextId || 1, draft: x.draft };
  } catch (e) {
    try { FILES.move(DATA_PATH, FILES.joinPath(DIR, `veriler_bozuk_${Date.now()}.json`)); } catch (e2) {}
    return { settings: {}, history: [], nextId: 1 };
  }
}

const sleep = (ms) => new Promise((r) => Timer.schedule(ms, false, r));

// PDF'i kaydet ve iPhone'un önizleme ekranında aç (oradan paylaş / yazdır)
async function showPdf(name, b64) {
  const data = Data.fromBase64String(b64);
  const path = FILES.joinPath(DIR, `${name}.pdf`);
  FILES.write(path, data);
  try {
    await QuickLook.present(path, true);
  } catch (e) {
    try { await DocumentPicker.exportData(data, `${name}.pdf`); } catch (e2) {}
  }
}

async function handle(msg) {
  if (msg.t === 'save') FILES.writeString(DATA_PATH, JSON.stringify(msg.db));
  else if (msg.t === 'pdf') await showPdf(msg.name, msg.b64);
  else if (msg.t === 'share') await ShareSheet.present([msg.text]);
}

async function runApp(db) {
  const wv = new WebView();
  await wv.loadHTML(buildHtml({ db, place: PLACE }));
  let closed = false;
  const shown = wv.present(true).then(() => { closed = true; });
  const pump = async () => {
    const raw = await wv.evaluateJavaScript('window.__take ? window.__take() : "[]"');
    for (const m of JSON.parse(raw || '[]')) {
      try { await handle(m); } catch (e) { console.error(e); }
    }
  };
  while (!closed) {
    await sleep(300);
    try { await pump(); } catch (e) { console.error(e); }
  }
  try { await pump(); } catch (e) {}
  await shown;
}

// ---------------- WIDGET (ana ekran + kilit ekranı) ----------------
// Boyutlar: küçük, orta, büyük + kilit ekranı (dikdörtgen, yuvarlak, satır içi).
// Widget'a parametre olarak bir sayı yazarsan (Widget'ı Düzenle › Parameter)
// maaş günü olarak o kullanılır. Örn: 15
function widgetData(db, param) {
  const core = CORE(DEFAULTS);
  const st = { ...DEFAULTS, ...(db.settings || {}) };
  st.rules = { ...DEFAULTS.rules, ...((db.settings || {}).rules || {}) };
  const months = [];
  for (const r of db.history || []) {
    const x = core.parseRow(r);
    if (x && x.d.year && x.d.month) months.push({ key: x.d.year * 12 + x.d.month, y: x.d.year, m: x.d.month, label: r.title, total: r.total, fm: (x.r && x.r.totalFmHours) || 0 });
  }
  months.sort((a, b) => a.key - b.key);
  const last = months[months.length - 1] || null;
  const prev = months.length > 1 ? months[months.length - 2] : null;
  const now = new Date();
  const y = now.getFullYear();
  const yearItems = months.filter((x) => x.y === y);
  const yearTotal = yearItems.reduce((a, b) => a + b.total, 0);

  // Hesapla ekranındaki (kaydedilmemiş) bu ayın taslağı
  let draft = null;
  const dr = db.draft;
  if (dr && dr.year === y && dr.month === now.getMonth() + 1 && (dr.shifts || dr.izin)) {
    draft = { label: dr.label, total: core.calculate(dr, st).total };
  }

  // Maaş günü geri sayımı
  const pd = parseInt(String(param || '').trim(), 10) || st.payday || 0;
  let payday = null;
  if (pd >= 1 && pd <= 31) {
    const payDate = (yy, mm) => {
      const dim = core.daysInMonth(yy, mm);
      const d = new Date(yy, mm - 1, Math.min(pd, dim));
      while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1); // hafta sonu → cuma
      return d;
    };
    const today = new Date(y, now.getMonth(), now.getDate());
    let pdDate = payDate(y, now.getMonth() + 1);
    if (pdDate < today) pdDate = now.getMonth() === 11 ? payDate(y + 1, 1) : payDate(y, now.getMonth() + 2);
    const days = Math.round((pdDate - today) / 86400000);
    const prevPay = new Date(pdDate); prevPay.setMonth(prevPay.getMonth() - 1);
    const span = Math.max(28, Math.round((pdDate - prevPay) / 86400000));
    payday = { days, date: pdDate, progress: Math.min(1, Math.max(0, 1 - days / span)) };
  }
  return { core, st, months, last, prev, yearItems, yearTotal, draft, payday, year: y };
}

const W = {
  g1: new Color('#34c759'), g2: new Color('#1e7a36'),
  white: Color.white(), soft: new Color('#ffffff', 0.78), faint: new Color('#ffffff', 0.25),
};
const kTL = (core, v) => core.tl(v).split(',')[0];
const shortTL = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mn' : Math.round(v / 1000) + ' b');
const payText = (p) => (p.days === 0 ? 'Bugün maaş günü 🎉' : p.days === 1 ? 'Maaşa 1 gün' : `Maaşa ${p.days} gün`);

function addT(stack, text, font, color, opts = {}) {
  const t = stack.addText(String(text));
  t.font = font;
  t.textColor = color || W.white;
  t.lineLimit = opts.lines || 1;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.right) t.rightAlignText();
  return t;
}

// Aylık çubuk grafik (resim olarak çizilir)
function barChart(data, months, width, height, hiKey) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const n = months.length;
  const gap = n > 6 ? 4 : 8;
  const labelH = 13;
  const bw = (width - gap * (n - 1)) / n;
  const max = Math.max(1, ...months.map((m) => m.total || 0));
  const chartH = height - labelH - 2;
  months.forEach((m, i) => {
    const x = i * (bw + gap);
    const bg = new Path();
    bg.addRoundedRect(new Rect(x, 0, bw, chartH), 3, 3);
    ctx.addPath(bg); ctx.setFillColor(W.faint); ctx.fillPath();
    if (m.total) {
      const h = Math.max(4, (m.total / max) * chartH);
      const p = new Path();
      p.addRoundedRect(new Rect(x, chartH - h, bw, h), 3, 3);
      ctx.addPath(p); ctx.setFillColor(m.key === hiKey ? W.white : W.soft); ctx.fillPath();
    }
    ctx.setFont(Font.mediumSystemFont(9));
    ctx.setTextColor(m.key === hiKey ? W.white : W.soft);
    ctx.setTextAlignedCenter();
    ctx.drawTextInRect(m.short, new Rect(x - 4, chartH + 2, bw + 8, labelH));
  });
  return ctx.getImage();
}

// Son n ay (boşlar dahil), en yenisi sağda
function lastMonths(data, n) {
  const ref = data.last ? data.last.key : new Date().getFullYear() * 12 + new Date().getMonth() + 1;
  const byKey = {}; for (const m of data.months) byKey[m.key] = m;
  const out = [];
  for (let k = ref - n + 1; k <= ref; k++) {
    const yy = Math.floor((k - 1) / 12), mm = ((k - 1) % 12) + 1;
    out.push({ key: k, total: byKey[k] ? byKey[k].total : 0, short: data.core.AYLAR[mm - 1].slice(0, 3) });
  }
  return out;
}

function diffLine(data) {
  if (!data.last || !data.prev) return null;
  const d = data.last.total - data.prev.total;
  const sign = d > 0 ? '▲' : d < 0 ? '▼' : '•';
  return `${sign} ${kTL(data.core, Math.abs(d))} TL geçen aya göre`;
}

function bgWidget() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [W.g1, W.g2];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  return w;
}

function smallWidget(data) {
  const { core, last, draft, payday } = data;
  const w = bgWidget();
  w.setPadding(14, 14, 12, 14);
  const top = w.addStack(); top.centerAlignContent();
  addT(top, '💰 Maaş', Font.semiboldSystemFont(13), W.soft);
  top.addSpacer();
  w.addSpacer();
  const main = draft || last;
  if (main) {
    addT(w, draft ? `${draft.label} · tahmini` : main.label, Font.mediumSystemFont(12), W.soft, { scale: 0.7 });
    addT(w, kTL(core, main.total), Font.boldRoundedSystemFont(30), W.white, { scale: 0.5 });
    addT(w, 'TL net', Font.mediumSystemFont(11), W.soft);
  } else {
    addT(w, 'Henüz kayıt yok', Font.semiboldSystemFont(15), W.white, { lines: 2 });
    addT(w, 'Dokun ve hesapla', Font.systemFont(12), W.soft);
  }
  w.addSpacer(6);
  if (payday) addT(w, payText(payday), Font.semiboldSystemFont(12), W.white);
  else { const dl = diffLine(data); if (dl) addT(w, dl, Font.mediumSystemFont(10), W.soft, { scale: 0.7 }); }
  return w;
}

function mediumWidget(data) {
  const { core, last, draft, payday } = data;
  const w = bgWidget();
  w.setPadding(14, 16, 14, 16);
  const row = w.addStack();
  const left = row.addStack(); left.layoutVertically(); left.size = new Size(130, 0);
  addT(left, '💰 Maaş', Font.semiboldSystemFont(13), W.soft);
  left.addSpacer();
  const main = draft || last;
  if (main) {
    addT(left, draft ? `${draft.label} · tahmini` : main.label, Font.mediumSystemFont(12), W.soft, { scale: 0.7 });
    addT(left, kTL(core, main.total), Font.boldRoundedSystemFont(28), W.white, { scale: 0.5 });
    addT(left, 'TL net', Font.mediumSystemFont(11), W.soft);
  } else {
    addT(left, 'Henüz kayıt yok', Font.semiboldSystemFont(15), W.white, { lines: 2 });
  }
  left.addSpacer(4);
  if (payday) addT(left, payText(payday), Font.semiboldSystemFont(12), W.white);
  else { const dl = diffLine(data); if (dl) addT(left, dl, Font.mediumSystemFont(10), W.soft, { scale: 0.6 }); }
  row.addSpacer(14);
  const right = row.addStack(); right.layoutVertically();
  addT(right, `${data.year} toplam: ${shortTL(data.yearTotal)}`, Font.mediumSystemFont(11), W.soft, { scale: 0.7 });
  right.addSpacer(6);
  const img = right.addImage(barChart(data, lastMonths(data, 6), 160, 96, last && last.key));
  img.imageSize = new Size(160, 96);
  return w;
}

function largeWidget(data) {
  const { core, last, draft, payday, yearItems } = data;
  const w = bgWidget();
  w.setPadding(16, 16, 16, 16);
  const top = w.addStack(); top.centerAlignContent();
  addT(top, '💰 Maaş', Font.semiboldSystemFont(14), W.soft);
  top.addSpacer();
  if (payday) addT(top, payText(payday), Font.semiboldSystemFont(13), W.white);
  w.addSpacer(10);
  const main = draft || last;
  if (main) {
    addT(w, draft ? `${draft.label} · kaydedilmemiş tahmin` : `${main.label} · tahmini net`, Font.mediumSystemFont(13), W.soft);
    const big = w.addStack(); big.bottomAlignContent();
    addT(big, kTL(core, main.total), Font.boldRoundedSystemFont(38), W.white, { scale: 0.6 });
    big.addSpacer(4);
    addT(big, 'TL', Font.boldRoundedSystemFont(18), W.soft);
    const dl = !draft && diffLine(data); if (dl) addT(w, dl, Font.mediumSystemFont(12), W.soft);
  } else {
    addT(w, 'Henüz kayıt yok', Font.boldSystemFont(22), W.white);
    addT(w, 'Uygulamayı açıp bir ayı hesapla ve kaydet.', Font.systemFont(13), W.soft, { lines: 2 });
  }
  if (payday) {
    w.addSpacer(10);
    const ctx = new DrawContext(); ctx.size = new Size(306, 6); ctx.opaque = false; ctx.respectScreenScale = true;
    const bg = new Path(); bg.addRoundedRect(new Rect(0, 0, 306, 6), 3, 3); ctx.addPath(bg); ctx.setFillColor(W.faint); ctx.fillPath();
    const fg = new Path(); fg.addRoundedRect(new Rect(0, 0, Math.max(6, 306 * payday.progress), 6), 3, 3); ctx.addPath(fg); ctx.setFillColor(W.white); ctx.fillPath();
    const im = w.addImage(ctx.getImage()); im.imageSize = new Size(306, 6);
  }
  w.addSpacer(14);
  addT(w, 'Son 12 ay', Font.semiboldSystemFont(12), W.soft);
  w.addSpacer(6);
  const img = w.addImage(barChart(data, lastMonths(data, 12), 306, 92, last && last.key));
  img.imageSize = new Size(306, 92);
  w.addSpacer(12);
  const stats = w.addStack();
  const cell = (title, value) => {
    const c = stats.addStack(); c.layoutVertically();
    addT(c, title, Font.mediumSystemFont(11), W.soft);
    addT(c, value, Font.boldRoundedSystemFont(16), W.white, { scale: 0.6 });
  };
  const avg = yearItems.length ? data.yearTotal / yearItems.length : 0;
  cell(`${data.year} toplam`, yearItems.length ? `${kTL(core, data.yearTotal)} TL` : '—');
  stats.addSpacer();
  cell('Aylık ortalama', yearItems.length ? `${kTL(core, avg)} TL` : '—');
  stats.addSpacer();
  cell(last ? `${last.label.split(' ')[0]} FM` : 'Fazla mesai', last ? `${core.num(last.fm)} sa` : '—');
  w.addSpacer();
  return w;
}

// Kilit ekranı
function accessoryWidget(data, family) {
  const { core, last, draft, payday } = data;
  const main = draft || last;
  const w = new ListWidget();
  if (family === 'accessoryInline') {
    addT(w, payday ? `💰 ${payText(payday)}` : main ? `💰 ${kTL(core, main.total)} TL` : '💰 Maaş', Font.systemFont(12));
    return w;
  }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack(); s.layoutVertically(); s.centerAlignContent();
    if (payday) {
      const a = addT(s, String(payday.days), Font.boldRoundedSystemFont(22)); a.centerAlignText();
      const b = addT(s, 'gün', Font.mediumSystemFont(10)); b.centerAlignText();
    } else {
      const a = addT(s, main ? shortTL(main.total).replace(' ', '') : '—', Font.boldRoundedSystemFont(16), W.white, { scale: 0.5 }); a.centerAlignText();
      const b = addT(s, 'TL', Font.mediumSystemFont(10)); b.centerAlignText();
    }
    return w;
  }
  // accessoryRectangular
  addT(w, main ? (draft ? `${draft.label} · tahmini` : main.label) : 'Maaş', Font.semiboldSystemFont(12));
  addT(w, main ? `${kTL(core, main.total)} TL` : 'Kayıt yok', Font.boldRoundedSystemFont(20), W.white, { scale: 0.6 });
  if (payday) addT(w, payText(payday), Font.mediumSystemFont(12));
  return w;
}

function buildWidget(db) {
  const data = widgetData(db, args.widgetParameter);
  const fam = config.widgetFamily || 'medium';
  let w;
  if (fam.startsWith('accessory')) w = accessoryWidget(data, fam);
  else if (fam === 'small') w = smallWidget(data);
  else if (fam === 'large' || fam === 'extraLarge') w = largeWidget(data);
  else w = mediumWidget(data);
  // Gece yarısından sonra geri sayım güncellensin
  const t = new Date(); t.setHours(24, 1, 0, 0);
  w.refreshAfterDate = t;
  return w;
}

// ---------------- 5) BAŞLAT ----------------
const DB0 = await loadDB();
if (config.runsInWidget) {
  Script.setWidget(buildWidget(DB0));
} else {
  await runApp(DB0);
}
Script.complete();
