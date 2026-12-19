# DESIGN.md — BranchLedger AI (Original System Identity)

## Identitas & Orisinalitas
**Nusantara Modern Ledger**: sistem desain orisinal yang dirancang khusus untuk alur kerja **BranchLedger AI** (*Zero-Friction di Cabang, Enterprise-Grade di Pusat*). Terinspirasi dari buku kas folio fisik UMKM Indonesia yang terhubung langsung ke kendali stok & pembukuan digital pusat.

## Palet Warna Orisinal
- **Ground (Alabaster Buku Kas):** `#F5F3EE`
- **Surface (Lembar Kerja):** `#FFFFFF`
- **Border (Garis Pembukuan):** `#E3DED4`
- **Tinta Utama:** `#14191F` | **Tinta Sekunder:** `#56606B`
- **Warna Merek Utama (Deep Teal Ledger):** `#0F5257` (hover `#0B3D41`)
- **Aksen Operasional (Terracotta Restock):** `#C85A32` (penanda stok kritis, restock, dan perhatian)
- **Status Validasi:** Cocok `#1E7F5C`, Perlu Cek `#B45309`, Selisih/Anomali `#BE123C`

## Tipografi
- **UI & Heading (`--font-sans`):** `Plus Jakarta Sans`
- **Angka Rupiah, SKU & Tool Trace (`--font-mono`):** `IBM Plex Mono` (`tabular-nums`)

## Arsitektur Layout Orisinal
1. **Command Header + 4-Stage Paper-to-Ledger Pipeline:** Menampilkan status langsung aliran laporan cabang (`Foto Masuk` -> `Validasi AI & Cross-Check` -> `Verifikasi Pemilik` -> `Terkonsolidasi & Restock`).
2. **Asymmetric Branch Rail (Kiri) + Verification Workspace (Kanan):** Panel cabang & peta jaringan Jawa Tengah/DIY di sisi kiri terhubung langsung dengan antrean laporan dan meja **Side-by-Side Verification (HITL)** di sisi kanan.
