# Sansidam Jaya

<p align="center">
  <img src="public/images/logo%201.png" alt="Logo Sansidam Jaya" width="140">
</p>

Website Sansidam Jaya untuk informasi publik, berita, galeri, dan layanan pengaduan, dengan area pengelola terpisah untuk Admin dan Super-admin.

## Struktur project

```text
app/
├── (admin)/               # Workspace, dashboard, dan pengelolaan konten
├── api/                   # Route handler autentikasi dan data
├── berita/                # Daftar berita publik
├── galeri/                # Daftar galeri publik
├── admin-access.tsx       # Dialog login tersembunyi
├── complaint-widget.tsx   # Form pengaduan publik
├── layout.tsx             # Layout dan komponen global
├── page.tsx               # Beranda
└── remote-image.tsx       # Status pemuatan gambar remote
lib/
├── admin-auth.ts          # Verifikasi pengelola dan sesi
├── complaints.ts          # Akses data pengaduan
├── content-limits.ts      # Batas konten beranda
├── news.ts                # Akses data berita
├── social-media.ts        # Akses tautan dan ikon media sosial
├── storage-media.ts       # Integrasi Supabase Storage
└── visual-content.ts      # Akses galeri dan hero
public/
└── images/                # Logo, ikon, dan aset gambar
package.json               # Dependensi dan perintah project
next.config.ts             # Konfigurasi Next.js
```

## Teknologi

- Next.js 16 dengan App Router dan React 19
- TypeScript
- CSS Modules dan stylesheet global
- Supabase: PostgreSQL, Auth, REST API, dan Storage
- ESLint

## Fitur

- Beranda dan halaman semua-berita serta semua-galeri.
- Pengelolaan berita, galeri, hero, sesi, dan pengaduan dari workspace Admin/Super-admin.
- Pengelolaan tautan dan ikon media sosial untuk footer.
- Form pengaduan untuk pengunjung.
- Login pengelola tersembunyi dengan verifikasi password dan kode OTP email.
- Dialog login dapat dibuka dengan urutan tombol **A**, **D**, **M** di keyboard, atau mengetuk logo beranda **5 kali dalam 2,5 detik** di ponsel.

## Login pengelola

Pada langkah awal login, nama dan password diperiksa di server terhadap tabel `public.user`. Role tidak dipilih di form: role dan email ditentukan dari data yang cocok, lalu Supabase Auth mengirimkan OTP ke email terdaftar. Kode OTP terdiri dari 8 digit dan berlaku 3 menit. Setelah verifikasi, role dari database menentukan tujuan `/admin` atau `/super-admin`. Sesi disimpan dalam cookie `HttpOnly`, dan akses halaman pengelola diverifikasi kembali di server.

### Konfigurasi lokal

1. Buat file `.env.local` di root project dan isi variabel yang diperlukan:

   ```env
   SUPABASE_URL=
   SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   ADMIN_CHALLENGE_SECRET=
   NEXT_PUBLIC_SITE_URL=
   ```

   Ambil Project URL dan API keys dari dashboard Supabase. `SUPABASE_URL` sebaiknya berisi Project URL, bukan URL endpoint tabel REST. `ADMIN_CHALLENGE_SECRET` harus berupa nilai acak minimal 32 karakter. Isi `NEXT_PUBLIC_SITE_URL` dengan URL canonical website saat sudah diketahui; variabel ini opsional untuk lokal. Jangan tulis nilai konfigurasi atau kredensial ke README, source code, atau commit. File `.env.local` diabaikan Git. `SUPABASE_SERVICE_ROLE_KEY` hanya digunakan di server; jangan beri awalan `NEXT_PUBLIC_` atau kirimkan ke browser.
2. Pastikan tabel `public.user` mempunyai kolom `nama` (text), `role` (text), `email` (text), dan `password` (text), dengan role tepat `admin` atau `super-admin`. Hindari baris nama/email ganda serta gunakan email dalam huruf kecil.
3. Instal dependensi dan jalankan project:

   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```

### Penggunaan area pengelola

1. Buka website, lalu tekan **A**, **D**, **M** berurutan pada keyboard; di ponsel, ketuk logo beranda lima kali dalam 2,5 detik.
2. Masukkan nama dan password pengelola. Kode verifikasi 8 digit dikirim ke alamat email yang terdaftar.
3. Masukkan kode sebelum masa berlakunya habis. Admin diarahkan ke `/admin`, Super-admin ke `/super-admin`.
4. Gunakan navigasi bagian untuk mengelola pengaduan, berita, galeri, hero, dan media sosial. Super-admin juga memiliki menu akses dan riwayat sesi.
5. Berita dan galeri yang dipilih untuk beranda memakai toggle pada formulir. Maksimum tiga berita dan empat galeri dapat dipilih; item lain tetap tampil di halaman semua-berita/semua-galeri.
6. Untuk keluar, gunakan tombol **Keluar** di area pengelola. Sesi juga berakhir otomatis sesuai masa sesi.

### Pengaturan Supabase yang wajib

- Aktifkan provider **Email** pada Authentication. Jika alamat admin belum ada di Auth, izinkan pendaftaran Email atau buat akun Auth untuk alamat tersebut terlebih dahulu. Akun Auth tanpa baris yang cocok di `public.user` tetap tidak memperoleh akses panel.
- Atur panjang **Email OTP** menjadi **8 digit** dan masa berlakunya **180 detik**. Aplikasi menolak challenge setelah 3 menit.
- Atur template email OTP pada Authentication → Email Templates di Supabase Dashboard. Gunakan placeholder token OTP Supabase (`{{ .Token }}`) dan periksa hasil kirim di inbox serta folder spam. Template email dikelola di dashboard Supabase, bukan sebagai file project.
- Subject email di Supabase: `[Sansidam Jaya] Kode verifikasi akses pengelola`.
- Email client tidak mengizinkan tombol JavaScript untuk menyalin kode atau countdown yang berjalan. Buat kode mudah dibaca/disalin dan sertakan pemberitahuan masa berlakunya; server Supabase tetap mengatur TTL 180 detik. Di halaman login, tempel kode ke kolom OTP; kolom menerima paste 8 digit.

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
- Aktifkan RLS pada `public.user` serta buat tabel `public.admin_sessions` untuk sesi login 5 hari dan tracking login Super-admin. Maksimal dua browser/perangkat dapat aktif untuk satu akun; login dari perangkat ketiga ditolak sampai sesi lama berakhir atau ditutup oleh Super-admin. Sesi terikat pada cookie perangkat HttpOnly, bukan hanya cookie sesi. Endpoint aplikasi memakai service-role key yang hanya berada di server, jadi browser tidak perlu kebijakan baca. Jalankan SQL berikut di Supabase SQL Editor:

  Catatan: pembaruan ini menonaktifkan sesi aktif lama yang belum memiliki identitas perangkat. Setelah menjalankan SQL, admin perlu login ulang. Satu browser/profile adalah satu perangkat; tab dalam browser yang sama berbagi sesi, sedangkan Chrome dan Edge dihitung terpisah. Cookie perangkat bertahan saat logout. Cookie sesi bertahan saat browser ditutup/restart dan berlaku 5 hari sejak login; logout manual atau kedaluwarsa mengakhiri sesi. Jika cookie dihapus atau profil browser diganti, browser tersebut dihitung sebagai perangkat baru. Browser tidak dapat mengidentifikasi laptop fisik lintas-browser secara andal.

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
    ip_address text NULL,
    device_id_hash text NULL
  );

  ALTER TABLE public.admin_sessions
    ADD COLUMN IF NOT EXISTS device_id_hash text NULL;

  UPDATE public.admin_sessions
  SET is_active = false,
      logout_at = COALESCE(logout_at, now())
  WHERE is_active = true
    AND device_id_hash IS NULL;

  CREATE INDEX IF NOT EXISTS admin_sessions_login_at_idx
    ON public.admin_sessions (login_at DESC);
  CREATE INDEX IF NOT EXISTS admin_sessions_active_idx
    ON public.admin_sessions (is_active, expires_at);

  UPDATE public.admin_sessions
  SET is_active = false
  WHERE is_active = true
    AND expires_at <= now();

  WITH ranked_active_devices AS (
    SELECT id,
           row_number() OVER (
             PARTITION BY lower(user_email), device_id_hash
             ORDER BY login_at DESC, id DESC
           ) AS position
    FROM public.admin_sessions
    WHERE is_active = true
      AND logout_at IS NULL
      AND device_id_hash IS NOT NULL
  )
  UPDATE public.admin_sessions AS sessions
  SET is_active = false,
      logout_at = now()
  FROM ranked_active_devices AS ranked
  WHERE sessions.id = ranked.id
    AND ranked.position > 1;

  CREATE UNIQUE INDEX IF NOT EXISTS admin_sessions_one_active_session_per_device_idx
    ON public.admin_sessions (lower(user_email), device_id_hash)
    WHERE is_active = true AND logout_at IS NULL;

  CREATE OR REPLACE FUNCTION public.create_admin_session_for_device(
    p_id uuid,
    p_token_hash text,
    p_device_id_hash text,
    p_user_email text,
    p_user_nama text,
    p_user_role text,
    p_expires_at timestamptz,
    p_user_agent text,
    p_ip_address text
  )
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $function$
  DECLARE
    active_device_count integer;
  BEGIN
    IF p_user_role NOT IN ('admin', 'super-admin') THEN
      RAISE EXCEPTION 'Invalid admin role';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtext(pg_catalog.lower(p_user_email))
    );

    UPDATE public.admin_sessions
    SET is_active = false,
        logout_at = COALESCE(logout_at, pg_catalog.now())
    WHERE pg_catalog.lower(user_email) = pg_catalog.lower(p_user_email)
      AND is_active = true
      AND expires_at <= pg_catalog.now();

    UPDATE public.admin_sessions
    SET is_active = false,
        logout_at = pg_catalog.now()
    WHERE pg_catalog.lower(user_email) = pg_catalog.lower(p_user_email)
      AND device_id_hash = p_device_id_hash
      AND is_active = true;

    SELECT count(DISTINCT device_id_hash)
    INTO active_device_count
    FROM public.admin_sessions
    WHERE pg_catalog.lower(user_email) = pg_catalog.lower(p_user_email)
      AND is_active = true
      AND logout_at IS NULL
      AND expires_at > pg_catalog.now()
      AND device_id_hash IS NOT NULL;

    IF active_device_count >= 2 THEN
      RETURN false;
    END IF;

    INSERT INTO public.admin_sessions (
      id, token_hash, device_id_hash, user_email, user_nama, user_role,
      is_active, login_at, last_seen_at, expires_at, logout_at, user_agent,
      ip_address
    ) VALUES (
      p_id, p_token_hash, p_device_id_hash, p_user_email, p_user_nama,
      p_user_role, true, pg_catalog.now(), pg_catalog.now(), p_expires_at,
      NULL, p_user_agent, p_ip_address
    );

    RETURN true;
  END;
  $function$;

  REVOKE ALL ON FUNCTION public.create_admin_session_for_device(
    uuid, text, text, text, text, text, timestamptz, text, text
  ) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.create_admin_session_for_device(
    uuid, text, text, text, text, text, timestamptz, text, text
  ) TO service_role;

  ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.admin_sessions FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_sessions TO service_role;
  ```

- Jangan tambahkan tabel `public.user` ke Realtime/publication. Data email dan daftar admin tidak perlu dikirim ke browser.
- OTP Supabase dapat membuat identitas Auth ketika email belum pernah login. Hak akses panel tetap dibatasi oleh kecocokan email dan role pada `public.user`; akun Auth saja tidak memberikan akses.

## Berita

Berita dikelola dari area admin dan super-admin menggunakan tabel `public.berita`. Kedua role dapat menambah, mengubah, dan menghapus berita. Semua baris ditampilkan di halaman Semua Berita; `show = true` juga menampilkan berita tersebut di beranda, sedangkan `show = false` berarti hanya tampil di halaman Semua Berita. `kategori` menjadi kategori berita yang dapat difilter di halaman Semua Berita, dan `badge` adalah label opsional seperti “Trending” atau “Hot”. Kolom `konten` menyimpan path objek media di bucket `konten-berita` (contoh `berita-1.jpg`), bukan isi file. Satu hingga 10 media dapat dipilih dari bucket dan/atau diunggah bersama; campuran gambar dan MP4 ditampilkan sebagai carousel saat berita dibuka. Untuk tetap kompatibel, satu media tetap disimpan sebagai path biasa dan beberapa media disimpan sebagai JSON array path pada kolom teks yang sama.

Aktifkan RLS dan batasi akses tabel ke server aplikasi. Endpoint server menggunakan `SUPABASE_SERVICE_ROLE_KEY`; key tersebut harus tetap rahasia dan tidak memerlukan policy untuk `anon`/`authenticated`. Jalankan di SQL Editor:

```sql
ALTER TABLE public.berita ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.berita FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.berita TO service_role;

DO $$
DECLARE
  sequence_name regclass;
BEGIN
  sequence_name := pg_get_serial_sequence('public.berita', 'id')::regclass;
  IF sequence_name IS NOT NULL THEN
    EXECUTE format(
      'GRANT USAGE, SELECT ON SEQUENCE %s TO service_role',
      sequence_name
    );
  END IF;
END
$$;
```

Pastikan bucket `konten-berita` tetap **Public** agar media dapat ditampilkan di halaman publik. Unggahan dilakukan server-side dengan service-role key; jangan memberi hak upload ke `anon`/`authenticated` atau menaruh service-role key di browser. Batas bucket harus mengizinkan PNG, JPEG, dan MP4 dengan ukuran maksimum 30 MB. Tidak perlu mengaktifkan Realtime untuk `public.berita`.

## Galeri dan banner hero

Admin dan Super-admin dapat mengelola galeri dan media slider hero dari area pengelola. Aplikasi menggunakan `public.galeri(id, konten, nama, show, created_at)` dan `public.hero(id, hero, created_at)`, dengan `id` auto-increment dan `created_at` default `now()`. Kolom `konten`/`hero` menyimpan path objek di bucket terkait. `nama` menjadi judul galeri di halaman semua-galeri, sedangkan `show` menentukan apakah galeri juga ditampilkan di beranda. Nilai `show=false` tetap terlihat di semua-galeri. Satu sampai 10 media dapat dipilih dari bucket dan/atau penyimpanan. Galeri mendukung campuran gambar dan MP4; hero hanya mendukung gambar PNG dan JPEG. Path banyak media disimpan sebagai JSON array di kolom teks yang sama; format path tunggal yang lama tetap didukung, jadi tidak perlu perubahan skema tabel.

Aktifkan RLS, cabut akses browser, dan beri hak ke `service_role`:

```sql
ALTER TABLE public.galeri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hero ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.galeri ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.hero ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.galeri ADD COLUMN IF NOT EXISTS nama text;
ALTER TABLE public.galeri
  ADD COLUMN IF NOT EXISTS show boolean NOT NULL DEFAULT true;
REVOKE ALL ON TABLE public.galeri, public.hero FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.galeri, public.hero TO service_role;

DO $$
DECLARE
  table_name text;
  sequence_name regclass;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['galeri', 'hero'] LOOP
    sequence_name :=
      pg_get_serial_sequence(format('public.%I', table_name), 'id')::regclass;
    IF sequence_name IS NOT NULL THEN
      EXECUTE format(
        'GRANT USAGE, SELECT ON SEQUENCE %s TO service_role',
        sequence_name
      );
    END IF;
  END LOOP;
END
$$;
```

Pastikan bucket `konten-galeri` dan `hero` sudah dibuat sebagai **Public**, dengan batas unggahan maksimal 30 MB. Bucket `konten-galeri` mengizinkan PNG, JPEG, WebP, dan MP4; bucket `hero` hanya mengizinkan PNG dan JPEG. Bucket public membuat objek dapat dibaca pengunjung; upload tetap hanya dilakukan server dengan `SUPABASE_SERVICE_ROLE_KEY`. Satu hingga 10 media bisa dipilih dari bucket dan/atau penyimpanan. Galeri mendukung campuran gambar/video dalam carousel; hero hanya gambar. Kolom `konten`/`hero` tetap kompatibel: path tunggal disimpan seperti sebelumnya, sedangkan beberapa path disimpan sebagai JSON array dalam kolom teks yang sama; tidak perlu mengubah tabel untuk format ini. Tidak perlu membuka policy upload Storage untuk `anon`/`authenticated` atau mengaktifkan Realtime; halaman publik memeriksa perubahan berkala.

## Media sosial

Admin dan Super-admin dapat menambah, mengubah, dan menghapus tautan media sosial. Data disimpan di `public.media_sosial` dengan kolom `id` auto-increment, `link` (text), dan `icon` (text). Kolom `icon` menyimpan path objek pada bucket `media-sosial`; gambar yang berhasil dimuat akan ditampilkan bersama tautan di footer.

Aktifkan RLS, cabut akses langsung browser, dan berikan hak ke service role:

```sql
ALTER TABLE public.media_sosial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_sosial FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.media_sosial TO service_role;

DO $$
DECLARE
  sequence_name regclass;
BEGIN
  sequence_name := pg_get_serial_sequence('public.media_sosial', 'id')::regclass;
  IF sequence_name IS NOT NULL THEN
    EXECUTE format(
      'GRANT USAGE, SELECT ON SEQUENCE %s TO service_role',
      sequence_name
    );
  END IF;
END
$$;
```

Buat bucket Storage `media-sosial` sebagai **Public**, dengan MIME PNG, JPEG, dan WebP dan batas file 5 MB. Website membaca ikon publik; semua operasi upload dilakukan route server menggunakan service-role key. Jangan membuat policy upload untuk `anon`/`authenticated` dan jangan menaruh key tersebut pada kode browser. Tidak perlu mengaktifkan Realtime.

## Pengaduan layanan

Tombol **Pengaduan** di pojok halaman membuka formulir untuk pengunjung. Laporan dikirim ke endpoint server, lalu disimpan ke `public.pengaduan` sebagai `laporan` (text) dan `task` (boolean, nilai awal `false`). `task=false` berarti belum dibaca; `task=true` berarti sudah dibaca. Area Admin dan Super-admin menampilkan daftar pengaduan dan dapat mengubah statusnya. Pembacaan dan perubahan status hanya dilakukan server setelah sesi pengelola terverifikasi; service-role key tidak pernah dikirim ke browser. Pastikan tabel memiliki primary key unik `id`.

Pastikan tabel `public.pengaduan` memiliki kolom `laporan` bertipe `text` dan `task` bertipe `boolean` (opsional: default `false`). Aktifkan RLS, cabut hak akses publik, lalu izinkan service role membaca, menyimpan, dan memperbarui status:

```sql
ALTER TABLE public.pengaduan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pengaduan FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.pengaduan TO service_role;
```

Jika project memakai kebijakan/privilege khusus, pastikan `service_role` tetap punya izin tersebut. Jangan membuat policy baca/tulis untuk `anon` atau `authenticated`, dan jangan menambahkan tabel ini ke Realtime; submit, baca, dan perubahan status dilakukan server-side. Karena endpoint submit dapat digunakan pengunjung tanpa login, aktifkan rate limit/WAF di hosting untuk `/api/complaints` sebelum production.

## Environment, metadata, dan server

Untuk production, isi environment variable pada platform hosting (contohnya Vercel → Project Settings → Environment Variables), lalu deploy ulang:

| Variable | Penggunaan |
| --- | --- |
| `SUPABASE_URL` | Project URL Supabase untuk REST, Auth, dan Storage |
| `SUPABASE_ANON_KEY` | Memulai dan memverifikasi OTP melalui Supabase Auth dari server |
| `SUPABASE_SERVICE_ROLE_KEY` | Query database dan operasi Storage dari server saja |
| `ADMIN_CHALLENGE_SECRET` | Menandatangani challenge login, minimal 32 karakter |
| `NEXT_PUBLIC_SITE_URL` | URL website canonical, termasuk `https://`, untuk metadata pratinjau berbagi |

`NEXT_PUBLIC_SITE_URL` harus berisi domain produksi yang dipakai pengunjung, tanpa path. Jika tidak diset, aplikasi memakai `VERCEL_URL` saat tersedia. Logo `public/images/logo 1.png` digunakan untuk Open Graph dan Twitter preview. Setelah mengganti gambar metadata atau domain, beberapa platform tetap dapat menyimpan cache pratinjau lama; gunakan debugger/share inspector platform tersebut untuk meminta crawl ulang.

Route handler server menggunakan `node:crypto`, sehingga jalankan dengan **Node.js runtime**, bukan Edge Runtime. Vercel memilih Node.js secara default. Untuk self-hosting, gunakan versi Node.js yang didukung Next.js, isi environment variables pada proses server, jalankan `npm.cmd run build`, lalu `npm.cmd run start`; pastikan reverse proxy menyediakan HTTPS dan membatasi akses log. Jangan menyajikan `SUPABASE_SERVICE_ROLE_KEY` atau kredensial server melalui `NEXT_PUBLIC_*`.

## Jika pindah dari Supabase

Supabase saat ini menyediakan tiga layanan berbeda di project ini: PostgreSQL melalui REST, Supabase Auth untuk OTP, dan Storage untuk file. Mengganti salah satunya tidak otomatis mengganti dua lainnya. Rekomendasi migrasi bertahap:

1. **Siapkan pengganti dan backup.** Buat database, layanan email/OTP, dan object storage baru. Ekspor tabel beserta sequence/ID dan relasi; salin setiap bucket dan pertahankan nama/path file. Simpan backup aman di luar repository.
2. **Pindahkan data.** Migrasikan tabel `user`, `admin_sessions`, `berita`, `galeri`, `hero`, `pengaduan`, dan `media_sosial`; validasi jumlah baris, kolom, nilai `show`, role, dan batas unik. Salin bucket `konten-berita`, `konten-galeri`, `hero`, dan `media-sosial`, lalu perbarui referensi path/URL bila provider baru memakai format berbeda.
3. **Ganti akses database di server.** Implementasikan ulang query dan operasi pada `lib/admin-auth.ts`, `lib/news.ts`, `lib/visual-content.ts`, `lib/complaints.ts`, dan `lib/social-media.ts` dengan driver/provider baru. Pertahankan endpoint `app/api/**` dan bentuk JSON yang dipakai client, atau ubah seluruh pemanggilnya bersamaan. Semua kredensial database tetap hanya di server.
4. **Ganti Storage.** Sesuaikan upload/listing di `app/api/admin/**/media/route.ts` serta URL/path validation di `lib/storage-media.ts`. Bucket publik harus tetap dapat membaca media yang dipakai halaman publik; upload, overwrite, dan delete harus mengikuti kebijakan server yang baru.
5. **Ganti OTP dan autentikasi.** Login saat ini memanggil Supabase Auth di `app/api/admin-auth/start/route.ts` dan `app/api/admin-auth/verify/route.ts`. Ganti kedua alur tersebut dengan provider identity/email baru yang menyediakan OTP yang aman. Pertahankan challenge 3 menit, verifikasi kode server-side, pembatasan percobaan/rate limit, validasi ulang role di database, cookie `HttpOnly`, proteksi CSRF/origin, dan pencatatan sesi/perangkat. Jangan menganggap migrasi tabel saja memindahkan akun atau sesi Auth.
6. **Konfigurasi dan uji server baru.** Ganti environment variables pada lokal dan hosting, deploy ke environment staging, lalu uji login Admin/Super-admin, kedaluwarsa OTP/sesi, batas dua perangkat, CRUD, media publik, rate limit, serta pemulihan ketika provider tidak tersedia.
7. **Alihkan domain setelah validasi.** Gunakan masa transisi dengan backup dan prosedur rollback. Jangan menonaktifkan project lama sampai data, file, autentikasi, dan operasi server baru terverifikasi.

Project ini tidak mempunyai koneksi Supabase langsung dari browser untuk data pengelola: browser memanggil route handler Next.js, dan server berkomunikasi ke Supabase. Karena itu, perpindahan provider harus mengganti lapisan server dan environment configuration, bukan menambahkan secret provider baru ke komponen React.

## Menjalankan dan memeriksa project

```powershell
npm.cmd run dev
```

Perintah pemeriksaan yang tersedia:

```powershell
npm.cmd run lint
npm.cmd run build
```

## Deployment

Deploy sebagai aplikasi Next.js pada platform hosting yang didukung (misalnya Vercel). Atur variabel lingkungan yang sama dengan konfigurasi lokal di pengaturan environment hosting, lalu redeploy. Pastikan SQL RLS, hak akses `service_role`, bucket Storage, dan konfigurasi Email/SMTP Supabase sudah diterapkan untuk project produksi. Jangan simpan nilai rahasia di repository atau dokumentasi.
