# Güvenlik Maaş Hesaplama (Android)

Scriptable (iPhone) sürümündeki maaş hesaplama uygulamasının Android sürümü.

## APK'yı indirme

Her değişiklikten sonra GitHub uygulamayı kendisi derler (birkaç dakika sürer).
Hazır APK, deponun sağındaki **Releases** bölümünde en üstteki sürümde: `MaasHesapla.apk`.

## iPhone (IPA)

iOS uygulaması da her değişiklikte GitHub'da derlenir. **Releases** bölümünde iki dosya olur:

- `MG-Security-PRO-AdHoc.ipa`: Ad Hoc imzalı; yalnız `DEVICE_UDID` listesindeki telefonlara, kurulum sayfasından kurulur.
- `MaasHesapla-iOS.ipa`: imzasız; SideStore ya da LiveContainer için.

## Vardiyalarım (nöbet çizelgesi)

**Vardiya** sekmesinde nöbet çizelgesinin fotoğrafı eklenir. Fotoğraftaki yazılar telefonun kendi metin
tanımasıyla okunur (iPhone: Vision, Android: ML Kit, web: Tesseract); internete gönderilmez.

- Ay ve yıl başlıktan, kişinin satırı adından bulunur; 1 (gündüz), 2 (gece), 3, OFF, Yİ, DR, Üİ, Öİ… kodları okunur.
- Kaydetmeden önce her gün, fotoğraftaki hücrenin kesitiyle birlikte gösterilir ve dokunarak düzeltilir.
  Satır sonundaki gündüz / gece toplamları ve çizelgenin altındaki günlük kişi sayılarıyla karşılaştırma yapılır.
- Liste güncellenince yeni fotoğrafta yalnızca değişen günler gösterilir, onayla güncellenir; elle değiştirilen günler korunur.
- Takas, not, FM işareti, değişiklik geçmişi, ekip listesi, yıllık izin bakiyesi ve izin / rapor dökümü.
- Resmî tatile denk gelen vardiyalar için bayram mesaisi önerisi.
- **Maaş hesabına aktar**: vardiya, yıllık izin ve bayram saatleri Hesapla ekranına önerilir; aktarmadan önce ve sonra
  elle değiştirilebilir. Hesap motoru (`kaynak/Maas_Hesapla.js`) değişmez.
- Bildirim ve alarm (iPhone 26+: AlarmKit, Android: alarm sesiyle), ana ekran ve kilit ekranı widget'ı,
  Siri (“Maaş Hesapla yarın vardiyam ne”), takvime aktarma (.ics) ve resim / yazı olarak paylaşma.

Kodlar: `app/web/cizelge.js` (okuyucu), `app/web/vardiya.js` (ekranlar), `ios/Sources/Vardiya*.swift`, `ios/Widget/`,
`app/src/main/java/com/mglabs/maashesapla/Vardiya*.java`.

## Dosyalar

- `kaynak/Maas_Hesapla.js` — hesap motoru, rapor ve PDF (Scriptable sürümüyle ortak).
- `app/web/ui.js`, `app/web/style.css` — arayüz (sakin, göz yormayan kart tasarımı; açık ve koyu tema).
- `tools/make.js` — hesap motoru ile arayüzü birleştirip uygulamanın sayfasını üretir.
- `app/` — Android kabuğu (WebView, PDF ve metin paylaşma, geri tuşu).
- `ios/` — iPhone kabuğu (WKWebView, paylaşım köprüsü).
- `tools/okuma-testi/` — çizelge okuma testi (isimler uydurma). Her derlemeden önce çalışır, okuma bozulduysa APK / IPA yayınlanmaz.
- `.github/workflows/apk.yml`, `ios-ipa.yml` — Android ve iPhone derleme ayarları.

İmza anahtarları depoda durmaz; GitHub → Settings → Secrets and variables → Actions bölümündedir:
`ANDROID_SIGNING` (Android), `ASC_KEY_P8`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `DEVICE_UDID` (iPhone Ad Hoc).

Android Studio ile açmak için: [ANDROID_STUDIO.md](ANDROID_STUDIO.md)

Geliştirici: Mahsun GÜNEŞ
