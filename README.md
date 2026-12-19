# BranchLedger AI

**Agen Konsolidasi Keuangan & Inventaris Multi-Cabang Berbasis *Human-in-the-Loop* untuk UMKM**

> Dikembangkan untuk **Tech League GDGoC IPB University — *Software Development*** dengan tema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

**BranchLedger AI** menjembatani operasional cabang UMKM yang masih mencatat mutasi stok dan kas secara manual di buku kertas fisik (*zero-friction* di cabang) dengan kendali pembukuan pusat terstruktur (*enterprise-grade* di pusat). Staf cabang cukup memfoto lembar catatan tulisan tangan; Agen AI menjalankan rangkaian *tool calling* untuk membaca angka, mencocokkan singkatan ke *Master SKU*, melakukan validasi silang stok terhadap uang setoran secara deterministik di *backend*, mendeteksi anomali biaya, serta menyiapkan draf pengiriman *restock* dan klarifikasi yang hanya dapat disahkan melalui gerbang persetujuan pemilik (*Human-in-the-Loop*).

---

## 1. Fitur Utama (*Key Features*)

1. **Ekstraksi Multimodal & Normalisasi *Master SKU*:** Membaca foto laporan tulisan tangan cabang menggunakan *Gemini 2.5 Flash Vision* menjadi JSON terstruktur lengkap dengan *confidence score*, lalu mencocokkan singkatan lokal (misalnya `"Mnyk Grg 2L"`, `"Gula P. 1kg"`) ke katalog *Master SKU* pusat.
2. **Validasi Silang Deterministik (*Backend* Tanpa Halusinasi Angka):** Memeriksa 3 lapis perhitungan otomatis: rumus mutasi stok (`Stok Awal + Masuk - Terjual == Sisa Akhir`), kesesuaian stok awal hari ini terhadap sisa akhir kemarin, rumus kas harian, serta validasi silang nilai barang terjual terhadap nominal pemasukan.
3. **Perencanaan Otonom & *Tool Calling* (`POST /api/agent/command`):** Pemilik dapat memberikan instruksi tingkat tinggi (misalnya *"Audit semua cabang dan cek stok kritis"*). Agen memecahnya menjadi *sub-tasks*, memanggil *tools* basis data (*Gemini Function Calling* dengan *deterministic planner fallback*), dan berhenti di gerbang persetujuan manusia sebelum melakukan penulisan permanen.
4. **Verifikasi *Side-by-Side* (*Human-in-the-Loop*):** Menampilkan foto asli tulisan tangan berdampingan dengan tabel stok dan kas yang dapat disunting secara *real-time* (termasuk pemetaan ulang *Master SKU* dan hitung ulang selisih langsung), disertai tombol **Approve & Konsolidasi**, **Simpan Koreksi**, dan **Hold + Kirim WhatsApp**.
5. **Otomatisasi Dokumen Operasional:** Ekspor otomatis **Master Excel (`.xlsx`)** multi-*sheet* (1 *sheet* Rekap Gabungan Pusat + 1 *sheet* per cabang) dan penerbitan **PDF Surat Jalan *Restock*** yang sekaligus memotong stok Gudang Pusat secara atomik.
6. **Manajemen *Master Data* (`/master`) & Buku Besar (`/ledger`):** CRUD nyata untuk *Master SKU*, *top-up* stok Gudang Pusat, pendaftaran cabang baru, pemantauan stok kritis lintas cabang, dan riwayat buku besar kas.

---

## 2. Tumpukan Teknologi (*Tech Stack*)

| Lapisan | Teknologi | Peran |
| :--- | :--- | :--- |
| **Kerangka Kerja (*Framework*)** | Next.js 16 (App Router + **Turbopack**), React 19, TypeScript | Antarmuka pengguna & *API Routes* |
| **Gaya (*Styling*)** | Tailwind CSS v4 (`@tailwindcss/turbopack`), Lucide React | Sistem desain *Spatial Studio* responsif |
| **Agen AI & *Multimodal*** | Google Gemini API (`@google/genai`, `gemini-2.5-flash`) | *Vision OCR*, *Structured Output*, & *Function Calling* |
| **Basis Data & ORM** | SQLite + Prisma ORM v6 | 7 tabel relasional (*Branch*, *MasterSku*, *DailyReport*, dll.) |
| **Ekspor Dokumen** | `exceljs` & `jspdf` | Generasi `.xlsx` multi-*sheet* & PDF Surat Jalan |

---

## 3. Prasyarat Sistem (*System Prerequisites*)

- **Node.js** versi `20.x` atau lebih baru
- **npm** versi `10.x` atau lebih baru
- **Git** (untuk kloning repositori)
- *(Opsional untuk OCR foto tulisan tangan kustom)* **Gemini API Key** dari [Google AI Studio](https://aistudio.google.com/)

---

## 4. Variabel Lingkungan (*Environment Variables*)

Salin berkas `.env.example` menjadi `.env` di akar proyek:

| Variabel | Wajib? | Keterangan | Contoh Nilai |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Ya | *Connection string* basis data Prisma (SQLite lokal) | `"file:./dev.db"` |
| `GEMINI_API_KEY` | Opsional | Kunci API Google Gemini untuk OCR foto asli & *function calling*. Jika kosong, 3 skenario sampel demo dan *deterministic planner* tetap berjalan penuh. | `"AIzaSy..."` |

---

## 5. Memulai Proyek (*Getting Started*)

```bash
# 1. Kloning repositori
git clone https://github.com/heskiacandra-dotcom/branchledger-ai.git
cd branchledger-ai

# 2. Instal dependensi
npm install

# 3. Siapkan variabel lingkungan
cp .env.example .env
# (Opsional) Masukkan GEMINI_API_KEY Anda ke dalam .env

# 4. Sinkronisasi skema database & isi data awal (3 cabang, 12 Master SKU, histori 7 hari)
npx prisma db push
npx prisma generate
npx tsx prisma/seed.ts

# 5. Jalankan server pengembangan dengan Turbopack
npm run dev
```

Buka `http://localhost:3000` di peramban (*browser*).

---

## 6. Contoh Penggunaan (*Usage Example*)

### A. Alur Uji Mandiri 1-Klik (Direkomendasikan untuk Dewan Juri)
1. Buka halaman **Portal Cabang** (`http://localhost:3000/branch`).
2. Klik salah satu dari **3 Skenario Uji Mandiri (1-Klik)**:
   - **Cabang Semarang (Normal):** Mutasi stok & kas 100% cocok → klik **Approve & Konsolidasi** → unduh **Export .xlsx**.
   - **Cabang Solo (Selisih Stok vs Uang):** Sistem memberi bendera merah pada salah hitung stok `MG 2L` dan selisih setoran Rp 144.000 → muncul **Draf Klarifikasi** siap kirim ke WhatsApp kepala cabang.
   - **Cabang Yogyakarta (Buram + Stok Kritis + Anomali Biaya):** Menandai angka coretan (kuning), lonjakan biaya operasional (merah), dan memunculkan **Draf Pengiriman *Restock*** → klik **Setujui & Surat Jalan** untuk mengunduh PDF dan memotong stok Gudang Pusat.

### B. Alur Perencanaan Otonom (*Reasoning & Task Decomposition*)
1. Di halaman **Dashboard** (`/`), gulir ke panel **Instruksi Otonom Agen**.
2. Pilih salah satu instruksi cepat atau ketik tujuan Anda sendiri, lalu klik **Jalankan Agen**.
3. Amati urutan *sub-tasks* dan *tool calling* yang dijalankan, lalu berikan otorisasi pada **Gerbang Persetujuan Pemilik (*HITL*)**.

### C. Alur Unggah Foto Tulisan Tangan Asli
1. Pastikan `GEMINI_API_KEY` sudah diisi di `.env`.
2. Di `/branch`, pilih cabang, atur tanggal laporan, lalu ambil foto langsung lewat kamera atau pilih berkas foto kertas tulisan tangan (JPG/PNG/WebP), kemudian klik **Analisis & Validasi Laporan**.

---

## 7. Kredensial Demo (*Demo Credentials*)

Aplikasi dirancang **tanpa hambatan login (*no-auth friction*)** agar dewan juri dapat langsung melakukan *smoke test* terhadap seluruh fitur dari tautan *live deployment*:

- **Akses Pemilik / Pusat:** Langsung buka `/` (Dashboard & Verifikasi HITL), `/ledger` (Buku Besar & Stok), dan `/master` (Master SKU & Gudang).
- **Akses Staf Cabang:** Langsung buka `/branch` (Portal Unggah & 3 Skenario Sampel 1-Klik).
- **Akun Login:** Tidak diperlukan.

---

## 8. Lisensi & Ucapan Terima Kasih (*License & Acknowledgments*)

- **Lisensi:** Proyek ini dirilis di bawah lisensi [MIT License](./LICENSE).
- **Deklarasi Data Sintetis:** Seluruh nama cabang, nama kepala cabang (`Budi Santoso`, `Siti Aminah`, `Andi Wijaya`), nomor telepon (`0812-3456-7801`–`7803`), dan histori transaksi awal di `prisma/seed.ts` adalah **data sintetis/fiktif** untuk keperluan simulasi dan tidak menggunakan data pribadi nyata.
- **Pustaka & Aset Pihak Ketiga:**
  - [Next.js](https://nextjs.org/) & [Turbopack](https://turbo.build/pack) (MIT)
  - [Prisma ORM](https://www.prisma.io/) (Apache-2.0)
  - [Google GenAI SDK (`@google/genai`)](https://github.com/googleapis/js-genai) (Apache-2.0)
  - [Tailwind CSS](https://tailwindcss.com/) (MIT), [Lucide Icons](https://lucide.dev/) (ISC)
  - [ExcelJS](https://github.com/exceljs/exceljs) (MIT) & [jsPDF](https://github.com/parallax/jsPDF) (MIT)
  - Aset visual 3D rak gudang (`public/assets/warehouse-hero.jpg`) dihasilkan secara khusus menggunakan model generatif untuk keperluan ilustrasi antarmuka aplikasi.
- **Pemanfaatan AI:** Penggunaan *Artificial Intelligence* (AI) dalam pengembangan dan operasional sistem ini dideklarasikan secara transparan sesuai ketentuan **Surat Pernyataan Orisinalitas Tech League GDGoC IPB**.
