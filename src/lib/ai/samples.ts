import type { ExtractedStockRow } from "@/lib/reconcile";

export type SampleKey = "semarang" | "solo" | "yogyakarta";

export interface SamplePreset {
  key: SampleKey;
  branchCode: string;
  label: string;
  badge: string;
  description: string;
  imageUrl: string;
  fallbackExtraction: {
    branchNameHint: string;
    stockItems: ExtractedStockRow[];
    cashOpening: number;
    cashIn: number;
    cashOut: number;
    cashDeposit: number;
    expenseNotes: string;
  };
}

export const SAMPLE_PRESETS: Record<SampleKey, SamplePreset> = {
  semarang: {
    key: "semarang",
    branchCode: "SMG-01",
    label: "Sampel Cabang Semarang (Normal)",
    badge: "Semua Hijau",
    description: "Tulisan rapi, mutasi stok & kas cocok → siap 1-klik Approve & Export Excel.",
    imageUrl: "/samples/semarang.svg",
    fallbackExtraction: {
      branchNameHint: "Cabang Semarang",
      stockItems: [
        { rawName: "Beras 5kg", stockStart: 25, stockIn: 0, stockSold: 10, stockEnd: 15, confidenceScore: 0.98 },
        { rawName: "Mnyk Grg 2L", stockStart: 30, stockIn: 10, stockSold: 15, stockEnd: 25, confidenceScore: 0.96 },
        { rawName: "Gula P. 1kg", stockStart: 40, stockIn: 0, stockSold: 15, stockEnd: 25, confidenceScore: 0.97 },
        { rawName: "Telur 1kg", stockStart: 20, stockIn: 10, stockSold: 12, stockEnd: 18, confidenceScore: 0.95 },
        { rawName: "Mie Grg Dus", stockStart: 15, stockIn: 0, stockSold: 4, stockEnd: 11, confidenceScore: 0.97 },
      ],
      cashOpening: 500000,
      cashIn: 2356000,
      cashOut: 60000,
      cashDeposit: 2796000,
      expenseNotes: "Plastik kresek Rp 35.000, Bensin antar Rp 25.000",
    },
  },
  solo: {
    key: "solo",
    branchCode: "SLO-02",
    label: "Sampel Cabang Solo (Selisih Stok vs Uang)",
    badge: "Bendera Merah",
    description: "Salah hitung stok MG 2L, selisih setoran -Rp 144.000, dan salah jumlah kas -Rp 20.000.",
    imageUrl: "/samples/solo.svg",
    fallbackExtraction: {
      branchNameHint: "Cabang Solo",
      stockItems: [
        { rawName: "Brs Prem 5", stockStart: 20, stockIn: 0, stockSold: 8, stockEnd: 12, confidenceScore: 0.96 },
        { rawName: "MG 2L", stockStart: 30, stockIn: 0, stockSold: 20, stockEnd: 12, confidenceScore: 0.95, notes: "Tertulis sisa 12" },
        { rawName: "GP 1kg", stockStart: 30, stockIn: 0, stockSold: 10, stockEnd: 20, confidenceScore: 0.97 },
        { rawName: "Kopi 200g", stockStart: 20, stockIn: 0, stockSold: 6, stockEnd: 14, confidenceScore: 0.94 },
      ],
      cashOpening: 500000,
      cashIn: 1506000,
      cashOut: 20000,
      cashDeposit: 1966000,
      expenseNotes: "Es batu & galon Rp 20.000",
    },
  },
  yogyakarta: {
    key: "yogyakarta",
    branchCode: "YOG-03",
    label: "Sampel Cabang Yogyakarta (Buram + Stok Kritis)",
    badge: "Kuning & Restock",
    description: "Angka Gula 1kg dicoret, biaya melonjak 9x lipat, dan 2 produk stok kritis butuh Restock.",
    imageUrl: "/samples/yogyakarta.svg",
    fallbackExtraction: {
      branchNameHint: "Cabang Yogyakarta",
      stockItems: [
        { rawName: "Mnyk Grg 2L", stockStart: 20, stockIn: 0, stockSold: 17, stockEnd: 3, confidenceScore: 0.96 },
        { rawName: "Kopi Bpk", stockStart: 15, stockIn: 0, stockSold: 12, stockEnd: 3, confidenceScore: 0.94 },
        { rawName: "Gula 1kg", stockStart: 30, stockIn: 0, stockSold: 6, stockEnd: 24, confidenceScore: 0.68, notes: "Angka 8 dicoret, ditimpa 6 agak buram" },
        { rawName: "SKM Klg", stockStart: 25, stockIn: 0, stockSold: 10, stockEnd: 15, confidenceScore: 0.95 },
      ],
      cashOpening: 500000,
      cashIn: 1150000,
      cashOut: 450000,
      cashDeposit: 1200000,
      expenseNotes: "Token listrik & servis kulkas Rp 450.000",
    },
  },
};
