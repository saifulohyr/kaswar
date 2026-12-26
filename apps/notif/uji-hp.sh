#!/usr/bin/env bash
# Memasang APK yang sudah ditandatangani di emulator, membukanya, dan memastikan pembaca notifikasinya menyala.
set -Eeuo pipefail
P=id.my.kaswar.notif
layar() { adb exec-out screencap -p | convert - -resize 360x -quality 60 "$1.jpg"; }
tampil() { # menunggu sampai tulisannya muncul, karena emulator kadang lambat
  for _ in {1..10}; do
    adb shell uiautomator dump /sdcard/l.xml >/dev/null 2>&1 || true
    if adb shell cat /sdcard/l.xml | grep "$1" >/dev/null; then return; fi
    sleep 2
  done
  return 1
}
catat() { # yang dilihat emulator saat ada yang gagal
  adb shell settings get secure enabled_notification_listeners; adb shell cat /sdcard/l.xml | grep -o 'text="[^"]*"' | head -20
  adb logcat -d | grep -iE "$P|NotificationListeners|AndroidRuntime" | tail -25; layar gagal; echo "gambar gagal $(base64 -w0 gagal.jpg)"
}
trap 'catat || true' ERR
adb install -r /opt/kaswar/unduh/kaswar-notif.apk
adb logcat -c
adb shell am start -W -n $P/.Utama
tampil 'Izinkan setelan terbatas'
layar belum
adb shell cmd notification allow_listener $P/$P.Pendengar
tampil 'Sudah diizinkan' # aplikasinya tidak dibuka ulang, layarnya harus berubah sendiri
layar sudah
adb shell dumpsys notification | grep "$P/$P.Pendengar" >/dev/null
if adb logcat -d | grep -A8 'FATAL EXCEPTION'; then exit 1; fi
adb shell pidof $P
for g in belum sudah; do echo "gambar $g $(base64 -w0 $g.jpg)"; done
