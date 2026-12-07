# SehatiKan PostgreSQL + Neon

Project ini adalah versi terpisah SehatiKan yang memakai PostgreSQL/Neon sebagai database utama. Project original tidak diubah.

## Local

1. Isi `.env.local` dengan `DATABASE_URL` PostgreSQL lokal atau `NEON_DATABASE_URL`.
2. Jalankan `npm install`.
3. Jalankan `npm run dev`.
4. Buka [http://localhost:3001](http://localhost:3001).

## Vercel + Neon

Tambahkan environment variable `NEON_DATABASE_URL` pada Vercel untuk Environment Production, Preview, dan Development. Gunakan connection string Neon dengan SSL. Aplikasi otomatis memprioritaskan `NEON_DATABASE_URL` lalu memakai `DATABASE_URL` sebagai fallback.

## Database

Schema dan seed data tersedia di [`database/db_sehatikan.sql`](database/db_sehatikan.sql). Import file tersebut ke database Neon atau PostgreSQL lokal sebelum login.

## AI lokal

AI memakai Ollama melalui `OLLAMA_URL` dan tetap hanya berjalan ketika Ollama aktif di komputer lokal.
