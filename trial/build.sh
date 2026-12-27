#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
T=$(ls -d "$ANDROID_HOME"/build-tools/3[5-9]* | sort -V | tail -1); J=$(ls -d "$ANDROID_HOME"/platforms/android-36*/android.jar | head -1)
mkdir -p out/c; "$T/aapt2" compile --dir res -o out/res.zip
"$T/aapt2" link -I "$J" --manifest AndroidManifest.xml -o out/a.apk out/res.zip
javac -source 11 -target 11 -Xlint:-options -cp "$J" -d out/c src/app/wakeel/trial/*.java
"$T/d8" --release --min-api 24 --lib "$J" --output out $(find out/c -name '*.class')
(cd out && zip -q a.apk classes.dex); "$T/zipalign" -f 4 out/a.apk out/b.apk
# A key of its own, thrown away after this build: the trial never touches the key of the real app.
keytool -genkeypair -keystore out/k.p12 -storetype PKCS12 -storepass trial-only -alias t -keyalg RSA -keysize 3072 -validity 10000 -dname CN=trial 2>/dev/null
"$T/apksigner" sign --ks out/k.p12 --ks-pass pass:trial-only --out out/Wakeel-Trial.apk out/b.apk
"$T/apksigner" verify --verbose out/Wakeel-Trial.apk | head -5; "$T/aapt2" dump badging out/Wakeel-Trial.apk | head -12
