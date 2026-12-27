set -euxo pipefail
cd "$(dirname "$0")"; T=$(ls -d "$ANDROID_HOME"/build-tools/3[5-9]* | sort -V | tail -1); J=$(ls -d "$ANDROID_HOME"/platforms/android-3[5-9]*/android.jar | sort -V | tail -1); O=/tmp/sharer; mkdir -p $O/c
"$T/aapt2" link -I "$J" --manifest AndroidManifest.xml -o $O/a.apk; javac -source 11 -target 11 -Xlint:-options -cp "$J" -d $O/c *.java; "$T/d8" --release --min-api 26 --lib "$J" --output $O $(find $O/c -name '*.class'); (cd $O && zip -q a.apk classes.dex); "$T/zipalign" -f 4 $O/a.apk $O/b.apk
keytool -genkeypair -keystore $O/k.p12 -storetype PKCS12 -storepass test-only -alias t -keyalg RSA -validity 100 -dname CN=t; "$T/apksigner" sign --ks $O/k.p12 --ks-pass pass:test-only --out $O/sharer.apk $O/b.apk
