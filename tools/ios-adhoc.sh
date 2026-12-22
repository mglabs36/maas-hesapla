#!/usr/bin/env bash
# Derlenmiş uygulamayı (geçici imzalı) Apple Dağıtım sertifikasıyla Ad Hoc olarak imzalar.
# Sertifikayı Apple bulutta tutar (cloud signing); anahtar bu depoya ya da makineye inmez.
set -euo pipefail
APP="$1"; OUT="$2"
A="$RUNNER_TEMP/MaasHesapla.xcarchive"; rm -rf "$A"; mkdir -p "$A/Products/Applications"
cp -R "$APP" "$A/Products/Applications/"
V=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$APP/Info.plist")
B=$(/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$APP/Info.plist")
cat > "$A/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>ApplicationProperties</key><dict>
<key>ApplicationPath</key><string>Applications/MaasHesapla.app</string>
<key>Architectures</key><array><string>arm64</string></array>
<key>CFBundleIdentifier</key><string>com.mglabs.maashesapla.ios</string>
<key>CFBundleShortVersionString</key><string>$V</string>
<key>CFBundleVersion</key><string>$B</string>
<key>SigningIdentity</key><string>-</string>
<key>Team</key><string>$TEAM_ID</string>
</dict>
<key>ArchiveVersion</key><integer>2</integer>
<key>CreationDate</key><date>$(date -u +%Y-%m-%dT%H:%M:%SZ)</date>
<key>Name</key><string>MaasHesapla</string>
<key>SchemeName</key><string>MaasHesapla</string>
</dict></plist>
P
cat > "$RUNNER_TEMP/export.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>release-testing</string>
<key>destination</key><string>export</string>
<key>signingStyle</key><string>automatic</string>
<key>teamID</key><string>$TEAM_ID</string>
<key>thinning</key><string>&lt;none&gt;</string>
<key>stripSwiftSymbols</key><true/>
</dict></plist>
P
E="$RUNNER_TEMP/export"; rm -rf "$E"
xcodebuild -exportArchive -archivePath "$A" -exportPath "$E" -exportOptionsPlist "$RUNNER_TEMP/export.plist" \
  -allowProvisioningUpdates -authenticationKeyPath "$ASC_PATH" -authenticationKeyID "$(echo "$ASC_KEY_ID" | tr -d '[:space:]')" -authenticationKeyIssuerID "$(echo "$ASC_ISSUER_ID" | tr -d '[:space:]')"
cp "$E"/*.ipa "$OUT"
# doğrula: imza sağlam mı, telefonlar profilde mi, widget grubu duruyor mu (UDID'ler yazdırılmaz)
T="$RUNNER_TEMP/kontrol"; rm -rf "$T"; mkdir "$T"; unzip -q "$OUT" -d "$T"; X="$T/Payload/MaasHesapla.app"
codesign --verify --deep --strict "$X"
for Q in "$X" "$X/PlugIns/VardiyaWidget.appex"; do
  security cms -D -i "$Q/embedded.mobileprovision" > "$T/p.plist"
  N=$(plutil -extract ProvisionedDevices raw -o - "$T/p.plist"); echo "$(basename "$Q"): profilde $N telefon, bitiş $(plutil -extract ExpirationDate raw -o - "$T/p.plist")"
  test "$N" -ge "$CIHAZ"
  codesign -d --entitlements - --xml "$Q" 2>/dev/null | grep -q "group.com.mglabs.maashesapla" || { echo "::error::$(basename "$Q"): uygulama grubu imzada yok (widget veri alamaz)"; exit 1; }
done
echo "Ad Hoc imza doğrulandı"
