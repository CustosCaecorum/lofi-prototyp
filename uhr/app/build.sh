#!/bin/bash
set -e
cd $HOME/work
AJ=$(ls $HOME/tools/plat/*/android.jar); L=libs; BT=$HOME/tools/bt/android-11
rm -rf classes out && mkdir classes out
java -jar $L/ecj.jar -source 1.8 -target 1.8 -nowarn -bootclasspath $AJ -classpath $L/okhttp-4.12.0.jar:$L/okio-jvm-3.6.0.jar:$L/kotlin-stdlib-1.8.21.jar -d classes src/de/woz/watch/MainActivity.java
java -cp $BT/lib/d8.jar com.android.tools.r8.D8 --release --min-api 26 --lib $AJ --classpath $L/okhttp-4.12.0.jar --classpath $L/okio-jvm-3.6.0.jar --classpath $L/kotlin-stdlib-1.8.21.jar --output out classes/de/woz/watch/*.class
python3 build_apk.py orig.apk out/classes.dex unsigned.apk
rm -f woz-watch-new.apk woz-watch-new.apk.idsig
java -jar $BT/lib/apksigner.jar sign --key woz.key.pk8 --cert woz.cert.der --min-sdk-version 26 --out woz-watch-new.apk unsigned.apk
java -jar $BT/lib/apksigner.jar verify woz-watch-new.apk && ls -la woz-watch-new.apk
