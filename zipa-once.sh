#!/usr/bin/env bash
# Zipa bu projeyi derlemeden önce çalıştırır (Mac'teki geçici kopyada).
set -euo pipefail
mkdir -p ios/Build
node tools/make.js kaynak/Maas_Hesapla.js ios/Build/index.html --version="${ZIPA_SURUM:-1.0}"
# Widget, uygulamayla ortak anahtar zinciri üzerinden veri paylaşır. Farklı Bundle ID ile derlenirse asıl uygulamanınkine karışmaz.
K="${ZIPA_KIMLIK:-com.mglabs.maashesapla.ios}"; [ "$K" = com.mglabs.maashesapla.ios ] && G=com.mglabs.maashesapla || G="$K"
for F in ios/App.entitlements ios/Widget/Widget.entitlements; do
  /usr/libexec/PlistBuddy -c 'Add :keychain-access-groups array' -c "Add :keychain-access-groups:0 string \$(AppIdentifierPrefix)$G" "$F"
done
