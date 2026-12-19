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
  Phone,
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
  CentralJavaBranchMap,
  PaperToLedgerPipeline,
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
        <Loader2 className="h-7 w-7 animate-spin text-[#0F5257]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#56606B]">
          Memuat pusat verifikasi dan konsolidasi cabang...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-6"
        >
          <AlertTriangle
            className="mx-auto h-8 w-8 text-rose-600"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-bold text-[#14191F]">
            Gagal Memuat Data Pusat
          </h1>
          <p className="mt-1 text-sm text-[#56606B]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchDashboard();
            }}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F5257] px-5 text-sm font-semibold text-white hover:bg-[#0B3D41]"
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

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6">
      {/* 1. ORIGINAL EDITORIAL COMMAND HEADER (Paper-to-Ledger) */}
      <section className="grid items-center gap-6 rounded-2xl border border-[#E3DED4] bg-white p-5 lg:grid-cols-12 lg:p-7">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                data?.geminiConfigured
                  ? "bg-[#1E7F5C]/12 text-[#1E7F5C]"
                  : "bg-[#C85A32]/12 text-[#C85A32]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  data?.geminiConfigured ? "bg-[#1E7F5C]" : "bg-[#C85A32]"
                }`}
                aria-hidden="true"
              />
              {data?.geminiConfigured
                ? "Gemini Vision OCR Aktif"
                : "Mode Demo 1-Klik (Isi GEMINI_API_KEY di .env untuk foto asli)"}
            </span>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#14191F] sm:text-3xl">
              Pusat Konsolidasi Buku Kas &amp; Stok Cabang
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#56606B]">
              Verifikasi laporan tulisan tangan dari setiap cabang, tangkap
              selisih stok terhadap uang setoran secara deterministik, dan
              terbitkan Surat Jalan restock dari Gudang Pusat dalam satu layar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/branch"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F5257] px-5 text-sm font-semibold text-white transition hover:bg-[#0B3D41]"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>Unggah Foto Laporan Cabang</span>
            </Link>
            <a
              href="/api/export/excel"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#E3DED4] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#14191F] transition hover:border-[#0F5257]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#0F5257]" aria-hidden="true" />
              <span>Unduh Master Excel</span>
            </a>
          </div>

          <dl className="grid grid-cols-3 gap-4 border-t border-[#E3DED4] pt-4 text-xs">
            <div>
              <dt className="text-[#56606B]">Omzet Konsolidasi (7H)</dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-[#14191F] tabular-nums">
                {formatRp(consolidatedSales)}
              </dd>
            </div>
            <div>
              <dt className="text-[#56606B]">Gudang Pusat Aman</dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-[#0F5257] tabular-nums">
                {safeWarehouseSkus}/{totalWarehouseSkus} SKU
              </dd>
            </div>
            <div>
              <dt className="text-[#56606B]">Waktu Input Dihemat</dt>
              <dd className="mt-0.5 font-mono text-base font-bold text-[#1E7F5C] tabular-nums">
                {data?.metrics.hoursSaved ?? 0} Jam
              </dd>
            </div>
          </dl>
        </div>

        {/* Original Brand Illustration: Physical Ledger -> Digital Retail Shelf */}
        <div className="overflow-hidden rounded-xl border border-[#E3DED4] bg-[#F5F3EE] lg:col-span-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/branchledger-hub.jpg"
            width={1200}
            height={675}
            fetchPriority="high"
            alt="Ilustrasi buku kas tulisan tangan yang tersinkronisasi langsung dengan rak stok retail BranchLedger AI"
            className="aspect-[16/9] w-full object-cover"
          />
        </div>
      </section>

      {/* 2. SIGNATURE 4-STAGE PAPER-TO-LEDGER LIVE PIPELINE */}
      <PaperToLedgerPipeline
        totalReports={data?.reports.length ?? 0}
        discrepancyAmount={data?.metrics.totalDiscrepancyCaught ?? 0}
        pendingCount={data?.metrics.pendingCount ?? 0}
        approvedCount={data?.metrics.approvedCount ?? 0}
        pendingRestocks={data?.metrics.pendingRestocks ?? 0}
      />

      {toast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#1E7F5C]/30 bg-[#ECFDF5] px-4 py-3 text-sm font-semibold text-[#14532D]"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="text-xs font-bold text-[#0F5257] underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3. ASYMMETRIC WORKSPACE: LEFT BRANCH RAIL + RIGHT REPORT QUEUE */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Rail: Map + Branch Directory */}
        <aside className="space-y-5 lg:col-span-4">
          <CentralJavaBranchMap
            branches={mapBranches}
            activeBranchCode={activeBranch?.code ?? "SMG-01"}
            onSelectBranchCode={selectBranchCard}
          />

          <div className="rounded-2xl border border-[#E3DED4] bg-white p-5">
            <h2 className="text-sm font-bold text-[#14191F]">
              Status Cabang &amp; Kepala Cabang
            </h2>
            <div className="mt-3 divide-y divide-[#EFECE4]">
              {(data?.branches ?? []).map((b) => {
                const isSelected = activeBranch?.code === b.code;
                const bReports = (data?.reports ?? []).filter(
                  (r) => r.branchId === b.id
                );
                const hasIssue = bReports.some(
                  (r) => r.discrepancyAmount > 0 || r.status === "HELD"
                );
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between gap-2 py-3 first:pt-1 last:pb-0 ${
                      isSelected ? "font-semibold" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectBranchCard(b.code)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-xs font-bold ${
                            isSelected ? "text-[#0F5257]" : "text-[#14191F]"
                          }`}
                        >
                          {b.code}
                        </span>
                        <span className="truncate text-xs font-semibold text-[#14191F]">
                          {b.name}
                        </span>
                        {hasIssue && (
                          <span className="rounded bg-[#C85A32]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#C85A32]">
                            Cek
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#56606B]">
                        {b.managerName} · {bReports.length} laporan
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={`tel:${b.phone.replace(/\D/g, "")}`}
                        aria-label={`Telepon ${b.managerName}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3DED4] text-[#56606B] hover:border-[#0F5257] hover:text-[#0F5257]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={toWhatsappUrl(
                          b.phone,
                          `Halo ${b.managerName}, mohon konfirmasi laporan harian ${b.name}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp ${b.managerName}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5257]/10 text-[#0F5257] hover:bg-[#0F5257] hover:text-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Main Stage: Report Queue Table */}
        <section
          aria-label="Daftar laporan masuk dari cabang"
          className="rounded-2xl border border-[#E3DED4] bg-white p-5 lg:col-span-8"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#14191F]">
                Antrean Laporan Harian Cabang
              </h2>
              <p className="text-xs text-[#56606B]">
                Pilih baris laporan untuk membuka meja verifikasi Side-by-Side
                di bawah.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F3EE] p-1">
              {(
                [
                  ["ALL", `Semua (${data?.reports.length ?? 0})`],
                  ["PENDING_REVIEW", `Menunggu (${data?.metrics.pendingCount ?? 0})`],
                  ["APPROVED", `Sah (${data?.metrics.approvedCount ?? 0})`],
                  ["HELD", `Ditahan (${data?.metrics.heldCount ?? 0})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition ${
                    statusFilter === val
                      ? "bg-[#0F5257] text-white"
                      : "text-[#56606B] hover:text-[#14191F]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E3DED4] bg-[#F9F8F5] px-6 py-12 text-center">
              <p className="text-sm font-bold text-[#14191F]">
                Belum ada laporan pada filter ini
              </p>
              <p className="mt-1 text-xs text-[#56606B]">
                Buka Portal Cabang untuk mengunggah foto laporan tulisan tangan
                atau uji 3 skenario sampel 1-klik.
              </p>
              <Link
                href="/branch"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F5257] px-5 text-xs font-semibold text-white hover:bg-[#0B3D41]"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Buka Portal Cabang</span>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-[#E3DED4]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E3DED4] bg-[#F9F8F5] text-[11px] font-semibold text-[#56606B]">
                  <tr>
                    <th className="py-3 pr-3">Cabang</th>
                    <th className="px-3 py-3">Tanggal</th>
                    <th className="px-3 py-3 text-right">Pemasukan</th>
                    <th className="px-3 py-3 text-right">Selisih</th>
                    <th className="py-3 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {filteredReports.map((rep) => {
                    const isActive = activeReport?.id === rep.id;
                    const pill =
                      rep.status === "APPROVED"
                        ? "bg-[#1E7F5C]/15 text-[#1E7F5C]"
                        : rep.status === "HELD"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-[#C85A32]/15 text-[#C85A32]";

                    return (
                      <tr
                        key={rep.id}
                        className={`transition ${
                          isActive ? "bg-[#0F5257]/6" : "hover:bg-[#F9F8F5]"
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
                            className="text-left font-bold text-[#0F5257] underline decoration-[#0F5257]/40 underline-offset-4 hover:decoration-[#0F5257]"
                          >
                            {rep.branch.name} ({rep.branch.code})
                          </button>
                          <div className="text-[11px] text-[#56606B]">
                            Ka.Cab: {rep.branch.managerName}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[#56606B]">
                          {new Date(rep.reportDate).toLocaleDateString("id-ID")}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#14191F] tabular-nums">
                          {formatRp(rep.cashIn)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-bold tabular-nums ${
                            rep.discrepancyAmount > 0
                              ? "text-[#C85A32]"
                              : "text-[#1E7F5C]"
                          }`}
                        >
                          {formatRp(rep.discrepancyAmount)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span
                            className={`inline-block rounded-md px-2.5 py-1 text-[11px] font-bold ${pill}`}
                          >
                            {rep.status === "PENDING_REVIEW"
                              ? "Perlu Verifikasi"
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

      {/* 4. SIDE-BY-SIDE HITL VERIFICATION WORKSPACE */}
      {activeReport && (
        <div id="hitl-workspace" className="space-y-6 pt-2">
          <section
            aria-label="Meja verifikasi berdampingan foto dan tabel ekstraksi"
            className="grid gap-6 rounded-2xl border border-[#E3DED4] bg-white p-5 shadow-sm lg:grid-cols-12 lg:p-6"
          >
            {/* LEFT: Handwritten Photo */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#14191F]">
                    Lembar Asli Tulisan Tangan ({activeReport.branch.name})
                  </h2>
                  <p className="text-xs text-[#56606B]">
                    Cocokkan angka di kertas cabang dengan hasil pembacaan AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E3DED4] bg-[#F5F3EE] px-3 text-xs font-semibold text-[#14191F] hover:border-[#0F5257]"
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
              <div className="flex-1 overflow-auto rounded-xl border border-[#E3DED4] bg-[#F5F3EE] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeReport.imageUrl}
                  width={800}
                  height={620}
                  alt={`Foto laporan tulisan tangan ${activeReport.branch.name}`}
                  className={`mx-auto rounded-lg ${
                    zoomed
                      ? "w-[145%] max-w-none"
                      : "aspect-[40/31] w-full object-contain"
                  }`}
                />
              </div>
            </div>

            {/* RIGHT: Editable Stock + SKU Remapping + Live Cash Cross-Check */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-7 lg:border-l lg:border-[#E3DED4] lg:pl-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#14191F]">
                      Verifikasi Stok &amp; Kas (Hitung Ulang Real-Time)
                    </h2>
                    <p className="text-xs text-[#56606B]">
                      Ubah angka atau pilih ulang Master SKU; validasi silang di
                      bawah langsung terhitung ulang.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleDeleteReport}
                    aria-label="Hapus laporan ini"
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E3DED4] text-[#56606B] hover:border-rose-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#E3DED4]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E3DED4] bg-[#F9F8F5] text-[11px] font-semibold text-[#56606B]">
                      <tr>
                        <th className="px-3 py-2.5">Master SKU</th>
                        <th className="px-1 py-2.5 text-center">Awal</th>
                        <th className="px-1 py-2.5 text-center">Masuk</th>
                        <th className="px-1 py-2.5 text-center">Terjual</th>
                        <th className="px-1 py-2.5 text-center">Sisa</th>
                        <th className="px-3 py-2.5">Validasi</th>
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
                            ? "bg-rose-50/70"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#C85A32]/8"
                              : "bg-white";
                        const badge =
                          effectiveFlag === "RED"
                            ? "bg-rose-100 text-rose-800"
                            : effectiveFlag === "YELLOW"
                              ? "bg-[#C85A32]/15 text-[#C85A32]"
                              : "bg-[#1E7F5C]/15 text-[#1E7F5C]";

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
                                className="min-h-[36px] w-full max-w-[175px] rounded-md border border-[#E3DED4] bg-white px-2 text-xs font-semibold text-[#14191F] disabled:bg-[#F5F3EE]"
                              >
                                <option value="">Belum dipetakan</option>
                                {(data?.masterSkus ?? []).map((sku) => (
                                  <option key={sku.id} value={sku.id}>
                                    {sku.name} ({formatRp(sku.sellPrice)})
                                  </option>
                                ))}
                              </select>
                              <div className="mt-1 font-mono text-[10px] text-[#56606B]">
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
                                  className="min-h-[38px] w-13 rounded-md border border-[#E3DED4] bg-white px-1 text-center font-mono text-xs text-[#14191F] tabular-nums disabled:bg-[#F5F3EE]"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}
                              >
                                {effectiveFlag}
                              </span>
                              {hasLiveMathDiff ? (
                                <p className="mt-1 text-[11px] font-medium text-rose-700">
                                  Sisa seharusnya {expectedEnd}
                                </p>
                              ) : (
                                issues.length > 0 && (
                                  <ul className="mt-1 space-y-0.5 text-[11px] text-[#14191F]">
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
                      <h3 className="font-bold text-[#14191F]">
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
                          <label htmlFor={`cash-${key}`} className="text-[#56606B]">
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
                            className="min-h-[38px] w-36 rounded-md border border-[#E3DED4] bg-[#F9F8F5] px-2.5 text-right font-mono text-xs text-[#14191F] tabular-nums disabled:bg-[#F5F3EE]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col justify-between rounded-xl bg-[#F5F3EE] p-4 text-xs">
                      <div className="space-y-2">
                        <h3 className="font-bold text-[#14191F]">
                          Cross-Check Live (Stok vs Uang)
                        </h3>
                        <div className="flex justify-between">
                          <span className="text-[#56606B]">
                            Nilai Barang Terjual:
                          </span>
                          <span className="font-mono font-semibold text-[#14191F] tabular-nums">
                            {formatRp(liveCrossCheck.totalExpectedSales)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#56606B]">
                            Selisih Stok vs Kas:
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              liveCrossCheck.stockCashDiff !== 0
                                ? "text-[#C85A32]"
                                : "text-[#1E7F5C]"
                            }`}
                          >
                            {formatRp(liveCrossCheck.stockCashDiff)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#56606B]">
                            Setoran Seharusnya:
                          </span>
                          <span className="font-mono font-semibold text-[#14191F] tabular-nums">
                            {formatRp(liveCrossCheck.expectedDeposit)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-[#E3DED4] pt-2">
                          <span className="font-bold text-[#14191F]">
                            Total Selisih:
                          </span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              liveCrossCheck.totalDiscrepancy > 0
                                ? "text-[#C85A32]"
                                : "text-[#1E7F5C]"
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
              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E3DED4] pt-4">
                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("APPROVE")}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F5257] px-4 text-sm font-semibold text-white transition hover:bg-[#0B3D41] disabled:opacity-50"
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
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E3DED4] bg-white px-4 text-sm font-semibold text-[#14191F] hover:bg-[#F5F3EE] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Simpan</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("HOLD")}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#C85A32]/40 bg-[#C85A32]/10 px-4 text-sm font-semibold text-[#C85A32] hover:bg-[#C85A32]/20 disabled:opacity-50"
                >
                  <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                  <span>Hold</span>
                </button>
              </div>
            </div>
          </section>

          {/* Agent Trace + Restock & Clarification */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section
              aria-labelledby="trace-heading"
              className="rounded-2xl border border-[#E3DED4] bg-white p-5 lg:col-span-7"
            >
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0F5257]" aria-hidden="true" />
                <h2
                  id="trace-heading"
                  className="text-base font-bold text-[#14191F]"
                >
                  Jejak Eksekusi Agen AI (5 Tool Calls)
                </h2>
              </div>

              <ol className="divide-y divide-[#EFECE4]">
                {traceSteps.map((step) => {
                  const badge =
                    step.status === "FLAGGED"
                      ? "bg-rose-100 text-rose-800"
                      : step.status === "WARNING"
                        ? "bg-[#C85A32]/15 text-[#C85A32]"
                        : "bg-[#1E7F5C]/15 text-[#1E7F5C]";
                  return (
                    <li
                      key={step.step}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F5F3EE] font-mono text-xs font-bold text-[#0F5257]">
                        {step.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="font-mono text-xs font-semibold text-[#14191F]">
                            {step.toolName}
                          </code>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#56606B] tabular-nums">
                              {step.durationMs} ms
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}
                            >
                              {step.status}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#56606B]">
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
                className="rounded-2xl border border-[#E3DED4] bg-white p-5"
              >
                <div className="mb-3 flex items-center gap-2">
                  <PackagePlus
                    className="h-4 w-4 text-[#C85A32]"
                    aria-hidden="true"
                  />
                  <h2
                    id="restock-heading"
                    className="text-base font-bold text-[#14191F]"
                  >
                    Draf Pengiriman Restock
                  </h2>
                </div>

                {activeReport.restockOrders.length === 0 ? (
                  <p className="text-xs text-[#56606B]">
                    Semua stok pada laporan ini berada di atas batas aman cabang.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFECE4]">
                    {activeReport.restockOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-3 text-xs first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#14191F]">
                            {order.sku.name} ({order.sku.skuCode})
                          </span>
                          <span className="font-mono text-[11px] text-[#56606B]">
                            Gudang: {order.sku.warehouseStock}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[#56606B]">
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
                              className="min-h-[38px] w-16 rounded-md border border-[#E3DED4] bg-[#F9F8F5] px-2 text-center font-mono text-xs tabular-nums"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={restockLoadingId === order.id}
                            onClick={() => handleApproveRestock(order)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#C85A32] px-3.5 text-xs font-semibold text-white hover:bg-[#A64825] disabled:opacity-50"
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
                  className="rounded-2xl border border-[#C85A32]/35 bg-white p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="clarification-heading"
                      className="text-sm font-bold text-[#14191F]"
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
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#14191F] hover:bg-[#E3DED4]"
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
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0F5257] px-3 text-xs font-semibold text-white hover:bg-[#0B3D41]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-xl bg-[#F5F3EE] p-3 font-sans text-xs leading-relaxed text-[#14191F]">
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
          <Loader2 className="h-7 w-7 animate-spin text-[#0F5257]" aria-hidden="true" />
          <p className="text-sm text-[#56606B]">Menyiapkan pusat verifikasi...</p>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
