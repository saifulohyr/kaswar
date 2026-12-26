#!/usr/bin/env bash
# Pemasang dan perintah sehari-hari server Kaswar, untuk Ubuntu atau Debian.
set -euo pipefail
RUMAH=/opt/kaswar REPO=${KASWAR_REPO:-https://github.com/saifulohyr/kaswar.git}

gagal() { echo "GAGAL: $*" >&2; exit 1; }
dc() { docker compose --env-file "$RUMAH/.env" -f "$RUMAH/pasang/compose.yaml" "$@"; }
acak() { openssl rand -hex 24; }

pasang() {
  local domain=${1:-}
  [[ $domain =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || gagal "tulis domainnya, contoh: pasang kaswar.my.id"
  command -v apt-get >/dev/null || gagal 'server ini bukan Ubuntu atau Debian.'
  echo '1/4 Menyiapkan server'
  export DEBIAN_FRONTEND=noninteractive
  apt-get -o DPkg::Lock::Timeout=300 -qq update
  apt-get -o DPkg::Lock::Timeout=300 -qq install -y git curl openssl ca-certificates unattended-upgrades fail2ban >/dev/null
  printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' >/etc/apt/apt.conf.d/20auto-upgrades
  docker compose version >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh >/dev/null
  # Membangun aplikasi perlu sekitar 2 GB memori. VPS kecil dibantu swap.
  if (( $(free -m | awk '/^Mem|^Swap/ {n+=$2} END {print n}') < 3500 )) && [[ ! -e /swapkaswar ]]; then
    if fallocate -l 2G /swapkaswar && chmod 600 /swapkaswar && mkswap /swapkaswar >/dev/null && swapon /swapkaswar; then echo '/swapkaswar none swap sw 0 0' >>/etc/fstab; else rm -f /swapkaswar; fi
  fi

  echo '2/4 Mengambil kode'
  if [[ -d $RUMAH/.git ]]; then git -C "$RUMAH" fetch -q origin main && git -C "$RUMAH" checkout -q -B main origin/main; else git clone -q --branch main "$REPO" "$RUMAH"; fi
  mkdir -p "$RUMAH/cadangan" "$RUMAH/unduh"; chmod 700 "$RUMAH/cadangan"
  if [[ ! -e $RUMAH/.env ]]; then
    ( umask 077; cat >"$RUMAH/.env" <<ISI
DOMAIN=$domain
SANDI_DB=$(acak)
SANDI_PUSAT=$(acak)
SANDI_CADANGAN=$(acak)

# Diisi saat akunnya sudah ada, lalu jalankan: kaswar perbarui
GOOGLE_ID=
GOOGLE_RAHASIA=
WA_NOMOR=
WA_RAHASIA=
WA_TOKEN=
DOKU_KLIEN=
DOKU_RAHASIA=
DOKU_KUNCI_PRIBADI=
DOKU_BANK=
DOKU_TOKO=
DOKU_QRIS=
VITE_WA_BANTUAN=

# Penyimpanan cadangan di luar server (Backblaze B2 atau yang memakai cara S3)
CADANGAN_ALAMAT=
CADANGAN_EMBER=
CADANGAN_ID=
CADANGAN_KUNCI=
PANTAU_CADANGAN=
ISI
    )
  else sed -i "s/^DOMAIN=.*/DOMAIN=$domain/" "$RUMAH/.env"; fi
  ln -sf "$RUMAH/pasang/kaswar.sh" /usr/local/bin/kaswar

  echo '3/4 Membangun aplikasi, sekitar 3 sampai 10 menit'
  dc build -q
  echo '4/4 Menyalakan'
  dc up -d --wait --quiet-pull
  periksa
}

periksa() {
  local d; d=$(sed -n 's/^DOMAIN=//p' "$RUMAH/.env")
  dc ps --format 'table {{.Service}}\t{{.Status}}'
  for _ in {1..12}; do
    if curl -fsS -m 10 "https://$d/api/sehat" >/dev/null 2>&1; then echo; echo "BERHASIL. Buka https://$d"; dc exec -T aplikasi node src/admin.ts dobel || true; return; fi
    sleep 5
  done
  echo; echo "Aplikasinya jalan, tapi https://$d belum bisa dibuka."
  echo "Periksa dua hal: domain sudah mengarah ke IP server ini, dan port 80 serta 443 terbuka di firewall penyedia VPS."
  echo "Setelah itu tunggu beberapa menit, lalu jalankan: kaswar periksa"
}

perbarui() {
  local lama; lama=$(git -C "$RUMAH" rev-parse HEAD)
  dc exec -T cadangan bash /cadangan.sh sekali || gagal 'cadangan sebelum pembaruan tidak berhasil dibuat, jadi tidak dilanjutkan.'
  git -C "$RUMAH" fetch -q origin
  git -C "$RUMAH" checkout -q --detach "${1:-origin/main}"
  if dc build -q && dc up -d --wait; then dc exec -T caddy caddy reload --config /etc/caddy/Caddyfile 2>/dev/null || echo 'Pengaturan Caddy tidak terbaca, yang lama tetap dipakai.'; docker image prune -f >/dev/null; periksa
  else
    echo 'Versi baru tidak mau menyala. Kembali ke versi sebelumnya.'
    dc logs --tail 30 aplikasi || true
    git -C "$RUMAH" checkout -q --detach "$lama"; dc build -q; dc up -d --wait; gagal 'pembaruan dibatalkan, versi lama sudah jalan lagi.'
  fi
}

# Mengisi kunci masuk Google tanpa membuka .env. Rahasianya tidak tampil saat ditempel.
google() {
  local id rahasia baru=$RUMAH/.env.baru
  read -rp 'Tempel Client ID, lalu Enter: ' id </dev/tty
  [[ $id =~ ^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$ ]] || gagal 'Client ID berakhiran .apps.googleusercontent.com. Salin lagi dari Google.'
  read -rsp 'Tempel Client secret, lalu Enter (tidak akan terlihat): ' rahasia </dev/tty; echo
  [[ $rahasia =~ ^[A-Za-z0-9_-]{10,}$ ]] || gagal 'Client secret kosong atau tidak lengkap. Salin lagi dari Google.'
  ( umask 077; grep -v '^GOOGLE_' "$RUMAH/.env" >"$baru"; printf '\nGOOGLE_ID=%s\nGOOGLE_RAHASIA=%s\n' "$id" "$rahasia" >>"$baru" )
  mv "$baru" "$RUMAH/.env"
  dc up -d --wait
  periksa
}

# Mengisi kunci pembayaran DOKU, lalu menanyakan ke DOKU apakah kuncinya diterima.
doku() {
  local id rahasia baru=$RUMAH/.env.baru
  read -rp 'Tempel Client ID DOKU, lalu Enter: ' id </dev/tty
  [[ $id =~ ^[A-Za-z0-9-]{8,}$ ]] || gagal 'Client ID kosong atau tidak lengkap. Salin lagi dari DOKU.'
  read -rsp 'Tempel Secret Key DOKU, lalu Enter (tidak akan terlihat): ' rahasia </dev/tty; echo
  [[ $rahasia =~ ^[A-Za-z0-9_-]{10,}$ ]] || gagal 'Secret Key kosong atau tidak lengkap. Salin lagi dari DOKU.'
  ( umask 077; grep -vE '^DOKU_(KLIEN|RAHASIA)=' "$RUMAH/.env" >"$baru"; printf '\nDOKU_KLIEN=%s\nDOKU_RAHASIA=%s\n' "$id" "$rahasia" >>"$baru" )
  mv "$baru" "$RUMAH/.env"
  dc up -d --wait
  dc exec -T aplikasi node src/admin.ts doku
  periksa
}

# Memilih cara bayar yang tampil langsung di Kaswar. Yang belum siap dilewati dulu, dan bisa dinyalakan kapan saja.
# Kunci pribadinya dibuat di sini dan tidak pernah keluar dari server ini.
doku_cara() {
  local kunci bank toko qris isi baru=$RUMAH/.env.baru
  ambil() { sed -n "s/^$1=//p" "$RUMAH/.env"; }
  kunci=$(ambil DOKU_KUNCI_PRIBADI) bank=$(ambil DOKU_BANK) toko=$(ambil DOKU_TOKO) qris=$(ambil DOKU_QRIS)
  [[ -n $kunci ]] || kunci=$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null | base64 -w0)
  simpan_cara() { ( umask 077; grep -vE '^DOKU_(KUNCI_PRIBADI|BANK|TOKO|QRIS)=' "$RUMAH/.env" >"$baru"; printf 'DOKU_KUNCI_PRIBADI=%s\nDOKU_BANK=%s\nDOKU_TOKO=%s\nDOKU_QRIS=%s\n' "$kunci" "$bank" "$toko" "$qris" >>"$baru" ); mv "$baru" "$RUMAH/.env"; }
  simpan_cara
  echo 'Di tiap pertanyaan: Enter untuk membiarkan, atau ketik - untuk mematikan.'
  echo; echo "1. Alfamart dan Indomaret. Sekarang: ${toko:-mati}"
  read -rp '   Ketik yang mau ditampilkan, misalnya: Alfamart Indomaret : ' isi </dev/tty
  [[ -z $isi || $isi == - || $isi =~ ^((Alfamart|Indomaret)\ *)+$ ]] || gagal 'tulis Alfamart, Indomaret, atau keduanya.'
  [[ -z $isi ]] || toko=${isi#-}
  echo; echo '   Untuk bank dan QRIS, salin semua baris ini lalu tempel di DOKU: Settings, API Keys, Merchant Public Key.'
  echo; base64 -d <<<"$kunci" | openssl pkey -pubout
  echo; echo "2. Transfer bank. Sekarang: ${bank:-mati}"
  echo '   Tulis awalan nomor (BIN) tiap bank dari DOKU. Pilihan: BRI BNI BCA Mandiri BSI CIMB Permata Danamon BTN Sinarmas BJB'
  read -rp '   Contoh bentuknya BRI=12345 BNI=67890 : ' isi </dev/tty
  [[ -z $isi || $isi == - || $isi =~ ^((BRI|BNI|BCA|Mandiri|BSI|CIMB|Permata|Danamon|BTN|Sinarmas|BJB)=[0-9]{1,8}\ *)+$ ]] || gagal 'penulisannya belum benar. Contoh: BRI=12345 BNI=67890'
  [[ -z $isi ]] || bank=${isi#-}
  echo; echo "3. QRIS. Sekarang: ${qris:-mati}"
  read -rp '   Tulis Merchant ID QRIS dari DOKU, spasi, lalu kode pos usahamu : ' isi </dev/tty
  [[ -z $isi || $isi == - || $isi =~ ^[A-Za-z0-9][A-Za-z0-9-]*\ [0-9]{5}$ ]] || gagal 'penulisannya belum benar. Contoh: 12345 60123'
  [[ -z $isi ]] || qris=${isi#-}
  simpan_cara
  dc up -d --wait
  dc exec -T aplikasi node src/admin.ts doku
  periksa
}

# Menandatangani Kaswar Notif dan menaruhnya di /unduh. APK mentahnya dibuat GitHub, kuncinya dibuat di sini dan tidak pernah keluar tanpa sandi.
# Kuncinya harus sama selamanya: kalau berganti, Android menolak pembaruan di HP yang sudah memasang.
notif() {
  local k=$RUMAH/kunci salinan=$RUMAH/cadangan/kunci-notif.enc unduh=$RUMAH/unduh/kaswar-notif.apk SANDI
  SANDI=$(sed -n 's/^SANDI_CADANGAN=//p' "$RUMAH/.env"); export SANDI; [[ -n $SANDI ]] || gagal 'SANDI_CADANGAN di .env kosong.'
  if ! command -v apksigner >/dev/null || ! command -v keytool >/dev/null; then
    echo 'Memasang alat tanda tangan, sekali saja'
    export DEBIAN_FRONTEND=noninteractive
    apt-get -o DPkg::Lock::Timeout=300 -qq update
    apt-get -o DPkg::Lock::Timeout=300 -qq install -y --no-install-recommends default-jre-headless apksigner >/dev/null
  fi
  umask 077; mkdir -p "$k"
  if [[ ! -e $k/notif.p12 && -e $salinan ]]; then
    openssl enc -d -aes-256-cbc -pbkdf2 -pass env:SANDI -in "$salinan" 2>/dev/null | tar xz -C "$k" 2>/dev/null || { rm -f "$k"/notif.p12 "$k"/sandi; gagal 'cadangan kuncinya tidak bisa dibuka. Pakai SANDI_CADANGAN yang lama, jangan membuat kunci baru.'; }
  elif [[ ! -e $k/notif.p12 ]]; then
    acak >"$k/sandi"
    keytool -genkeypair -storetype PKCS12 -keystore "$k/notif.p12" -storepass:file "$k/sandi" -alias kaswar -keyalg RSA -keysize 3072 -validity 12000 -dname CN=Kaswar 2>/dev/null || gagal 'kunci tidak bisa dibuat.'
  fi
  tar cz -C "$k" notif.p12 sandi | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:SANDI -out "$salinan.baru" && mv "$salinan.baru" "$salinan"
  curl -fsSL -o "$k/mentah.apk" "${KASWAR_NOTIF:-https://github.com/saifulohyr/kaswar/releases/latest/download/kaswar-notif-mentah.apk}" || gagal 'APK mentahnya belum ada di GitHub.'
  apksigner sign --ks "$k/notif.p12" --ks-pass "file:$k/sandi" --v4-signing-enabled false --out "$k/jadi.apk" "$k/mentah.apk" 2>/dev/null || gagal 'APK tidak bisa ditandatangani.'
  local sidik; sidik=$(apksigner verify --print-certs "$k/jadi.apk" 2>/dev/null | sed -n 's/.*SHA-256 digest: //p' | head -1); [[ -n $sidik ]] || gagal 'tanda tangannya tidak lolos pemeriksaan.'
  install -m 644 "$k/jadi.apk" "$unduh"; chmod 755 "$RUMAH/unduh"; rm -f "$k/mentah.apk" "$k/jadi.apk"
  echo "BERHASIL. Unduh dari HP Android: https://$(sed -n 's/^DOMAIN=//p' "$RUMAH/.env")/unduh/kaswar-notif.apk"
  echo "Sidik jari kunci (bukan rahasia, dipakai saat daftar di Google): $sidik"
}

pulihkan() {
  local f=${1:-}
  [[ -n $f && -e $RUMAH/cadangan/$f ]] || { ls -1t "$RUMAH/cadangan"; gagal 'tulis nama file cadangannya, salah satu dari daftar di atas.'; }
  echo "Semua data sekarang akan DIGANTI dengan isi $f."
  read -rp 'Ketik PULIHKAN untuk lanjut: ' j </dev/tty; [[ $j == PULIHKAN ]] || gagal 'dibatalkan.'
  pulihkan_isi "$f"
}
pulihkan_isi() {
  dc run --rm -T --no-deps cadangan buka "$1" | tail -n 5 | grep -q 'cluster dump complete' || gagal 'file ini rusak atau SANDI_CADANGAN di .env berbeda. Data sekarang tidak disentuh.'
  dc stop aplikasi cadangan
  dc run --rm -T --no-deps cadangan buka "$1" | dc exec -T db psql -q -U postgres -d postgres 2>&1 >/dev/null | grep -v 'role "postgres"\|current user cannot be dropped' || true
  dc up -d --wait
  echo "Selesai. Jumlah warung: $(dc exec -T db psql -U postgres -d kaswar -Atc 'select count(*) from warung')"
}

utama() {
  local p=${1:-}; shift || true
  [[ $EUID -eq 0 ]] || gagal 'jalankan dengan sudo di depannya.'
  case $p in
    pasang) pasang "$@" ;;
    perbarui) perbarui "$@" ;;
    periksa) periksa ;;
    google) google ;;
    doku) doku ;;
    doku-cara) doku_cara ;;
    notif) notif ;;
    admin) dc exec -T aplikasi node src/admin.ts "$@" ;;
    cadangkan) dc exec -T cadangan bash /cadangan.sh sekali ;;
    pulihkan) pulihkan "$@" ;;
    log) dc logs --tail 100 "${1:-aplikasi}" ;;
    *) echo 'Pakai: kaswar pasang DOMAIN | perbarui | periksa | google | doku | doku-cara | notif | admin ... | cadangkan | pulihkan FILE | log' ;;
  esac
}
utama "$@"
