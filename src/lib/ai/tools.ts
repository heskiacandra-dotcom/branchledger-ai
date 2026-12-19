import { Type, type FunctionDeclaration, type Schema } from "@google/genai";

/**
 * Structured output schema for Multimodal Vision extraction
 * (`extract_handwritten_report`).
 */
export const HANDWRITTEN_REPORT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    branchNameHint: {
      type: Type.STRING,
      description: "Nama cabang jika tertulis di kertas, atau string kosong.",
    },
    reportDateHint: {
      type: Type.STRING,
      description: "Tanggal laporan jika tertulis di kertas (YYYY-MM-DD), atau string kosong.",
    },
    stockItems: {
      type: Type.ARRAY,
      description: "Daftar baris mutasi stok barang dari tulisan tangan.",
      items: {
        type: Type.OBJECT,
        properties: {
          rawName: { type: Type.STRING, description: "Nama/singkatan barang persis seperti tertulis." },
          stockStart: { type: Type.NUMBER, description: "Stok awal." },
          stockIn: { type: Type.NUMBER, description: "Barang masuk." },
          stockSold: { type: Type.NUMBER, description: "Barang terjual/keluar." },
          stockEnd: { type: Type.NUMBER, description: "Sisa stok akhir." },
          confidenceScore: {
            type: Type.NUMBER,
            description: "Skor keyakinan pembacaan 0.0 - 1.0 (< 0.8 jika buram/dicoret).",
          },
          notes: {
            type: Type.STRING,
            description: "Catatan jika ada coretan atau tulisan ambigu.",
          },
        },
        required: [
          "rawName",
          "stockStart",
          "stockIn",
          "stockSold",
          "stockEnd",
          "confidenceScore",
        ],
      },
    },
    cashOpening: { type: Type.NUMBER, description: "Kas awal / modal laci (Rupiah)." },
    cashIn: { type: Type.NUMBER, description: "Total pemasukan / penjualan (Rupiah)." },
    cashOut: { type: Type.NUMBER, description: "Total pengeluaran operasional (Rupiah)." },
    cashDeposit: { type: Type.NUMBER, description: "Total uang setoran akhir (Rupiah)." },
    expenseNotes: {
      type: Type.STRING,
      description: "Rincian pengeluaran operasional jika tertulis.",
    },
  },
  required: ["stockItems", "cashOpening", "cashIn", "cashOut", "cashDeposit"],
};

/**
 * Function declarations for the 5-step BranchLedger AI Agent pipeline.
 */
export const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "match_master_sku",
    description:
      "Mencocokkan daftar singkatan nama barang tulisan tangan ke Master SKU di database pusat.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        rawNames: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Daftar nama/singkatan barang hasil ekstraksi foto.",
        },
      },
      required: ["rawNames"],
    },
  },
  {
    name: "reconcile_stock_and_cashflow",
    description:
      "Menjalankan validasi matematika deterministik di backend: rumus stok, stok awal vs kemarin, rumus kas, dan cross-check barang terjual vs uang masuk.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchId: { type: Type.STRING },
        cashOpening: { type: Type.NUMBER },
        cashIn: { type: Type.NUMBER },
        cashOut: { type: Type.NUMBER },
        cashDeposit: { type: Type.NUMBER },
      },
      required: ["branchId", "cashOpening", "cashIn", "cashOut", "cashDeposit"],
    },
  },
  {
    name: "detect_branch_anomalies",
    description:
      "Membandingkan omzet dan pengeluaran operasional hari ini dengan rata-rata historis cabang.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchId: { type: Type.STRING },
        cashIn: { type: Type.NUMBER },
        cashOut: { type: Type.NUMBER },
      },
      required: ["branchId", "cashIn", "cashOut"],
    },
  },
  {
    name: "check_warehouse_stock",
    description:
      "Mengecek ketersediaan stok di Gudang Pusat untuk produk yang stok cabangnya di bawah batas minimum.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        skuCodes: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ["skuCodes"],
    },
  },
  {
    name: "prepare_action_drafts",
    description:
      "Menyusun draf Surat Jalan Restock dan/atau draf Pesan Klarifikasi ke kepala cabang untuk ditinjau pemilik (HITL).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchId: { type: Type.STRING },
      },
      required: ["branchId"],
    },
  },
];
