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
  // Siri sayıyı yazıyla verebilir: "ayın yirmi beşinde", "otuz bir aralık", "on ocak"
  const BIR = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 }, ON = { on: 10, yirmi: 20, otuz: 30 }, EK = '(sinde|sinda|inde|unda|undaki|indeki|sindeki|inci|uncu|nci|ncu|si|i|u)?';
  const rakam = (t) => t.replace(new RegExp(` (on|yirmi|otuz) ?(bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)${EK}(?= )`, 'g'), (_, a, b, e) => ` ${ON[a] + BIR[b]}${e ? ' ' + e : ''}`)
    .replace(new RegExp(`( ayin) (bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz)${EK}(?= )`, 'g'), (_, a, b, e) => `${a} ${BIR[b] || ON[b]}${e ? ' ' + e : ''}`)
    .replace(/ (bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz|on|yirmi|otuz)(?= (ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik))/g, (_, b) => ` ${BIR[b] || ON[b]}`);
  const q = rakam(' ' + sade(soru) + ' '), has = (re) => re.test(q);
  const GECE = / gece(?!n )/, GUNDUZ = / (gunduz|sabahci|sabah vardiya)/, IZ = / (izin|izne|izni|iznim|off |of |tatil|bos |bosum|bosta|dinlen|musait)/;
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
  const gi = GN.map(sade).map((g, i) => ({ g, i })).sort((a, b) => b.g.length - a.g.length).find(({ g }) => new RegExp(` ${g}(yi|ya|ye|i|a|si|gunu|leri|den|dan|de|da|nin|ye|ki)? `).test(q));
  const kacGun = q.match(/ (\d{1,2}|bir|iki|uc|dort|bes|alti|yedi|on) gun sonra /);
  if (has(/ haftaya bugun /)) gun = add(D0, 7);
  else if (has(/ haftaya yarin /)) gun = add(D0, 8);
  else if (has(/ (obur|oburku) hafta | iki hafta sonra /)) { bas = add(hb, 14); son = add(hb, 20); donem = 'öbür hafta'; }
  else if (has(/ hafta ?sonu /)) { bas = add(hb, 5 + (gelecek && !has(/ bu /) ? 7 : 0)); son = add(bas, 1); donem = gelecek && !has(/ bu /) ? 'gelecek hafta sonu' : 'bu hafta sonu'; }
  else if (has(/ (obur|oburku|obursu) gun| yarindan sonra| ertesi gun /)) gun = add(D0, 2);
  else if (kacGun) gun = add(D0, { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, on: 10 }[kacGun[1]] || +kacGun[1]);
  else if (has(/ yarin/)) gun = add(D0, 1);
  else if (has(/ (bugun|bu gun|bu aksam|bu gece|bu sabah|simdi|su an)/)) gun = D0;
  else if (has(/ dun /)) gun = add(D0, -1);
  else if (ayGun) { const m = AY.map(sade).indexOf(ayGun[2]); gun = new Date(now.getFullYear(), m, +ayGun[1]); if (gunFark(gun) < -200) gun = new Date(now.getFullYear() + 1, m, +ayGun[1]); }
  else if (gi) { let k = (gi.i - D0.getDay() + 7) % 7; if (gecen) k -= 7; else if (has(/ haftaya | gelecek hafta | onumuzdeki hafta /)) { k = gunFark(add(hb, 7 + ((gi.i + 6) % 7))); } gun = add(D0, k); }
  else if (has(/ haftaya | gelecek hafta| onumuzdeki hafta| sonraki hafta/)) { bas = add(hb, 7); son = add(hb, 13); donem = 'gelecek hafta'; }
  else if (has(/ gecen hafta/)) { bas = add(hb, -7); son = add(hb, -1); donem = 'geçen hafta'; }
  else if (has(/ (bu )?hafta/)) { bas = hb; son = add(hb, 6); donem = 'bu hafta'; }
  else if (ayin && +ayin[1] >= 1 && +ayin[1] <= 31) { gun = new Date(now.getFullYear(), now.getMonth(), +ayin[1]); if (ayNo >= 0) gun = new Date(now.getFullYear(), ayNo, +ayin[1]); else if (has(/ gelecek ay/)) gun = new Date(now.getFullYear(), now.getMonth() + 1, +ayin[1]); }
  else if (ayNo >= 0 || has(/ (bu|gelecek|onumuzdeki|sonraki|gecen|onceki) ay/)) {
    let y = now.getFullYear(), m = ayNo >= 0 ? ayNo : now.getMonth() + (has(/ (gelecek|onumuzdeki|sonraki) ay/) ? 1 : has(/ (gecen|onceki) ay/) ? -1 : 0);
    if (ayNo >= 0 && ayNo - now.getMonth() < -8) y++; else if (ayNo >= 0 && ayNo - now.getMonth() > 8 && !days[`${y}-${p2(m + 1)}-01`]) y--;
    bas = new Date(y, m, 1); son = new Date(bas.getFullYear(), bas.getMonth() + 1, 0); donem = `${AYB[bas.getMonth()]} ayında`;
  } else if (has(/ (bu yil|bu sene|yil boyunca)/)) { bas = new Date(now.getFullYear(), 0, 1); son = new Date(now.getFullYear(), 11, 31); donem = 'bu yıl'; }

  // ----- Şu anki durum: süren vardiya, bugünkü vardiya bitti mi, sıradaki vardiya ve izin -----
  const dkOf = (s) => +s.slice(0, 2) * 60 + +s.slice(3), nowD = now.getHours() * 60 + now.getMinutes();
  const sure = (d) => { const c = code(d), x = def(c); if (!isW(c) || !x.s) return null; const b = dkOf(x.s); let e = dkOf(x.e); if (x.parts) e = b + 1440; else if (e <= b) e += 1440; const t = (k) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, k); return { d, c, b: t(b), e: t(e) }; };
  const cur = [add(D0, -1), D0].map(sure).find((x) => x && x.b <= now && x.e > now) || null;
  const bitti = (() => { const x = sure(D0); return !!x && x.e <= now; })();
  const ileri = (f, from) => { for (let k = from; k < 120; k++) if (f(code(add(D0, k)))) return add(D0, k); return null; };
  const sirVar = () => { for (let k = 0; k < 120; k++) { const x = sure(add(D0, k)); if (x && x.b > now) return x; } return null; };
  const kalan = (ms) => { const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60), g = Math.floor(h / 24); return g >= 2 ? `${g} gün${h % 24 ? ` ${h % 24} saat` : ''}` : h ? `${h} saat${m % 60 ? ` ${m % 60} dakika` : ''}` : `${m} dakika`; };
  const sirT = () => { const n = sirVar(); return n ? `Sıradaki vardiyan ${adi(n.d)} ${vad(n.c)}, ${saat(n.c)}.` : 'Çizelgende yaklaşan vardiya görünmüyor.'; };
  const izT = () => { const d = ileri((c) => c && !isW(c), 1); return d ? `Sıradaki iznin ${adi(d)}.` : ''; };
  const curT = () => `Şu an ${vardiyaAdi(cur.c)}ndasın, ${de(def(cur.c).parts ? '07:00' : def(cur.c).e)} bitiyor.`;
  const benD = () => (cur ? cur.d : bitti ? add(D0, 1) : D0); // gün söylenmeyen soruda kastedilen gün

  if (has(/ (tesekkur|sag ?ol|eyvallah|iptal|vazgec|tamam)/) && q.trim().split(' ').length <= 3) return R('Rica ederim, iyi nöbetler.');
  if (has(/ (merhaba|selam|naber|gunaydin|iyi aksamlar)/) && q.trim().split(' ').length <= 3) return R(`Merhaba. ${cur ? curT() + ' ' : ''}${sirT()}`);
  // kısayolun genel cevabı: hem vardiya hem izin söylenir, soru hangisi olursa olsun doğru kalır
  if (has(/ genel durumum /)) return R([cur ? curT() : isW(code(D0)) && bitti ? 'Bugünkü vardiyan bitti.' : code(D0) && !isW(code(D0)) ? `Bugün ${def(code(D0)).kind === 'off' ? 'izinlisin' : low(def(code(D0)).t)}.` : '', sirT(), izT()].filter(Boolean).join(' '));

  // ----- Dönem özeti -----
  const topla = (a, b) => { const o = { g: 0, n: 0, t3: 0, w: 0, off: 0, izin: 0, bos: 0, top: 0, nd: [], od: [], wd: [] }; for (let d = a; d <= b; d = add(d, 1)) { o.top++; const c = code(d); if (!c) { o.bos++; continue; } const k = def(c).kind; if (k === 'shift') { o.w += def(c).n || 1; o.wd.push(d); if (c === '1' || c === 'OR') o.g++; else if (c === '2') { o.n++; o.nd.push(d); } else if (c === '1+2' || c === '2+1') { o.g++; o.n++; o.nd.push(d); } else if (c === '3') o.t3++; } else { o.od.push(d); if (k === 'off') o.off++; else o.izin++; } } return o; };
  const liste = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' ve ' + l[l.length - 1] : l[0] || '');
  const ayAna = `${now.getFullYear()}-${p2(now.getMonth() + 1)}`;
  const yokMu = (a, b, ad) => { const s = topla(a, b); return s.bos === s.top ? `${ad.charAt(0).toLocaleUpperCase('tr') + ad.slice(1).replace(/ ayında$/, ' ayı')} için çizelge eklenmemiş.` : null; };
  const buyuk = (s) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

  // ----- Ekipten biri soruluyor mu? ("Yarın Mehmet çalışıyor mu") -----
  const kisi = (() => { const seen = {}; for (const k of Object.keys(team)) for (const [n] of team[k]) seen[n] = 1; const W = q.trim().split(' ');
    for (const n of Object.keys(seen)) { const pr = sade(n).split(' '); if (pr[0].length >= 3 && W.some((w) => w === pr[0] || (w.startsWith(pr[0]) && /^(la|le|yla|yle|nin|in|un|i|a|e|ile|da|de)$/.test(w.slice(pr[0].length))))) { const same = Object.keys(seen).filter((x) => sade(x).split(' ')[0] === pr[0]); const full = same.find((x) => sade(x).split(' ').slice(1).every((w) => q.includes(' ' + w))); return { n: full || n, belirsiz: !full && same.length > 1 ? same : null }; } } return null; })();

  // ----- Fazla mesai ve sayılan saat -----
  if (has(/ mesai/) && !gun && !has(/ (ucret|para|kazan)/) && has(/ (kac|ne kadar|toplam|var|saat)/)) {
    const k = bas ? `${bas.getFullYear()}-${p2(bas.getMonth() + 1)}` : ayAna, m = ((V && V.fm) || {})[k], ad = AYB[+k.slice(5) - 1];
    return R(m ? `${ad} ayında tahmini fazla mesain ${say(m.fm)} saat.` : `${ad} ayı için mesai hesabı yok.`);
  }
  // ----- Maaş -----
  if (has(/ (maas|maasim)/) && has(/ (ne zaman|hangi gun|kac gun)/)) return R('Maaşın hangi gün yatacağını bilmiyorum; uygulamada yalnız tutarı hesaplanıyor.');
  if ((has(/ (maas|maasim|ucret|para|kazan|kazanc|hakedis|bordro|elime|yatacak)/) || (has(/ (ne kadar|kac lira|kac)/) && has(/ (alacag|alacam|alicam|alirim|aliyorum|yatar)/) && !has(IZ))) && !has(/ (gun kaldi)/)) {
    const pay = (V && V.pay) || {}; let k = ayAna; if (bas) k = `${bas.getFullYear()}-${p2(bas.getMonth() + 1)}`;
    const ad = `${AYB[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
    if (donem === 'bu yıl') { const l = Object.keys(pay).filter((x) => x.slice(0, 4) === String(now.getFullYear())); return l.length ? R(`Bu yıl kayıtlı ${l.length} ayda toplam tahmini net kazancın ${tl(l.reduce((a, x) => a + pay[x], 0))}.`, true) : R('Bu yıl için kayıtlı maaş hesabın yok.', true); }
    return pay[k] != null ? R(`${ad} için tahmini net maaşın ${tl(pay[k])}. Kesin tutar bordronda yazar.`, true) : R(`${ad} için maaş hesabı yok. O ayın çizelgesini ekleyince hesaplanır.`, true);
  }
  // ----- Yıllık izin bakiyesi -----
  if ((has(/ yillik iz/) && !gun) || has(/ yenilen/) || (!gun && !bas && has(/ kac (gun )?(iznim|izin hak|izin gunum)/) && !has(/ sonra/)) || (has(/ izn?(im|imiz|in)? | iznim | izin /) && has(/ (kaldi|kalan|kalmis|hakkim|hakki|bakiye)/) && !has(/ izne /) && !bas)) {
    const L = V.leave; if (!L) return R('Yıllık izin hakkını henüz girmemişsin. Uygulamada Vardiya bölümündeki yıllık izin ekranından ayarlayabilirsin.');
    const e = new Date(L.end); return R(`${say(L.left)} gün yıllık iznin kaldı. ${say(L.total)} günün ${say(L.used)} gününü kullandın ya da planladın. Hakkın ${e.getDate()} ${AYB[e.getMonth()]} ${e.getFullYear()} tarihinde yenilenir.`);
  }
  // ----- Resmî tatil / bayram -----
  if (has(/ (bayram|resmi tatil|tatil|yilbasi|arife)/) && !gun) {
    const K = Object.keys(hol).sort(), wantR = has(/ ramazan/), wantK = has(/ kurban/);
    let l = K.filter((k) => k >= key(D0)); if (wantR) l = l.filter((k) => /Ramazan/.test(hol[k])); if (wantK) l = l.filter((k) => /Kurban/.test(hol[k])); if (has(/ bayram/)) l = l.filter((k) => /[Bb]ayram/.test(hol[k])); if (has(/ yilbasi/)) l = l.filter((k) => /Yılbaşı/.test(hol[k]));
    if (!l.length) return R('Kayıtlı bir resmî tatil bulamadım.');
    const f = new Date(+l[0].slice(0, 4), +l[0].slice(5, 7) - 1, +l[0].slice(8)), blok = [f]; for (let d = add(f, 1); hol[key(d)] && blok.length < 6; d = add(d, 1)) blok.push(d);
    const ilk = /arife/.test(hol[l[0]]) && blok[1] ? blok[1] : null; // bayram arifesiyle değil, birinci günüyle söylenir
    const ad = hol[ilk ? key(ilk) : l[0]].split(' · ')[0].replace(/ 1\. gün.*/, ''), W = blok.filter((d) => isW(code(d))), bos = blok.every((d) => !code(d));
    const f1 = ilk || f, ne = `${ad}, ${f1.getDate()} ${AYB[f1.getMonth()]} ${GNB[f1.getDay()]}${gunFark(f1) > 0 ? `, ${gunFark(f1)} gün sonra` : ', bugün'}.${ilk ? ' Bir gün öncesi arife.' : ''}`;
    return R(`${ne} ${bos ? 'O günlerin çizelgesi henüz eklenmemiş.' : W.length ? `O günlerde çalışıyorsun: ${liste(W.map((d) => `${d.getDate()} ${AYB[d.getMonth()]} ${vad(code(d))}`))}.` : 'O günlerde vardiyan yok.'}`);
  }
  // ----- Ekipten biri -----
  if (kisi && !has(/ kimler| kiminle| ekip/)) {
    if (kisi.belirsiz) return R(`Ekipte bu adla ${kisi.belirsiz.length} kişi var: ${liste(kisi.belirsiz)}. Soyadıyla birlikte sorar mısın?`);
    if (!gun && has(/ (ne zaman|hangi gun)/)) {
      const izS = has(IZ); for (let k = 0; k < 62; k++) { const x = (team[key(add(D0, k))] || []).find(([n]) => n === kisi.n); if (x && x[1] && isW(x[1]) !== izS) return R(`${kisi.n} ${adi(add(D0, k))} ${izS ? 'izinli' : `çalışıyor: ${vad(x[1])}, ${saat(x[1])}`}.`); }
      return R(`${kisi.n} için yaklaşan bir ${izS ? 'izin' : 'vardiya'} görünmüyor.`);
    }
    const d = gun || benD(), l = team[key(d)]; if (!l) return R(`${buyuk(adi(d))} için ekip çizelgesi yok.`);
    const x = l.find(([n]) => n === kisi.n), c = x && x[1]; const ben = code(d);
    if (!c) return R(`${kisi.n} için ${adi(d)} çizelgede bir kayıt yok.`);
    const eH = has(/ (mi|mu|var) /), izS = has(IZ), on = (e) => (eH ? (e ? 'Evet, ' : 'Hayır, ') : '');
    return R(isW(c) ? `${on(!izS)}${kisi.n} ${adi(d)} çalışıyor: ${vad(c)}, ${saat(c)}.${isW(ben) && ben === c ? ' Aynı vardiyadasınız.' : ''}` : `${on(izS)}${kisi.n} ${adi(d)} çalışmıyor, ${def(c).kind === 'off' ? 'izinli' : low(def(c).t)}.`);
  }
  // ----- Kimlerle çalışıyorum -----
  if (has(/ (kim|kimler|kimlerle|kiminle|kimle|ekip|ekibim|ekipte|arkadas|amir|sef )/)) {
    const d = gun || (cur ? cur.d : (sirVar() || { d: D0 }).d);
    const c = code(d); if (!c) return R(`${buyuk(adi(d))} için çizelgede bir kayıt yok.`);
    if (!isW(c)) return R(`${buyuk(adi(d))} çalışmıyorsun, ${def(c).kind === 'off' ? 'izinlisin' : low(def(c).t)}.`);
    if (has(/ (amir|sef)/)) { const a = (team[key(d)] || []).filter((x) => x[2] && /amir|şef/i.test(x[3] || '')).map((x) => x[0]); return R(a.length ? `${buyuk(adi(d))} vardiya amirin ${liste(a)}.` : `${buyuk(adi(d))} için çizelgede vardiya amiri görünmüyor.`); }
    const l = (team[key(d)] || []).filter((x) => x[2]).map((x) => x[0]); return R(l.length ? `${cur && gunFark(cur.d) === gunFark(d) ? 'Şu an' : buyuk(adi(d))} ${vad(c)} vardiyasında ${l.length} kişiyle ${gunFark(d) === 0 && bitti ? 'çalıştın' : 'çalışıyorsun'}: ${liste(l)}.` : `${buyuk(adi(d))} için ekip listesi yok.`);
  }
  // ----- Vardiyanın bitişi ve kalan süre -----
  const cikis = has(/ (cik|bit|sona er)/) && has(/ (kacta|saat kac|ne zaman|ne kadar|kac saat|kaldi)/);
  if (cikis && !gun && !bas) { if (cur) return R(`${curT()} ${kalan(cur.e - now)} kaldı.`); if (bitti && has(/ bugun/)) return R('Bugünkü vardiyan bitti.'); const n = sirVar(); return R(n ? `Şu an vardiyada değilsin. Sıradaki vardiyan ${adi(n.d)} ${vad(n.c)}; saat ${de(def(n.c).parts ? '07:00' : def(n.c).e)} çıkıyorsun.` : sirT()); }
  if (!gun && !bas && !has(IZ) && has(/ (kac saat|ne kadar|kac dakika)/) && has(/ (kaldi|var|sonra)/) && has(/ (vardiya|nobet|is|ise|mesai)/)) { const n = sirVar(); return R(n ? `${kalan(n.b - now)} kaldı. ${sirT()}` : sirT()); }
  // ----- Sıradaki vardiya / izin / gece -----
  const bul = (f, from) => { for (let k = from; k < 120; k++) if (f(code(add(D0, k)))) return add(D0, k); return null; };
  const sirada = has(/ (siradaki|sonraki|ilk|en yakin)/) || (has(/ ne zaman| kac gun (kaldi|var|sonra)| hangi gun/) && !gun && !bas && !has(/ bu ay/));
  if (sirada && !has(/ (gelecek|onumuzdeki|sonraki) (ay|hafta)/)) {
    if (has(IZ)) { const d = bul((c) => c && !isW(c), 1); if (!d) return R('Çizelgende yaklaşan bir izin günü görünmüyor.'); let n = 1; while (code(add(d, n)) && !isW(code(add(d, n)))) n++; return R(`Sıradaki iznin ${adi(d)}${gunFark(d) > 2 ? `, ${gunFark(d)} gün sonra` : ''}.${n > 1 ? ` ${n} gün üst üste çalışmıyorsun.` : ''}`); }
    const f = has(GECE) ? (c) => c === '2' || c === '1+2' || c === '2+1' : has(GUNDUZ) ? (c) => c === '1' || c === '3' || c === 'OR' || c === '1+2' : isW;
    const c0 = code(D0), hm = (s) => +s.slice(0, 2) * 60 + +s.slice(3), nowM = now.getHours() * 60 + now.getMinutes();
    const from = c0 && f(c0) && def(c0).s && hm(def(c0).s) > nowM ? 0 : 1, d = bul(f, from); if (!d) return R(`Çizelgende yaklaşan ${has(GECE) ? 'gece vardiyası' : has(GUNDUZ) ? 'gündüz vardiyası' : 'vardiya'} görünmüyor.`);
    return R(`Sıradaki ${has(GECE) ? 'gece vardiyan' : has(GUNDUZ) ? 'gündüz vardiyan' : 'vardiyan'} ${adi(d)}${gunFark(d) > 2 ? `, ${gunFark(d)} gün sonra` : ''}${has(GECE) || has(GUNDUZ) ? '' : `: ${vad(code(d))}`}, ${saat(code(d))}.`);
  }
  // ----- Dönem soruları (hafta, ay, yıl; "kaç gece" dönem söylenmezse bu ay) -----
  const kac = has(/ kac (gun|gece|gunduz|vardiya|izin|off|kere|kez|tane|saat)| kac /) && !has(/ kacta | saat kac/);
  if (!gun && !bas && kac) { bas = new Date(now.getFullYear(), now.getMonth(), 1); son = new Date(now.getFullYear(), now.getMonth() + 1, 0); donem = `${AYB[bas.getMonth()]} ayında`; }
  if (bas) {
    const y = yokMu(bas, son, donem); if (y) return R(y); let ad = buyuk(donem);
    const kaldiS = has(/ (kaldi|kalan)/) && son >= D0 && bas <= D0, yaptiS = has(/ (calistim|calismisim|tuttum|yaptim)/) && son >= D0 && bas <= D0;
    if (kaldiS && has(/ kac gun kaldi /) && !has(/ (vardiya|nobet|calis)/) && !has(IZ)) return R(`${ad.replace(/ ayında$/, ' ayının')} bitmesine ${gunFark(son)} gün kaldı.`);
    if (kaldiS) { bas = sure(D0) && sure(D0).b > now ? D0 : add(D0, 1); ad = `${ad} bundan sonra`; } else if (yaptiS) { son = isW(code(D0)) && !bitti ? add(D0, -1) : D0; ad = `${ad} bugüne kadar`; }
    if (bas > son) return R(`${ad} vardiyan yok.`);
    const s = topla(bas, son), vr = yaptiS || son < D0 ? 'vardiya çalıştın' : 'vardiyan var';
    if (has(/ kac saat/) && !has(IZ)) { const w = s.wd.reduce((a, d) => a + (def(code(d)).n || 1), 0); return R(`${ad} ${w} ${vr}, molalar düşünce ${say(w * 11)} saat.`); }
    if (has(GECE)) return R(s.n ? `${ad} ${s.n} gece ${vr}${s.nd.length <= 10 ? `: ${liste(s.nd.map((d) => (son - bas < 8 * 864e5 ? GNB[d.getDay()] : String(d.getDate()))))}${son - bas < 8 * 864e5 ? '' : ' ' + AYB[bas.getMonth()]}` : ''}.` : `${ad} gece vardiyan yok.`);
    if (has(GUNDUZ)) return R(`${ad} ${s.g + s.t3 ? `${s.g + s.t3} gündüz ${vr}` : 'gündüz vardiyan yok'}.`);
    if (has(IZ)) { const n = s.od.length; return R(n ? `${ad} ${n} gün izinlisin${n <= 10 ? `: ${liste(s.od.map((d) => (son - bas < 8 * 864e5 ? GNB[d.getDay()] : String(d.getDate()))))}${son - bas < 8 * 864e5 ? '' : ' ' + AYB[bas.getMonth()]}` : ''}.` : `${ad} izin günün yok.`); }
    if (son - bas < 8 * 864e5) { const P = [], kyt = []; for (let d = bas; d <= son; d = add(d, 1)) { const c = code(d); if (c) P.push(`${GNB[d.getDay()]} ${isW(c) ? vad(c) : def(c).kind === 'off' ? 'izinli' : low(def(c).t)}`); else kyt.push(GNB[d.getDay()]); }
      return R(`${has(/ (mi|miyim|muyum|mu) /) ? (s.wd.length ? 'Evet. ' : 'Hayır. ') : ''}${ad} ${s.w ? `${s.w} ${vr}` : 'vardiyan yok'}. ${P.join(', ')}.${kyt.length ? ` ${liste(kyt)} için çizelge yok.` : ''}`); }
    return R(!s.w ? `${ad} vardiyan yok. ${s.od.length} gün izinlisin.` : `${ad} ${s.w} ${vr}: ${[s.g ? `${s.g} gündüz` : '', s.n ? `${s.n} gece` : '', s.t3 ? `${s.t3} sabit gündüz` : ''].filter(Boolean).join(', ')}. ${s.od.length} gün izinlisin.${s.bos ? ` ${s.bos} günün kaydı boş.` : ''}`);
  }
  // ----- Tek gün -----
  const gunSoru = gun || has(/ (vardiya|nobet|calis|is |ise |izin|mesai|kacta|saat|gece|gunduz|musait|bos )/);
  if (gunSoru) {
    const d = gun || benD(), c = code(d), A = adi(d), B = buyuk(A), bugunMu = gunFark(d) === 0, aksam = has(/ (aksam|gece(?!n ))/) && !has(/ gece mi gunduz mu | gunduz mu gece mi /);
    // bugün için vardiyanın sürdüğü ya da bittiği de söylenir
    if (cur && !(aksam && bugunMu && !/2/.test(cur.c)) && (!gun || bugunMu || (gunFark(cur.d) === gunFark(d))) && !has(/ (cik|bit)/) && (!isW(c) || gunFark(cur.d) === gunFark(d) || !gun)) return R(`${has(IZ) && has(/ (mi|miyim|muyum|mu) /) ? 'Hayır. ' : ''}${curT()}`);
    if (gun && bugunMu && bitti && !aksam) return R(`Bugünkü ${vardiyaAdi(c).replace(/vardiyası$/, 'vardiyan').replace(/vardiya$/, 'vardiyan')} ${de(def(c).e)} bitti. ${sirT()}`);
    if (gun && aksam && c && has(/ (mi|miyim|muyum|mu|musait|var) /) && !has(/ (cik|bit|kim)/)) {
      const g = /2/.test(c) && isW(c), iz = has(IZ), ne = has(/ aksam/) ? `${A === 'bugün' ? 'bu' : A} akşam` : A === 'bugün' ? 'bu gece' : `${A} gece`;
      return R(g ? `${iz ? 'Hayır' : 'Evet'}, ${ne} vardiyan var, ${saat(c)}.` : `${iz ? 'Evet' : 'Hayır'}, ${ne} vardiyan yok.${bugunMu && bitti ? ` ${sirT()}` : isW(c) ? ` ${B} gündüz çalışıyorsun, ${saat(c)}.` : ` ${B} izinlisin.`}`);
    }
    // dün geceden süren vardiya ("şu an vardiyada mıyım", "kaçta çıkıyorum")
    if (has(/ (kacta|saat kac|ne zaman) .*(cik|bit|sona)| (cik|bit)\w* .*(kacta|ne zaman)/)) {
      const o = code(add(D0, -1)), c0 = !gun && o && /2/.test(o) && isW(o) && now.getHours() < 7 ? o : c, x = def(c0);
      if (!isW(c0)) return R(`${B} vardiyan yok.`); return R(`${c0 === c ? B : 'Bu sabah'} saat ${de(x.parts ? '07:00' : x.e)} çıkıyorsun${c0 === c && (x.parts || x.e <= x.s) ? ', ertesi sabah' : ''}.`);
    }
    if (!c) return R(`${B} için çizelgede bir kayıt yok.`);
    const evetHayir = !has(/ gece mi gunduz mu | gunduz mu gece mi /) && has(/ (mi|miyim|muyum|mu|miyiz|musait) /) || has(/ varmi | (miyim|muyum)/), h = hol[key(d)] ? ` ${B} ${hol[key(d)].split(' · ')[0]}.` : '';
    const wd = `${vardiyaAdi(c)}`.replace(/vardiyası$/, 'vardiyan').replace(/vardiya$/, 'vardiyan');
    if (has(IZ)) return R(isW(c) ? `${evetHayir ? 'Hayır, ' : ''}${evetHayir ? A : B} izinli değilsin. ${buyuk(wd)} var, ${saat(c)}.${h}` : `${evetHayir ? 'Evet, ' : ''}${evetHayir ? A : B} izinlisin${def(c).kind === 'off' ? '' : `: ${low(def(c).t)}`}.${h}`);
    if (has(GECE) && evetHayir && !has(/ bu gece/)) { const g = c === '2' || c === '1+2' || c === '2+1'; return R(g ? `Evet, ${A} gece vardiyan var, ${saat(c)}.${h}` : `Hayır, ${A} gece vardiyan yok. ${isW(c) ? `${buyuk(wd)} var, ${saat(c)}.` : 'İzinlisin.'}${h}`); }
    if (has(GUNDUZ) && evetHayir) { const g = c !== '2' && isW(c); return R(g ? `Evet, ${A} ${wd} var, ${saat(c)}.${h}` : `Hayır, ${A} gündüz vardiyan yok. ${isW(c) ? `${buyuk(wd)} var, ${saat(c)}.` : 'İzinlisin.'}${h}`); }
    if (isW(c)) return R(`${evetHayir ? `Evet, ${A}` : B} ${wd} var, ${saat(c)}.${h}`);
    return R(`${evetHayir ? `Hayır, ${A}` : B} vardiyan yok, ${def(c).kind === 'off' ? 'izinlisin' : low(def(c).t)}.${h}`);
  }
  return { ...R('Bunu anlayamadım. Örneğin yarın vardiyam var mı, ne zaman izinliyim ya da bu ay maaşım ne kadar diye sorabilirsin.'), yok: true };
}
// Yapay zekâlı Siri (iOS 27.3+) için araçlar: Siri tarihi ve isteği kendisi çözer, buradan eksiksiz bilgi alır ve cevabı kendi cümlesiyle kurar.
// siriArac(ad, p, veri, şimdi) -> { t: Siri'nin yararlanacağı ayrıntılı bilgi, k: söylenecek kısa cevap }
//   gunler { bas, son, ekip } · ay { y, m } · durum {} · maas { y, m }     (tarihler 'YYYY-AA-GG')
function siriArac(ad, p, V, nowMs) {
  const AYB = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], GNB = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const days = (V && V.days) || {}, defs = (V && V.defs) || {}, team = (V && V.team) || {}, hol = (V && V.hol) || {}, now = new Date(nowMs), p2 = (n) => (n < 10 ? '0' : '') + n;
  const key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, D0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), add = (d, k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
  const oku = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const def = (c) => defs[c] || { t: c, kind: 'none' }, low = (s) => String(s || '').replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase(), isW = (c) => !!c && def(c).kind === 'shift', liste = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' ve ' + l[l.length - 1] : l[0] || '');
  const gT = (d) => `${d.getDate()} ${AYB[d.getMonth()]} ${GNB[d.getDay()]}`, vad = (c) => (/^(1\+2|2\+1)$/.test(c) ? '24 saatlik vardiya' : `${low(def(c).t).replace(/ \(.*/, '')} vardiyası`), saat = (c) => (def(c).parts ? '07:00’den ertesi sabah 07:00’ye kadar' : def(c).s ? `${def(c).s}–${def(c).e}` : '');
  const bugun = `Bugün ${gT(D0)} ${D0.getFullYear()}, saat ${p2(now.getHours())}:${p2(now.getMinutes())}.`, son = (t, k) => ({ t: `${bugun} ${t}`, k: k || t });
  if (!Object.keys(days).length) { const y = 'MG Security PRO’da kayıtlı nöbet çizelgesi yok. Uygulamada Vardiya sekmesinden eklenebilir.'; return son(y); }
  const gun = (d, ekip) => {
    const c = days[key(d)], h = hol[key(d)] ? ` (${hol[key(d)].split(' · ')[0]})` : '', gecti = add(d, 1) <= D0;
    if (!c) return `${gT(d)}${h}: çizelgede kayıt yok, bu günün vardiyası bilinmiyor.`;
    let s = `${gT(d)}${h}: ${isW(c) ? `${gecti ? 'çalıştın' : 'çalışıyorsun'}, ${vad(c)}, ${saat(c)}` : `${gecti ? 'çalışmadın' : 'çalışmıyorsun'}, ${def(c).kind === 'off' ? 'izinlisin (OFF)' : low(def(c).t)}`}.`;
    if (ekip && team[key(d)]) {
      const T = team[key(d)], ad1 = (x) => `${x[0]}${x[3] ? ` ${x[3]}` : ''}`, ben = T.filter((x) => x[2]).map(ad1);
      if (isW(c)) s += ben.length ? ` Seninle aynı vardiyada: ${liste(ben)}.` : ' Aynı vardiyada başka kimse yok.';
      const kal = T.filter((x) => !x[2]), ç = kal.filter((x) => isW(x[1])).map((x) => `${ad1(x)} (${low(def(x[1]).t)})`), b = kal.filter((x) => !isW(x[1])).map((x) => x[0]);
      if (ç.length) s += ` Öteki vardiyalarda: ${liste(ç)}.`; if (b.length) s += ` Çalışmayanlar: ${liste(b)}.`;
    }
    return s;
  };
  if (ad === 'gunler') {
    let a = oku(p.bas) || D0, b = oku(p.son) || a; if (b < a) [a, b] = [b, a]; if (b - a > 62 * 864e5) b = add(a, 62);
    const L = []; for (let d = a; d <= b; d = add(d, 1)) L.push(gun(d, !!p.ekip && b - a < 8 * 864e5));
    const w = []; for (let d = a; d <= b; d = add(d, 1)) if (isW(days[key(d)])) w.push(d);
    if (L.length === 1) return son(L[0], p.ekip ? L[0] : gun(a, false));
    return son(`Bu aralıkta ${w.length} vardiya var. ${L.join(' ')}`, L.length <= 7 ? L.join(' ') : `Bu aralıkta ${w.length} vardiyan var: ${liste(w.map((d) => `${d.getDate()} ${AYB[d.getMonth()]} ${low(def(days[key(d)]).t).replace(/ \(.*/, '')}`))}.`);
  }
  if (ad === 'ay' || ad === 'maas') {
    const y = +p.y || now.getFullYear(), m = +p.m >= 1 && +p.m <= 12 ? +p.m : now.getMonth() + 1, k = `${y}-${p2(m)}`, A = `${AYB[m - 1]} ${y}`;
    if (ad === 'maas') { const v = (V.pay || {})[k], f = (V.fm || {})[k]; const tl = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return son(v == null ? `${A} için maaş hesabı yok; o ayın çizelgesi eklenince hesaplanır.` : `${A} için tahmini net maaşın ${tl(v)} lira.${f ? ` Tahmini fazla mesain ${String(f.fm).replace('.', ',')} saat.` : ''} Kesin tutar bordroda yazar; yatacağı gün uygulamada kayıtlı değil.`, v == null ? '' : `${A} için tahmini net maaşın ${tl(v)} lira.`); }
    const G = [], N = [], O = [], I = [], bos = []; let kal = 0;
    for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d = add(d, 1)) { const c = days[key(d)], n = d.getDate(); if (!c) { bos.push(n); continue; } if (isW(c)) { if (/2/.test(c)) N.push(n); if (c !== '2') G.push(n); if (d > D0 || (key(d) === key(D0) && def(c).s && +def(c).s.slice(0, 2) * 60 > now.getHours() * 60 + now.getMinutes())) kal++; } else (def(c).kind === 'off' ? O : I).push(`${n}${def(c).kind === 'off' ? '' : ` (${low(def(c).t)})`}`); }
    if (!G.length && !N.length && !O.length && !I.length) return son(`${A} için çizelge eklenmemiş.`);
    const f = (V.fm || {})[k], ozet = `${A}: ${G.length + N.length} vardiya, ${G.length} gündüz ve ${N.length} gece. ${O.length} gün OFF${I.length ? `, ${I.length} gün izin ya da rapor` : ''}.`;
    return son(`${ozet} Bugünden sonra kalan vardiya: ${kal}. Gündüz günleri: ${G.join(', ') || 'yok'}. Gece günleri: ${N.join(', ') || 'yok'}. OFF günleri: ${O.join(', ') || 'yok'}.${I.length ? ` İzin ve rapor günleri: ${I.join(', ')}.` : ''}${bos.length ? ` Kaydı olmayan günler: ${bos.join(', ')}.` : ''} Molalar düşünce çalışma: ${(G.length + N.length) * 11} saat.${f ? ` Tahmini fazla mesai: ${String(f.fm).replace('.', ',')} saat.` : ''}`, ozet);
  }
  const g = siriCevap('genel durumum', V, nowMs).t, L = V.leave, e = L && new Date(L.end), H = Object.keys(hol).sort().filter((x) => x >= key(D0)).slice(0, 4).map((x) => { const d = oku(x); return `${hol[x].split(' · ')[0]} ${gT(d)} ${d.getFullYear()}`; });
  return son(`${g}${L ? ` Kalan yıllık izin ${String(L.left).replace('.', ',')} gün (hak ${L.total}, kullanılan ya da planlanan ${L.used}), ${e.getDate()} ${AYB[e.getMonth()]} ${e.getFullYear()} tarihinde yenilenir.` : ' Yıllık izin hakkı girilmemiş.'}${H.length ? ` Yaklaşan resmî tatiller: ${H.join('; ')}.` : ''}`, p.izin && L ? `${String(L.left).replace('.', ',')} gün yıllık iznin kaldı.` : g);
}
if (typeof module !== 'undefined') { module.exports = siriCevap; module.exports.arac = siriArac; }
