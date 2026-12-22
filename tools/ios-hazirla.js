// Ad Hoc imza hazırlığı (App Store Connect API): telefonları hesaba kaydeder, takım kimliğini bulur.
// Gizli değerler ortamdan okunur; UDID'ler ve anahtar ekrana yazılmaz.
const fs = require('fs'), crypto = require('crypto');
const E = process.env, die = (m) => { console.log('::error::' + m); process.exit(1); };
for (const k of ['ASC_KEY_P8', 'ASC_KEY_ID', 'ASC_ISSUER_ID', 'DEVICE_UDID']) if (!(E[k] || '').trim()) die(`${k} eklenmemiş (Settings > Secrets and variables > Actions).`);
const mask = (v) => console.log('::add-mask::' + v);
const KID = E.ASC_KEY_ID.trim(), ISS = E.ASC_ISSUER_ID.trim();
// iPhone'dan yapıştırınca bozulabilen çizgi ve satır sonlarını düzelt
const body = E.ASC_KEY_P8.replace(/[—–-]+\s*(BEGIN|END) PRIVATE KEY\s*[—–-]+/gi, '').replace(/\s+/g, '');
if (!/^[A-Za-z0-9+/=]{100,}$/.test(body)) die('ASC_KEY_P8 bozuk görünüyor. .p8 dosyasının içeriğini baştan sona yeniden yapıştır.');
const pem = `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
let key; try { key = crypto.createPrivateKey(pem); } catch (e) { die('ASC_KEY_P8 okunamadı. .p8 dosyasının içeriğini baştan sona yeniden yapıştır.'); }
const b64 = (x) => Buffer.from(x).toString('base64url');
const token = () => {
  const now = Math.floor(Date.now() / 1000), h = `${b64(JSON.stringify({ alg: 'ES256', kid: KID, typ: 'JWT' }))}.${b64(JSON.stringify({ iss: ISS, iat: now - 10, exp: now + 600, aud: 'appstoreconnect-v1' }))}`;
  return `${h}.${crypto.sign('sha256', Buffer.from(h), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
};
async function api(method, path, data) {
  const r = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, { method, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: data ? JSON.stringify({ data }) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) die('Apple anahtarı kabul etmedi (401). ASC_KEY_ID, ASC_ISSUER_ID ve ASC_KEY_P8 aynı anahtara ait mi?');
  return { ok: r.ok, status: r.status, data: j.data, err: (j.errors || []).map((e) => `${e.code}: ${e.detail}`).join(' | ') };
}
(async () => {
  const U = [...new Set(E.DEVICE_UDID.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];
  U.forEach(mask);
  if (U.some((u) => !/^([0-9A-Fa-f]{8}-[0-9A-Fa-f]{16}|[0-9a-f]{40})$/.test(u))) die('DEVICE_UDID içinde biçimi yanlış bir kod var (00000000-0000000000000000 gibi olmalı, her satıra bir tane).');
  const L = await api('GET', 'devices?limit=200'); if (!L.ok) die(`Cihaz listesi alınamadı (${L.status}): ${L.err}`);
  const have = new Map(L.data.map((d) => [d.attributes.udid.toLowerCase(), d]));
  let n = 0;
  for (const u of U) {
    const d = have.get(u.toLowerCase());
    if (d && d.attributes.status === 'ENABLED') continue;
    if (d) { const r = await api('PATCH', 'devices/' + d.id, { type: 'devices', id: d.id, attributes: { status: 'ENABLED' } }); if (!r.ok) die(`Cihaz etkinleştirilemedi (${r.status}): ${r.err}`); continue; }
    const r = await api('POST', 'devices', { type: 'devices', attributes: { name: `Telefon ${have.size + ++n}`, platform: 'IOS', udid: u } });
    if (!r.ok) die(`Cihaz kaydedilemedi (${r.status}): ${r.err.split(u).join('***')}`);
  }
  console.log(`Cihazlar: ${U.length} telefon listede, ${n} yeni kayıt`);
  // uygulama kimlikleri (yoksa oluşturulur); takım kimliği buradan öğrenilir
  let team = '';
  for (const [id, name] of [['com.mglabs.maashesapla.ios', 'MG Security PRO'], ['com.mglabs.maashesapla.ios.widget', 'MG Security PRO Widget']]) {
    const q = await api('GET', `bundleIds?limit=200&filter[identifier]=${id}`); if (!q.ok) die(`Uygulama kimliği okunamadı (${q.status}): ${q.err}`);
    let b = q.data.find((x) => x.attributes.identifier === id);
    if (!b) { const r = await api('POST', 'bundleIds', { type: 'bundleIds', attributes: { identifier: id, name, platform: 'IOS' } }); if (!r.ok) die(`${id} oluşturulamadı (${r.status}): ${r.err}`); b = r.data; console.log(id, 'oluşturuldu'); } else console.log(id, 'hazır');
    team = team || b.attributes.seedId;
  }
  if (!/^[A-Z0-9]{10}$/.test(team || '')) die('Takım kimliği bulunamadı.');
  const P = `${E.RUNNER_TEMP}/AuthKey_${KID}.p8`; fs.writeFileSync(P, pem, { mode: 0o600 });
  fs.appendFileSync(E.GITHUB_ENV, `TEAM_ID=${team}\nASC_PATH=${P}\nCIHAZ=${U.length}\n`);
})().catch((e) => die('Apple bağlantısı: ' + e.message));
