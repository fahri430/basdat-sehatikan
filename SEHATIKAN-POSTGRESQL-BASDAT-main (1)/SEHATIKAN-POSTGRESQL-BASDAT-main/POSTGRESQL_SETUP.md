# SehatiKan — PostgreSQL version

Project ini adalah salinan PostgreSQL/Neon yang terpisah. Project lama di folder `Downloads/sehatikan-main` tidak diubah.

## 1. Konfigurasi PostgreSQL lokal

Versi yang aktif di laptop ini menggunakan PostgreSQL 18 pada port `5433`. Di pgAdmin buat/daftarkan server dengan:

- Host: `localhost`
- Port: `5433`
- Maintenance database: `postgres`
- Username: `postgres`
- Password: password PostgreSQL lokal

Buat database kosong bernama `sehatikan`, lalu jalankan:

```powershell
psql -U postgres -d sehatikan -f .\database\db_sehatikan.sql
```

SQL schema dan dummy data tersedia di [database/db_sehatikan.sql](database/db_sehatikan.sql).

## 2. Konfigurasi environment

Salin `.env.example` menjadi `.env.local`, lalu sesuaikan:

```env
DATABASE_URL=postgresql://postgres:PASSWORD@localhost:5433/sehatikan
NEON_DATABASE_URL=
PGSSL=false
```

Di Vercel, isi `NEON_DATABASE_URL` dengan connection string dari Neon. Aplikasi akan memprioritaskan `NEON_DATABASE_URL`; `DATABASE_URL` tetap dipakai sebagai fallback lokal.

## 3. Jalankan aplikasi

```powershell
npm run dev
```

Aplikasi tersedia di `http://localhost:3001`.

Untuk import sekali lewat terminal PostgreSQL 18:

```powershell
$env:PGPASSWORD="PASSWORD_POSTGRES";
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -p 5433 -U postgres -d sehatikan -f .\database\db_sehatikan.sql
```

API PostgreSQL yang tersedia untuk versi ini:

- `GET /api/postgres/health` — cek koneksi database
- `GET /api/postgres/dashboard` — statistik pengguna, ahli, konsultasi, dan ikan
- `GET /api/postgres/experts` — daftar ahli dari PostgreSQL

UI tetap mempertahankan tampilan SehatiKan yang sama. Migrasi halaman operasional lain dilakukan bertahap melalui API PostgreSQL agar project lama dan project baru tetap bisa dikembangkan secara independen.
