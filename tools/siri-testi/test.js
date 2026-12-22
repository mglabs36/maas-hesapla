// Siri soru motoru testi (uydurma isim ve vardiyalarla). Kullanım: node tools/siri-testi/test.js ["soru"]
const S = require('../../app/web/siri.js');
const defs = { 1: { t: 'Gündüz', kind: 'shift', s: '07:00', e: '19:00' }, 2: { t: 'Gece', kind: 'shift', s: '19:00', e: '07:00' }, 3: { t: 'Sabit gündüz', kind: 'shift', s: '07:00', e: '17:00' }, '1+2': { t: '24 saat (gündüz + gece)', kind: 'shift', s: '07:00', e: '07:00', n: 2, parts: ['1', '2'] }, OFF: { t: 'İzinli', kind: 'off' }, 'Yİ': { t: 'Yıllık izin', kind: 'izin' } };
const days = {}, P = ['1', '1', '2', '2', 'OFF', 'OFF'], p2 = (n) => String(n).padStart(2, '0');
for (let d = 1; d <= 31; d++) { days[`2026-12-${p2(d)}`] = P[(d - 1) % 6]; days[`2027-01-${p2(d)}`] = d >= 11 && d <= 15 ? 'Yİ' : P[d % 6]; } days['2026-12-27'] = '1+2';
const team = {}; for (const k of Object.keys(days)) team[k] = [['Kemal Ay', '1', days[k] === '1'], ['Veli Çetin', '2', days[k] === '2'], ['Cem Tok', 'OFF', false], ['Kemal Uzun', '2', days[k] === '2']];
const V = { days, defs, team, hol: { '2027-01-01': 'Yılbaşı', '2027-03-08': 'Ramazan Bayramı arifesi', '2027-03-09': 'Ramazan Bayramı 1. gün' }, leave: { left: 9, total: 14, used: 5, end: new Date(2027, 5, 1).getTime() }, pay: { '2026-12': 52340.4, '2026-11': 48000 } };
const now = new Date(2026, 11, 22, 15, 10).getTime(); // 22 Aralık 2026 Salı: gece vardiyası
if (process.argv[2]) { console.log(S(process.argv[2], V, now)); process.exit(0); }
const T = [
  ['Yarın vardiyam var mı', /^Hayır, yarın vardiyan yok, izinlisin/], ['Yarın izinli miyim', /^Evet, yarın izinlisin/], ['YARIN İZİNLİ MİYİM', /^Evet/], ['yarin izinli miyim', /^Evet/],
  ['bugün çalışıyor muyum', /^Evet, bugün gece vardiyan var/], ['Cuma vardiyam var mı', /^Evet, 25 Aralık Cuma gündüz/], ['cuma izinli miyim', /^Hayır, 25 Aralık Cuma izinli değilsin/],
  ['pazartesi vardiyam var mı', /28 Aralık Pazartesi gece/], ['salı vardiyam var mı', /bugün gece/], ['pazar vardiyam var mı', /24 saatlik/], ['öbür gün vardiyam var mı', /öbür gün vardiyan yok/],
  ['bugün kaçta çıkıyorum', /07:00’de çıkıyorsun, ertesi sabah/], ['cuma kaçta çıkıyorum', /19:00’da çıkıyorsun\.$/], ['sıradaki vardiyam ne zaman', /bugün: gece/], ['sıradaki iznim ne zaman', /yarın\. 2 gün üst üste/], ['ne zaman izinliyim', /yarın/],
  ['sıradaki gündüz vardiyam ne zaman', /25 Aralık Cuma, 3 gün sonra: gündüz/], ['yarın kimlerle çalışıyorum', /çalışmıyorsun/], ['bugün kimlerle çalışıyorum', /2 kişiyle.*Veli Çetin ve Kemal Uzun/], ['yarın Veli çalışıyor mu', /^Evet, Veli Çetin yarın/],
  ['yarın Kemal çalışıyor mu', /2 kişi var/], ['Kemal Uzun yarın çalışıyor mu', /^Evet, Kemal Uzun/], ['Cem bugün çalışıyor mu', /^Hayır, Cem Tok bugün çalışmıyor/], ['bu hafta nasıl', /6 vardiyan var\. Pazartesi gece/],
  ['haftaya kaç gece var', /3 gece vardiyan var: Pazartesi, Cumartesi ve Pazar/], ['bu ay kaç gece vardiyam var', /10 gece/], ['bu ay kaç gün izinliyim', /10 gün izinlisin/], ['bu ay kaç vardiyam var', /22 vardiyan var: 12 gündüz, 10 gece/], ['ocak ayında kaç gece var', /8 gece/],
  ['kaç gün yıllık iznim kaldı', /^9 gün.*1 Haziran 2027/], ['kaç gün iznim kaldı', /^9 gün/], ['bu ay maaşım ne kadar', /52\.340 lira/, 1], ['kasım maaşım ne kadar', /48\.000 lira/, 1], ['ramazan bayramı ne zaman', /8 Mart Pazartesi/], ['yılbaşında çalışıyor muyum', /1 Ocak gündüz/],
  ['31 aralık vardiyam var mı', /31 Aralık Perşembe gündüz/], ['14 ocak izinli miyim', /yıllık izin/], ['haftaya salı çalışıyor muyum', /29 Aralık Salı/], ['dün çalıştım mı', /vardı/], ['şubat ayında kaç vardiyam var', /Şubat ayı için çizelge eklenmemiş/], ['hava nasıl', /anlayamadım/],
];
let bad = 0; for (const [q, re, ozel] of T) { const r = S(q, V, now); if (!re.test(r.t) || r.ozel !== !!ozel) { bad++; console.log('HATA:', q, '→', r); } }
if (!/eklenmemiş/.test(S('yarın vardiyam var mı', { days: {} }, now).t)) { bad++; console.log('HATA: boş veri'); }
// hiçbir soru çökmemeli
const W = 'yarın bugün cuma haftaya bu ay gece izinli kaç ne zaman kimlerle maaş bayram 31 ocak ayın 5 mi vardiya çıkıyorum sonra yıllık'.split(' '); let x = 7; for (let i = 0; i < 20000; i++) { const n = 1 + (x = (x * 1103515245 + 12345) % 2147483648) % 6; let s = ''; for (let k = 0; k < n; k++) s += ' ' + W[(x = (x * 1103515245 + 12345) % 2147483648) % W.length]; let r; try { r = S(s, V, now); } catch (e) { bad++; console.log('ÇÖKTÜ:', s, e.message); break; } if (!r.t || /undefined|NaN|null/.test(r.t)) { bad++; console.log('BOZUK:', s, '→', r.t); break; } }
console.log(bad ? `Siri testi BAŞARISIZ (${bad})` : `Siri testi geçti (${T.length} soru + 20000 rastgele)`); process.exit(bad ? 1 : 0);
