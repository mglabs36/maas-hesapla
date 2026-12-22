#!/usr/bin/env bash
# ANDROID_SIGNING secret'ı: "şifre:base64(keystore)". Anahtar yalnız derleme makinesinin geçici klasörüne yazılır.
set -euo pipefail
if [ -z "${ANDROID_SIGNING:-}" ]; then
  echo "::error::ANDROID_SIGNING eklenmemiş. Settings > Secrets and variables > Actions bölümüne ekle."
  exit 1
fi
F="$RUNNER_TEMP/imza.keystore"
S="$(printf '%s' "$ANDROID_SIGNING" | tr -d ' \r\n')"
P="${S%%:*}"
echo "::add-mask::$P"
printf '%s' "${S#*:}" | base64 -d > "$F"
keytool -list -keystore "$F" -storepass "$P" -alias maas > /dev/null
{ echo "IMZA_DOSYASI=$F"; echo "IMZA_SIFRESI=$P"; } >> "$GITHUB_ENV"
echo "Android imza anahtarı hazır"
