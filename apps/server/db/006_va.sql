-- Tagihan aktivasi yang nomor virtual account-nya tampil langsung di Kaswar. Kosong kalau dibayar di halaman DOKU.
alter table pembayaran add column bank text, add column va text;
