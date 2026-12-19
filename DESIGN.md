# DESIGN.md — BranchLedger AI (Spatial Studio Edition)

## Identity & Direction (User Reference)
Terinspirasi dari referensi dashboard logistik studio-clean: panggung 3D matte-white berlatar abu-abu sejuk `#ECEEF2`, kartu metrik mengambang yang presisi, bar pemilih cabang horizontal, peta sebaran regional, dan tabel operasional dengan pill status yang jelas. Disesuaikan khusus untuk **BranchLedger AI** (konsolidasi keuangan & stok UMKM multi-cabang).

## Palette
- **Studio Ground:** `#ECEEF2`
- **Card Surface:** `#FFFFFF` (solid), `rgba(255,255,255,0.82)` dengan `backdrop-blur-md` khusus untuk kartu overlay di stage 3D (dose cap terjaga)
- **Primary Ink:** `#181A1A` | **Secondary Ink:** `#646970`
- **Primary Violet Accent:** `#AF6EFF` (chart/highlight) & `#6D28D9` (teks kontras WCAG AA)
- **Warm Amber Accent:** `#FFC46D` (gauge/warning) & `#92400E` (teks kontras)
- **Fresh Mint Accent:** `#A1E688` (liquid stock/approved) & `#166534` (teks kontras)

## Typography
- **Display & UI (`--font-sans`):** `Plus Jakarta Sans` (geometris bersih ala SF UI Display)
- **Data & Rupiah (`--font-mono`):** `IBM Plex Mono` dengan `tabular-nums`
