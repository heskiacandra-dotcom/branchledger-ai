# DESIGN.md — BranchLedger AI

## Identity & Character
**Modern Ledger & Gudang Pusat**: terinspirasi dari buku kas folio rapi yang berpadu dengan kendali konsolidasi pusat UMKM. Tampilan hangat, tenang, presisi angka tinggi, dan berfokus pada keputusan verifikasi pemilik (Human-in-the-Loop).

## Dials
- **ENERGY:** 2 (Focused editorial warmth)
- **RHYTHM:** 3 (Asymmetric hierarchy: ledger summary strip + dominant side-by-side workspace + trace/action split)
- **MOTION:** 1 (Subtle hover/focus transitions only, zero endless loops)

## Palette (2 Core + 1 Accent + Semantic Status)
- **Ground (Warm Ledger Paper):** `#F6F4EF`
- **Surface (Sheet):** `#FFFFFF`
- **Border (Hairline Rule):** `#E5E0D5`
- **Primary Ink:** `#1A1D1A` | **Secondary Ink:** `#52574F`
- **Core Brand (Forest Ledger Green):** `#164E3B` (hover `#113D2E`) — asosiasi buku pembukuan & kontrol finansial
- **Deliberate Accent (Ledger Amber/Copper):** `#B45309` — khusus penanda stok kritis & restock
- **Semantic Status:** Cocok `#15803D`, Perlu Cek `#B45309`, Selisih/Anomali `#BE123C`

## Typography
- **Headings (`--font-display`):** `Fraunces` — memberi karakter editorial/pembukuan yang membedakan produk dari dashboard SaaS generik
- **Body (`--font-sans`):** `Plus Jakarta Sans` — keterbacaan tinggi untuk UI berbahasa Indonesia
- **Numbers & Tool Names (`--font-mono`):** `IBM Plex Mono` dengan `tabular-nums` untuk presisi kolom Rupiah dan stok

## Decision Log (R-31)
- **Color:** Kertas hangat `#F6F4EF` + hijau pembukuan `#164E3B` menghubungkan kebiasaan catat buku fisik cabang dengan kendali pusat.
- **Layout:** Area verifikasi *Side-by-Side* menjadi pusat layar; metrik dampak disajikan asimetris bersama grafik perbandingan cabang agar pemilik langsung melihat nilai uang yang diselamatkan.
- **Shadows & Borders:** Sebagian besar panel datar dengan border tipis `#E5E0D5`; elevasi hanya pada workspace verifikasi utama agar tidak terasa seperti kotak bersarang.
- **Icons:** Hanya ikon fungsional akuntansi/logistik (tanpa `Sparkles` atau dekorasi AI).
