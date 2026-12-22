// Ad Hoc imza hazırlığı (App Store Connect API): telefonları hesaba kaydeder, takım kimliğini bulur.
// Gizli değerler ortamdan okunur; UDID'ler ve anahtar ekrana yazılmaz.
const fs = require('fs'), crypto = require('crypto');
// IMZA=dev: geliştirici imzası (yapay zekâlı Siri'nin uygulama araçları için), yoksa Ad Hoc
const DEV = process.env.IMZA === 'dev', TUR = DEV ? 'DEVELOPMENT' : 'DISTRIBUTION';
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
  const devIds = []; { const q = await api('GET', 'devices?limit=200'); for (const d of q.data) if (d.attributes.status === 'ENABLED' && U.some((u) => u.toLowerCase() === d.attributes.udid.toLowerCase())) devIds.push(d.id); }

  // Dağıtım sertifikası. İmza anahtarı ASC_KEY_P8'den her seferinde aynı şekilde türetilir: ayrı bir secret gerekmez,
  // her derlemede yeni sertifika açılıp Apple'ın sınırı dolmaz. P8'i bilmeyen biri bu anahtarı üretemez.
  const pk = turet(key.export({ type: 'pkcs8', format: 'der' })), pub = crypto.createPublicKey(pk).export({ type: 'spki', format: 'der' });
  const T = E.RUNNER_TEMP; fs.writeFileSync(`${T}/imza.key`, pk.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  const C = await api('GET', 'certificates?limit=200'); if (!C.ok) die(`Sertifikalar okunamadı (${C.status}): ${C.err}`);
  let cert = C.data.find((c) => (DEV ? /DEVELOPMENT$/ : /DISTRIBUTION$/).test(c.attributes.certificateType) && new Date(c.attributes.expirationDate) > new Date(Date.now() + 30 * 864e5)
    && new crypto.X509Certificate(Buffer.from(c.attributes.certificateContent, 'base64')).publicKey.export({ type: 'spki', format: 'der' }).equals(pub));
  if (!cert) {
    const csr = require('child_process').execFileSync('openssl', ['req', '-new', '-key', `${T}/imza.key`, '-subj', '/CN=MG Security PRO/C=TR']).toString();
    const r = await api('POST', 'certificates', { type: 'certificates', attributes: { certificateType: TUR, csrContent: csr } });
    if (!r.ok) die(`${DEV ? 'Geliştirici' : 'Dağıtım'} sertifikası oluşturulamadı (${r.status}): ${r.err}`);
    cert = r.data; console.log(DEV ? 'Geliştirici' : 'Dağıtım', 'sertifikası oluşturuldu');
  } else console.log(DEV ? 'Geliştirici' : 'Dağıtım', 'sertifikası hazır, bitiş', cert.attributes.expirationDate.slice(0, 10));
  fs.writeFileSync(`${T}/imza.cer`, Buffer.from(cert.attributes.certificateContent, 'base64'));

  // uygulama kimlikleri ve Ad Hoc profilleri
  const GRUP = 'group.com.mglabs.maashesapla'; let team = '', eksik = [], bulut = 0;
  for (const [id, name, dosya] of [['com.mglabs.maashesapla.ios', 'MG Security PRO', 'uygulama'], ['com.mglabs.maashesapla.ios.widget', 'MG Security PRO Widget', 'widget']]) {
    const q = await api('GET', `bundleIds?limit=200&filter[identifier]=${id}`); if (!q.ok) die(`Uygulama kimliği okunamadı (${q.status}): ${q.err}`);
    let b = q.data.find((x) => x.attributes.identifier === id);
    if (!b) { const r = await api('POST', 'bundleIds', { type: 'bundleIds', attributes: { identifier: id, name, platform: 'IOS' } }); if (!r.ok) die(`${id} oluşturulamadı (${r.status}): ${r.err}`); b = r.data; console.log(id, 'oluşturuldu'); }
    team = team || b.attributes.seedId;
    const cp = await api('GET', `bundleIds/${b.id}/bundleIdCapabilities`);
    if (cp.ok && !cp.data.some((c) => c.attributes.capabilityType === 'APP_GROUPS')) {
      const r = await api('POST', 'bundleIdCapabilities', { type: 'bundleIdCapabilities', attributes: { capabilityType: 'APP_GROUPS', settings: [] }, relationships: { bundleId: { data: { type: 'bundleIds', id: b.id } } } });
      if (!r.ok) die(`${id}: App Groups açılamadı (${r.status}): ${r.err}`); console.log(id, 'App Groups açıldı');
    }
    // iCloud yedeği: yalnız anahtar-değer deposu kullanılır, kap (container) gerekmez
    if (dosya === 'uygulama' && cp.ok && !cp.data.some((c) => c.attributes.capabilityType === 'ICLOUD')) {
      const r = await api('POST', 'bundleIdCapabilities', { type: 'bundleIdCapabilities', attributes: { capabilityType: 'ICLOUD', settings: [{ key: 'ICLOUD_VERSION', options: [{ key: 'XCODE_6' }] }] }, relationships: { bundleId: { data: { type: 'bundleIds', id: b.id } } } });
      console.log(r.ok ? `${id} iCloud açıldı` : `::warning::iCloud açılamadı (${r.status}): ${r.err}`);
    }
    // aynı adlı eski profil silinip güncel cihaz ve yetkilerle yeniden oluşturulur
    const pn = `MG ${DEV ? 'Dev' : 'AdHoc'} ${dosya}`;
    for (const p of ((await api('GET', 'profiles?limit=200')).data || []).filter((x) => x.attributes.name === pn)) await api('DELETE', 'profiles/' + p.id);
    const r = await api('POST', 'profiles', { type: 'profiles', attributes: { name: pn, profileType: DEV ? 'IOS_APP_DEVELOPMENT' : 'IOS_APP_ADHOC' }, relationships: {
      bundleId: { data: { type: 'bundleIds', id: b.id } }, certificates: { data: [{ type: 'certificates', id: cert.id }] }, devices: { data: devIds.map((x) => ({ type: 'devices', id: x })) } } });
    if (!r.ok) die(`${id}: ${DEV ? 'Geliştirici' : 'Ad Hoc'} profili oluşturulamadı (${r.status}): ${r.err}`);
    const raw = Buffer.from(r.data.attributes.profileContent, 'base64'); fs.writeFileSync(`${T}/${dosya}.mobileprovision`, raw);
    if (dosya === 'uygulama') { bulut = raw.toString('latin1').includes('com.apple.developer.ubiquity-kvstore-identifier') ? 1 : 0; console.log('iCloud yedeği profilde', bulut ? 'var' : 'YOK'); }
    const g = raw.toString('latin1').includes(`<string>${GRUP}</string>`); if (!g) eksik.push(id);
    console.log(id, 'profili hazır,', devIds.length, 'telefon, bitiş', r.data.attributes.expirationDate.slice(0, 10), g ? ', uygulama grubu var' : ', uygulama grubu YOK');
  }
  if (!/^[A-Z0-9]{10}$/.test(team || '')) die('Takım kimliği bulunamadı.');
  // grup yalnız Apple sitesinden elle bağlanabiliyor; yoksa uygulama yine kurulur, widget veri alamaz
  if (eksik.length) console.log(`Not: uygulama grubu (${GRUP}) Apple sitesinde bağlanmamış: ${eksik.join(', ')}. Widget ortak anahtar zincirini kullanır.`);
  fs.appendFileSync(E.GITHUB_ENV, `TEAM_ID=${team}\nCIHAZ=${devIds.length}\nGRUP_VAR=${eksik.length ? 0 : 1}\nBULUT=${bulut}\n`);
})().catch((e) => die('Apple bağlantısı: ' + e.message));

// P8'den belirlenimci RSA-2048 anahtarı (HMAC-SHA512 akışı + asal arama)
function turet(seed) {
  const k = crypto.createHmac('sha512', 'mg-adhoc-imza-v1').update(seed).digest(); let n = 0;
  const bytes = (len) => { const o = []; let t = 0; while (t < len) { const h = crypto.createHmac('sha512', k).update(String(n++)).digest(); o.push(h); t += h.length; } return Buffer.concat(o).subarray(0, len); };
  const big = (b) => BigInt('0x' + b.toString('hex')), e = 65537n;
  const asal = () => { for (;;) { const b = bytes(128); b[0] |= 0xc0; b[127] |= 1; const p = big(b); if ((p - 1n) % e !== 0n && crypto.checkPrimeSync(p, { checks: 40 })) return p; } };
  const inv = (a, m) => { let [r0, r1, s0, s1] = [a, m, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return ((s0 % m) + m) % m; };
  let p = asal(), q = asal(); if (p < q) [p, q] = [q, p];
  const d = inv(e, (p - 1n) * (q - 1n)), u = (x) => { let h = x.toString(16); if (h.length % 2) h = '0' + h; return Buffer.from(h, 'hex').toString('base64url'); };
  return crypto.createPrivateKey({ format: 'jwk', key: { kty: 'RSA', n: u(p * q), e: u(e), d: u(d), p: u(p), q: u(q), dp: u(d % (p - 1n)), dq: u(d % (q - 1n)), qi: u(inv(q, p)) } });
}
