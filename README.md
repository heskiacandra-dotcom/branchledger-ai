# BranchLedger AI

**Multi-Branch Financial & Inventory Consolidation Agent untuk UMKM Multi-Cabang**

BranchLedger AI adalah aplikasi web full-stack orisinal yang menjembatani operasional cabang *low-tech* (catatan buku kas & stok tulisan tangan fisik) dengan kendali pembukuan pusat digital: **Zero-Friction di Cabang, Enterprise-Grade di Pusat**.

---

## Orisinalitas & Arsitektur Sistem

Seluruh arsitektur, alur kerja 5-tool AI Agent, mesin rekonsiliasi matematika deterministik (`src/lib/reconcile.ts`), skema database (`prisma/schema.prisma`), serta antarmuka *Side-by-Side Verification (Human-in-the-Loop)* dirancang dan dibangun secara mandiri khusus untuk menyelesaikan masalah nyata UMKM multi-cabang di Indonesia.

```mermaid
flowchart LR
    A[Foto Kertas Laporan Cabang] --> B[1. extract_handwritten_report\nGemini 2.5 Flash Vision]
    B --> C[2. match_master_sku\nNormalisasi Singkatan SKU]
    C --> D[3. reconcile_stock_and_cashflow\nEngine Deterministik Backend]
    D --> E[4. detect_branch_anomalies\nCek Baseline Historis]
    E --> F[5. prepare_action_drafts\nDraf Restock & Klarifikasi]
    F --> G{Human-in-the-Loop\nVerifikasi Pemilik}
    G -->|Approve| H[Buku Besar Pusat + Master Excel .xlsx]
    G -->|Setujui Restock| I[Potong Stok Gudang + PDF Surat Jalan]
    G -->|Hold| J[Kirim Klarifikasi WhatsApp ke Cabang]
```

### Keunggulan Utama
1. **Pemisahan Tanggung Jawab AI vs Backend Deterministik:** LLM multimodal hanya membaca teks/angka tak terstruktur dari foto tulisan tangan (lengkap dengan *confidence score*), sementara seluruh validasi rumus stok (`Awal + Masuk - Terjual == Akhir`), stok awal vs kemarin, rumus kas, dan *cross-check* nilai barang terjual vs uang setoran dijalankan oleh logika deterministik backend (`src/lib/reconcile.ts`) tanpa halusinasi angka.
2. **Human-in-the-Loop (HITL) Side-by-Side Verification:** AI dilarang mengubah pembukuan resmi atau mengirim barang secara sepihak. Pemilik dapat membandingkan foto asli dengan tabel ekstraksi, memetakan ulang Master SKU, mengoreksi angka dengan hitung-ulang *real-time*, lalu memilih **Approve**, **Simpan Koreksi**, atau **Hold & Kirim WhatsApp**.
3. **Ekspor Siap Pakai:** Otomatis menghasilkan **Master Excel (`.xlsx`)** multi-sheet (Rekap Gabungan Pusat + 1 sheet per cabang) dan **PDF Surat Jalan** pengiriman restock dari Gudang Pusat.

---

## Tech Stack
- **Framework:** Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4
- **Multimodal AI:** Google Gemini API (`@google/genai`, `gemini-2.5-flash` structured JSON output)
- **Database:** Prisma ORM + SQLite lokal (`prisma/schema.prisma`, siap migrasi ke PostgreSQL)
- **Dokumen & Ekspor:** `exceljs` (`.xlsx` multi-sheet) & `jspdf` (PDF Surat Jalan)

---

## Menjalankan Secara Lokal

```bash
# 1. Install dependensi
npm install

# 2. Salin environment variable dan isi GEMINI_API_KEY
cp .env.example .env

# 3. Sinkronkan database & isi data awal (3 cabang, 12 Master SKU, 7 hari histori kas)
npx prisma db push
npx tsx prisma/seed.ts

# 4. Jalankan development server dengan Turbopack
npm run dev
```

Buka `http://localhost:3000` untuk **Pusat Verifikasi**, `/branch` untuk **Portal Cabang** (tersedia 3 skenario uji mandiri 1-klik: Semarang Normal, Solo Selisih, Yogyakarta Buram + Restock), `/ledger` untuk **Buku Besar & Stok**, dan `/master` untuk **Master SKU & Gudang Pusat**.
