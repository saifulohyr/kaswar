#!/bin/sh
# Dijalankan sekali saat database masih kosong. Aplikasi memakai akun biasa, bukan akun super.
set -e
psql -v ON_ERROR_STOP=1 -v sandi="$SANDI_DB" -U postgres <<'S'
create role kaswar login createrole password :'sandi';
create database kaswar owner kaswar;
S
