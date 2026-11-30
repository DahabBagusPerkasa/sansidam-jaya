# Sansidam Jaya

Website Sansidam Jaya berbasis Next.js. Area pengelola saat ini berupa halaman kosong yang hanya dapat dibuka dengan sesi Supabase Auth yang sah.

## Login pengelola

Login tersembunyi dibuka dengan menekan **A**, **D**, dan **M** berurutan. Nama dan role diverifikasi di server terhadap tabel `public.user`; Supabase Auth mengirimkan OTP ke email pada baris tersebut. Sesi disimpan dalam cookie `HttpOnly`, dan akses `/admin` maupun `/super-admin` selalu diverifikasi kembali di server.

### Konfigurasi lokal

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` dari Supabase Dashboard → Project Settings → API. **Jangan** beri awalan `NEXT_PUBLIC_` pada service-role key dan jangan pernah memasukkannya ke kode browser.
3. Isi `ADMIN_CHALLENGE_SECRET` dengan secret acak minimal 32 karakter. Contoh membuatnya di Node.js:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

4. Pastikan tabel `public.user` mempunyai kolom `nama` (text), `role` (text), dan `email` (text), dengan role tepat `admin` atau `super-admin`. Hindari baris nama/role ganda serta gunakan email dalam huruf kecil.
5. Jalankan `npm run dev`.

### Pengaturan Supabase yang wajib

- Aktifkan provider **Email** pada Authentication. Jika alamat admin belum ada di Auth, izinkan pendaftaran Email atau buat akun Auth untuk alamat tersebut terlebih dahulu. Akun Auth tanpa baris yang cocok di `public.user` tetap tidak memperoleh akses panel.
- Atur panjang **Email OTP** menjadi **8 digit** dan masa berlakunya **180 detik**. Aplikasi menolak challenge setelah 3 menit.
- Gunakan template tunggal di [docs/supabase-email-otp-template.html](./docs/supabase-email-otp-template.html) pada Authentication → Email Templates. Ganti `YOUR-PRODUCTION-DOMAIN` dengan domain website produksi Anda, tanpa `https://` di dalam placeholder tersebut; hasil URL gambar harus langsung membuka file PNG. `https://vercel.app` bukan alamat gambar.
- Subject email di Supabase: `[Sansidam Jaya] Kode verifikasi akses pengelola`.
- Email client tidak mengizinkan tombol JavaScript untuk menyalin kode atau countdown yang berjalan. Template menampilkan OTP sebagai teks mudah dipilih/disalin dan menyatakan masa berlaku; server Supabase tetap mengatur TTL 180 detik. Di halaman login, tempel kode ke kolom OTP; kolom menerima paste 8 digit.

- Gunakan SMTP tepercaya untuk pengiriman email produksi. Atur rate limit Auth dan proteksi rate-limit/WAF di hosting sebelum membuka layanan ke publik. Jangan aktifkan CAPTCHA Auth Supabase sebelum token CAPTCHA diintegrasikan ke form login; CAPTCHA yang aktif tanpa token akan membuat permintaan OTP ditolak.
- SMTP bawaan Supabase hanya dapat mengirim ke alamat anggota organisasi dan memiliki batas kirim rendah. Untuk mengirim ke email admin lain, buka **Authentication → SMTP Settings**, aktifkan Custom SMTP, lalu isi host, port, user, password, sender email, dan sender name dari penyedia email. Pastikan sender/domain diverifikasi dan SPF/DKIM aktif. Jangan masukkan kredensial SMTP ke `.env.local` project ini; simpan di Dashboard Supabase.
- Jika endpoint menampilkan HTTP 500, buka **Logs → Auth** di Supabase pada waktu percobaan. Untuk pemeriksaan lewat SQL Editor (sumber data **Logs**), gunakan:

  ```sql
  SELECT
    timestamp,
    log_attributes['msg'] AS msg,
    event_message,
    log_attributes['status'] AS status,
    log_attributes['path'] AS path,
    log_attributes['level'] AS level
  FROM logs
  WHERE source = 'auth_logs'
    AND (
      toInt32OrZero(log_attributes['status']) = 500
      OR log_attributes['level'] IN ('error', 'fatal')
    )
  ORDER BY timestamp DESC
  LIMIT 100;
  ```

  Jika log menyebut `gomail`/SMTP, periksa host, port, kredensial, sender, dan limit penyedia email. Jika log menyebut trigger, constraint, atau SQLSTATE, perbaiki objek database yang disebut sebelum mencoba OTP lagi.
- Aktifkan RLS pada `public.user`; endpoint aplikasi memakai service-role key yang hanya berada di server, jadi browser tidak perlu kebijakan baca. Contoh penguncian akses tabel:

  ```sql
  ALTER TABLE public."user" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public."user" FROM PUBLIC, anon, authenticated;
  GRANT SELECT ON TABLE public."user" TO service_role;
  ```

- Jangan tambahkan tabel `public.user` ke Realtime/publication. Data email dan daftar admin tidak perlu dikirim ke browser.
- OTP Supabase dapat membuat identitas Auth ketika email belum pernah login. Hak akses panel tetap dibatasi oleh kecocokan email dan role pada `public.user`; akun Auth saja tidak memberikan akses.

## Menjalankan project

```powershell
npm run dev
```

Pemeriksaan:

```powershell
npm run lint
npm run build
```
