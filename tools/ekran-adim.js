// Ekran görüntüsü adımları: ad -> uygulamada çalışacak kod. Bütün isimler uydurmadır.
const ADIM = {
  'isinma': '', 'hesapla': '', 'geri': 'scrollTo(0,260);setTimeout(()=>scrollTo(0,0),900)', 'vardiya': "A.tab('shift')", 'menu': "document.querySelector('.acts .ibtn').click()",
  'zam-acik': "A.tab('set');A.raise()", 'hesapla-acik': '', 'gorunum-acik': "document.querySelector('.acts .ibtn').click();setTimeout(()=>document.querySelector('.menu button').click(),900)",
};
const ad = require.main === module ? process.argv[2] : 'hesapla'; if (!ad) { console.log(Object.keys(ADIM).join('\n')); process.exit(0); }
const veri = () => {
  const n = new Date(), P = ['2', '2', 'OFF', 'OFF', '1', '1'], months = {};
  for (const k of [-2, -1, 0]) { const d = new Date(n.getFullYear(), n.getMonth() + k, 1), N = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), say = (o) => { const c = {}; for (let i = 1; i <= N; i++) c[i] = P[(i + o) % 6]; return c; };
    const c = say(3 - k); if (!k) c[24] = 'Yİ'; months[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`] = { cells: c, team: ['ALİ KAYA', 'VELİ DEMİR', 'AYŞE YILDIZ', 'CAN ARSLAN', 'EFE KOÇ', 'ECE POLAT'].map((x, i) => ({ n: x, c: say(i), role: i ? '' : 'Vardiya Amiri' })) }; }
  return { settings: { onboarded: true, lookPicked: true, palette: 'PALET', profile: { set: true, name: 'Deniz Yılmaz', role: 'Özel Güvenlik Personeli' } }, history: [], nextId: 1, vardiya: { name: 'DENİZ YILMAZ', months, notif: { on: false, alarmOn: false, remind: false }, leave2: { mode: 'manual', base: 14, total: 14, renew: '10-26' } } };
};
if (require.main === module) console.log(`localStorage.setItem('maasHesap.v1',JSON.stringify((${veri})()).replace('PALET','okyanus'));addEventListener('load',()=>setTimeout(()=>{${ADIM[ad]}},1500));`);
module.exports = { ADIM, veri };
