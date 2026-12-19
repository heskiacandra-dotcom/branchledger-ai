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
  FileSpreadsheet,
  FileText,
  Loader2,
  MessageSquare,
  PackagePlus,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { downloadSuratJalanPdf } from "@/lib/pdf";
import type { AgentTraceStep } from "@/lib/ai/agent";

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
        setSelectedReportId((prev) => {
          if (initialReportId && json.reports.some((r) => r.id === initialReportId)) {
            return initialReportId;
          }
          if (prev && json.reports.some((r) => r.id === prev)) {
            return prev;
          }
          return json.reports[0].id;
        });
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
    if (!filteredReports.length) return null;
    return (
      filteredReports.find((r) => r.id === selectedReportId) ?? filteredReports[0]
    );
  }, [filteredReports, selectedReportId]);

  useEffect(() => {
    if (!activeReport) return;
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

  // Live deterministic recalculation as owner edits stock/cash values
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
        body: JSON.stringify({
          action,
          editedItems,
          editedCash,
        }),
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
    const ok = window.confirm(
      `Hapus laporan ${activeReport.branch.name} dari antrean?`
    );
    if (!ok) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/reports/${activeReport.id}/action`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus laporan.");
      setSelectedReportId("");
      await fetchDashboard();
      setToast("Laporan dihapus dari daftar.");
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
      setToast(`Restock disetujui. PDF ${approved.suratJalanCode} berhasil diunduh.`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Gagal menyetujui restock.");
    } finally {
      setRestockLoadingId("");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#164E3B]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#52574F]">
          Memuat buku besar pusat dan antrean verifikasi cabang...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div
          role="alert"
          className="rounded-2xl border border-[#BE123C]/30 bg-[#FFF1F2] p-6"
        >
          <AlertTriangle
            className="mx-auto h-8 w-8 text-[#BE123C]"
            aria-hidden="true"
          />
          <h1 className="mt-3 font-display text-xl font-semibold text-[#1A1D1A]">
            Gagal Memuat Data Pusat
          </h1>
          <p className="mt-1 text-sm text-[#52574F]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchDashboard();
            }}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#164E3B] px-5 text-sm font-semibold text-white hover:bg-[#113D2E]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang Data</span>
          </button>
        </div>
      </div>
    );
  }

  const traceSteps: AgentTraceStep[] = activeReport
    ? (JSON.parse(activeReport.aiTraceJson) as AgentTraceStep[])
    : [];

  const maxBranchSales = Math.max(
    ...(data?.branchPerformance.map((b) => b.totalSales) ?? [1]),
    1
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Page Title & Quick Export */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1A1D1A] sm:text-3xl">
            Meja Verifikasi &amp; Konsolidasi Pusat
          </h1>
          <p className="mt-1 text-sm text-[#52574F]">
            Periksa laporan tulisan tangan cabang, koreksi angka atau SKU secara
            langsung, lalu sahkan ke buku besar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${
              data?.geminiConfigured
                ? "border-[#15803D]/30 bg-[#DCFCE7]/60 text-[#166534]"
                : "border-[#B45309]/30 bg-[#FEF3C7]/60 text-[#92400E]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                data?.geminiConfigured ? "bg-[#15803D]" : "bg-[#B45309]"
              }`}
              aria-hidden="true"
            />
            {data?.geminiConfigured
              ? "Gemini Vision Aktif"
              : "Mode Demo (Isi GEMINI_API_KEY di .env)"}
          </span>
          <Link
            href="/branch"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D5CFC2] bg-white px-4 text-sm font-semibold text-[#1A1D1A] transition hover:border-[#164E3B] hover:text-[#164E3B]"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>Unggah Laporan</span>
          </Link>
          <a
            href="/api/export/excel"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#164E3B] px-4 text-sm font-semibold text-white transition hover:bg-[#113D2E]"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Master Excel</span>
          </a>
        </div>
      </div>

      {/* Asymmetric Ledger Summary + Real Branch Performance Chart */}
      <section
        aria-label="Ringkasan konsolidasi dan perbandingan cabang"
        className="mb-8 grid gap-6 lg:grid-cols-12"
      >
        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#52574F]">
              Total Selisih Kas &amp; Stok Tertangkap Sistem
            </span>
            <p className="mt-2 font-display text-3xl font-bold tracking-tight text-[#BE123C] tabular-nums sm:text-4xl">
              {formatRp(data?.metrics.totalDiscrepancyCaught ?? 0)}
            </p>
            <p className="mt-1 text-xs text-[#52574F]">
              Hasil validasi otomatis antara jumlah barang terjual di buku stok
              cabang dengan nominal uang setoran.
            </p>
          </div>

          <dl className="mt-6 grid grid-cols-3 divide-x divide-[#E5E0D5] border-t border-[#E5E0D5] pt-4">
            <div className="pr-3">
              <dt className="text-xs text-[#52574F]">Antrean Verifikasi</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-[#1A1D1A] tabular-nums">
                {data?.metrics.pendingCount ?? 0}
              </dd>
              <span className="text-[11px] text-[#52574F]">
                {data?.metrics.approvedCount ?? 0} sah, {data?.metrics.heldCount ?? 0} ditahan
              </span>
            </div>
            <div className="px-3">
              <dt className="text-xs text-[#52574F]">Jam Excel Dihemat</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-[#164E3B] tabular-nums">
                {data?.metrics.hoursSaved ?? 0} jam
              </dd>
              <span className="text-[11px] text-[#52574F]">
                Rekap otomatis pusat
              </span>
            </div>
            <div className="pl-3">
              <dt className="text-xs text-[#52574F]">Draf Restock</dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-[#B45309] tabular-nums">
                {data?.metrics.pendingRestocks ?? 0}
              </dd>
              <span className="text-[11px] text-[#52574F]">
                Menunggu surat jalan
              </span>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#1A1D1A]">
              Perbandingan Omzet &amp; Biaya (7 Hari)
            </h2>
            <Link
              href="/ledger"
              className="text-xs font-semibold text-[#164E3B] underline hover:text-[#113D2E]"
            >
              Lihat Buku Besar
            </Link>
          </div>
          <p className="mt-0.5 text-xs text-[#52574F]">
            Data buku besar kas historis dan laporan yang sudah disahkan.
          </p>

          <div className="mt-4 space-y-3.5">
            {data?.branchPerformance.map((bp) => {
              const salesPct = Math.max(
                Math.round((bp.totalSales / maxBranchSales) * 100),
                4
              );
              const expPct = Math.max(
                Math.round((bp.totalExpense / maxBranchSales) * 100),
                2
              );
              return (
                <div key={bp.branchId}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#1A1D1A]">
                      {bp.branchName}
                    </span>
                    <span className="font-mono text-[11px] text-[#52574F] tabular-nums">
                      Omzet {formatRp(bp.totalSales)}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                      <div
                        className="h-full rounded-full bg-[#164E3B]"
                        style={{ width: `${salesPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#52574F]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2 w-2 rounded-sm bg-[#B45309]"
                          aria-hidden="true"
                        />
                        <span>Biaya operasional</span>
                      </div>
                      <span className="font-mono tabular-nums">
                        {formatRp(bp.totalExpense)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
                      <div
                        className="h-full rounded-full bg-[#B45309]"
                        style={{ width: `${expPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#164E3B]/30 bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#14532D]"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="min-h-[36px] rounded px-2 text-xs font-bold text-[#164E3B] underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter & Report Queue Bar */}
      {(data?.reports.length ?? 0) > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D5] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["ALL", "Semua"],
                ["PENDING_REVIEW", "Menunggu"],
                ["APPROVED", "Sah"],
                ["HELD", "Ditahan"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition ${
                  statusFilter === val
                    ? "bg-[#1A1D1A] text-white"
                    : "border border-[#D5CFC2] bg-white text-[#52574F] hover:text-[#1A1D1A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Antrean laporan cabang"
          >
            {filteredReports.map((rep) => {
              const isSelected = activeReport?.id === rep.id;
              const statusDot =
                rep.status === "APPROVED"
                  ? "bg-[#15803D]"
                  : rep.status === "HELD"
                    ? "bg-[#BE123C]"
                    : "bg-[#B45309]";
              return (
                <button
                  key={rep.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedReportId(rep.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-[#164E3B] text-white"
                      : "border border-[#D5CFC2] bg-white text-[#1A1D1A] hover:border-[#164E3B]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${statusDot}`}
                    aria-hidden="true"
                  />
                  <span>{rep.branch.name}</span>
                  <span className={isSelected ? "text-white/80" : "text-[#52574F]"}>
                    ({new Date(rep.reportDate).toLocaleDateString("id-ID")})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!activeReport ? (
        <section className="rounded-2xl border border-dashed border-[#D5CFC2] bg-white px-6 py-12 text-center">
          <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
            {data?.reports.length
              ? "Tidak Ada Laporan pada Filter Ini"
              : "Antrean Verifikasi Masih Kosong"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#52574F]">
            {data?.reports.length
              ? "Ubah filter status di atas atau unggah laporan baru dari Portal Cabang."
              : "Belum ada foto laporan harian cabang yang dikirim. Buka Portal Cabang untuk mengunggah foto asli atau uji 3 sampel cabang."}
          </p>
          <Link
            href="/branch"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#164E3B] px-6 text-sm font-semibold text-white transition hover:bg-[#113D2E]"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>Buka Portal Cabang</span>
          </Link>
        </section>
      ) : (
        <div className="space-y-8">
          {/* Dominant Workspace: Side-by-Side Verification */}
          <section
            aria-label="Verifikasi berdampingan foto dan tabel ekstraksi"
            className="grid gap-6 rounded-2xl border border-[#E5E0D5] bg-white p-5 shadow-md lg:grid-cols-12 lg:p-6"
          >
            {/* LEFT: Original Handwritten Sheet */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#1A1D1A]">
                    Lembar Asli Cabang
                  </h2>
                  <p className="text-xs text-[#52574F]">
                    {activeReport.branch.name}, Kepala Cabang:{" "}
                    {activeReport.branch.managerName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#D5CFC2] bg-[#FAF8F4] px-3 text-xs font-semibold text-[#1A1D1A] hover:border-[#164E3B]"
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
              <div className="flex-1 overflow-auto rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeReport.imageUrl}
                  width={800}
                  height={620}
                  fetchPriority="high"
                  alt={`Foto laporan tulisan tangan ${activeReport.branch.name}`}
                  className={`mx-auto rounded-lg ${
                    zoomed
                      ? "w-[145%] max-w-none"
                      : "aspect-[40/31] w-full object-contain"
                  }`}
                />
              </div>
            </div>

            {/* RIGHT: Editable Ledger Table & Live Cash Cross-Check */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-7 lg:border-l lg:border-[#E5E0D5] lg:pl-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#1A1D1A]">
                      Tabel Verifikasi Stok &amp; Kas (Hitung Real-Time)
                    </h2>
                    <p className="text-xs text-[#52574F]">
                      Ubah angka atau pilih ulang Master SKU; selisih di bawah
                      otomatis terhitung ulang.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2.5 py-1 text-xs font-bold ${
                        activeReport.status === "APPROVED"
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : activeReport.status === "HELD"
                            ? "bg-[#FFE4E6] text-[#9F1239]"
                            : "bg-[#FEF3C7] text-[#92400E]"
                      }`}
                    >
                      {activeReport.status}
                    </span>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={handleDeleteReport}
                      aria-label="Hapus laporan ini"
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#D5CFC2] text-[#52574F] hover:border-[#BE123C] hover:text-[#BE123C]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Stock Table with SKU Remapping */}
                <div className="overflow-x-auto border-y border-[#E5E0D5]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-[#52574F]">
                      <tr>
                        <th className="py-2.5 pr-3">Produk &amp; Master SKU</th>
                        <th className="px-1 py-2.5 text-center">Awal</th>
                        <th className="px-1 py-2.5 text-center">Masuk</th>
                        <th className="px-1 py-2.5 text-center">Terjual</th>
                        <th className="px-1 py-2.5 text-center">Sisa</th>
                        <th className="py-2.5 pl-3">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE4]">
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
                            ? "bg-[#FFF1F2]"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#FFFBEB]"
                              : "bg-white";
                        const badge =
                          effectiveFlag === "RED"
                            ? "bg-[#FFE4E6] text-[#9F1239]"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#FEF3C7] text-[#92400E]"
                              : "bg-[#DCFCE7] text-[#166534]";

                        return (
                          <tr key={item.id} className={rowBg}>
                            <td className="py-2.5 pr-3">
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
                                className="min-h-[36px] w-full max-w-[180px] rounded border border-[#D5CFC2] bg-white px-2 text-xs font-semibold text-[#1A1D1A] disabled:bg-[#F6F4EF]"
                              >
                                <option value="">Belum dipetakan</option>
                                {(data?.masterSkus ?? []).map((sku) => (
                                  <option key={sku.id} value={sku.id}>
                                    {sku.name} ({formatRp(sku.sellPrice)})
                                  </option>
                                ))}
                              </select>
                              <div className="mt-1 font-mono text-[11px] text-[#52574F]">
                                Kertas: &ldquo;{item.rawName}&rdquo; ({Math.round(item.confidenceScore * 100)}%)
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
                                  className="min-h-[40px] w-14 rounded-md border border-[#D5CFC2] bg-white px-1.5 text-center font-mono text-xs text-[#1A1D1A] tabular-nums disabled:bg-[#F6F4EF]"
                                />
                              </td>
                            ))}
                            <td className="py-2.5 pl-3">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}
                              >
                                {effectiveFlag}
                              </span>
                              {hasLiveMathDiff ? (
                                <p className="mt-1 text-[11px] font-medium text-[#9F1239]">
                                  Sisa seharusnya {expectedEnd} (tertulis {rowVals.stockEnd})
                                </p>
                              ) : (
                                issues.length > 0 && (
                                  <ul className="mt-1 space-y-0.5 text-[11px] text-[#1A1D1A]">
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

                {/* Live Cashflow & Deterministic Cross-Check */}
                {editedCash && (
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2.5 text-xs">
                      <h3 className="font-semibold text-[#1A1D1A]">
                        Rincian Kas Harian (Rp)
                      </h3>
                      {(
                        [
                          ["cashOpening", "Kas Awal"],
                          ["cashIn", "Pemasukan Penjualan"],
                          ["cashOut", "Pengeluaran Operasional"],
                          ["cashDeposit", "Uang Setoran Akhir"],
                        ] as const
                      ).map(([key, label]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2"
                        >
                          <label htmlFor={`cash-${key}`} className="text-[#52574F]">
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
                            className="min-h-[40px] w-36 rounded-md border border-[#D5CFC2] bg-[#FCFBF8] px-2.5 text-right font-mono text-xs text-[#1A1D1A] tabular-nums disabled:bg-[#F6F4EF]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col justify-between rounded-xl bg-[#FAF8F4] p-4 text-xs">
                      <div className="space-y-2">
                        <h3 className="font-semibold text-[#1A1D1A]">
                          Cross-Check Live (Stok vs Uang)
                        </h3>
                        <div className="flex justify-between">
                          <span className="text-[#52574F]">
                            Nilai Barang Terjual:
                          </span>
                          <span className="font-mono font-semibold text-[#1A1D1A] tabular-nums">
                            {formatRp(liveCrossCheck.totalExpectedSales)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#52574F]">
                            Selisih Stok vs Pemasukan:
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              liveCrossCheck.stockCashDiff !== 0
                                ? "text-[#BE123C]"
                                : "text-[#15803D]"
                            }`}
                          >
                            {formatRp(liveCrossCheck.stockCashDiff)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#52574F]">
                            Setoran Seharusnya:
                          </span>
                          <span className="font-mono font-semibold text-[#1A1D1A] tabular-nums">
                            {formatRp(liveCrossCheck.expectedDeposit)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-[#E5E0D5] pt-2">
                          <span className="font-semibold text-[#1A1D1A]">
                            Total Selisih Terdeteksi:
                          </span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              liveCrossCheck.totalDiscrepancy > 0
                                ? "text-[#BE123C]"
                                : "text-[#15803D]"
                            }`}
                          >
                            {formatRp(liveCrossCheck.totalDiscrepancy)}
                          </span>
                        </div>
                      </div>
                      {activeReport.expenseNotes && (
                        <p className="mt-3 border-t border-[#E5E0D5] pt-2 text-[11px] text-[#52574F]">
                          Catatan biaya: {activeReport.expenseNotes}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* HITL Primary Execution Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E5E0D5] pt-4">
                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("APPROVE")}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#164E3B] px-4 text-sm font-semibold text-white transition hover:bg-[#113D2E] disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Approve &amp; Konsolidasi</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("SAVE_DRAFT")}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D5CFC2] bg-white px-4 text-sm font-semibold text-[#1A1D1A] transition hover:border-[#164E3B] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Simpan Koreksi</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("HOLD")}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#BE123C]/40 bg-[#FFF1F2] px-4 text-sm font-semibold text-[#9F1239] transition hover:bg-[#FFE4E6] disabled:opacity-50"
                >
                  <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                  <span>Hold</span>
                </button>
              </div>
            </div>
          </section>

          {/* Bottom Split: Agent Activity Trace (7) + Restock & Clarification (5) */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section
              aria-labelledby="trace-heading"
              className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#164E3B]" aria-hidden="true" />
                <h2
                  id="trace-heading"
                  className="font-display text-lg font-semibold text-[#1A1D1A]"
                >
                  Jejak Eksekusi Agen AI (Tool Calling)
                </h2>
              </div>

              <ol className="divide-y divide-[#EFECE4]">
                {traceSteps.map((step) => {
                  const badge =
                    step.status === "FLAGGED"
                      ? "bg-[#FFE4E6] text-[#9F1239]"
                      : step.status === "WARNING"
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "bg-[#DCFCE7] text-[#166534]";
                  return (
                    <li
                      key={step.step}
                      className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#EFECE4] font-mono text-xs font-bold text-[#1A1D1A]">
                        {step.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="font-mono text-xs font-semibold text-[#1A1D1A]">
                            {step.toolName}
                          </code>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#52574F] tabular-nums">
                              {step.durationMs} ms
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}
                            >
                              {step.status}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#52574F]">
                          {step.summary}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="space-y-6 lg:col-span-5">
              <section
                aria-labelledby="restock-heading"
                className="rounded-2xl border border-[#E5E0D5] bg-white p-6"
              >
                <div className="mb-3 flex items-center gap-2">
                  <PackagePlus
                    className="h-4 w-4 text-[#B45309]"
                    aria-hidden="true"
                  />
                  <h2
                    id="restock-heading"
                    className="font-display text-lg font-semibold text-[#1A1D1A]"
                  >
                    Draf Pengiriman Restock
                  </h2>
                </div>

                {activeReport.restockOrders.length === 0 ? (
                  <p className="text-xs leading-relaxed text-[#52574F]">
                    Semua stok pada laporan ini berada di atas batas minimum
                    cabang. Tidak ada pengiriman restock yang perlu disetujui.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFECE4]">
                    {activeReport.restockOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-3.5 text-xs first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1A1D1A]">
                            {order.sku.name} ({order.sku.skuCode})
                          </span>
                          <span className="font-mono text-[11px] text-[#52574F] tabular-nums">
                            Gudang: {order.sku.warehouseStock}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[#52574F]">
                            <span>Kirim:</span>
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
                              className="min-h-[40px] w-16 rounded-md border border-[#D5CFC2] bg-[#FCFBF8] px-2 text-center font-mono text-xs text-[#1A1D1A] tabular-nums disabled:bg-[#F6F4EF]"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={restockLoadingId === order.id}
                            onClick={() => handleApproveRestock(order)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#B45309] px-3.5 text-xs font-semibold text-white transition hover:bg-[#92400E] disabled:opacity-50"
                          >
                            {restockLoadingId === order.id ? (
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {order.status === "APPROVED"
                                ? `Unduh PDF (${order.suratJalanCode})`
                                : "Setujui & Unduh Surat Jalan"}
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
                  className="rounded-2xl border border-[#BE123C]/30 bg-[#FFF1F2] p-6"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="clarification-heading"
                      className="font-display text-base font-semibold text-[#9F1239]"
                    >
                      Draf Pesan Klarifikasi Cabang
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            activeReport.clarificationDraft ?? ""
                          );
                          setCopiedMsg(true);
                          setTimeout(() => setCopiedMsg(false), 2000);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#BE123C]/30 bg-white px-3 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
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
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#164E3B] px-3 text-xs font-semibold text-white hover:bg-[#113D2E]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Kirim WhatsApp</span>
                      </a>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl border border-[#BE123C]/20 bg-white p-3.5 font-sans text-xs leading-relaxed text-[#1A1D1A]">
                    {activeReport.clarificationDraft}
                  </pre>
                  <p className="mt-2 text-[11px] text-[#9F1239]">
                    Tujuan: {activeReport.branch.managerName} ({activeReport.branch.phone})
                  </p>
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
          <Loader2 className="h-7 w-7 animate-spin text-[#164E3B]" aria-hidden="true" />
          <p className="text-sm text-[#52574F]">Menyiapkan meja verifikasi...</p>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
