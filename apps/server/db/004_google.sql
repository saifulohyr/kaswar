-- Masuk lewat Google. Yang dikenali adalah id akunnya (sub), karena alamat emailnya bisa berganti.
alter table akun drop constraint akun_check, add column google text unique, add column email text, add constraint akun_ada_id check (num_nonnulls(wa, bsuid, google) > 0);
-- Tiket Google tidak punya kode, karena tidak ada yang perlu dikirim lewat WhatsApp.
alter table verifikasi alter column kode drop not null, add column google text, add column email text;
