#!/bin/bash
# Menyalin seluruh database tiap 15 menit, dikunci sandi, lalu mengirimnya ke penyimpanan lain kalau sudah diisi.
# shortcut: tiap kali menyalin penuh. Kalau lamanya sudah lebih dari 1 menit, ganti dengan pgBackRest yang mengirim perubahannya saja.
set -eu -o pipefail
umask 077
export RCLONE_CONFIG_JAUH_TYPE=s3 RCLONE_CONFIG_JAUH_PROVIDER=Other RCLONE_CONFIG_JAUH_ENDPOINT="${CADANGAN_ALAMAT:-}" \
  RCLONE_CONFIG_JAUH_ACCESS_KEY_ID="${CADANGAN_ID:-}" RCLONE_CONFIG_JAUH_SECRET_ACCESS_KEY="${CADANGAN_KUNCI:-}" RCLONE_S3_NO_CHECK_BUCKET=true RCLONE_LOG_LEVEL=ERROR

# Cadangan tidak boleh memenuhi disk, karena databasenya ikut berhenti. Yang lewat 2 jam disisakan satu per jam,
# dan kalau disk terisi 80% yang paling lama dibuang sampai tersisa 4. Cadangan harian tidak disentuh.
terisi() { df --output=pcent /cadangan | tail -n 1 | tr -dc 0-9; }
longgarkan() {
  local f jam lalu=''
  for f in $(find /cadangan -name 'kaswar-*.enc' -mmin +120 | sort); do jam=${f##*/}; jam=${jam:0:18}; if [ "$jam" = "$lalu" ]; then rm -f "$f"; fi; lalu=$jam; done
  for f in $(find /cadangan -name 'kaswar-*.enc' | sort | head -n -4); do if [ "$(terisi)" -lt 80 ]; then return; fi; rm -f "$f"; done
  if [ "$(terisi)" -ge 80 ]; then echo "PERHATIAN: disk terisi $(terisi)%. Tambah ruang disk VPS."; fi
}

salin() {
  exec 9>/cadangan/.kunci; flock 9 # jangan bertabrakan dengan yang dijalankan tangan
  longgarkan
  f="kaswar-$(date +%Y%m%d-%H%M%S).sql.gz.enc"
  pg_dumpall --clean --if-exists | gzip | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:SANDI_CADANGAN -out "/cadangan/$f.belum"
  # Dibuka lagi sampai baris terakhir, supaya salinan yang rusak ketahuan hari ini, bukan saat dibutuhkan.
  openssl enc -d -aes-256-cbc -pbkdf2 -pass env:SANDI_CADANGAN -in "/cadangan/$f.belum" | gzip -dc | tail -n 5 | grep -q 'cluster dump complete'
  mv "/cadangan/$f.belum" "/cadangan/$f"
  hari="harian-$(date +%Y%m%d).sql.gz.enc"
  [ -e "/cadangan/$hari" ] || cp "/cadangan/$f" "/cadangan/$hari"
  find /cadangan -name 'kaswar-*' -mmin +1440 -delete
  find /cadangan -name 'harian-*' -mtime +14 -delete
  rm -f /cadangan/*.belum
  if [ -n "${CADANGAN_EMBER:-}" ]; then
    rclone copyto "/cadangan/$f" "jauh:$CADANGAN_EMBER/baru/$f"
    rclone copyto "/cadangan/$hari" "jauh:$CADANGAN_EMBER/harian/$hari"
    [ ! -e /cadangan/kunci-notif.enc ] || rclone copyto /cadangan/kunci-notif.enc "jauh:$CADANGAN_EMBER/kunci-notif.enc"
    rclone delete --min-age 2d "jauh:$CADANGAN_EMBER/baru"
    rclone delete --min-age 30d "jauh:$CADANGAN_EMBER/harian"
  fi
  if [ -n "${PANTAU_CADANGAN:-}" ]; then rclone copyurl -q "$PANTAU_CADANGAN" /tmp/pantau || true; fi
  echo "tersimpan: $f ($(wc -c <"/cadangan/$f") bita)"
}
case "${1:-}" in
  sekali) salin ;;
  buka) openssl enc -d -aes-256-cbc -pbkdf2 -pass env:SANDI_CADANGAN -in "/cadangan/$2" | gzip -dc ;;
  *) while :; do bash "$0" sekali || echo 'GAGAL membuat cadangan'; sleep 900; done ;;
esac
