#!/usr/bin/env bash
# Zipa derlemeden sonra çalıştırır; $APP derlenen uygulamadır. .github/workflows/ios-ipa.yml'deki paketleme adımının karşılığı.
set -euo pipefail
cp ios/Build/index.html "$APP/index.html"
mkdir -p "$APP/fonts"; cp app/src/main/assets/fonts/*.woff "$APP/fonts/"
cp app/src/main/assets/logo.png app/src/main/assets/opencv.js app/web/siri.js "$APP/"
K="${ZIPA_KIMLIK:-com.mglabs.maashesapla.ios}"; [ "$K" = com.mglabs.maashesapla.ios ] && G=com.mglabs.maashesapla || G="$K"
koy() { /usr/libexec/PlistBuddy -c "Delete :$2" "$1" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$2 $3 $4" "$1"; }
koy "$APP/Info.plist" UIViewControllerBasedStatusBarAppearance bool false
koy "$APP/Info.plist" NSSupportsLiveActivities bool true
koy "$APP/Info.plist" NSAlarmKitUsageDescription string "Vardiyalarından önce seni uyandıracak alarmları kurmak için."
koy "$APP/Info.plist" NSPhotoLibraryAddUsageDescription string "Vardiya çizelgeni resim olarak galerine kaydetmek için."
for P in "$APP/Info.plist" "$APP/PlugIns/VardiyaWidget.appex/Info.plist"; do koy "$P" MGOrtakGrup string "\$(AppIdentifierPrefix)$G"; done
