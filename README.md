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

4. Pastikan tabel `public.user` mempunyai kolom `nama` (text), `role` (text), `email` (text), dan `password` (text), dengan role tepat `admin` atau `super-admin`. Hindari baris nama/email ganda serta gunakan email dalam huruf kecil.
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
- Aktifkan RLS pada `public.user` serta buat tabel `public.admin_sessions` untuk sesi login 5 hari dan tracking login Super-admin. Endpoint aplikasi memakai service-role key yang hanya berada di server, jadi browser tidak perlu kebijakan baca. Jalankan SQL berikut di Supabase SQL Editor:

  ```sql
  ALTER TABLE public."user" ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public."user" FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."user" TO service_role;

  CREATE TABLE IF NOT EXISTS public.admin_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash text NOT NULL UNIQUE,
    user_email text NOT NULL,
    user_nama text NOT NULL,
    user_role text NOT NULL CHECK (user_role IN ('admin', 'super-admin')),
    is_active boolean NOT NULL DEFAULT true,
    login_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    logout_at timestamptz NULL,
    user_agent text NULL,
    ip_address text NULL
  );

  CREATE INDEX IF NOT EXISTS admin_sessions_login_at_idx
    ON public.admin_sessions (login_at DESC);
  CREATE INDEX IF NOT EXISTS admin_sessions_active_idx
    ON public.admin_sessions (is_active, expires_at);

  ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.admin_sessions FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_sessions TO service_role;
  ```

- Jangan tambahkan tabel `public.user` ke Realtime/publication. Data email dan daftar admin tidak perlu dikirim ke browser.
- OTP Supabase dapat membuat identitas Auth ketika email belum pernah login. Hak akses panel tetap dibatasi oleh kecocokan email dan role pada `public.user`; akun Auth saja tidak memberikan akses.

## Pengaduan layanan

Tombol **Pengaduan** di pojok halaman membuka formulir untuk pengunjung. Laporan dikirim ke endpoint server, lalu disimpan ke `public.pengaduan` sebagai `laporan` (text) dan `task` (boolean, nilai awal `false`). Service-role key tidak pernah dikirim ke browser. Pengunjung tidak diberi akses baca ke isi tabel.

Pastikan tabel `public.pengaduan` memiliki kolom `laporan` bertipe `text` dan `task` bertipe `boolean` (opsional: default `false`). Aktifkan RLS, cabut hak akses publik, lalu izinkan service role melakukan insert:

```sql
ALTER TABLE public.pengaduan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pengaduan FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.pengaduan TO service_role;
```

Jika project memakai kebijakan/privilege khusus, pastikan `service_role` tetap punya izin `INSERT`. Jangan membuat policy insert untuk `anon` atau menambahkan tabel ini ke Realtime; submit dilakukan server-side. Karena endpoint dapat digunakan pengunjung tanpa login, aktifkan rate limit/WAF di hosting untuk `/api/complaints` sebelum production.

## Menjalankan project

```powershell
npm run dev
```

Pemeriksaan:

```powershell
npm run lint
npm run build
```
