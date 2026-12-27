#!/usr/bin/env bash
set -euxo pipefail
cd "$(dirname "$0")/.."
T=$(ls -d "$ANDROID_HOME"/build-tools/3[5-9]* | sort -V | tail -1); J=$(ls -d "$ANDROID_HOME"/platforms/android-36*/android.jar | head -1)
mkdir -p out/t; "$T/aapt2" link -I "$J" --manifest test/AndroidManifest.xml -o out/t.apk
javac -source 11 -target 11 -cp "$J" -d out/t test/Post.java; "$T/d8" --release --min-api 26 --lib "$J" --output out/t $(find out/t -name '*.class'); (cd out/t && zip -q ../t.apk classes.dex)
"$T/zipalign" -f 4 out/t.apk out/t2.apk; "$T/apksigner" sign --ks out/k.p12 --ks-pass pass:trial-only out/t2.apk
adb install out/Wakeel-Trial.apk; adb install -g out/t2.apk
look() { adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb exec-out cat /sdcard/u.xml; }
adb shell am start -W -n app.wakeel.trial/.Main; sleep 3; look | grep -q 'الإذن لسه مقفول'
adb shell cmd notification allow_listener app.wakeel.trial/app.wakeel.trial.Ear; sleep 4; look | grep -q 'الإذن مفتوح وشغال'
adb shell am start -W -n com.whatsapp/app.wakeel.trial.test.Post; sleep 3; adb shell am start -W -n app.wakeel.trial/.Main; sleep 4
look > out/seen.xml; grep -o 'Trip[^"]*' out/seen.xml; grep -q 'جروب، من غير صوت، الشاشة مفتوحة، النص وصل، فيها منشن، ينفع يترد' out/seen.xml
adb exec-out screencap -p > out/shot.png
