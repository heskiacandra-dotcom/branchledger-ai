import { GoogleGenAI } from "@google/genai";
import { prisma } from "@/lib/db";
import {
  detectBranchAnomalies,
  matchMasterSku,
  prepareActionDrafts,
  reconcileCashflow,
  reconcileStockRow,
  type ExtractedStockRow,
  type MasterSkuRecord,
} from "@/lib/reconcile";
import { HANDWRITTEN_REPORT_SCHEMA } from "@/lib/ai/tools";
import { SAMPLE_PRESETS, type SampleKey } from "@/lib/ai/samples";

export interface AgentTraceStep {
  step: number;
  toolName: string;
  status: "SUCCESS" | "WARNING" | "FLAGGED";
  durationMs: number;
  summary: string;
  details?: Record<string, unknown>;
}

export interface AnalyzeReportInput {
  branchId: string;
  reportDate?: string;
  imageUrl: string;
  imageBase64?: string;
  mimeType?: string;
  sampleKey?: SampleKey;
}

interface VisionExtractionResult {
  branchNameHint?: string;
  reportDateHint?: string;
  stockItems: ExtractedStockRow[];
  cashOpening: number;
  cashIn: number;
  cashOut: number;
  cashDeposit: number;
  expenseNotes?: string;
}

async function extractWithGeminiVision(
  imageBase64: string,
  mimeType: string
): Promise<VisionExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum diisi di .env");
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: `Kamu adalah agen ekstraksi laporan harian UMKM toko sembako dari foto tulisan tangan.
Baca tabel mutasi stok (nama barang, stok awal, masuk, terjual, sisa akhir) dan ringkasan kas (kas awal, pemasukan/penjualan, pengeluaran operasional, uang setoran).
Aturan:
- Pertahankan singkatan nama barang persis seperti tertulis di kertas pada rawName.
- Berikan confidenceScore < 0.8 jika tulisan buram, dicoret, atau ditimpa, dan jelaskan di notes.
- Semua nominal kas dalam angka integer Rupiah (tanpa titik/koma).`,
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: HANDWRITTEN_REPORT_SCHEMA,
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini mengembalikan respons kosong.");
  }
  return JSON.parse(text) as VisionExtractionResult;
}

/**
 * Runs the 5-step BranchLedger AI Agent pipeline and saves a PENDING_REVIEW report
 * for Human-in-the-Loop (HITL) verification.
 */
export async function runBranchReportAgent(input: AnalyzeReportInput) {
  const trace: AgentTraceStep[] = [];
  const branch = await prisma.branch.findUnique({
    where: { id: input.branchId },
  });
  if (!branch) {
    throw new Error("Cabang tidak ditemukan.");
  }

  // Step 1: extract_handwritten_report()
  const t1 = Date.now();
  let extracted: VisionExtractionResult;
  let usedDemoFallback = false;

  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  if (hasApiKey && input.imageBase64 && input.mimeType) {
    extracted = await extractWithGeminiVision(input.imageBase64, input.mimeType);
  } else if (input.sampleKey && SAMPLE_PRESETS[input.sampleKey]) {
    usedDemoFallback = true;
    extracted = SAMPLE_PRESETS[input.sampleKey].fallbackExtraction;
  } else {
    throw new Error(
      "GEMINI_API_KEY belum dikonfigurasi untuk memproses foto custom. Isi GEMINI_API_KEY di .env atau gunakan 3 tombol sampel demo."
    );
  }

  const lowConfCount = extracted.stockItems.filter((i) => i.confidenceScore < 0.8).length;
  trace.push({
    step: 1,
    toolName: "extract_handwritten_report()",
    status: lowConfCount > 0 ? "WARNING" : "SUCCESS",
    durationMs: Date.now() - t1,
    summary: `${usedDemoFallback ? "[Demo Mode] " : ""}Berhasil mengekstrak ${extracted.stockItems.length} baris stok & rincian kas.${lowConfCount > 0 ? ` (${lowConfCount} baris buram/dicoret)` : ""}`,
    details: {
      mode: usedDemoFallback ? "demo_preset" : "gemini_2_5_flash_vision",
      itemCount: extracted.stockItems.length,
      lowConfidenceCount: lowConfCount,
    },
  });

  // Step 2: match_master_sku()
  const t2 = Date.now();
  const dbSkus = await prisma.masterSku.findMany();
  const masterSkus: MasterSkuRecord[] = dbSkus.map((s) => ({
    id: s.id,
    skuCode: s.skuCode,
    name: s.name,
    aliases: JSON.parse(s.aliasesJson) as string[],
    sellPrice: s.sellPrice,
    costPrice: s.costPrice,
    minBranchStock: s.minBranchStock,
    warehouseStock: s.warehouseStock,
  }));

  const matchedPairs = extracted.stockItems.map((row) => ({
    row,
    sku: matchMasterSku(row.rawName, masterSkus),
  }));
  const unmatchedCount = matchedPairs.filter((p) => !p.sku).length;

  trace.push({
    step: 2,
    toolName: "match_master_sku()",
    status: unmatchedCount > 0 ? "WARNING" : "SUCCESS",
    durationMs: Date.now() - t2,
    summary: `Mencocokkan ${matchedPairs.length - unmatchedCount}/${matchedPairs.length} singkatan tulisan tangan ke Master SKU pusat.`,
    details: {
      mappings: matchedPairs.map((p) => ({
        raw: p.row.rawName,
        matched: p.sku ? `${p.sku.skuCode} (${p.sku.name})` : "UNMATCHED",
      })),
    },
  });

  // Step 3: reconcile_stock_and_cashflow()
  const t3 = Date.now();
  const branchInventories = await prisma.branchInventory.findMany({
    where: { branchId: branch.id },
  });
  const invMap = new Map(branchInventories.map((i) => [i.skuId, i.currentStock]));

  const reconciledRows = matchedPairs.map(({ row, sku }) => {
    const prevEnd = sku ? (invMap.get(sku.id) ?? null) : null;
    return reconcileStockRow(row, sku, prevEnd);
  });

  const totalExpectedSales = reconciledRows.reduce(
    (sum, r) => sum + r.expectedRevenue,
    0
  );
  const cashResult = reconcileCashflow(
    extracted.cashOpening,
    extracted.cashIn,
    extracted.cashOut,
    extracted.cashDeposit,
    totalExpectedSales
  );

  const stockRedCount = reconciledRows.filter((r) => r.flagColor === "RED").length;
  const hasReconcileFlags =
    stockRedCount > 0 || !cashResult.isCashMathValid || !cashResult.isCrossCheckValid;

  trace.push({
    step: 3,
    toolName: "reconcile_stock_and_cashflow()",
    status: hasReconcileFlags ? "FLAGGED" : "SUCCESS",
    durationMs: Date.now() - t3,
    summary: hasReconcileFlags
      ? `Terdeteksi ketidaksesuaian: ${[
          stockRedCount > 0 ? `${stockRedCount} baris stok salah` : null,
          !cashResult.isCrossCheckValid
            ? `selisih stok vs uang Rp ${Math.abs(cashResult.stockCashDiff).toLocaleString("id-ID")}`
            : null,
          !cashResult.isCashMathValid
            ? `salah jumlah kas Rp ${Math.abs(cashResult.cashMathDiff).toLocaleString("id-ID")}`
            : null,
        ]
          .filter(Boolean)
          .join(", ")}.`
      : "Rumus stok, stok awal vs kemarin, rumus kas, dan cross-check stok vs uang 100% cocok.",
    details: {
      totalExpectedSales,
      cashIn: extracted.cashIn,
      stockCashDiff: cashResult.stockCashDiff,
      cashMathDiff: cashResult.cashMathDiff,
    },
  });

  // Step 4: detect_branch_anomalies()
  const t4 = Date.now();
  const recentLedger = await prisma.cashLedger.findMany({
    where: { branchId: branch.id },
  });
  const salesEntries = recentLedger.filter((l) => l.type === "SALE");
  const expenseEntries = recentLedger.filter((l) => l.type === "EXPENSE");

  const avgRevenue =
    salesEntries.length > 0
      ? salesEntries.reduce((s, l) => s + l.amount, 0) / salesEntries.length
      : 0;
  const avgExpense =
    expenseEntries.length > 0
      ? expenseEntries.reduce((s, l) => s + l.amount, 0) / expenseEntries.length
      : 0;

  const anomalyResult = detectBranchAnomalies(
    extracted.cashIn,
    extracted.cashOut,
    avgRevenue,
    avgExpense
  );
  const hasAnomalies = anomalyResult.hasExpenseSpike || anomalyResult.hasRevenueDrop;

  trace.push({
    step: 4,
    toolName: "detect_branch_anomalies()",
    status: hasAnomalies ? "FLAGGED" : "SUCCESS",
    durationMs: Date.now() - t4,
    summary: hasAnomalies
      ? anomalyResult.issues.join(" | ")
      : `Omzet & pengeluaran dalam batas normal historis ${branch.name}.`,
    details: {
      avgRevenue: Math.round(avgRevenue),
      avgExpense: Math.round(avgExpense),
      expenseRatio: Number(anomalyResult.expenseRatio.toFixed(2)),
      revenueRatio: Number(anomalyResult.revenueRatio.toFixed(2)),
    },
  });

  // Step 5: prepare_action_drafts() (+ check_warehouse_stock)
  const t5 = Date.now();
  const { restockDrafts, clarificationDraft } = prepareActionDrafts(
    branch.name,
    reconciledRows,
    cashResult,
    anomalyResult
  );

  trace.push({
    step: 5,
    toolName: "prepare_action_drafts()",
    status:
      restockDrafts.length > 0 || clarificationDraft ? "WARNING" : "SUCCESS",
    durationMs: Date.now() - t5,
    summary: `Menyiapkan ${restockDrafts.length} draf Restock Gudang Pusat${clarificationDraft ? " + 1 draf Pesan Klarifikasi" : ""}. Menunggu persetujuan pemilik (HITL).`,
    details: {
      restockCount: restockDrafts.length,
      hasClarificationDraft: Boolean(clarificationDraft),
    },
  });

  // Persist report as PENDING_REVIEW (never auto-approve!)
  const discrepancyAmount =
    Math.abs(cashResult.stockCashDiff) + Math.abs(cashResult.cashMathDiff);

  const parsedReportDate = input.reportDate
    ? new Date(`${input.reportDate}T00:00:00`)
    : new Date();
  const safeReportDate = Number.isNaN(parsedReportDate.getTime())
    ? new Date()
    : parsedReportDate;

  const report = await prisma.dailyReport.create({
    data: {
      branchId: branch.id,
      reportDate: safeReportDate,
      imageUrl: input.imageUrl,
      status: "PENDING_REVIEW",
      aiTraceJson: JSON.stringify(trace),
      cashOpening: extracted.cashOpening,
      cashIn: extracted.cashIn,
      cashOut: extracted.cashOut,
      cashDeposit: extracted.cashDeposit,
      expectedDeposit: cashResult.expectedDeposit,
      totalExpectedSales,
      discrepancyAmount,
      clarificationDraft,
      expenseNotes: extracted.expenseNotes ?? null,
      stockItems: {
        create: reconciledRows.map((r) => ({
          rawName: r.rawName,
          matchedSkuId: r.matchedSkuId,
          confidenceScore: r.confidenceScore,
          flagColor: r.flagColor,
          stockStart: r.stockStart,
          stockIn: r.stockIn,
          stockSold: r.stockSold,
          stockEnd: r.stockEnd,
          issuesJson: JSON.stringify(r.issues),
          notes: r.notes ?? null,
        })),
      },
      restockOrders: {
        create: restockDrafts.map((d) => ({
          branchId: branch.id,
          skuId: d.skuId,
          qty: d.suggestedQty,
          status: "DRAFT",
        })),
      },
    },
    include: {
      branch: true,
      stockItems: { include: { matchedSku: true } },
      restockOrders: { include: { sku: true } },
    },
  });

  return report;
}
