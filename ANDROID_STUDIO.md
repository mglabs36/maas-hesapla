# Android Studio ile açma ve düzenleme

## Açma
1. Android Studio'yu kur (2024.2 veya daha yeni).
2. **File → Open** ile bu klasörü (içinde `settings.gradle` olan klasör) seç.
3. Android Studio Gradle'ı kendisi indirip projeyi eşitler (Sync). İlk açılış birkaç dakika sürebilir.
4. JDK 17 gerekir; Android Studio'nun kendi JDK'sı yeterlidir (Settings → Build → Gradle → Gradle JDK).
5. Telefonu USB ile bağla (Geliştirici seçenekleri → USB hata ayıklama açık) ve **Run ▶** düğmesine bas.

## APK oluşturma
- **Build → Build App Bundle(s) / APK(s) → Build APK(s)**
- İmzalı sürüm: `./gradlew assembleRelease` → `app/build/outputs/apk/release/app-release.apk`
- Bu yolla çıkan APK geçici anahtarla imzalanır, telefondaki sürümün üzerine kurulmaz. Asıl sürümü GitHub derler;
  imza anahtarı orada `ANDROID_SIGNING` secret'ındadır.

## Nerede ne var?
| Dosya | İçerik |
|---|---|
| `kaynak/Maas_Hesapla.js` | Hesap motoru, rapor ve PDF (iPhone Scriptable sürümüyle ortak) |
| `app/web/ui.js` | Uygulamanın bütün ekranları ve işlemleri |
| `app/web/style.css` | Tasarım (renkler, yazı tipi, kartlar) |
| `app/web/logo_pdf.jpg` | PDF başlığındaki logo |
| `tools/make.js` | Yukarıdakileri birleştirip `app/src/main/assets/index.html` dosyasını üretir |
| `app/src/main/java/.../MainActivity.java` | Android kabuğu: WebView, PDF açma, paylaşma, dosya kaydetme/açma, geri tuşu |
| `app/src/main/res/` | Simge, tema renkleri |
| `.github/workflows/apk.yml` | GitHub'da otomatik APK derleme |

## Arayüzü değiştirince
`ui.js`, `style.css` ya da `Maas_Hesapla.js` dosyalarını değiştirdikten sonra sayfanın yeniden üretilmesi gerekir.
Bilgisayarda **Node.js** kuruluysa bu her derlemede kendiliğinden yapılır (`sayfayiUret` görevi).
Node.js yoksa elle çalıştırabilirsin:

```
node tools/make.js kaynak/Maas_Hesapla.js app/src/main/assets/index.html
```

Node.js olmadan derlersen depodaki hazır `index.html` kullanılır (son değişikliklerin görünmez).

## Tarayıcıda hızlı deneme
`app/src/main/assets/index.html` dosyasını bilgisayarda Chrome ile açarak arayüzü telefona kurmadan deneyebilirsin
(Android'e özgü PDF açma ve dosya kaydetme yerine indirme kullanılır).

Geliştirici: Mahsun GÜNEŞ

## iPhone / web (PWA) sürümü
`node tools/make-pwa.js build-pwa <sürüm>` komutu iPhone'da "Ana Ekrana Ekle" ile kullanılan web sürümünü
`build-pwa/` klasörüne üretir. Bu klasörün içeriği `maas-hesaplama-web` deposuna yüklenir ve GitHub Pages ile yayınlanır.
