#!/usr/bin/env bash
# Derlenmiş uygulamayı ios-hazirla.js'in aldığı sertifika ve profillerle Ad Hoc imzalar.
set -euo pipefail
APP="$1"; OUT="$PWD/$2"; G="group.com.mglabs.maashesapla"
K="$RUNNER_TEMP/imza.keychain-db"; P="$(openssl rand -hex 16)"; echo "::add-mask::$P"
trap 'security delete-keychain "$K" 2>/dev/null || true; rm -f "$RUNNER_TEMP"/imza.*' EXIT
openssl x509 -inform DER -in "$RUNNER_TEMP/imza.cer" -out "$RUNNER_TEMP/imza.pem"
/usr/bin/openssl pkcs12 -export -inkey "$RUNNER_TEMP/imza.key" -in "$RUNNER_TEMP/imza.pem" -out "$RUNNER_TEMP/imza.p12" -passout "pass:$P"
security create-keychain -p "$P" "$K"; security set-keychain-settings -lut 3600 "$K"; security unlock-keychain -p "$P" "$K"
security import "$RUNNER_TEMP/imza.p12" -k "$K" -P "$P" -T /usr/bin/codesign > /dev/null
for N in G3 G6; do curl -fsSL "https://www.apple.com/certificateauthority/AppleWWDRCA$N.cer" -o "$RUNNER_TEMP/imza.w$N" && security import "$RUNNER_TEMP/imza.w$N" -k "$K" > /dev/null 2>&1 || true; done
security set-key-partition-list -S apple-tool:,apple: -s -k "$P" "$K" > /dev/null
security list-keychains -d user -s "$K" $(security list-keychains -d user | tr -d '"')
ID=$(security find-identity -v -p codesigning "$K" | awk '/[0-9]\)/{print $2; exit}'); test -n "$ID" || { security find-identity -p codesigning "$K" | sed 's/"[^"]*"//'; echo "::error::Geçerli imza kimliği bulunamadı"; exit 1; }
W="$RUNNER_TEMP/adhoc"; rm -rf "$W"; mkdir -p "$W/Payload"; cp -R "$APP" "$W/Payload/"; X="$W/Payload/$(basename "$APP")"
# widget ile ortak anahtar zinciri grubu ve uygulama içi güncelleme işareti (imzadan önce yazılır)
O="$TEAM_ID.com.mglabs.maashesapla"
for Q in "$X" "$X/PlugIns/VardiyaWidget.appex"; do /usr/libexec/PlistBuddy -c "Add :MGOrtakGrup string $O" "$Q/Info.plist"; done
/usr/libexec/PlistBuddy -c "Add :MGDagitim string adhoc" "$X/Info.plist"
[ "${BULUT:-0}" = 1 ] && /usr/libexec/PlistBuddy -c "Add :MGBulut string 1" "$X/Info.plist" || echo "::warning::iCloud yedeği bu sürümde kapalı"
imzala() { # paket profil kimlik
  cp "$2" "$1/embedded.mobileprovision"
  local GX=""; [ "${GRUP_VAR:-0}" = 1 ] && GX="<key>com.apple.security.application-groups</key><array><string>$G</string></array>"
  [ "${BULUT:-0}" = 1 ] && [ "$3" = com.mglabs.maashesapla.ios ] && GX="$GX<key>com.apple.developer.ubiquity-kvstore-identifier</key><string>$TEAM_ID.$3</string>"
  cat > "$W/yetki.plist" <<Y
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>application-identifier</key><string>$TEAM_ID.$3</string>
<key>com.apple.developer.team-identifier</key><string>$TEAM_ID</string>
<key>get-task-allow</key><$([ "${IMZA:-}" = dev ] && echo true || echo false)/>
<key>keychain-access-groups</key><array><string>$O</string></array>
$GX
</dict></plist>
Y
  codesign -f -s "$ID" --keychain "$K" --entitlements "$W/yetki.plist" --generate-entitlement-der "$1"
}
if [ -d "$X/Frameworks" ]; then find "$X/Frameworks" -maxdepth 1 -mindepth 1 -exec codesign -f -s "$ID" --keychain "$K" {} \; ; fi
imzala "$X/PlugIns/VardiyaWidget.appex" "$RUNNER_TEMP/widget.mobileprovision" com.mglabs.maashesapla.ios.widget
imzala "$X" "$RUNNER_TEMP/uygulama.mobileprovision" com.mglabs.maashesapla.ios
codesign --verify --deep --strict --verbose=1 "$X"
# profil ile imzanın yetkileri ve sertifikası uyuşuyor mu (UDID yazdırılmaz)
for Q in "$X" "$X/PlugIns/VardiyaWidget.appex"; do
  security cms -D -i "$Q/embedded.mobileprovision" > "$W/p.plist"
  N=$(plutil -extract ProvisionedDevices raw -o - "$W/p.plist"); test "$N" -ge "$CIHAZ"
  A=$(plutil -extract Entitlements.application-identifier raw -o - "$W/p.plist"); test "$A" = "$TEAM_ID.$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$Q/Info.plist")"
  plutil -extract Entitlements.keychain-access-groups xml1 -o - "$W/p.plist" | grep -qF "$TEAM_ID."
  codesign -d --entitlements - --xml "$Q" 2>/dev/null | grep -qF "$O"
  plutil -extract DeveloperCertificates.0 raw -o - "$W/p.plist" | base64 -d | cmp - "$RUNNER_TEMP/imza.cer"
  echo "$(basename "$Q"): $N telefon, bitiş $(plutil -extract ExpirationDate raw -o - "$W/p.plist")"
done
if [ "${BULUT:-0}" = 1 ]; then codesign -d --entitlements - --xml "$X" 2>/dev/null | grep -qF "ubiquity-kvstore-identifier"; echo "iCloud yetkisi imzada"; fi
(cd "$W" && /usr/bin/zip -qry "$OUT" Payload)
echo "${IMZA:-Ad Hoc} imza doğrulandı"
