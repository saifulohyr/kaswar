-- Tagihan aktivasi yang tampil langsung di Kaswar: `cara` nama bank, toko, atau QRIS, `kode` nomor atau isi QR-nya, `rujukan` nomor QRIS di DOKU.
-- Ketiganya kosong kalau dibayar di halaman DOKU.
alter table pembayaran add column cara text, add column kode text, add column rujukan text;
