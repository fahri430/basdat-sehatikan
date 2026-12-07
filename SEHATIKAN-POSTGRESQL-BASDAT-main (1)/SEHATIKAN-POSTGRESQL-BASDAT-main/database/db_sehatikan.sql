-- DATABASE SEHATIKAN KIT - PostgreSQL / pgAdmin
-- Jalankan pada database kosong.

CREATE TABLE Pengguna (
    id_pengguna VARCHAR(10) PRIMARY KEY,
    nama_lengkap VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL
);

CREATE TABLE Pemilik_Ikan (
    id_pengguna VARCHAR(10) PRIMARY KEY REFERENCES Pengguna(id_pengguna)
);

CREATE TABLE Ahli (
    id_pengguna VARCHAR(10) PRIMARY KEY REFERENCES Pengguna(id_pengguna),
    spesialisasi VARCHAR(100) NOT NULL,
    pendidikan VARCHAR(100) NOT NULL,
    pengalaman VARCHAR(50) NOT NULL,
    tarif_konsultasi BIGINT NOT NULL,
    status_verifikasi VARCHAR(30) NOT NULL
);

CREATE TABLE Jenis_Ikan (
    id_jenis_ikan VARCHAR(10) PRIMARY KEY,
    nama_jenis_ikan VARCHAR(100) NOT NULL,
    nama_ilmiah VARCHAR(100) NOT NULL
);

CREATE TABLE Wadah (
    id_wadah VARCHAR(10) PRIMARY KEY,
    id_pengguna VARCHAR(10) NOT NULL REFERENCES Pemilik_Ikan(id_pengguna),
    nama_wadah VARCHAR(100) NOT NULL,
    jenis_wadah VARCHAR(100) NOT NULL
);

CREATE TABLE Ikan (
    id_ikan VARCHAR(10) PRIMARY KEY,
    id_wadah VARCHAR(10) NOT NULL REFERENCES Wadah(id_wadah),
    id_jenis_ikan VARCHAR(10) NOT NULL REFERENCES Jenis_Ikan(id_jenis_ikan),
    nama_panggilan VARCHAR(100) NOT NULL,
    nama_jenis_lainnya VARCHAR(100)
);

CREATE TABLE Jadwal_Ahli (
    id_jadwal VARCHAR(10) PRIMARY KEY,
    id_pengguna_ahli VARCHAR(10) NOT NULL REFERENCES Ahli(id_pengguna),
    tanggal DATE NOT NULL,
    jam_mulai TIME NOT NULL,
    jam_selesai TIME NOT NULL,
    status_jadwal VARCHAR(30) NOT NULL,
    UNIQUE (id_jadwal, id_pengguna_ahli)
);

CREATE TABLE Konsultasi (
    id_konsultasi VARCHAR(10) PRIMARY KEY,
    id_ikan VARCHAR(10) NOT NULL REFERENCES Ikan(id_ikan),
    tanggal_konsultasi DATE NOT NULL,
    status_konsultasi VARCHAR(30) NOT NULL
);

CREATE TABLE Konsultasi_Bot (
    id_konsultasi VARCHAR(10) PRIMARY KEY REFERENCES Konsultasi(id_konsultasi)
);

CREATE TABLE Konsultasi_Ahli (
    id_konsultasi VARCHAR(10) PRIMARY KEY REFERENCES Konsultasi(id_konsultasi),
    id_pengguna_ahli VARCHAR(10) NOT NULL,
    id_jadwal VARCHAR(10) UNIQUE NOT NULL,
    FOREIGN KEY (id_jadwal, id_pengguna_ahli)
        REFERENCES Jadwal_Ahli(id_jadwal, id_pengguna_ahli)
);

CREATE TABLE Pembayaran (
    id_pembayaran VARCHAR(10) PRIMARY KEY,
    id_konsultasi VARCHAR(10) UNIQUE NOT NULL
        REFERENCES Konsultasi_Ahli(id_konsultasi),
    tanggal_pembayaran DATE NOT NULL,
    jumlah_pembayaran BIGINT NOT NULL,
    metode_pembayaran VARCHAR(50) NOT NULL,
    status_pembayaran VARCHAR(30) NOT NULL
        CHECK (status_pembayaran = 'Berhasil')
);

CREATE TABLE Pesan (
    id_pesan VARCHAR(10) PRIMARY KEY,
    id_konsultasi VARCHAR(10) NOT NULL REFERENCES Konsultasi(id_konsultasi),
    pengirim VARCHAR(30) NOT NULL,
    isi_pesan TEXT NOT NULL,
    waktu_kirim TIMESTAMP NOT NULL,
    lampiran VARCHAR(255)
);

-- Metadata aplikasi untuk alur web yang tidak tercakup di tabel inti.
-- Aman dijalankan ulang pada database lokal maupun Neon.
CREATE TABLE IF NOT EXISTS App_Konsultasi_Meta (
    id_konsultasi VARCHAR(10) PRIMARY KEY REFERENCES Konsultasi(id_konsultasi) ON DELETE CASCADE,
    id_pengguna VARCHAR(10) NOT NULL REFERENCES Pengguna(id_pengguna),
    keluhan TEXT NOT NULL DEFAULT '',
    waktu_mulai VARCHAR(100),
    jumlah_terdampak INTEGER,
    jadwal_label VARCHAR(150),
    waktu_pembayaran VARCHAR(20) NOT NULL DEFAULT 'before',
    status_pembayaran VARCHAR(30) NOT NULL DEFAULT 'unpaid',
    biaya BIGINT NOT NULL DEFAULT 0,
    ringkasan_akhir TEXT,
    permintaan_pembayaran BOOLEAN NOT NULL DEFAULT FALSE,
    diperbarui_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS Bot_Percakapan (
    id_percakapan VARCHAR(40) PRIMARY KEY,
    id_pengguna VARCHAR(10) NOT NULL REFERENCES Pengguna(id_pengguna) ON DELETE CASCADE,
    judul VARCHAR(150) NOT NULL,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    diperbarui_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS Bot_Pesan (
    id_pesan VARCHAR(40) PRIMARY KEY,
    id_percakapan VARCHAR(40) NOT NULL REFERENCES Bot_Percakapan(id_percakapan) ON DELETE CASCADE,
    id_pengguna VARCHAR(10) NOT NULL REFERENCES Pengguna(id_pengguna),
    peran VARCHAR(20) NOT NULL,
    isi_pesan TEXT NOT NULL,
    lampiran_path VARCHAR(255),
    lampiran_nama VARCHAR(255),
    dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS App_Wallet (
    id_wallet VARCHAR(40) PRIMARY KEY,
    id_pengguna VARCHAR(10) NOT NULL UNIQUE REFERENCES Pengguna(id_pengguna) ON DELETE CASCADE,
    penyedia VARCHAR(30) NOT NULL,
    nomor_akun VARCHAR(80) NOT NULL,
    nama_pemilik VARCHAR(100) NOT NULL,
    qris_path VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'aktif',
    dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    diperbarui_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE App_Wallet ADD COLUMN IF NOT EXISTS qris_path VARCHAR(255);

-- DUMMY DATA

INSERT INTO Pengguna VALUES
('U01', 'Raka Pratama', 'raka@mail.com', 'hash_u01'),
('U02', 'Dr. Maya Sari', 'maya@mail.com', 'hash_u02'),
('U03', 'Nadia Putri', 'nadia@mail.com', 'hash_u03');

INSERT INTO Pemilik_Ikan VALUES ('U01'), ('U03');

INSERT INTO Ahli VALUES
('U02', 'Patologi Ikan Hias', 'S2 Ilmu Akuakultur IPB',
 '6 Tahun', 75000, 'Terverifikasi');

INSERT INTO Jenis_Ikan VALUES
('JN01', 'Ikan Koi', 'Cyprinus rubrofuscus'),
('JN02', 'Ikan Cupang', 'Betta splendens'),
('JN03', 'Ikan Arwana', 'Osteoglossum bicirrhosum');

INSERT INTO Wadah VALUES
('WD01', 'U01', 'Kolam A', 'Kolam Outdoor'),
('WD02', 'U01', 'Kolam B', 'Kolam Outdoor'),
('WD03', 'U03', 'Akuarium A', 'Akuarium Kaca');

INSERT INTO Ikan VALUES
('IK01', 'WD01', 'JN01', 'Koi Kohaku', NULL),
('IK02', 'WD02', 'JN02', 'Cupang Blue', NULL),
('IK03', 'WD03', 'JN03', 'Arwana Silver', NULL);

INSERT INTO Jadwal_Ahli VALUES
('JD01', 'U02', '2026-10-10', '09:00:00', '09:30:00', 'Terpesan'),
('JD02', 'U02', '2026-10-12', '10:00:00', '10:30:00', 'Terpesan');

INSERT INTO Konsultasi VALUES
('KS01', 'IK01', '2026-10-10', 'Selesai'),
('KS02', 'IK02', '2026-10-11', 'Selesai'),
('KS03', 'IK03', '2026-10-12', 'Berlangsung');

INSERT INTO Konsultasi_Bot VALUES ('KS02');

INSERT INTO Konsultasi_Ahli VALUES
('KS01', 'U02', 'JD01'),
('KS03', 'U02', 'JD02');

INSERT INTO Pembayaran VALUES
('BY01', 'KS01', '2026-10-10', 75000, 'QRIS', 'Berhasil'),
('BY02', 'KS03', '2026-10-12', 75000, 'E-wallet', 'Berhasil');

INSERT INTO Pesan VALUES
('PS01', 'KS01', 'Pemilik Ikan', 'Insang koi tampak pucat',
 '2026-10-10 09:01:00', 'insang.jpg'),
('PS02', 'KS01', 'Ahli', 'Segera karantina dan beri aerasi',
 '2026-10-10 09:05:00', NULL),
('PS03', 'KS02', 'Pemilik Ikan', 'Sirip cupang robek di ujung',
 '2026-10-11 14:10:00', NULL),
('PS04', 'KS02', 'Bot AI', 'Indikasi fin rot, ganti air 50%',
 '2026-10-11 14:10:05', NULL),
('PS05', 'KS03', 'Pemilik Ikan', 'Ikan tidak mau makan 3 hari',
 '2026-10-12 10:02:00', 'video.mp4');

-- QUERY MENAMPILKAN DATA

SELECT * FROM Pengguna ORDER BY id_pengguna;
SELECT * FROM Pemilik_Ikan ORDER BY id_pengguna;
SELECT * FROM Ahli ORDER BY id_pengguna;
SELECT * FROM Jenis_Ikan ORDER BY id_jenis_ikan;
SELECT * FROM Wadah ORDER BY id_wadah;
SELECT * FROM Ikan ORDER BY id_ikan;
SELECT * FROM Jadwal_Ahli ORDER BY id_jadwal;
SELECT * FROM Konsultasi ORDER BY id_konsultasi;
SELECT * FROM Konsultasi_Bot ORDER BY id_konsultasi;
SELECT * FROM Konsultasi_Ahli ORDER BY id_konsultasi;
SELECT * FROM Pembayaran ORDER BY id_pembayaran;
SELECT * FROM Pesan ORDER BY id_pesan;
