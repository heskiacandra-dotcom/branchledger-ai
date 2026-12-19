"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  MapPin,
  MessageSquare,
  PackagePlus,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { downloadSuratJalanPdf } from "@/lib/pdf";
import type { AgentTraceStep } from "@/lib/ai/agent";
import {
  AccuracyGaugeWidget,
  BranchMiniPerformanceBars,
  CentralJavaBranchMap,
  MiniBranchGraphic,
  RevenueSparklineWidget,
  StockLiquidWidget,
} from "@/components/DashboardWidgets";

interface MasterSku {
  id: string;
  skuCode: string;
  name: string;
  sellPrice: number;
  minBranchStock: number;
  warehouseStock: number;
}

interface StockItem {
  id: string;
  rawName: string;
  matchedSkuId: string | null;
  matchedSku: MasterSku | null;
  confidenceScore: number;
  flagColor: "GREEN" | "YELLOW" | "RED";
  stockStart: number;
  stockIn: number;
  stockSold: number;
  stockEnd: number;
  issuesJson: string;
  notes: string | null;
}

interface RestockOrder {
  id: string;
  skuId: string;
  sku: MasterSku;
  qty: number;
  status: "DRAFT" | "APPROVED";
  suratJalanCode: string | null;
  createdAt: string;
}

interface Branch {
  id: string;
  code: string;
  name: string;
  location: string;
  managerName: string;
  phone: string;
}

interface DailyReport {
  id: string;
  branchId: string;
  branch: Branch;
  reportDate: string;
  imageUrl: string;
  status: "PENDING_REVIEW" | "APPROVED" | "HELD";
  aiTraceJson: string;
  cashOpening: number;
  cashIn: number;
  cashOut: number;
  cashDeposit: number;
  expectedDeposit: number;
  totalExpectedSales: number;
  discrepancyAmount: number;
  clarificationDraft: string | null;
  expenseNotes: string | null;
  stockItems: StockItem[];
  restockOrders: RestockOrder[];
}

interface DashboardPayload {
  geminiConfigured: boolean;
  branches: Branch[];
  masterSkus: MasterSku[];
  reports: DailyReport[];
  metrics: {
    approvedCount: number;
    pendingCount: number;
    heldCount: number;
    pendingRestocks: number;
    hoursSaved: number;
    totalDiscrepancyCaught: number;
  };
  branchPerformance: {
    branchId: string;
    branchName: string;
    totalSales: number;
    totalExpense: number;
  }[];
}

function formatRp(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function toWhatsappUrl(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const initialReportId = searchParams.get("reportId");

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [selectedBranchCode, setSelectedBranchCode] = useState<string>("SMG-01");
  const [selectedReportId, setSelectedReportId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PENDING_REVIEW" | "APPROVED" | "HELD"
  >("ALL");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>("");
  const [actionLoading, setActionLoading] = useState(false);
  const [restockLoadingId, setRestockLoadingId] = useState<string>("");
  const [zoomed, setZoomed] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [toast, setToast] = useState<string>("");

  const [editedRows, setEditedRows] = useState<
    Record<
      string,
      {
        matchedSkuId: string | null;
        stockStart: number;
        stockIn: number;
        stockSold: number;
        stockEnd: number;
      }
    >
  >({});
  const [editedCash, setEditedCash] = useState<{
    cashOpening: number;
    cashIn: number;
    cashOut: number;
    cashDeposit: number;
  } | null>(null);
  const [restockQtyMap, setRestockQtyMap] = useState<Record<string, number>>({});

  const fetchDashboard = useCallback(async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) {
        throw new Error("Server tidak dapat memuat data konsolidasi pusat.");
      }
      const json = (await res.json()) as DashboardPayload;
      setData(json);
      if (json.reports.length > 0) {
        const target =
          (initialReportId &&
            json.reports.find((r) => r.id === initialReportId)) ||
          json.reports[0];
        setSelectedReportId((prev) =>
          prev && json.reports.some((r) => r.id === prev) ? prev : target.id
        );
        setSelectedBranchCode((prev) => prev || target.branch.code);
      } else if (json.branches.length > 0) {
        setSelectedBranchCode((prev) => prev || json.branches[0].code);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Gagal memuat data dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [initialReportId]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const filteredReports = useMemo(() => {
    if (!data?.reports) return [];
    if (statusFilter === "ALL") return data.reports;
    return data.reports.filter((r) => r.status === statusFilter);
  }, [data, statusFilter]);

  const activeReport = useMemo(() => {
    if (!data?.reports.length) return null;
    return (
      data.reports.find((r) => r.id === selectedReportId) ?? data.reports[0]
    );
  }, [data, selectedReportId]);

  const activeBranch = useMemo(() => {
    if (activeReport) return activeReport.branch;
    return (
      data?.branches.find((b) => b.code === selectedBranchCode) ??
      data?.branches[0] ??
      null
    );
  }, [activeReport, data, selectedBranchCode]);

  useEffect(() => {
    if (!activeReport) return;
    setSelectedBranchCode(activeReport.branch.code);
    const rowMap: Record<
      string,
      {
        matchedSkuId: string | null;
        stockStart: number;
        stockIn: number;
        stockSold: number;
        stockEnd: number;
      }
    > = {};
    for (const item of activeReport.stockItems) {
      rowMap[item.id] = {
        matchedSkuId: item.matchedSkuId,
        stockStart: item.stockStart,
        stockIn: item.stockIn,
        stockSold: item.stockSold,
        stockEnd: item.stockEnd,
      };
    }
    setEditedRows(rowMap);
    setEditedCash({
      cashOpening: activeReport.cashOpening,
      cashIn: activeReport.cashIn,
      cashOut: activeReport.cashOut,
      cashDeposit: activeReport.cashDeposit,
    });
    const qtyMap: Record<string, number> = {};
    for (const o of activeReport.restockOrders) {
      qtyMap[o.id] = o.qty;
    }
    setRestockQtyMap(qtyMap);
  }, [activeReport]);

  const skuById = useMemo(() => {
    const map = new Map<string, MasterSku>();
    for (const s of data?.masterSkus ?? []) {
      map.set(s.id, s);
    }
    return map;
  }, [data]);

  const liveCrossCheck = useMemo(() => {
    if (!activeReport || !editedCash) {
      return {
        totalExpectedSales: 0,
        expectedDeposit: 0,
        stockCashDiff: 0,
        cashMathDiff: 0,
        totalDiscrepancy: 0,
      };
    }

    let totalExpectedSales = 0;
    for (const item of activeReport.stockItems) {
      const vals = editedRows[item.id];
      const sold = vals ? vals.stockSold : item.stockSold;
      const skuId = vals ? vals.matchedSkuId : item.matchedSkuId;
      const sku = skuId ? skuById.get(skuId) : item.matchedSku;
      totalExpectedSales += sold * (sku?.sellPrice ?? 0);
    }

    const expectedDeposit =
      editedCash.cashOpening + editedCash.cashIn - editedCash.cashOut;
    const cashMathDiff = editedCash.cashDeposit - expectedDeposit;
    const stockCashDiff = editedCash.cashIn - totalExpectedSales;

    return {
      totalExpectedSales,
      expectedDeposit,
      stockCashDiff,
      cashMathDiff,
      totalDiscrepancy: Math.abs(stockCashDiff) + Math.abs(cashMathDiff),
    };
  }, [activeReport, editedRows, editedCash, skuById]);

  async function handleReportAction(action: "SAVE_DRAFT" | "APPROVE" | "HOLD") {
    if (!activeReport) return;
    setActionLoading(true);
    setToast("");
    try {
      const editedItems = Object.entries(editedRows).map(([id, vals]) => ({
        id,
        ...vals,
      }));
      const res = await fetch(`/api/reports/${activeReport.id}/action`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, editedItems, editedCash }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memproses aksi.");
      await fetchDashboard();
      setToast(
        action === "APPROVE"
          ? "Laporan disahkan dan dikonsolidasi ke Buku Besar Pusat."
          : action === "HOLD"
            ? "Laporan ditahan (HELD). Draf klarifikasi siap dikirim ke cabang."
            : "Koreksi angka & pemetaan SKU berhasil disimpan."
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDeleteReport() {
    if (!activeReport) return;
    if (!window.confirm(`Hapus laporan ${activeReport.branch.name}?`)) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/reports/${activeReport.id}/action`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus laporan.");
      setSelectedReportId("");
      await fetchDashboard();
      setToast("Laporan dihapus dari antrean.");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Gagal menghapus laporan.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleApproveRestock(order: RestockOrder) {
    if (!activeReport) return;
    setRestockLoadingId(order.id);
    try {
      const qty = restockQtyMap[order.id] ?? order.qty;
      const res = await fetch(`/api/restocks/${order.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qty }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyetujui restock.");

      const approved = json.order as RestockOrder & { branch: Branch };
      downloadSuratJalanPdf({
        suratJalanCode: approved.suratJalanCode ?? "SJ-RESTOCK",
        branchName: activeReport.branch.name,
        branchLocation: activeReport.branch.location,
        managerName: activeReport.branch.managerName,
        skuCode: approved.sku.skuCode,
        skuName: approved.sku.name,
        qty: approved.qty,
        createdAt: approved.createdAt,
      });
      await fetchDashboard();
      setToast(`Restock disetujui. PDF ${approved.suratJalanCode} diunduh.`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Gagal menyetujui restock.");
    } finally {
      setRestockLoadingId("");
    }
  }

  function selectBranchCard(code: string) {
    setSelectedBranchCode(code);
    const matchingReport = data?.reports.find((r) => r.branch.code === code);
    if (matchingReport) {
      setSelectedReportId(matchingReport.id);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#646970]">
          Memuat panggung konsolidasi dan data cabang...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm"
        >
          <AlertTriangle
            className="mx-auto h-8 w-8 text-rose-600"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-bold text-[#181A1A]">
            Gagal Memuat Data Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#646970]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchDashboard();
            }}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#181A1A] px-5 text-sm font-semibold text-white hover:bg-[#333]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>
    );
  }

  const traceSteps: AgentTraceStep[] = activeReport
    ? (JSON.parse(activeReport.aiTraceJson) as AgentTraceStep[])
    : [];

  const totalWarehouseSkus = data?.masterSkus.length ?? 0;
  const safeWarehouseSkus = (data?.masterSkus ?? []).filter(
    (s) => s.warehouseStock >= s.minBranchStock * 2
  ).length;

  const consolidatedSales = (data?.branchPerformance ?? []).reduce(
    (sum, b) => sum + b.totalSales,
    0
  );

  const accuracyPct = activeReport
    ? activeReport.totalExpectedSales > 0
      ? Math.max(
          0,
          Math.round(
            (1 - liveCrossCheck.totalDiscrepancy / activeReport.totalExpectedSales) *
              100
          )
        )
      : 100
    : 100;

  const mapBranches = (data?.branches ?? []).map((b) => {
    const perf = data?.branchPerformance.find((p) => p.branchId === b.id);
    const hasAlert = (data?.reports ?? []).some(
      (r) => r.branchId === b.id && (r.discrepancyAmount > 0 || r.status === "HELD")
    );
    return {
      code: b.code,
      name: b.name,
      totalSales: perf?.totalSales ?? 0,
      hasAlert,
    };
  });

  const performanceSeries = (data?.branchPerformance ?? []).map(
    (b) => b.totalSales
  );

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 sm:px-6">
      <h1 className="sr-only">
        Dashboard Konsolidasi Keuangan &amp; Stok Multi-Cabang BranchLedger AI
      </h1>

      {toast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#A1E688] bg-white px-4 py-3 text-sm font-semibold text-[#181A1A] shadow-sm"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="text-xs font-bold text-[#6D28D9] underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 1. SPATIAL 3D HERO STAGE (Reference-inspired layout with original 3D warehouse hub) */}
      <section
        aria-label="Ringkasan visual cabang dan metrik langsung"
        className="relative overflow-hidden rounded-[28px] border border-white/80 bg-[#ECEEF2] p-4 shadow-[0_12px_40px_rgba(24,26,26,0.06)] sm:p-6"
      >
        {/* Seamless 3D Studio Centerpiece Background */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/hero-warehouse.jpg"
            width={1400}
            height={788}
            fetchPriority="high"
            alt="Visualisasi 3D Hub Gudang Pusat & Stok Cabang BranchLedger AI"
            className="h-full w-full object-cover object-center opacity-95"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#ECEEF2]/85 via-transparent to-[#ECEEF2]/85 lg:from-[#ECEEF2]/50 lg:via-transparent lg:to-[#ECEEF2]/50" />
        </div>

        {/* Left & Right Floating Metric Stacks over the 3D Stage */}
        <div className="relative z-10 grid min-h-[370px] gap-4 lg:grid-cols-12 lg:items-center">
          {/* LEFT STACK (3 cards like reference) */}
          <div className="flex flex-col gap-3.5 lg:col-span-4 xl:col-span-3">
            {/* Active Branch / Report Identity Card */}
            <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base font-bold text-[#181A1A]">
                  #{activeBranch?.code ?? "SMG-01"}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    activeReport?.status === "APPROVED"
                      ? "bg-[#A1E688] text-[#14532D]"
                      : activeReport?.status === "HELD"
                        ? "bg-rose-200 text-rose-900"
                        : "bg-[#FFC46D] text-[#78350F]"
                  }`}
                >
                  {activeReport ? activeReport.status.replace("_", " ") : "Siap Terima"}
                </span>
              </div>

              {/* Agent 5-step progress track */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#646970]">
                  <span>{activeBranch?.name ?? "Cabang Semarang"}</span>
                  <span className="font-mono text-[#181A1A]">
                    {traceSteps.length > 0 ? `${traceSteps.length}/5 Tools` : "Menunggu"}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E5EB]">
                  <div
                    className="h-full rounded-full bg-[#AF6EFF] transition-all"
                    style={{
                      width: `${traceSteps.length > 0 ? (traceSteps.length / 5) * 100 : 20}%`,
                    }}
                  />
                </div>
              </div>

              <div className="mt-3.5 space-y-1.5 border-t border-[#E2E5EB]/80 pt-3 text-[11px] text-[#646970]">
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6D28D9]" aria-hidden="true" />
                  <span className="line-clamp-1">
                    {activeBranch?.location ?? "Gudang Pusat Jawa Tengah"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Mode OCR:</span>
                  <span className="font-semibold text-[#181A1A]">
                    {data?.geminiConfigured ? "Gemini Vision Aktif" : "Demo 1-Klik"}
                  </span>
                </div>
              </div>
            </div>

            {/* Mini Performance Bars */}
            <BranchMiniPerformanceBars
              values={[
                68,
                74,
                82,
                79,
                91,
                85,
                88,
                94,
                77,
                89,
                95,
                accuracyPct,
              ]}
              highlightPct={accuracyPct}
            />

            {/* Branch Manager Contact Card */}
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/70 bg-white/85 px-4 py-3 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#181A1A] text-xs font-bold text-white"
                >
                  {(activeBranch?.managerName ?? "BS")
                    .split(" ")
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div className="leading-tight">
                  <span className="block text-xs font-bold text-[#181A1A]">
                    {activeBranch?.managerName ?? "Budi Santoso"}
                  </span>
                  <span className="block text-[11px] text-[#646970]">
                    Kepala Cabang
                  </span>
                </div>
              </div>

              {activeBranch && (
                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${activeBranch.phone.replace(/\D/g, "")}`}
                    aria-label={`Telepon ${activeBranch.managerName}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F5F7] text-[#181A1A] transition hover:bg-[#181A1A] hover:text-white"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href={toWhatsappUrl(
                      activeBranch.phone,
                      activeReport?.clarificationDraft ??
                        `Halo ${activeBranch.managerName}, mohon konfirmasi laporan harian ${activeBranch.name}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`WhatsApp ${activeBranch.managerName}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#A1E688]/40 text-[#14532D] transition hover:bg-[#181A1A] hover:text-white"
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* CENTER BREATHING ROOM FOR 3D WAREHOUSE HUB */}
          <div className="hidden lg:col-span-4 lg:block xl:col-span-5" />

          {/* RIGHT STACK (Liquid Stock + Gauge + Violet Sparkline) */}
          <div className="flex flex-col gap-3.5 lg:col-span-4">
            <div className="grid grid-cols-2 gap-3.5">
              <StockLiquidWidget
                safeCount={safeWarehouseSkus}
                totalCount={totalWarehouseSkus}
              />
              <AccuracyGaugeWidget
                accuracyPct={accuracyPct}
                discrepancyAmount={
                  activeReport
                    ? liveCrossCheck.totalDiscrepancy
                    : data?.metrics.totalDiscrepancyCaught ?? 0
                }
              />
            </div>

            <RevenueSparklineWidget
              totalSales={consolidatedSales}
              series={
                performanceSeries.length >= 2
                  ? [
                      ...performanceSeries,
                      activeReport?.cashIn ?? consolidatedSales / 3,
                    ]
                  : [1200000, 1650000, 2356000]
              }
              label={`${data?.metrics.hoursSaved ?? 0} jam hemat`}
            />
          </div>
        </div>
      </section>

      {/* 2. HORIZONTAL BRANCH SWITCHER STRIP (Signature of Reference) */}
      <section aria-label="Pilih cabang aktif">
        <div className="flex gap-3 overflow-x-auto pb-1">
          {(data?.branches ?? []).map((b, idx) => {
            const isSelected = activeBranch?.code === b.code;
            const bReports = (data?.reports ?? []).filter(
              (r) => r.branchId === b.id
            );
            const latest = bReports[0];
            const accent =
              latest?.discrepancyAmount && latest.discrepancyAmount > 0
                ? "amber"
                : idx % 2 === 0
                  ? "violet"
                  : "mint";

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBranchCard(b.code)}
                className={`flex min-h-[76px] min-w-[235px] flex-1 items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition ${
                  isSelected
                    ? "bg-white shadow-[0_6px_22px_rgba(24,26,26,0.08)] ring-2 ring-[#181A1A]"
                    : "bg-white/65 text-[#646970] ring-1 ring-[#E2E5EB] hover:bg-white"
                }`}
              >
                <div>
                  <span
                    className={`block font-mono text-sm font-bold ${
                      isSelected ? "text-[#181A1A]" : "text-[#646970]"
                    }`}
                  >
                    #{b.code}
                  </span>
                  <span className="block text-xs font-semibold text-[#181A1A]">
                    {b.name}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#646970]">
                    {bReports.length} laporan masuk
                  </span>
                </div>
                <MiniBranchGraphic accent={accent} />
              </button>
            );
          })}

          <Link
            href="/branch"
            className="flex min-h-[76px] min-w-[200px] items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#C7CCD6] bg-white/50 px-4 text-xs font-bold text-[#181A1A] transition hover:border-[#6D28D9] hover:bg-white hover:text-[#6D28D9]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Unggah Laporan Cabang</span>
          </Link>
        </div>
      </section>

      {/* 3. BOTTOM SPLIT: REGIONAL MAP (LEFT) + REPORTS TABLE (RIGHT) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <CentralJavaBranchMap
            branches={mapBranches}
            activeBranchCode={activeBranch?.code ?? "SMG-01"}
            onSelectBranchCode={selectBranchCard}
          />
        </div>

        <section
          aria-label="Daftar laporan cabang"
          className="rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-[0_2px_12px_rgba(24,26,26,0.03)] lg:col-span-8"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-[#181A1A]">
                Laporan Cabang
              </h2>
              <span className="rounded-lg bg-[#F4F5F7] px-2 py-0.5 font-mono text-xs font-bold text-[#646970]">
                {data?.reports.length ?? 0}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F5F7] p-1">
              {(
                [
                  ["ALL", `Semua ${data?.reports.length ?? 0}`],
                  ["PENDING_REVIEW", `Pending ${data?.metrics.pendingCount ?? 0}`],
                  ["APPROVED", `Approved ${data?.metrics.approvedCount ?? 0}`],
                  ["HELD", `Held ${data?.metrics.heldCount ?? 0}`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                    statusFilter === val
                      ? "bg-white text-[#181A1A] shadow-sm"
                      : "text-[#646970] hover:text-[#181A1A]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E5EB] bg-[#FAFBFD] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-[#181A1A]">
                Belum ada laporan pada tab ini
              </p>
              <p className="mt-1 text-xs text-[#646970]">
                Buka Portal Cabang untuk mengunggah foto laporan tulisan tangan
                atau jalankan sampel 1-klik.
              </p>
              <Link
                href="/branch"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#181A1A] px-4 text-xs font-semibold text-white hover:bg-[#333]"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Buka Portal Cabang</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E5EB] text-[11px] font-semibold text-[#646970]">
                  <tr>
                    <th className="py-2.5 pr-3">Kode Cabang</th>
                    <th className="px-3 py-2.5">Kepala Cabang</th>
                    <th className="px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5 text-right">Penjualan</th>
                    <th className="px-3 py-2.5 text-right">Selisih</th>
                    <th className="py-2.5 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F6]">
                  {filteredReports.map((rep) => {
                    const isActive = activeReport?.id === rep.id;
                    const pill =
                      rep.status === "APPROVED"
                        ? "bg-[#A1E688]/70 text-[#14532D]"
                        : rep.status === "HELD"
                          ? "bg-[#FFC46D]/75 text-[#78350F]"
                          : "bg-[#AF6EFF]/25 text-[#5B21B6]";

                    return (
                      <tr
                        key={rep.id}
                        className={`transition ${
                          isActive ? "bg-[#AF6EFF]/8" : "hover:bg-[#F8F9FB]"
                        }`}
                      >
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              document
                                .getElementById("hitl-workspace")
                                ?.scrollIntoView({ behavior: "smooth" });
                            }}
                            className="font-mono font-bold text-[#181A1A] underline decoration-[#AF6EFF] underline-offset-4 hover:text-[#6D28D9]"
                          >
                            #{rep.branch.code}
                          </button>
                        </td>
                        <td className="px-3 py-3 font-medium text-[#181A1A]">
                          {rep.branch.managerName}
                        </td>
                        <td className="px-3 py-3 font-mono text-[#646970]">
                          {new Date(rep.reportDate).toLocaleDateString("id-ID")}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#181A1A] tabular-nums">
                          {formatRp(rep.cashIn)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-bold tabular-nums ${
                            rep.discrepancyAmount > 0
                              ? "text-rose-600"
                              : "text-[#15803D]"
                          }`}
                        >
                          {formatRp(rep.discrepancyAmount)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span
                            className={`inline-block rounded-lg px-2.5 py-1 text-[11px] font-bold ${pill}`}
                          >
                            {rep.status === "PENDING_REVIEW"
                              ? "Perlu Review"
                              : rep.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 4. REAL SIDE-BY-SIDE HITL VERIFICATION WORKSPACE */}
      {activeReport && (
        <div id="hitl-workspace" className="space-y-5 pt-2">
          <section
            aria-label="Verifikasi berdampingan foto dan tabel ekstraksi"
            className="grid gap-6 rounded-[24px] border border-[#E2E5EB] bg-white p-5 shadow-[0_6px_24px_rgba(24,26,26,0.05)] lg:grid-cols-12 lg:p-6"
          >
            {/* LEFT: Handwritten Photo */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#181A1A]">
                    Verifikasi Foto Asli ({activeReport.branch.name})
                  </h2>
                  <p className="text-xs text-[#646970]">
                    Bandingkan langsung kertas tulisan tangan cabang dengan
                    tabel ekstraksi AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E5EB] bg-[#F4F5F7] px-3 text-xs font-semibold text-[#181A1A] hover:bg-[#181A1A] hover:text-white"
                >
                  {zoomed ? (
                    <>
                      <ZoomOut className="h-4 w-4" aria-hidden="true" />
                      <span>Normal</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="h-4 w-4" aria-hidden="true" />
                      <span>Perbesar</span>
                    </>
                  )}
                </button>
              </div>
              <div className="flex-1 overflow-auto rounded-2xl border border-[#E2E5EB] bg-[#F4F5F7] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeReport.imageUrl}
                  width={800}
                  height={620}
                  alt={`Foto laporan tulisan tangan ${activeReport.branch.name}`}
                  className={`mx-auto rounded-xl ${
                    zoomed
                      ? "w-[145%] max-w-none"
                      : "aspect-[40/31] w-full object-contain"
                  }`}
                />
              </div>
            </div>

            {/* RIGHT: Editable Stock + SKU Remapping + Live Cash Cross-Check */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-7 lg:border-l lg:border-[#E2E5EB] lg:pl-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#181A1A]">
                      Tabel Stok &amp; Kas (Koreksi Real-Time)
                    </h2>
                    <p className="text-xs text-[#646970]">
                      Ubah angka atau pilih ulang Master SKU; selisih otomatis
                      dihitung ulang secara deterministik.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleDeleteReport}
                    aria-label="Hapus laporan ini"
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E2E5EB] text-[#646970] hover:border-rose-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#E2E5EB]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E5EB] bg-[#F4F5F7] text-[11px] font-semibold text-[#646970]">
                      <tr>
                        <th className="px-3 py-2.5">Master SKU</th>
                        <th className="px-1 py-2.5 text-center">Awal</th>
                        <th className="px-1 py-2.5 text-center">Masuk</th>
                        <th className="px-1 py-2.5 text-center">Terjual</th>
                        <th className="px-1 py-2.5 text-center">Sisa</th>
                        <th className="px-3 py-2.5">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F6]">
                      {activeReport.stockItems.map((item) => {
                        const rowVals = editedRows[item.id] ?? {
                          matchedSkuId: item.matchedSkuId,
                          stockStart: item.stockStart,
                          stockIn: item.stockIn,
                          stockSold: item.stockSold,
                          stockEnd: item.stockEnd,
                        };
                        const expectedEnd =
                          rowVals.stockStart + rowVals.stockIn - rowVals.stockSold;
                        const hasLiveMathDiff = rowVals.stockEnd !== expectedEnd;
                        const issues = JSON.parse(item.issuesJson) as string[];
                        const effectiveFlag = hasLiveMathDiff
                          ? "RED"
                          : !rowVals.matchedSkuId
                            ? "YELLOW"
                            : item.flagColor;

                        const rowBg =
                          effectiveFlag === "RED"
                            ? "bg-rose-50/70"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#FFC46D]/15"
                              : "bg-white";
                        const badge =
                          effectiveFlag === "RED"
                            ? "bg-rose-200 text-rose-900"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#FFC46D]/70 text-[#78350F]"
                              : "bg-[#A1E688]/65 text-[#14532D]";

                        return (
                          <tr key={item.id} className={rowBg}>
                            <td className="px-3 py-2.5">
                              <select
                                aria-label={`Master SKU untuk ${item.rawName}`}
                                disabled={activeReport.status === "APPROVED"}
                                value={rowVals.matchedSkuId ?? ""}
                                onChange={(e) =>
                                  setEditedRows((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...rowVals,
                                      matchedSkuId: e.target.value || null,
                                    },
                                  }))
                                }
                                className="min-h-[36px] w-full max-w-[175px] rounded-lg border border-[#E2E5EB] bg-white px-2 text-xs font-semibold text-[#181A1A] disabled:bg-[#F4F5F7]"
                              >
                                <option value="">Belum dipetakan</option>
                                {(data?.masterSkus ?? []).map((sku) => (
                                  <option key={sku.id} value={sku.id}>
                                    {sku.name} ({formatRp(sku.sellPrice)})
                                  </option>
                                ))}
                              </select>
                              <div className="mt-1 font-mono text-[10px] text-[#646970]">
                                &ldquo;{item.rawName}&rdquo; ({Math.round(item.confidenceScore * 100)}%)
                              </div>
                            </td>
                            {(
                              [
                                ["stockStart", "Stok awal"],
                                ["stockIn", "Barang masuk"],
                                ["stockSold", "Barang terjual"],
                                ["stockEnd", "Sisa akhir"],
                              ] as const
                            ).map(([field, ariaLabel]) => (
                              <td key={field} className="px-1 py-2 text-center">
                                <input
                                  type="number"
                                  aria-label={`${ariaLabel} ${item.rawName}`}
                                  disabled={activeReport.status === "APPROVED"}
                                  value={rowVals[field]}
                                  onChange={(e) =>
                                    setEditedRows((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...rowVals,
                                        [field]: Number(e.target.value) || 0,
                                      },
                                    }))
                                  }
                                  className="min-h-[38px] w-13 rounded-lg border border-[#E2E5EB] bg-white px-1 text-center font-mono text-xs text-[#181A1A] tabular-nums disabled:bg-[#F4F5F7]"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${badge}`}
                              >
                                {effectiveFlag}
                              </span>
                              {hasLiveMathDiff ? (
                                <p className="mt-1 text-[11px] font-medium text-rose-700">
                                  Sisa seharusnya {expectedEnd}
                                </p>
                              ) : (
                                issues.length > 0 && (
                                  <ul className="mt-1 space-y-0.5 text-[11px] text-[#181A1A]">
                                    {issues.map((iss, idx) => (
                                      <li key={idx}>{iss}</li>
                                    ))}
                                  </ul>
                                )
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Cash Cross-Check */}
                {editedCash && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 text-xs">
                      <h3 className="font-bold text-[#181A1A]">
                        Rincian Kas Harian (Rp)
                      </h3>
                      {(
                        [
                          ["cashOpening", "Kas Awal"],
                          ["cashIn", "Pemasukan Penjualan"],
                          ["cashOut", "Pengeluaran Ops"],
                          ["cashDeposit", "Uang Setoran Akhir"],
                        ] as const
                      ).map(([key, label]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2"
                        >
                          <label htmlFor={`cash-${key}`} className="text-[#646970]">
                            {label}
                          </label>
                          <input
                            id={`cash-${key}`}
                            type="number"
                            disabled={activeReport.status === "APPROVED"}
                            value={editedCash[key]}
                            onChange={(e) =>
                              setEditedCash((prev) =>
                                prev
                                  ? { ...prev, [key]: Number(e.target.value) || 0 }
                                  : prev
                              )
                            }
                            className="min-h-[38px] w-36 rounded-lg border border-[#E2E5EB] bg-[#F8F9FB] px-2.5 text-right font-mono text-xs text-[#181A1A] tabular-nums disabled:bg-[#F4F5F7]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl bg-[#F4F5F7] p-4 text-xs">
                      <div className="space-y-2">
                        <h3 className="font-bold text-[#181A1A]">
                          Cross-Check Live (Stok vs Uang)
                        </h3>
                        <div className="flex justify-between">
                          <span className="text-[#646970]">
                            Nilai Barang Terjual:
                          </span>
                          <span className="font-mono font-semibold text-[#181A1A] tabular-nums">
                            {formatRp(liveCrossCheck.totalExpectedSales)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#646970]">
                            Selisih Stok vs Kas:
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              liveCrossCheck.stockCashDiff !== 0
                                ? "text-rose-600"
                                : "text-[#15803D]"
                            }`}
                          >
                            {formatRp(liveCrossCheck.stockCashDiff)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#646970]">
                            Setoran Seharusnya:
                          </span>
                          <span className="font-mono font-semibold text-[#181A1A] tabular-nums">
                            {formatRp(liveCrossCheck.expectedDeposit)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-[#E2E5EB] pt-2">
                          <span className="font-bold text-[#181A1A]">
                            Total Selisih:
                          </span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              liveCrossCheck.totalDiscrepancy > 0
                                ? "text-rose-600"
                                : "text-[#15803D]"
                            }`}
                          >
                            {formatRp(liveCrossCheck.totalDiscrepancy)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* HITL Actions */}
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E2E5EB] pt-4">
                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("APPROVE")}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#181A1A] px-4 text-sm font-semibold text-white transition hover:bg-[#333] disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-[#A1E688]" aria-hidden="true" />
                  )}
                  <span>Approve &amp; Konsolidasi</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("SAVE_DRAFT")}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E2E5EB] bg-white px-4 text-sm font-semibold text-[#181A1A] hover:bg-[#F4F5F7] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Simpan</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("HOLD")}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#FFC46D]/45 px-4 text-sm font-semibold text-[#78350F] hover:bg-[#FFC46D]/75 disabled:opacity-50"
                >
                  <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                  <span>Hold</span>
                </button>
              </div>
            </div>
          </section>

          {/* Agent Trace + Restock & Clarification */}
          <div className="grid gap-5 lg:grid-cols-12">
            <section
              aria-labelledby="trace-heading"
              className="rounded-2xl border border-[#E2E5EB] bg-white p-5 lg:col-span-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                <h2
                  id="trace-heading"
                  className="text-base font-bold text-[#181A1A]"
                >
                  Agent Activity Trace (5 Tool Calls)
                </h2>
              </div>

              <ol className="divide-y divide-[#F1F3F6]">
                {traceSteps.map((step) => {
                  const badge =
                    step.status === "FLAGGED"
                      ? "bg-rose-100 text-rose-800"
                      : step.status === "WARNING"
                        ? "bg-[#FFC46D]/60 text-[#78350F]"
                        : "bg-[#A1E688]/60 text-[#14532D]";
                  return (
                    <li
                      key={step.step}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F4F5F7] font-mono text-xs font-bold text-[#181A1A]">
                        {step.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="font-mono text-xs font-semibold text-[#181A1A]">
                            {step.toolName}
                          </code>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#646970] tabular-nums">
                              {step.durationMs} ms
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge}`}
                            >
                              {step.status}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#646970]">
                          {step.summary}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="space-y-5 lg:col-span-5">
              <section
                aria-labelledby="restock-heading"
                className="rounded-2xl border border-[#E2E5EB] bg-white p-5"
              >
                <div className="mb-3 flex items-center gap-2">
                  <PackagePlus
                    className="h-4 w-4 text-[#D97706]"
                    aria-hidden="true"
                  />
                  <h2
                    id="restock-heading"
                    className="text-base font-bold text-[#181A1A]"
                  >
                    Draf Pengiriman Restock
                  </h2>
                </div>

                {activeReport.restockOrders.length === 0 ? (
                  <p className="text-xs text-[#646970]">
                    Semua stok pada laporan ini berada di atas batas aman cabang.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F3F6]">
                    {activeReport.restockOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-3 text-xs first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#181A1A]">
                            {order.sku.name} ({order.sku.skuCode})
                          </span>
                          <span className="font-mono text-[11px] text-[#646970]">
                            Gudang: {order.sku.warehouseStock}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[#646970]">
                            <span>Qty Kirim:</span>
                            <input
                              type="number"
                              disabled={order.status === "APPROVED"}
                              value={restockQtyMap[order.id] ?? order.qty}
                              onChange={(e) =>
                                setRestockQtyMap((prev) => ({
                                  ...prev,
                                  [order.id]: Number(e.target.value) || 0,
                                }))
                              }
                              className="min-h-[38px] w-16 rounded-lg border border-[#E2E5EB] bg-[#F8F9FB] px-2 text-center font-mono text-xs tabular-nums"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={restockLoadingId === order.id}
                            onClick={() => handleApproveRestock(order)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#181A1A] px-3.5 text-xs font-semibold text-white hover:bg-[#333] disabled:opacity-50"
                          >
                            {restockLoadingId === order.id ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <FileText
                                className="h-3.5 w-3.5 text-[#FFC46D]"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {order.status === "APPROVED"
                                ? `Unduh ${order.suratJalanCode}`
                                : "Setujui & Surat Jalan PDF"}
                            </span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {activeReport.clarificationDraft && (
                <section
                  aria-labelledby="clarification-heading"
                  className="rounded-2xl border border-[#AF6EFF]/35 bg-white p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="clarification-heading"
                      className="text-sm font-bold text-[#181A1A]"
                    >
                      Draf Klarifikasi ke Cabang
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            activeReport.clarificationDraft ?? ""
                          );
                          setCopiedMsg(true);
                          setTimeout(() => setCopiedMsg(false), 2000);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#F4F5F7] px-2.5 text-xs font-semibold text-[#181A1A] hover:bg-[#E2E5EB]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{copiedMsg ? "Tersalin" : "Salin"}</span>
                      </button>
                      <a
                        href={toWhatsappUrl(
                          activeReport.branch.phone,
                          activeReport.clarificationDraft
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#A1E688] px-3 text-xs font-bold text-[#14532D] hover:bg-[#8CD970]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl bg-[#F4F5F7] p-3 font-sans text-xs leading-relaxed text-[#181A1A]">
                    {activeReport.clarificationDraft}
                  </pre>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-[#6D28D9]" aria-hidden="true" />
          <p className="text-sm text-[#646970]">Menyiapkan dashboard...</p>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
