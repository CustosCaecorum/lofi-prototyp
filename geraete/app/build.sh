#!/bin/bash
# =====================================================================
#  Baut die Uhr-App neu: ../begleiter-uhr.apk
#  Nimmt die bisherige APK als Grundlage (Bibliotheken, Bilder, Manifest)
#  und tauscht nur den eigenen Code (MainActivity.java) aus.
#  Werkzeuge (Java, Android-Build-Tools, Bibliotheken) liegen in .werkzeuge/
#  (nicht im Repo). Der Signierschlüssel liegt in .werkzeuge/begleiter.p12
#  und wird beim ersten Bau angelegt.
# =====================================================================
set -e
cd "$(dirname "$0")"
W=.werkzeuge
JAVA_HOME="$PWD/$W/jdk/Contents/Home"; JAVA="$JAVA_HOME/bin/java"
AJ=$W/platform/android.jar; BT=$W/build-tools/lib; L=$W/libs
CP=$L/okhttp-4.12.0.jar:$L/okio-jvm-3.6.0.jar:$L/kotlin-stdlib-1.8.21.jar
KS=$W/begleiter.p12; PASS=begleiter

[[ -x "$JAVA" ]] || { echo "Werkzeuge fehlen in geraete/app/$W (siehe README.md)"; exit 1; }
if [[ ! -f $KS ]]; then
  echo "Lege neuen Signierschlüssel an …"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore $KS -storetype PKCS12 -storepass $PASS -alias begleiter \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Begleiter Studienprojekt" >/dev/null
fi

B=$W/bau; rm -rf $B && mkdir -p $B/classes $B/out
# Grundlage: die zuletzt eingecheckte APK (Bibliotheken, Manifest); Bilder kommen aus assets/watch/
git show HEAD:geraete/begleiter-uhr.apk > $B/orig.apk 2>/dev/null || cp ../begleiter-uhr.apk $B/orig.apk
"$JAVA_HOME/bin/javac" -source 8 -target 8 -nowarn -Xlint:-options -bootclasspath $AJ -classpath $CP -d $B/classes src/de/woz/watch/MainActivity.java
"$JAVA" -cp $BT/d8.jar com.android.tools.r8.D8 --release --min-api 26 --lib $AJ \
  --classpath $L/okhttp-4.12.0.jar --classpath $L/okio-jvm-3.6.0.jar --classpath $L/kotlin-stdlib-1.8.21.jar \
  --output $B/out $B/classes/de/woz/watch/*.class
python3 build_apk.py $B/orig.apk $B/out/classes.dex $B/unsigned.apk
"$JAVA" -jar $BT/apksigner.jar sign --ks $KS --ks-pass pass:$PASS --min-sdk-version 26 --out ../begleiter-uhr.apk $B/unsigned.apk
rm -f ../begleiter-uhr.apk.idsig
"$JAVA" -jar $BT/apksigner.jar verify ../begleiter-uhr.apk && ls -la ../begleiter-uhr.apk
