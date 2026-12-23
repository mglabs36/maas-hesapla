#!/usr/bin/env bash
# iPhone benzetiminde uygulamayı uydurma verilerle açar, tools/ekran-adim.js'deki adımların görüntülerini alır
set -euo pipefail
XC=$(ls -d /Applications/Xcode_*.app | sort -V | tail -1); sudo xcode-select -s "$XC"; xcodebuild -version
S=$(xcrun --sdk iphoneos --show-sdk-version); K=DEBUG; [ "$(printf '%s\n27.3\n' "$S" | sort -V | head -1)" = 27.3 ] && K="DEBUG SIRI_AI"
mkdir -p ios/Build ekran; node tools/make.js kaynak/Maas_Hesapla.js ios/Build/index.html --version=1.0.0
which xcodegen >/dev/null || brew install xcodegen
(cd ios && xcodegen generate && xcodebuild -project MaasHesapla.xcodeproj -scheme MaasHesapla -configuration Debug -sdk iphonesimulator -derivedDataPath build/Sim CODE_SIGNING_ALLOWED=NO SWIFT_ACTIVE_COMPILATION_CONDITIONS="$K" build | tail -3)
APP=ios/build/Sim/Build/Products/Debug-iphonesimulator/MaasHesapla.app
cp ios/Build/index.html "$APP/"; mkdir -p "$APP/fonts"; cp app/src/main/assets/fonts/*.woff "$APP/fonts/"; cp app/src/main/assets/logo.png app/web/siri.js "$APP/"
codesign -f -s - "$APP/PlugIns/VardiyaWidget.appex"; codesign -f -s - "$APP"
xcrun simctl list devices available | grep -E "^--|iPhone" | head -60
D=$(xcrun simctl list devices available -j | node -e 'const j=JSON.parse(require("fs").readFileSync(0));const v=(k)=>{const m=/iOS-(\d+)-(\d+)$/.exec(k);return m?+m[1]*100+ +m[2]:0};let r=null;for(const k of Object.keys(j.devices).filter(v).sort((a,b)=>v(b)-v(a))){const l=j.devices[k];r=l.find(x=>/^iPhone \d+ Pro$/.test(x.name))||l.find(x=>/^iPhone \d+/.test(x.name));if(r){console.error(k,r.name);break}}console.log(r.udid)')
xcrun simctl boot "$D"; xcrun simctl bootstatus "$D" -b >/dev/null
xcrun simctl status_bar "$D" override --time 20:45 --batteryLevel 90 --cellularBars 4 || true
xcrun simctl install "$D" "$APP"
for A in $(node tools/ekran-adim.js); do
  xcrun simctl ui "$D" appearance "$([[ $A == *acik ]] && echo light || echo dark)"
  SIMCTL_CHILD_MG_ORNEK="$(node tools/ekran-adim.js "$A")" xcrun simctl launch --terminate-running-process "$D" com.mglabs.maashesapla.ios >/dev/null
  # Benzetim yavaş açılabilir: boş ekran (küçük dosya) gelirse bekleyip yeniden çeker
  for T in 1 2 3 4; do sleep 25; xcrun simctl io "$D" screenshot "ekran/$A.png" >/dev/null 2>&1; B=$(stat -f%z "ekran/$A.png"); echo "$A deneme $T: $B bayt, uygulama $(xcrun simctl spawn "$D" launchctl list | grep -c mglabs || true)"; [ "$B" -gt 200000 ] && break; done
done
ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i maas || echo "çökme kaydı yok"
