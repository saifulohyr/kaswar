#!/usr/bin/env bash
# Memasang APK yang sudah ditandatangani di emulator, membukanya, dan memastikan pembaca notifikasinya menyala.
set -euo pipefail
P=id.my.kaswar.notif
adb install -r /opt/kaswar/unduh/kaswar-notif.apk
adb logcat -c
adb shell am start -W -n $P/.Utama
sleep 4
layar() { adb exec-out screencap -p | convert - -resize 360x -quality 60 "$1.jpg"; }
isi() { adb shell uiautomator dump /sdcard/l.xml >/dev/null; adb shell cat /sdcard/l.xml; }
isi | grep 'Izinkan setelan terbatas' >/dev/null
layar belum
adb shell cmd notification allow_listener $P/$P.Pendengar
adb shell am start -W -n $P/.Utama -f 0x14008000
sleep 4
isi | grep 'Sudah diizinkan' >/dev/null
layar sudah
adb shell dumpsys notification | grep "$P/$P.Pendengar" >/dev/null
if adb logcat -d | grep -A8 'FATAL EXCEPTION'; then exit 1; fi
adb shell pidof $P
for g in belum sudah; do echo "gambar $g $(base64 -w0 $g.jpg)"; done
