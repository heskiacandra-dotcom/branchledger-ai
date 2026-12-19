export type FlagColor = "GREEN" | "YELLOW" | "RED";

export interface ExtractedStockRow {
  rawName: string;
  stockStart: number;
  stockIn: number;
  stockSold: number;
  stockEnd: number;
  confidenceScore: number;
  notes?: string;
}

export interface MasterSkuRecord {
  id: string;
  skuCode: string;
  name: string;
  aliases: string[];
  sellPrice: number;
  costPrice: number;
  minBranchStock: number;
  warehouseStock: number;
}

export interface ReconciledStockRow extends ExtractedStockRow {
  matchedSkuId: string | null;
  matchedSkuCode: string | null;
  matchedSkuName: string | null;
  sellPrice: number;
  expectedRevenue: number;
  expectedStockEnd: number;
  stockMathDiff: number;
  openingMismatchDiff: number;
  isLowStock: boolean;
  minBranchStock: number;
  warehouseStock: number;
  flagColor: FlagColor;
  issues: string[];
}

export interface CashReconciliationResult {
  expectedDeposit: number;
  cashMathDiff: number;
  totalExpectedRevenue: number;
  stockCashDiff: number;
  isCashMathValid: boolean;
  isCrossCheckValid: boolean;
  issues: string[];
}

export interface AnomalyResult {
  hasExpenseSpike: boolean;
  hasRevenueDrop: boolean;
  expenseRatio: number;
  revenueRatio: number;
  issues: string[];
}

export interface RestockDraftItem {
  skuId: string;
  skuCode: string;
  skuName: string;
  currentBranchStock: number;
  minBranchStock: number;
  warehouseStock: number;
  suggestedQty: number;
}

/** Match handwritten abbreviation against master SKU name, code, or aliases. */
export function matchMasterSku(
  rawName: string,
  masterSkus: MasterSkuRecord[]
): MasterSkuRecord | null {
  const normalized = rawName.trim().toLowerCase();
  if (!normalized) return null;

  for (const sku of masterSkus) {
    if (
      sku.skuCode.toLowerCase() === normalized ||
      sku.name.toLowerCase() === normalized ||
      sku.aliases.some((alias) => alias.toLowerCase() === normalized)
    ) {
      return sku;
    }
  }

  for (const sku of masterSkus) {
    const candidates = [sku.name, ...sku.aliases].map((s) => s.toLowerCase());
    if (candidates.some((c) => c.includes(normalized) || normalized.includes(c))) {
      return sku;
    }
  }

  return null;
}

/** Deterministic stock row reconciliation (no LLM math). */
export function reconcileStockRow(
  row: ExtractedStockRow,
  matchedSku: MasterSkuRecord | null,
  previousStockEnd: number | null
): ReconciledStockRow {
  const expectedStockEnd = row.stockStart + row.stockIn - row.stockSold;
  const stockMathDiff = row.stockEnd - expectedStockEnd;
  const openingMismatchDiff =
    previousStockEnd !== null ? row.stockStart - previousStockEnd : 0;

  const sellPrice = matchedSku?.sellPrice ?? 0;
  const expectedRevenue = row.stockSold * sellPrice;
  const minBranchStock = matchedSku?.minBranchStock ?? 0;
  const warehouseStock = matchedSku?.warehouseStock ?? 0;
  const isLowStock = matchedSku !== null && row.stockEnd < minBranchStock;

  const issues: string[] = [];
  let flagColor: FlagColor = "GREEN";

  if (!matchedSku) {
    issues.push(`SKU "${row.rawName}" belum dikenali di Master SKU`);
    flagColor = "YELLOW";
  }

  if (row.confidenceScore < 0.8) {
    issues.push(
      `Tulisan kurang jelas (${Math.round(row.confidenceScore * 100)}% confidence)`
    );
    flagColor = "YELLOW";
  }

  if (stockMathDiff !== 0) {
    issues.push(
      `Salah hitung stok: ${row.stockStart} + ${row.stockIn} - ${row.stockSold} = ${expectedStockEnd}, tertulis ${row.stockEnd}`
    );
    flagColor = "RED";
  }

  if (openingMismatchDiff !== 0) {
    issues.push(
      `Stok awal (${row.stockStart}) beda dengan sisa akhir kemarin (${previousStockEnd})`
    );
    flagColor = "RED";
  }

  if (isLowStock) {
    issues.push(
      `Stok kritis: sisa ${row.stockEnd} di bawah batas aman (${minBranchStock})`
    );
    if (flagColor === "GREEN") flagColor = "YELLOW";
  }

  return {
    ...row,
    matchedSkuId: matchedSku?.id ?? null,
    matchedSkuCode: matchedSku?.skuCode ?? null,
    matchedSkuName: matchedSku?.name ?? null,
    sellPrice,
    expectedRevenue,
    expectedStockEnd,
    stockMathDiff,
    openingMismatchDiff,
    isLowStock,
    minBranchStock,
    warehouseStock,
    flagColor,
    issues,
  };
}

/** Deterministic cashflow & stock-vs-cash cross-check. */
export function reconcileCashflow(
  cashOpening: number,
  cashIn: number,
  cashOut: number,
  cashDeposit: number,
  totalExpectedRevenue: number
): CashReconciliationResult {
  const expectedDeposit = cashOpening + cashIn - cashOut;
  const cashMathDiff = cashDeposit - expectedDeposit;
  const stockCashDiff = cashIn - totalExpectedRevenue;

  const issues: string[] = [];
  if (cashMathDiff !== 0) {
    issues.push(
      `Salah jumlah kas: ${cashOpening.toLocaleString("id-ID")} + ${cashIn.toLocaleString("id-ID")} - ${cashOut.toLocaleString("id-ID")} = Rp ${expectedDeposit.toLocaleString("id-ID")}, tertulis Rp ${cashDeposit.toLocaleString("id-ID")} (selisih Rp ${Math.abs(cashMathDiff).toLocaleString("id-ID")})`
    );
  }

  if (stockCashDiff !== 0) {
    const direction = stockCashDiff < 0 ? "kurang" : "lebih";
    issues.push(
      `Selisih stok vs uang: nilai barang terjual Rp ${totalExpectedRevenue.toLocaleString("id-ID")}, pemasukan tertulis Rp ${cashIn.toLocaleString("id-ID")} (${direction} Rp ${Math.abs(stockCashDiff).toLocaleString("id-ID")})`
    );
  }

  return {
    expectedDeposit,
    cashMathDiff,
    totalExpectedRevenue,
    stockCashDiff,
    isCashMathValid: cashMathDiff === 0,
    isCrossCheckValid: stockCashDiff === 0,
    issues,
  };
}

/** Compare today's cashflow against historical branch averages. */
export function detectBranchAnomalies(
  cashIn: number,
  cashOut: number,
  avgRevenue: number,
  avgExpense: number
): AnomalyResult {
  const expenseRatio = avgExpense > 0 ? cashOut / avgExpense : 1;
  const revenueRatio = avgRevenue > 0 ? cashIn / avgRevenue : 1;

  const hasExpenseSpike = avgExpense > 0 && expenseRatio >= 2;
  const hasRevenueDrop = avgRevenue > 0 && revenueRatio <= 0.5;

  const issues: string[] = [];
  if (hasExpenseSpike) {
    issues.push(
      `Anomali biaya: pengeluaran Rp ${cashOut.toLocaleString("id-ID")} melonjak ${expenseRatio.toFixed(1)}x dari rata-rata Rp ${Math.round(avgExpense).toLocaleString("id-ID")}`
    );
  }
  if (hasRevenueDrop) {
    issues.push(
      `Anomali omzet: pemasukan Rp ${cashIn.toLocaleString("id-ID")} turun ke ${Math.round(revenueRatio * 100)}% dari rata-rata Rp ${Math.round(avgRevenue).toLocaleString("id-ID")}`
    );
  }

  return {
    hasExpenseSpike,
    hasRevenueDrop,
    expenseRatio,
    revenueRatio,
    issues,
  };
}

/** Build restock drafts & clarification message draft for HITL review. */
export function prepareActionDrafts(
  branchName: string,
  reconciledRows: ReconciledStockRow[],
  cashResult: CashReconciliationResult,
  anomalyResult: AnomalyResult
): {
  restockDrafts: RestockDraftItem[];
  clarificationDraft: string | null;
} {
  const restockDrafts: RestockDraftItem[] = reconciledRows
    .filter((r) => r.isLowStock && r.matchedSkuId && r.matchedSkuCode && r.matchedSkuName)
    .map((r) => {
      const targetStock = r.minBranchStock * 2;
      const needed = Math.max(targetStock - r.stockEnd, r.minBranchStock);
      const suggestedQty = Math.min(needed, r.warehouseStock);
      return {
        skuId: r.matchedSkuId!,
        skuCode: r.matchedSkuCode!,
        skuName: r.matchedSkuName!,
        currentBranchStock: r.stockEnd,
        minBranchStock: r.minBranchStock,
        warehouseStock: r.warehouseStock,
        suggestedQty,
      };
    });

  const allIssues = [
    ...reconciledRows.flatMap((r) =>
      r.flagColor === "RED" ? [`[${r.matchedSkuName ?? r.rawName}] ${r.issues.join("; ")}`] : []
    ),
    ...cashResult.issues,
    ...anomalyResult.issues,
  ];

  const clarificationDraft =
    allIssues.length > 0
      ? `Halo Kepala ${branchName},\n\nSistem BranchLedger mendeteksi beberapa ketidaksesuaian pada laporan harian hari ini:\n${allIssues.map((i, idx) => `${idx + 1}. ${i}`).join("\n")}\n\nMohon cek ulang buku kas/rak stok fisik dan konfirmasi ke pusat sebelum pembukuan disahkan.`
      : null;

  return { restockDrafts, clarificationDraft };
}
