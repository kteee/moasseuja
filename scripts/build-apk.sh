#!/usr/bin/env bash
# 이 컴퓨터에서 정식(preview) APK 를 빌드하고, EAS 와 같은 서명 키로 서명한 뒤 연결된 폰에 덮어 설치한다.
# 준비: credentials.json + 키 파일 (npx eas-cli@latest credentials -p android 에서 내려받기)
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Android/Android Studio/jbr}"
SDK="$LOCALAPPDATA/Android/Sdk"
BT="$(ls -d "$SDK"/build-tools/*/ | sort -V | tail -1)"
ADB="$SDK/platform-tools/adb.exe"

[ -f credentials.json ] || { echo "credentials.json 이 없어요. 먼저 서명 키를 내려받아 주세요."; exit 1; }
read -r KS KS_PASS KEY_ALIAS KEY_PASS < <(python -c "
import json; c=json.load(open('credentials.json'))['android']['keystore']
print(c['keystorePath'], c['keystorePassword'], c['keyAlias'], c['keyPassword'])")

# app.json(아이콘 등) 변경을 android/ 에 반영
# (아이콘·app.json 을 바꿨을 때만 필요하다. 이 단계는 android/ 를 지우고 새로 만들어 빌드 캐시도 사라진다)
if [ "${PREBUILD:-0}" = "1" ] || [ ! -d android ]; then npx expo prebuild --platform android --no-install >/dev/null; fi

# 폰(arm64)용만 빌드: 4개 기기 종류를 다 만들면 C++ 컴파일이 네 배로 걸린다
(cd android && ./gradlew.bat assembleRelease -q -PreactNativeArchitectures=arm64-v8a)
APK_IN=android/app/build/outputs/apk/release/app-release.apk
OUT=build/moasseuja.apk
mkdir -p build
"$BT/zipalign.exe" -f -p 4 "$APK_IN" build/aligned.apk
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" --out "$OUT" build/aligned.apk
rm -f build/aligned.apk build/*.idsig
echo "APK: $OUT"

if [ "${1:-}" != "--no-install" ]; then
  "$ADB" install -r "$OUT"
fi
