// Siri soru motoru: "Yarın vardiyam var mı?", "Cuma kimlerle çalışıyorum?", "Bu ay kaç gece var?" gibi soruları
// uygulamanın kaydettiği özet veriden cevaplar. Yalnız telefonda çalışır (iPhone'da JavaScriptCore), internet kullanmaz.
// siriCevap(soru, veri, şimdi) -> { t: cevap, ozel: maaş bilgisi içeriyor mu }
function siriCevap(soru, V, nowMs) {
  const AY = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
  const AYB = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GN = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
  const GNB = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const low = (s) => String(s || '').replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase().replace(/i̇/g, 'i');
  // aksan ve ı/i farkı gözetmeyen karşılaştırma (Siri bazen "yarin", "musait" yazar)
  const sade = (s) => low(s).replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/[âàá]/g, 'a').replace(/['’`´]/g, ' ').replace(/[^a-z0-9: ]/g, ' ').replace(/\s+/g, ' ').trim();
  let gun = null;
  const q = ' ' + sade(soru) + ' ', has = (re) => re.test(q);
  const now = new Date(nowMs), D0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const p2 = (n) => (n < 10 ? '0' : '') + n, key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const add = (d, k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
  const gunFark = (d) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - D0) / 864e5);
  const days = (V && V.days) || {}, defs = (V && V.defs) || {}, team = (V && V.team) || {}, hol = (V && V.hol) || {};
  const def = (c) => defs[c] || { t: c, kind: 'none' };
  const code = (d) => days[key(d)] || null, isW = (c) => !!c && def(c).kind === 'shift';
  const adi = (d, buyuk) => { const k = gunFark(d); const s = k === 0 ? 'bugün' : k === 1 ? 'yarın' : k === -1 ? 'dün' : k === 2 ? 'öbür gün' : `${d.getDate()} ${AYB[d.getMonth()]} ${GNB[d.getDay()]}`; return buyuk ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s; };
  const saat = (c) => { const x = def(c); return x.parts ? 'saat 07:00’den ertesi gün 07:00’ye kadar' : x.s ? `saat ${x.s} ile ${x.e} arası` : ''; };
  const vad = (c) => { const x = def(c); return low(x.t).replace(/ \(.*/, ''); };
  const vardiyaAdi = (c) => (c === '1+2' || c === '2+1' ? '24 saatlik vardiya' : /vardiya/.test(vad(c)) ? vad(c) : `${vad(c)} vardiyası`);
  // 07:00’de, 19:00’da: saatin okunuşuna göre ek
  const de = (s) => { const h = +s.slice(0, 2); return `${s}’${[6, 9, 10, 16, 19, 20, 0].includes(h) ? 'da' : [3, 4, 5, 13, 14, 15, 23].includes(h) ? 'te' : [1, 2, 7, 8, 11, 12, 17, 18, 21, 22].includes(h) ? 'de' : 'te'}`; };
  const R = (t, ozel) => ({ t: gun && gunFark(gun) < 0 ? t.replace(/vardiyan var\b/g, 'vardiyan vardı').replace(/vardiyan yok\b/g, 'vardiyan yoktu').replace(/izinlisin/g, 'izinliydin') : t, ozel: !!ozel });
  const tl = (v) => { const n = Math.round(v); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' lira'; };
  const say = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  if (!Object.keys(days).length) return R('Henüz nöbet çizelgesi eklenmemiş. Uygulamada Vardiya sekmesinden çizelgeni ekle, sonra tekrar sor.');

  // ----- Soruda geçen gün ya da dönem -----
  const ayNo = AY.findIndex((a) => new RegExp(` ${sade(a)}(${'ta|te|da|de|in|un|nin|ayi|ayinda|i|a|e|taki|daki|deki'.split('|').join('|')})? `).test(q));
  let bas = null, son = null, donem = '';
  const hb = add(D0, -((D0.getDay() + 6) % 7)); // bu haftanın pazartesisi
  const gelecek = has(/ (gelecek|onumuzdeki|haftaya|sonraki) /), gecen = has(/ (gecen|onceki|gecmis) /);
  const ayGun = q.match(/ (\d{1,2}) ?(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)/);
  const ayin = q.match(/ ayin (\d{1,2})/) || q.match(/ (\d{1,2}) ?(sinde|inde|unda|undaki|indeki|si|i|u) /);
  const gi = GN.map(sade).map((g, i) => ({ g, i })).sort((a, b) => b.g.length - a.g.length).find(({ g }) => new RegExp(` ${g}(yi|ya|ye|i|a|si|gunu|leri)? `).test(q));
  const kacGun = q.match(/ (\d{1,2}|bir|iki|uc|dort|bes|alti|yedi|on) gun sonra /);
  if (has(/ hafta ?sonu /)) { bas = add(hb, 5 + (gelecek && !has(/ bu /) ? 7 : 0)); son = add(bas, 1); donem = gelecek && !has(/ bu /) ? 'gelecek hafta sonu' : 'bu hafta sonu'; }
  else if (has(/ (obur|oburku|obursu) gun| yarindan sonra| ertesi gun /)) gun = add(D0, 2);
  else if (kacGun) gun = add(D0, { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, on: 10 }[kacGun[1]] || +kacGun[1]);
  else if (has(/ yarin/)) gun = add(D0, 1);
  else if (has(/ (bugun|bu gun|bu aksam|bu gece|simdi|su an)/)) gun = D0;
  else if (has(/ dun /)) gun = add(D0, -1);
  else if (ayGun) { const m = AY.map(sade).indexOf(ayGun[2]); gun = new Date(now.getFullYear(), m, +ayGun[1]); if (gunFark(gun) < -200) gun = new Date(now.getFullYear() + 1, m, +ayGun[1]); }
  else if (gi) { let k = (gi.i - D0.getDay() + 7) % 7; if (gecen) k -= 7; else if (has(/ haftaya | gelecek hafta | onumuzdeki hafta /)) { k = gunFark(add(hb, 7 + ((gi.i + 6) % 7))); } gun = add(D0, k); }
  else if (has(/ haftaya bugun /)) gun = add(D0, 7);
  else if (has(/ haftaya | gelecek hafta| onumuzdeki hafta| sonraki hafta/)) { bas = add(hb, 7); son = add(hb, 13); donem = 'gelecek hafta'; }
  else if (has(/ gecen hafta/)) { bas = add(hb, -7); son = add(hb, -1); donem = 'geçen hafta'; }
  else if (has(/ (bu )?hafta/)) { bas = hb; son = add(hb, 6); donem = 'bu hafta'; }
  else if (ayin && +ayin[1] >= 1 && +ayin[1] <= 31) { gun = new Date(now.getFullYear(), now.getMonth(), +ayin[1]); if (ayNo >= 0) gun = new Date(now.getFullYear(), ayNo, +ayin[1]); else if (has(/ gelecek ay/)) gun = new Date(now.getFullYear(), now.getMonth() + 1, +ayin[1]); }
  else if (ayNo >= 0 || has(/ (bu|gelecek|onumuzdeki|sonraki|gecen|onceki) ay/)) {
    let y = now.getFullYear(), m = ayNo >= 0 ? ayNo : now.getMonth() + (has(/ (gelecek|onumuzdeki|sonraki) ay/) ? 1 : has(/ (gecen|onceki) ay/) ? -1 : 0);
    if (ayNo >= 0 && ayNo - now.getMonth() < -8) y++; else if (ayNo >= 0 && ayNo - now.getMonth() > 8 && !days[`${y}-${p2(m + 1)}-01`]) y--;
    bas = new Date(y, m, 1); son = new Date(bas.getFullYear(), bas.getMonth() + 1, 0); donem = `${AYB[bas.getMonth()]} ayında`;
  } else if (has(/ (bu yil|bu sene|yil boyunca)/)) { bas = new Date(now.getFullYear(), 0, 1); son = new Date(now.getFullYear(), 11, 31); donem = 'bu yıl'; }

  // ----- Dönem özeti -----
  const topla = (a, b) => { const o = { g: 0, n: 0, t3: 0, w: 0, off: 0, izin: 0, bos: 0, top: 0, nd: [], od: [], wd: [] }; for (let d = a; d <= b; d = add(d, 1)) { o.top++; const c = code(d); if (!c) { o.bos++; continue; } const k = def(c).kind; if (k === 'shift') { o.w += def(c).n || 1; o.wd.push(d); if (c === '1' || c === 'OR') o.g++; else if (c === '2') { o.n++; o.nd.push(d); } else if (c === '1+2' || c === '2+1') { o.g++; o.n++; o.nd.push(d); } else if (c === '3') o.t3++; } else { o.od.push(d); if (k === 'off') o.off++; else o.izin++; } } return o; };
  const liste = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' ve ' + l[l.length - 1] : l[0] || '');
  const ayAna = `${now.getFullYear()}-${p2(now.getMonth() + 1)}`;
  const yokMu = (a, b, ad) => { const s = topla(a, b); return s.bos === s.top ? `${ad.charAt(0).toLocaleUpperCase('tr') + ad.slice(1).replace(/ ayında$/, ' ayı')} için çizelge eklenmemiş.` : null; };
  const buyuk = (s) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

  // ----- Ekipten biri soruluyor mu? ("Yarın Mehmet çalışıyor mu") -----
  const kisi = (() => { const seen = {}; for (const k of Object.keys(team)) for (const [n] of team[k]) seen[n] = 1; const W = q.trim().split(' ');
    for (const n of Object.keys(seen)) { const pr = sade(n).split(' '); if (pr[0].length >= 3 && W.some((w) => w === pr[0] || (w.startsWith(pr[0]) && /^(la|le|yla|yle|nin|in|un|i|a|e|ile|da|de)$/.test(w.slice(pr[0].length))))) { const same = Object.keys(seen).filter((x) => sade(x).split(' ')[0] === pr[0]); const full = same.find((x) => sade(x).split(' ').slice(1).every((w) => q.includes(' ' + w))); return { n: full || n, belirsiz: !full && same.length > 1 ? same : null }; } } return null; })();

  // ----- Maaş -----
  if (has(/ (maas|maasim|ucret|para|kazan|kazanc|hakedis|bordro|elime|yatacak)/) && !has(/ (gun kaldi)/)) {
    const pay = (V && V.pay) || {}; let k = ayAna; if (bas) k = `${bas.getFullYear()}-${p2(bas.getMonth() + 1)}`;
    const ad = `${AYB[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
    if (donem === 'bu yıl') { const l = Object.keys(pay).filter((x) => x.slice(0, 4) === String(now.getFullYear())); return l.length ? R(`Bu yıl kayıtlı ${l.length} ayda toplam tahmini net kazancın ${tl(l.reduce((a, x) => a + pay[x], 0))}.`, true) : R('Bu yıl için kayıtlı maaş hesabın yok.', true); }
    return pay[k] != null ? R(`${ad} için tahmini net maaşın ${tl(pay[k])}. Kesin tutar bordronda yazar.`, true) : R(`${ad} için maaş hesabı yok. O ayın çizelgesini ekleyince hesaplanır.`, true);
  }
  // ----- Yıllık izin bakiyesi -----
  if ((has(/ yillik iz/) && !gun) || (has(/ izn?(im|imiz|in)? | iznim | izin /) && has(/ (kaldi|kalan|kalmis|hakkim|hakki|bakiye)/))) {
    const L = V.leave; if (!L) return R('Yıllık izin hakkını henüz girmemişsin. Uygulamada Vardiya bölümündeki yıllık izin ekranından ayarlayabilirsin.');
    const e = new Date(L.end); return R(`${say(L.left)} gün yıllık iznin kaldı. ${say(L.total)} günün ${say(L.used)} gününü kullandın ya da planladın. Hakkın ${e.getDate()} ${AYB[e.getMonth()]} ${e.getFullYear()} tarihinde yenilenir.`);
  }
  // ----- Resmî tatil / bayram -----
  if (has(/ (bayram|resmi tatil|tatil|yilbasi|arife)/) && !gun) {
    const K = Object.keys(hol).sort(), wantR = has(/ ramazan/), wantK = has(/ kurban/);
    let l = K.filter((k) => k >= key(D0)); if (wantR) l = l.filter((k) => /Ramazan/.test(hol[k])); if (wantK) l = l.filter((k) => /Kurban/.test(hol[k])); if (has(/ bayram/)) l = l.filter((k) => /[Bb]ayram/.test(hol[k])); if (has(/ yilbasi/)) l = l.filter((k) => /Yılbaşı/.test(hol[k]));
    if (!l.length) return R('Kayıtlı bir resmî tatil bulamadım.');
    const f = new Date(+l[0].slice(0, 4), +l[0].slice(5, 7) - 1, +l[0].slice(8)), blok = [f]; for (let d = add(f, 1); hol[key(d)] && blok.length < 6; d = add(d, 1)) blok.push(d);
    const ad = hol[l[0]].split(' · ')[0], W = blok.filter((d) => isW(code(d))), bos = blok.every((d) => !code(d));
    const ne = `${ad}, ${f.getDate()} ${AYB[f.getMonth()]} ${GNB[f.getDay()]}${gunFark(f) > 0 ? `, ${gunFark(f)} gün sonra` : ', bugün'}.`;
    return R(`${ne} ${bos ? 'O günlerin çizelgesi henüz eklenmemiş.' : W.length ? `O günlerde çalışıyorsun: ${liste(W.map((d) => `${d.getDate()} ${AYB[d.getMonth()]} ${vad(code(d))}`))}.` : 'O günlerde vardiyan yok.'}`);
  }
  // ----- Ekipten biri -----
  if (kisi && !has(/ kimler| kiminle| ekip/)) {
    if (kisi.belirsiz) return R(`Ekipte bu adla ${kisi.belirsiz.length} kişi var: ${liste(kisi.belirsiz)}. Soyadıyla birlikte sorar mısın?`);
    const d = gun || D0, l = team[key(d)]; if (!l) return R(`${buyuk(adi(d))} için ekip çizelgesi yok.`);
    const x = l.find(([n]) => n === kisi.n), c = x && x[1]; const ben = code(d);
    if (!c) return R(`${kisi.n} için ${adi(d)} çizelgede bir kayıt yok.`);
    return R(isW(c) ? `Evet, ${kisi.n} ${adi(d)} çalışıyor: ${vad(c)}, ${saat(c)}.${isW(ben) && ben === c ? ' Aynı vardiyadasınız.' : ''}` : `Hayır, ${kisi.n} ${adi(d)} çalışmıyor, ${def(c).kind === 'off' ? 'izinli' : low(def(c).t)}.`);
  }
  // ----- Kimlerle çalışıyorum -----
  if (has(/ (kim|kimler|kimlerle|kiminle|kimle|ekip|ekibim|ekipte|arkadas)/)) {
    const d = gun || (isW(code(D0)) ? D0 : (() => { for (let k = 1; k < 40; k++) if (isW(code(add(D0, k)))) return add(D0, k); return D0; })());
    const c = code(d); if (!c) return R(`${buyuk(adi(d))} için çizelgede bir kayıt yok.`);
    if (!isW(c)) return R(`${buyuk(adi(d))} çalışmıyorsun, ${def(c).kind === 'off' ? 'izinlisin' : low(def(c).t)}.`);
    const l = (team[key(d)] || []).filter((x) => x[2]).map((x) => x[0]); return R(l.length ? `${buyuk(adi(d))} ${vad(c)} vardiyasında ${l.length} kişiyle çalışıyorsun: ${liste(l)}.` : `${buyuk(adi(d))} için ekip listesi yok.`);
  }
  // ----- Sıradaki vardiya / izin / gece -----
  const bul = (f, from) => { for (let k = from; k < 120; k++) if (f(code(add(D0, k)))) return add(D0, k); return null; };
  const sirada = has(/ (siradaki|sonraki|ilk|en yakin)/) || (has(/ ne zaman| kac gun (kaldi|var|sonra)| hangi gun/) && !gun && !bas);
  if (sirada && !has(/ (gelecek|onumuzdeki|sonraki) (ay|hafta)/)) {
    if (has(/ (izin|iznim|izinli|off|tatil|bos gun|dinlen)/)) { const d = bul((c) => c && !isW(c), 1); if (!d) return R('Çizelgende yaklaşan bir izin günü görünmüyor.'); let n = 1; while (code(add(d, n)) && !isW(code(add(d, n)))) n++; return R(`Sıradaki iznin ${adi(d)}${gunFark(d) > 2 ? `, ${gunFark(d)} gün sonra` : ''}.${n > 1 ? ` ${n} gün üst üste çalışmıyorsun.` : ''}`); }
    const f = has(/ gece/) ? (c) => c === '2' || c === '1+2' || c === '2+1' : has(/ gunduz/) ? (c) => c === '1' || c === '3' || c === 'OR' || c === '1+2' : isW;
    const c0 = code(D0), hm = (s) => +s.slice(0, 2) * 60 + +s.slice(3), nowM = now.getHours() * 60 + now.getMinutes();
    const from = c0 && f(c0) && def(c0).s && hm(def(c0).s) > nowM ? 0 : 1, d = bul(f, from); if (!d) return R(`Çizelgende yaklaşan ${has(/ gece/) ? 'gece vardiyası' : has(/ gunduz/) ? 'gündüz vardiyası' : 'vardiya'} görünmüyor.`);
    return R(`Sıradaki ${has(/ gece/) ? 'gece vardiyan' : has(/ gunduz/) ? 'gündüz vardiyan' : 'vardiyan'} ${adi(d)}${gunFark(d) > 2 ? `, ${gunFark(d)} gün sonra` : ''}: ${vad(code(d))}, ${saat(code(d))}.`);
  }
  // ----- Dönem soruları (hafta, ay, yıl; "kaç gece" dönem söylenmezse bu ay) -----
  const kac = has(/ kac (gun|gece|gunduz|vardiya|izin|off|kere|kez|tane|saat)| kac /) && !has(/ kacta | saat kac/);
  if (!gun && !bas && kac) { bas = new Date(now.getFullYear(), now.getMonth(), 1); son = new Date(now.getFullYear(), now.getMonth() + 1, 0); donem = `${AYB[bas.getMonth()]} ayında`; }
  if (bas) {
    const y = yokMu(bas, son, donem); if (y) return R(y); const s = topla(bas, son), ad = buyuk(donem);
    if (has(/ gece/)) return R(s.n ? `${ad} ${s.n} gece vardiyan var${s.nd.length <= 10 ? `: ${liste(s.nd.map((d) => (son - bas < 8 * 864e5 ? GNB[d.getDay()] : String(d.getDate()))))}${son - bas < 8 * 864e5 ? '' : ' ' + AYB[bas.getMonth()]}` : ''}.` : `${ad} gece vardiyan yok.`);
    if (has(/ gunduz/)) return R(`${ad} ${s.g + s.t3 ? `${s.g + s.t3} gündüz vardiyan var` : 'gündüz vardiyan yok'}.`);
    if (has(/ (izin|iznim|izinli|off|tatil|bos)/)) { const n = s.od.length; return R(n ? `${ad} ${n} gün izinlisin${n <= 10 ? `: ${liste(s.od.map((d) => (son - bas < 8 * 864e5 ? GNB[d.getDay()] : String(d.getDate()))))}${son - bas < 8 * 864e5 ? '' : ' ' + AYB[bas.getMonth()]}` : ''}.` : `${ad} izin günün yok.`); }
    if (son - bas < 8 * 864e5) { const P = []; for (let d = bas; d <= son; d = add(d, 1)) { const c = code(d); P.push(`${GNB[d.getDay()]} ${c ? (isW(c) ? vad(c) : def(c).kind === 'off' ? 'izinli' : low(def(c).t)) : 'boş'}`); }
      return R(`${has(/ (mi|miyim|muyum|mu) /) ? (s.wd.length ? 'Evet. ' : 'Hayır. ') : ''}${ad} ${s.w ? `${s.w} vardiyan var` : 'vardiyan yok'}. ${P.join(', ')}.`); }
    return R(`${ad} ${s.w} vardiyan var: ${[s.g ? `${s.g} gündüz` : '', s.n ? `${s.n} gece` : '', s.t3 ? `${s.t3} sabit gündüz` : ''].filter(Boolean).join(', ')}. ${s.od.length} gün izinlisin.${s.bos ? ` ${s.bos} günün kaydı boş.` : ''}`);
  }
  // ----- Tek gün -----
  const gunSoru = gun || has(/ (vardiya|nobet|calis|is |ise |izin|mesai|kacta|saat|gece|gunduz|musait|bos )/);
  if (gunSoru) {
    const d = gun || D0, c = code(d), A = adi(d), B = buyuk(A);
    // dün geceden süren vardiya ("şu an vardiyada mıyım", "kaçta çıkıyorum")
    if (has(/ (kacta|saat kac|ne zaman) .*(cik|bit|sona)| (cik|bit)\w* .*(kacta|ne zaman)/)) {
      const o = code(add(D0, -1)), c0 = !gun && o && /2/.test(o) && isW(o) && now.getHours() < 7 ? o : c, x = def(c0);
      if (!isW(c0)) return R(`${B} vardiyan yok.`); return R(`${c0 === c ? B : 'Bu sabah'} saat ${de(x.parts ? '07:00' : x.e)} çıkıyorsun${c0 === c && (x.parts || x.e <= x.s) ? ', ertesi sabah' : ''}.`);
    }
    if (!c) return R(`${B} için çizelgede bir kayıt yok.`);
    const evetHayir = !has(/ gece mi gunduz mu | gunduz mu gece mi /) && has(/ (mi|miyim|muyum|mu|miyiz|musait) /) || has(/ varmi | (miyim|muyum)/), h = hol[key(d)] ? ` ${B} ${hol[key(d)].split(' · ')[0]}.` : '';
    const wd = `${vardiyaAdi(c)}`.replace(/vardiyası$/, 'vardiyan').replace(/vardiya$/, 'vardiyan');
    if (has(/ (izin|iznim|izinli|off|tatil|bos |musait)/)) return R(isW(c) ? `${evetHayir ? 'Hayır, ' : ''}${evetHayir ? A : B} izinli değilsin. ${buyuk(wd)} var, ${saat(c)}.${h}` : `${evetHayir ? 'Evet, ' : ''}${evetHayir ? A : B} izinlisin${def(c).kind === 'off' ? '' : `: ${low(def(c).t)}`}.${h}`);
    if (has(/ gece/) && evetHayir && !has(/ bu gece/)) { const g = c === '2' || c === '1+2' || c === '2+1'; return R(g ? `Evet, ${A} gece vardiyan var, ${saat(c)}.${h}` : `Hayır, ${A} gece vardiyan yok. ${isW(c) ? `${buyuk(wd)} var, ${saat(c)}.` : 'İzinlisin.'}${h}`); }
    if (has(/ gunduz/) && evetHayir) { const g = c !== '2' && isW(c); return R(g ? `Evet, ${A} ${wd} var, ${saat(c)}.${h}` : `Hayır, ${A} gündüz vardiyan yok. ${isW(c) ? `${buyuk(wd)} var, ${saat(c)}.` : 'İzinlisin.'}${h}`); }
    if (isW(c)) return R(`${evetHayir ? `Evet, ${A}` : B} ${wd} var, ${saat(c)}.${h}`);
    return R(`${evetHayir ? `Hayır, ${A}` : B} vardiyan yok, ${def(c).kind === 'off' ? 'izinlisin' : low(def(c).t)}.${h}`);
  }
  return R('Bunu anlayamadım. Şunları sorabilirsin: yarın vardiyam var mı, cuma izinli miyim, sıradaki gece vardiyam ne zaman, yarın kimlerle çalışıyorum, bu ay kaç vardiyam var, kaç gün yıllık iznim kaldı, bu ay maaşım ne kadar.');
}
if (typeof module !== 'undefined') module.exports = siriCevap;
