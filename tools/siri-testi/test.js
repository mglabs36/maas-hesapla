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
  ['sıradaki gündüz vardiyam ne zaman', /25 Aralık Cuma, 3 gün sonra, saat 07/], ['yarın kimlerle çalışıyorum', /çalışmıyorsun/], ['bugün kimlerle çalışıyorum', /2 kişiyle.*Veli Çetin ve Kemal Uzun/], ['yarın Veli çalışıyor mu', /^Evet, Veli Çetin yarın/],
  ['yarın Kemal çalışıyor mu', /2 kişi var/], ['Kemal Uzun yarın çalışıyor mu', /^Evet, Kemal Uzun/], ['Cem bugün çalışıyor mu', /^Hayır, Cem Tok bugün çalışmıyor/], ['bu hafta nasıl', /6 vardiyan var\. Pazartesi gece/],
  ['haftaya kaç gece var', /3 gece vardiyan var: Pazartesi, Cumartesi ve Pazar/], ['bu ay kaç gece vardiyam var', /10 gece/], ['bu ay kaç gün izinliyim', /10 gün izinlisin/], ['bu ay kaç vardiyam var', /22 vardiyan var: 12 gündüz, 10 gece/], ['ocak ayında kaç gece var', /8 gece/],
  ['kaç gün yıllık iznim kaldı', /^9 gün.*1 Haziran 2027/], ['kaç gün iznim kaldı', /^9 gün/], ['bu ay maaşım ne kadar', /52\.340 lira/, 1], ['kasım maaşım ne kadar', /48\.000 lira/, 1], ['ramazan bayramı ne zaman', /9 Mart Salı.*arife/], ['yılbaşında çalışıyor muyum', /1 Ocak gündüz/],
  ['31 aralık vardiyam var mı', /31 Aralık Perşembe gündüz/], ['14 ocak izinli miyim', /yıllık izin/], ['haftaya salı çalışıyor muyum', /29 Aralık Salı/], ['dün çalıştım mı', /vardı/], ['şubat ayında kaç vardiyam var', /Şubat ayı için çizelge eklenmemiş/], ['hava nasıl', /anlayamadım/],
];
let bad = 0; for (const [q, re, ozel] of T) { const r = S(q, V, now); if (!re.test(r.t) || r.ozel !== !!ozel) { bad++; console.log('HATA:', q, '→', r); } }
if (!/eklenmemiş/.test(S('yarın vardiyam var mı', { days: {} }, now).t)) { bad++; console.log('HATA: boş veri'); }
// Günün saatine göre cevaplar (uydurma isimler): gündüz vardiyası bitmiş akşam, süren gece vardiyası, vardiya öncesi, izin günü
{
  const C = '2 OFF OFF 1 1 2 2 OFF OFF 1 1 2 2 OFF OFF 1 1 2 2 OFF OFF 1 1 1 1 OFF OFF 1 1 2 2'.split(' '), dd = {}, tt = {};
  C.forEach((c, i) => { const k = `2026-12-${p2(i + 1)}`; dd[k] = c; tt[k] = [['Ali Kaya', '1', c === '1', '(Vardiya Amiri)'], ['Veli Demir', '2', c === '2', ''], ['Ayşe Yıldız', c === 'OFF' ? '1' : 'OFF', false, '']]; }); for (let i = 1; i <= 30; i++) dd[`2026-11-${p2(i)}`] = C[(i + 3) % 31];
  const W2 = { ...V, days: dd, team: tt, fm: { '2026-12': { fm: 30.5 } }, pay: { '2026-12': 44921 } };
  for (const [an, L] of [
    ['2026-12-22T20:31', [['bugün vardiyam var mı', /^Bugünkü gündüz vardiyan 19:00’da bitti\. Sıradaki vardiyan yarın gündüz/], ['bu gece vardiyam var mı', /^Hayır, bu gece/], ['yarın akşam boş muyum', /^Evet, yarın akşam/], ['ayın yirmi beşinde çalışıyor muyum', /^Evet, 25 Aralık/], ['otuz bir aralık', /^31 Aralık Perşembe gece/],
      ['ne zaman boşum', /^Sıradaki iznin 26 Aralık/], ['geçen ay kaç vardiya çalıştım', /^Kasım ayında 20 vardiya çalıştın/], ['Ali yarın izinli mi', /^Hayır, Ali Kaya yarın çalışıyor/], ['yarın vardiya amiri kim', /amirin Ali Kaya/], ['Ayşe ne zaman çalışıyor', /26 Aralık Cumartesi çalışıyor/],
      ['bu ay kaç vardiyam kaldı', /bundan sonra 7 vardiyan/], ['bu ay kaç gün çalıştım', /bugüne kadar 14 vardiya/], ['bu ay kaç saat mesaim var', /30,5 saat/], ['bu ay ne kadar alacağım', /44\.921 lira/, 1], ['vardiyama ne kadar kaldı', /^10 saat 29 dakika/], ['kaçta çıkıyorum', /vardiyada değilsin/],
      ['haftaya bugün çalışıyor muyum', /29 Aralık Salı/], ['yarın hangi vardiya', /^Yarın gündüz vardiyan var/], ['cumartesi hangi vardiya', /vardiyan yok, izinlisin/], ['genel durumum', /bitti\. Sıradaki vardiyan yarın.*Sıradaki iznin 26/], ['bugün kimlerle çalışıyorum', /çalıştın: Ali/]]],
    ['2026-12-19T02:00', [['vardiyam var mı', /^Şu an gece vardiyasındasın/], ['kaçta çıkıyorum', /07:00’de bitiyor\. 5 saat/], ['kimlerle çalışıyorum', /^Şu an gece.*Veli/], ['izinli miyim', /^Hayır\. Şu an/]]],
    ['2026-12-22T12:00', [['bugün vardiyam var mı', /^Şu an gündüz vardiyasındasın/], ['bu akşam boş muyum', /^Evet/]]],
    ['2026-12-20T10:00', [['izinli miyim', /^Evet, bugün izinlisin/], ['kimlerle çalışıyorum', /^Öbür gün gündüz/]]],
  ]) for (const [q, re, ozel] of L) { const r = S(q, W2, new Date(an).getTime()); if (!re.test(r.t) || r.ozel !== !!ozel) { bad++; console.log('HATA:', an, q, '→', r); } }
}
// Yapay zekâlı Siri'nin araçları
{
  const A = S.arac, TT = [['gunler', { bas: '2026-12-25' }, /25 Aralık Cuma: çalışıyorsun, gündüz vardiyası, 07:00–19:00/], ['gunler', { bas: '2026-12-23', son: '2026-12-24' }, /0 vardiya var.*23 Aralık.*24 Aralık/], ['gunler', { bas: '2026-12-22', ekip: true }, /Seninle aynı vardiyada: Veli Çetin ve Kemal Uzun\. Öteki vardiyalarda: Kemal Ay/],
    ['gunler', { bas: '2027-03-05' }, /kayıt yok/], ['gunler', { bas: 'bozuk', son: '' }, /22 Aralık/], ['ay', {}, /22 vardiya|21 vardiya/], ['ay', { m: 3, y: 2027 }, /çizelge eklenmemiş/], ['durum', {}, /Kalan yıllık izin 9 gün/], ['maas', {}, /52\.340 lira/], ['maas', { m: 7, y: 2027 }, /hesabı yok/]];
  for (const [n, p, re] of TT) { const r = A(n, p, V, now); if (!re.test(r.t) || !r.k) { bad++; console.log('HATA araç:', n, p, '→', r); } }
  if (!/çizelgesi yok/.test(A('durum', {}, { days: {} }, now).t)) { bad++; console.log('HATA: araç boş veri'); }
}
// hiçbir soru çökmemeli
const W = 'yarın bugün cuma haftaya bu ay gece izinli kaç ne zaman kimlerle maaş bayram 31 ocak ayın 5 mi vardiya çıkıyorum sonra yıllık'.split(' '); let x = 7; for (let i = 0; i < 20000; i++) { const n = 1 + (x = (x * 1103515245 + 12345) % 2147483648) % 6; let s = ''; for (let k = 0; k < n; k++) s += ' ' + W[(x = (x * 1103515245 + 12345) % 2147483648) % W.length]; let r; try { r = S(s, V, now); } catch (e) { bad++; console.log('ÇÖKTÜ:', s, e.message); break; } if (!r.t || /undefined|NaN|null/.test(r.t)) { bad++; console.log('BOZUK:', s, '→', r.t); break; } }
console.log(bad ? `Siri testi BAŞARISIZ (${bad})` : `Siri testi geçti (${T.length} soru + 20000 rastgele)`); process.exit(bad ? 1 : 0);
