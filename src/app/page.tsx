"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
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
import { AgentCommandPanel } from "@/components/AgentCommandPanel";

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

function formatCompactRp(n: number) {
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)} Jt`;
  if (n >= 1_000) return `Rp ${Math.round(n / 1_000)} Rb`;
  return `Rp ${n}`;
}

function toWhatsappUrl(phone: string, text: string) {
  const digits = phone.replace(/\D/g, "");
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Mini stylized shelf/storefront icon for the horizontal branch switcher strip */
function MiniRackGlyph({ accent }: { accent: string }) {
  return (
    <svg
      width="56"
      height="36"
      viewBox="0 0 56 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="4" y="4" width="48" height="28" rx="4" fill="#F4F5F8" stroke="#D8DCE3" strokeWidth="1.2" />
      <line x1="6" y1="14" x2="50" y2="14" stroke="#D8DCE3" strokeWidth="1.2" />
      <line x1="6" y1="24" x2="50" y2="24" stroke="#D8DCE3" strokeWidth="1.2" />
      <rect x="9" y="7" width="11" height="6" rx="1.5" fill={accent} />
      <rect x="23" y="7" width="9" height="6" rx="1.5" fill="#A1E688" />
      <rect x="35" y="7" width="12" height="6" rx="1.5" fill="#E3E6EC" />
      <rect x="9" y="17" width="15" height="6" rx="1.5" fill="#E3E6EC" />
      <rect x="27" y="17" width="10" height="6" rx="1.5" fill={accent} opacity="0.7" />
      <rect x="40" y="17" width="7" height="6" rx="1.5" fill="#FFC46D" />
      <rect x="9" y="26" width="18" height="4" rx="1" fill="#181A1A" opacity="0.15" />
      <rect x="30" y="26" width="17" height="4" rx="1" fill="#181A1A" opacity="0.15" />
    </svg>
  );
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const initialReportId = searchParams.get("reportId");
  const hitlSectionRef = useRef<HTMLElement | null>(null);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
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

      if (json.branches.length > 0) {
        setSelectedBranchId((prev) => {
          if (initialReportId) {
            const foundRep = json.reports.find((r) => r.id === initialReportId);
            if (foundRep) return foundRep.branchId;
          }
          if (prev && json.branches.some((b) => b.id === prev)) return prev;
          return json.branches[0].id;
        });
      }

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

  const activeBranch = useMemo(() => {
    if (!data?.branches.length) return null;
    return (
      data.branches.find((b) => b.id === selectedBranchId) ?? data.branches[0]
    );
  }, [data, selectedBranchId]);

  const activeBranchPerf = useMemo(() => {
    if (!data || !activeBranch) return null;
    return (
      data.branchPerformance.find((bp) => bp.branchId === activeBranch.id) ?? null
    );
  }, [data, activeBranch]);

  const filteredReports = useMemo(() => {
    if (!data?.reports) return [];
    if (statusFilter === "ALL") return data.reports;
    return data.reports.filter((r) => r.status === statusFilter);
  }, [data, statusFilter]);

  const activeReport = useMemo(() => {
    if (!data?.reports.length) return null;
    return data.reports.find((r) => r.id === selectedReportId) ?? data.reports[0];
  }, [data, selectedReportId]);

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

  const warehouseStats = useMemo(() => {
    const skus = data?.masterSkus ?? [];
    const totalStock = skus.reduce((s, k) => s + k.warehouseStock, 0);
    const maxCapacity = Math.max(skus.length * 160, 1);
    const pct = Math.min(100, Math.round((totalStock / maxCapacity) * 100));
    return { totalStock, maxCapacity, pct };
  }, [data]);

  const accuracyPct = useMemo(() => {
    const reports = data?.reports ?? [];
    if (reports.length === 0) return 96;
    const clean = reports.filter((r) => r.discrepancyAmount === 0).length;
    return Math.round((clean / reports.length) * 100);
  }, [data]);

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
      setToast(`Restock disetujui. PDF ${approved.suratJalanCode} diunduh.`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Gagal menyetujui restock.");
    } finally {
      setRestockLoadingId("");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="h-7 w-7 animate-spin text-[#181A1A]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#5F666D]">
          Memuat ruang kendali multi-cabang...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div
          role="alert"
          className="rounded-3xl bg-white p-8 shadow-[0_8px_30px_rgba(24,26,26,0.06)]"
        >
          <AlertTriangle
            className="mx-auto h-8 w-8 text-[#BE123C]"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-bold text-[#181A1A]">
            Gagal Memuat Data Pusat
          </h1>
          <p className="mt-1 text-sm text-[#5F666D]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchDashboard();
            }}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#181A1A] px-5 text-sm font-semibold text-white"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>
    );
  }

  const branchLatestReport = activeBranch
    ? data?.reports.find((r) => r.branchId === activeBranch.id)
    : null;
  const branchStatusBadge =
    branchLatestReport?.status === "APPROVED"
      ? { label: "Terverifikasi", cls: "bg-[#A1E688] text-[#14532D]" }
      : branchLatestReport?.status === "HELD"
        ? { label: "Perlu Klarifikasi", cls: "bg-[#FFE4E6] text-[#9F1239]" }
        : branchLatestReport?.status === "PENDING_REVIEW"
          ? { label: "Menunggu HITL", cls: "bg-[#FFC46D] text-[#78350F]" }
          : { label: "Siap Lapor", cls: "bg-[#A1E688] text-[#14532D]" };

  const traceSteps: AgentTraceStep[] = activeReport
    ? (JSON.parse(activeReport.aiTraceJson) as AgentTraceStep[])
    : [];

  const perfBars = [
    36, 48, 42, 60, 52, 74, 46, 68, 84, 58, 72, 64, 88, 54, 78, 92, 66, 80,
  ];

  const gaugePct = Math.max(
    12,
    Math.min(100, data?.metrics.totalDiscrepancyCaught ? 78 : 94)
  );
  const gaugeDashOffset = 157 - (157 * gaugePct) / 100;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 px-4 pb-12 pt-2 sm:px-6">
      {/* ==================== HERO SPATIAL STUDIO STAGE ==================== */}
      <section
        aria-label="Ringkasan visual cabang dan telemetri gudang"
        className="relative overflow-hidden rounded-[28px] bg-[#E8EAEF] p-4 shadow-[0_12px_40px_rgba(24,26,26,0.06)] sm:p-6 lg:min-h-[470px]"
      >
        {/* Centerpiece Studio 3D Warehouse Image */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/warehouse-hero.jpg"
            width={1408}
            height={768}
            fetchPriority="high"
            alt="Visualisasi rak stok gudang pusat BranchLedger AI"
            className="h-full w-full object-cover object-center opacity-95"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#ECEEF2]/85 via-transparent to-[#ECEEF2]/85 lg:from-[#ECEEF2]/50 lg:via-transparent lg:to-[#ECEEF2]/50" />
        </div>

        <h1 className="sr-only">
          Dashboard Konsolidasi Keuangan dan Stok Multi-Cabang BranchLedger AI
        </h1>

        {/* 3-Column Spatial Overlay */}
        <div className="relative z-10 grid gap-4 lg:grid-cols-12 lg:items-stretch">
          {/* LEFT FLOATING TELEMETRY COLUMN */}
          <div className="flex flex-col justify-between gap-3.5 lg:col-span-4 xl:col-span-3">
            {/* Active Branch Card */}
            <div className="rounded-3xl bg-white/90 p-5 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-bold tracking-tight text-[#181A1A]">
                  #{activeBranch?.code ?? "SMG-01"}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${branchStatusBadge.cls}`}
                >
                  {branchStatusBadge.label}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs font-medium text-[#5F666D]">
                <span>{data?.reports.length ?? 0} Laporan</span>
                <span>{data?.metrics.hoursSaved ?? 0} jam hemat</span>
                <span>{data?.geminiConfigured ? "OCR Live" : "Mode Demo"}</span>
              </div>

              {/* Violet Progress Track */}
              <div className="mt-2.5 flex items-center gap-1.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E3E6EC]">
                  <div
                    className="h-full rounded-full bg-[#AF6EFF]"
                    style={{
                      width: branchLatestReport?.status === "APPROVED" ? "100%" : "68%",
                    }}
                  />
                </div>
                <span
                  className="h-2.5 w-2.5 rounded-full bg-[#181A1A]"
                  aria-hidden="true"
                />
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-[#5F666D]">
                <div className="flex items-start gap-2">
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-full border-2 border-[#181A1A]"
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-[#181A1A]">
                    {activeBranch?.name ?? "Cabang Semarang"}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#181A1A]"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-1">
                    {activeBranch?.location ?? "Gudang Pusat"}
                  </span>
                </div>
              </div>
            </div>

            {/* Accuracy / Total Performance Card */}
            <div className="rounded-3xl bg-white/90 p-5 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-bold text-[#181A1A]">
                  Akurasi Validasi
                </h2>
                <span className="text-[11px] text-[#5F666D]">7 hari terakhir</span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div
                  className="flex h-10 flex-1 items-end gap-1"
                  aria-hidden="true"
                >
                  {perfBars.map((h, i) => (
                    <span
                      key={i}
                      className={`flex-1 rounded-full ${
                        i === perfBars.length - 1
                          ? "bg-[#FFC46D]"
                          : i === perfBars.length - 3
                            ? "bg-[#AF6EFF]"
                            : "bg-[#E2E5EB]"
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <span className="font-mono text-sm font-bold text-[#181A1A] tabular-nums">
                  {accuracyPct}%
                </span>
              </div>
            </div>

            {/* Branch Manager Contact Card */}
            <div className="flex items-center justify-between gap-3 rounded-3xl bg-white/90 px-4 py-3.5 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#181A1A] text-xs font-bold text-white"
                >
                  {getInitials(activeBranch?.managerName ?? "BS")}
                </span>
                <div>
                  <div className="text-sm font-bold text-[#181A1A]">
                    {activeBranch?.managerName ?? "Budi Santoso"}
                  </div>
                  <div className="text-[11px] text-[#5F666D]">Kepala Cabang</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {activeBranch?.phone && (
                  <a
                    href={toWhatsappUrl(
                      activeBranch.phone,
                      `Halo ${activeBranch.managerName}, mohon konfirmasi laporan harian ${activeBranch.name}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Hubungi ${activeBranch.managerName} via WhatsApp`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-[#181A1A] transition hover:bg-[#A1E688]"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
                <Link
                  href="/branch"
                  aria-label="Buka Portal Unggah Cabang"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-[#181A1A] transition hover:bg-[#AF6EFF] hover:text-white"
                >
                  <UploadCloud className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* CENTER BREATHING SPACE FOR 3D WAREHOUSE ASSET */}
          <div className="hidden lg:col-span-4 lg:block xl:col-span-5" />

          {/* RIGHT FLOATING TELEMETRY COLUMN */}
          <div className="flex flex-col justify-between gap-3.5 lg:col-span-4 xl:col-span-4">
            <div className="grid grid-cols-2 gap-3.5">
              {/* Green Wave Warehouse Capacity Card (like 70/75L) */}
              <div className="relative overflow-hidden rounded-3xl bg-white/90 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
                {/* Signature Lime Wave Fill */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#A1E688] to-[#C8F3B8]/85"
                  style={{ height: `${Math.max(45, warehouseStats.pct)}%` }}
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 200 24"
                    preserveAspectRatio="none"
                    className="absolute -top-3 left-0 h-4 w-full fill-[#C8F3B8]/85"
                  >
                    <path d="M0,12 C45,26 110,-2 200,12 L200,24 L0,24 Z" />
                  </svg>
                </div>

                <div className="relative z-10 flex h-full min-h-[146px] flex-col items-center justify-center text-center">
                  <Package className="h-6 w-6 text-[#181A1A]" aria-hidden="true" />
                  <div className="mt-2 font-mono text-lg font-extrabold text-[#181A1A] tabular-nums">
                    {warehouseStats.totalStock}
                    <span className="text-xs font-semibold text-[#181A1A]/70">
                      /{warehouseStats.maxCapacity}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#181A1A]/80">
                    Gudang {warehouseStats.pct}%
                  </div>
                </div>
              </div>

              {/* Amber Semi-Circle Audit Gauge Card (like Engine Load RPM) */}
              <div className="flex flex-col justify-between rounded-3xl bg-white/90 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
                <div>
                  <h2 className="text-xs font-bold text-[#181A1A]">
                    Selisih Tertangkap
                  </h2>
                  <p className="mt-0.5 text-[10px] leading-tight text-[#5F666D]">
                    Cross-check stok vs kas
                  </p>
                </div>

                <div className="relative mx-auto mt-2 flex w-full max-w-[140px] flex-col items-center">
                  <svg
                    viewBox="0 0 120 68"
                    className="w-full"
                    aria-hidden="true"
                  >
                    <path
                      d="M 10 60 A 50 50 0 0 1 110 60"
                      fill="none"
                      stroke="#ECEEF2"
                      strokeWidth="10"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 10 60 A 50 50 0 0 1 110 60"
                      fill="none"
                      stroke="#FFC46D"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray="157"
                      strokeDashoffset={gaugeDashOffset}
                    />
                  </svg>
                  <div className="-mt-6 text-center font-mono text-sm font-extrabold text-[#181A1A] tabular-nums">
                    {formatCompactRp(data?.metrics.totalDiscrepancyCaught ?? 0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Violet Revenue Curve Card (like Route Revenue) */}
            <div className="relative overflow-hidden rounded-3xl bg-white/90 p-5 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#5F666D]">
                    Omzet {activeBranch?.name ?? "Cabang"}
                  </span>
                  <div className="mt-1 font-mono text-2xl font-extrabold tracking-tight text-[#181A1A] tabular-nums">
                    {formatRp(activeBranchPerf?.totalSales ?? 0)}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-right">
                  <div>
                    <div className="text-[10px] text-[#5F666D]">7 Hari Terakhir</div>
                    <div className="font-mono text-xs font-bold text-[#7C3AED] tabular-nums">
                      Biaya {formatCompactRp(activeBranchPerf?.totalExpense ?? 0)}
                    </div>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#181A1A]">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </div>

              {/* Smooth Violet Spline Area SVG */}
              <svg
                viewBox="0 0 320 74"
                className="mt-3 h-[72px] w-full overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="violetArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#AF6EFF" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#AF6EFF" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path
                  d="M 0 58 C 45 55, 75 40, 115 44 C 155 48, 185 16, 235 20 C 270 23, 295 30, 320 26 L 320 74 L 0 74 Z"
                  fill="url(#violetArea)"
                />
                <path
                  d="M 0 58 C 45 55, 75 40, 115 44 C 155 48, 185 16, 235 20 C 270 23, 295 30, 320 26"
                  fill="none"
                  stroke="#9333EA"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <line
                  x1="115"
                  y1="44"
                  x2="115"
                  y2="74"
                  stroke="#AF6EFF"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
                <line
                  x1="235"
                  y1="20"
                  x2="235"
                  y2="74"
                  stroke="#AF6EFF"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
                <circle cx="115" cy="44" r="4.5" fill="#FFFFFF" stroke="#9333EA" strokeWidth="2.5" />
                <circle cx="235" cy="20" r="4.5" fill="#FFFFFF" stroke="#9333EA" strokeWidth="2.5" />
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== HORIZONTAL BRANCH SWITCHER STRIP ==================== */}
      <section aria-label="Pilih cabang aktif" className="overflow-x-auto pb-1">
        <div className="flex min-w-max items-stretch gap-3">
          {(data?.branches ?? []).map((b, idx) => {
            const isSelected = activeBranch?.id === b.id;
            const perf = data?.branchPerformance.find((p) => p.branchId === b.id);
            const accent =
              idx % 3 === 0 ? "#AF6EFF" : idx % 3 === 1 ? "#FFC46D" : "#A1E688";

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setSelectedBranchId(b.id);
                  const bReport = data?.reports.find((r) => r.branchId === b.id);
                  if (bReport) setSelectedReportId(bReport.id);
                }}
                className={`flex min-h-[76px] min-w-[240px] items-center justify-between gap-4 rounded-2xl px-4 py-3 text-left transition ${
                  isSelected
                    ? "bg-white shadow-[0_8px_24px_rgba(24,26,26,0.09)] ring-2 ring-[#181A1A]"
                    : "bg-white/75 text-[#5F666D] hover:bg-white"
                }`}
              >
                <div>
                  <div className="font-mono text-sm font-bold text-[#181A1A]">
                    #{b.code}
                  </div>
                  <div className="text-xs font-semibold text-[#181A1A]">
                    {b.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#5F666D] tabular-nums">
                    {formatCompactRp(perf?.totalSales ?? 0)}
                  </div>
                </div>
                <MiniRackGlyph accent={accent} />
              </button>
            );
          })}

          <Link
            href="/master"
            className="flex min-h-[76px] min-w-[160px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D2D6DF] bg-white/40 px-4 text-xs font-semibold text-[#5F666D] transition hover:border-[#181A1A] hover:bg-white hover:text-[#181A1A]"
          >
            <span>+ Tambah Cabang</span>
          </Link>
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl bg-[#181A1A] px-5 py-3.5 text-sm font-medium text-white shadow-md"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="min-h-[36px] rounded-lg bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ==================== AUTONOMOUS AGENT PLANNER (REASONING & HITL) ==================== */}
      <AgentCommandPanel onActionApproved={fetchDashboard} />

      {/* ==================== BOTTOM 2-COLUMN SPLIT (MAP + REPORTS TABLE) ==================== */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Distribution Map of Branches */}
        <section
          aria-labelledby="map-heading"
          className="flex flex-col justify-between rounded-[28px] bg-white p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)] lg:col-span-4"
        >
          <div className="flex items-center justify-between">
            <h2 id="map-heading" className="text-base font-bold text-[#181A1A]">
              Peta Sebaran Cabang
            </h2>
            <span className="rounded-xl bg-[#F2F4F7] px-3 py-1.5 text-xs font-semibold text-[#181A1A]">
              Jawa Tengah &amp; DIY
            </span>
          </div>

          {/* Stylized Java Regional Map SVG with Real Branch Pins */}
          <div className="relative my-5 flex items-center justify-center rounded-2xl bg-[#F7F8FA] p-4">
            <svg viewBox="0 0 320 170" className="w-full" aria-hidden="true">
              {/* Stylized island silhouette */}
              <path
                d="M 18 72 Q 65 55 125 60 Q 190 52 260 72 Q 295 82 306 104 Q 270 124 215 118 Q 145 130 85 112 Q 35 106 18 72 Z"
                fill="#E3E6EC"
              />
              {/* Highlighted regions */}
              <circle cx="132" cy="76" r="18" fill="#AF6EFF" opacity="0.35" />
              <circle cx="176" cy="94" r="15" fill="#FFC46D" opacity="0.45" />
              <circle cx="145" cy="108" r="15" fill="#A1E688" opacity="0.5" />

              {/* Branch nodes */}
              <circle cx="132" cy="76" r="6" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="2.5" />
              <text x="132" y="64" textAnchor="middle" fontSize="9" fontWeight="700" fill="#181A1A">
                Semarang
              </text>

              <circle cx="176" cy="94" r="6" fill="#D97706" stroke="#FFFFFF" strokeWidth="2.5" />
              <text x="195" y="97" textAnchor="start" fontSize="9" fontWeight="700" fill="#181A1A">
                Solo
              </text>

              <circle cx="145" cy="108" r="6" fill="#15803D" stroke="#FFFFFF" strokeWidth="2.5" />
              <text x="145" y="126" textAnchor="middle" fontSize="9" fontWeight="700" fill="#181A1A">
                Yogyakarta
              </text>
            </svg>

            {/* Dark Floating Tooltip Pill */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#181A1A] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-md">
              {activeBranch?.name}: {formatCompactRp(activeBranchPerf?.totalSales ?? 0)}
            </div>
          </div>

          <div className="grid grid-cols-3 items-end gap-2 border-t border-[#ECEEF2] pt-4">
            <div>
              <div className="text-[11px] text-[#5F666D]">Total Laporan</div>
              <div className="mt-0.5 font-mono text-xl font-extrabold text-[#181A1A] tabular-nums">
                {data?.reports.length ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#5F666D]">Akurasi Cocok</div>
              <div className="mt-0.5 font-mono text-xl font-extrabold text-[#181A1A] tabular-nums">
                {accuracyPct}%
              </div>
            </div>
            <div className="space-y-1 text-[11px] font-medium text-[#5F666D]">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#AF6EFF]" aria-hidden="true" />
                <span>{data?.metrics.approvedCount ?? 0} Sah</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FFC46D]" aria-hidden="true" />
                <span>{data?.metrics.pendingRestocks ?? 0} Restock</span>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT: Orders-Style Reports Queue Table */}
        <section
          aria-labelledby="reports-queue-heading"
          className="rounded-[28px] bg-white p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)] lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2
                id="reports-queue-heading"
                className="text-base font-bold text-[#181A1A]"
              >
                Laporan Cabang
              </h2>
              <span className="rounded-lg bg-[#F2F4F7] px-2.5 py-0.5 font-mono text-xs font-bold text-[#181A1A]">
                {data?.reports.length ?? 0}
              </span>
            </div>

            {/* Status Filter Pills (matching Pending / Responded / Assigned / Completed) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["ALL", "Semua", data?.reports.length ?? 0],
                  ["PENDING_REVIEW", "Menunggu", data?.metrics.pendingCount ?? 0],
                  ["APPROVED", "Sah", data?.metrics.approvedCount ?? 0],
                  ["HELD", "Ditahan", data?.metrics.heldCount ?? 0],
                ] as const
              ).map(([val, label, count]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                    statusFilter === val
                      ? "bg-[#181A1A] text-white"
                      : "bg-[#F4F5F8] text-[#5F666D] hover:bg-[#E8EAEF] hover:text-[#181A1A]"
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono text-[11px] opacity-75">{count}</span>
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#D8DCE3] bg-[#F9FAFB] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-[#181A1A]">
                Belum ada laporan cabang pada status ini.
              </p>
              <p className="mt-1 text-xs text-[#5F666D]">
                Unggah foto buku kas dari Portal Cabang atau jalankan 1-klik
                sampel Semarang, Solo, atau Yogyakarta.
              </p>
              <Link
                href="/branch"
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#181A1A] px-5 text-xs font-semibold text-white hover:bg-[#333]"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Buka Portal Cabang</span>
              </Link>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-separate border-spacing-y-2 text-left text-xs">
                <thead>
                  <tr className="text-[11px] font-semibold text-[#5F666D]">
                    <th className="px-3 pb-1">Kode &amp; Cabang</th>
                    <th className="px-3 pb-1">Kepala Cabang</th>
                    <th className="px-3 pb-1">Tanggal</th>
                    <th className="px-3 pb-1 text-right">Pemasukan</th>
                    <th className="px-3 pb-1 text-right">Selisih</th>
                    <th className="px-3 pb-1 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.map((rep) => {
                    const isSelected = activeReport?.id === rep.id;
                    const pill =
                      rep.status === "APPROVED"
                        ? "bg-[#A1E688] text-[#14532D]"
                        : rep.status === "HELD"
                          ? "bg-[#FFE4E6] text-[#9F1239]"
                          : "bg-[#FFC46D] text-[#78350F]";
                    return (
                      <tr
                        key={rep.id}
                        className={`rounded-2xl transition ${
                          isSelected
                            ? "bg-[#F3EFFF] ring-1 ring-[#AF6EFF]"
                            : "bg-[#F7F8FA] hover:bg-[#EFF1F5]"
                        }`}
                      >
                        <td className="rounded-l-2xl px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              setSelectedBranchId(rep.branchId);
                              hitlSectionRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                            }}
                            className="text-left"
                          >
                            <div className="font-mono font-bold text-[#181A1A]">
                              #{rep.branch.code}
                            </div>
                            <div className="text-[11px] text-[#5F666D]">
                              {rep.branch.name}
                            </div>
                          </button>
                        </td>
                        <td className="px-3 py-3 font-medium text-[#181A1A]">
                          {rep.branch.managerName}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-[#5F666D]">
                          {new Date(rep.reportDate).toLocaleDateString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-[#181A1A] tabular-nums">
                          {formatRp(rep.cashIn)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-bold tabular-nums ${
                            rep.discrepancyAmount > 0
                              ? "text-[#BE123C]"
                              : "text-[#15803D]"
                          }`}
                        >
                          {formatRp(rep.discrepancyAmount)}
                        </td>
                        <td className="rounded-r-2xl px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              setSelectedBranchId(rep.branchId);
                              hitlSectionRef.current?.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                            }}
                            className={`inline-flex min-h-[34px] items-center rounded-xl px-3 text-[11px] font-bold ${pill}`}
                          >
                            {rep.status === "APPROVED"
                              ? "Disahkan"
                              : rep.status === "HELD"
                                ? "Ditahan"
                                : "Periksa HITL"}
                          </button>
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

      {/* ==================== INTEGRATED SIDE-BY-SIDE HITL WORKSPACE ==================== */}
      {activeReport && (
        <section
          ref={hitlSectionRef}
          aria-label="Verifikasi Side-by-Side dan Jejak Agen AI"
          className="space-y-6 pt-2"
        >
          <div className="grid gap-6 rounded-[28px] bg-white p-5 shadow-[0_8px_32px_rgba(24,26,26,0.06)] lg:grid-cols-12 lg:p-6">
            {/* LEFT: Original Handwritten Sheet */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#181A1A]">
                    Foto Asli Tulisan Tangan
                  </h2>
                  <p className="flex items-center gap-1 text-xs text-[#5F666D]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {activeReport.branch.name} ({activeReport.branch.managerName})
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F4F5F8] px-3 text-xs font-semibold text-[#181A1A] hover:bg-[#E8EAEF]"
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
              <div className="flex-1 overflow-auto rounded-2xl bg-[#F7F8FA] p-2">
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

            {/* RIGHT: Editable Stock & Cash Table with Live Recalculation */}
            <div className="flex flex-col justify-between space-y-5 lg:col-span-7 lg:border-l lg:border-[#ECEEF2] lg:pl-6">
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#181A1A]">
                      Verifikasi Side-by-Side (Hitung Live)
                    </h2>
                    <p className="text-xs text-[#5F666D]">
                      Koreksi angka atau pilih ulang Master SKU, lalu sahkan ke
                      buku besar pusat.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-xl px-3 py-1 text-xs font-bold ${
                        activeReport.status === "APPROVED"
                          ? "bg-[#A1E688] text-[#14532D]"
                          : activeReport.status === "HELD"
                            ? "bg-[#FFE4E6] text-[#9F1239]"
                            : "bg-[#FFC46D] text-[#78350F]"
                      }`}
                    >
                      {activeReport.status}
                    </span>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={handleDeleteReport}
                      aria-label="Hapus laporan ini"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F5F8] text-[#5F666D] hover:bg-[#FFE4E6] hover:text-[#BE123C]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#ECEEF2]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F8FA] text-[11px] font-semibold text-[#5F666D]">
                      <tr>
                        <th className="px-3 py-2.5">Produk &amp; Master SKU</th>
                        <th className="px-1 py-2.5 text-center">Awal</th>
                        <th className="px-1 py-2.5 text-center">Masuk</th>
                        <th className="px-1 py-2.5 text-center">Terjual</th>
                        <th className="px-1 py-2.5 text-center">Sisa</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF2]">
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
                              ? "bg-[#FFC46D]/60 text-[#78350F]"
                              : "bg-[#A1E688]/60 text-[#14532D]";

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
                                className="min-h-[36px] w-full max-w-[180px] rounded-lg border border-[#D8DCE3] bg-white px-2 text-xs font-semibold text-[#181A1A] disabled:bg-[#F4F5F8]"
                              >
                                <option value="">Belum dipetakan</option>
                                {(data?.masterSkus ?? []).map((sku) => (
                                  <option key={sku.id} value={sku.id}>
                                    {sku.name} ({formatRp(sku.sellPrice)})
                                  </option>
                                ))}
                              </select>
                              <div className="mt-1 font-mono text-[11px] text-[#5F666D]">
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
                                  className="min-h-[40px] w-14 rounded-lg border border-[#D8DCE3] bg-white px-1.5 text-center font-mono text-xs text-[#181A1A] tabular-nums disabled:bg-[#F4F5F8]"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${badge}`}
                              >
                                {effectiveFlag}
                              </span>
                              {hasLiveMathDiff ? (
                                <p className="mt-1 text-[11px] font-medium text-[#9F1239]">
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

                {editedCash && (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                          <label htmlFor={`cash-${key}`} className="text-[#5F666D]">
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
                            className="min-h-[38px] w-36 rounded-lg border border-[#D8DCE3] bg-[#F7F8FA] px-2.5 text-right font-mono text-xs text-[#181A1A] tabular-nums disabled:opacity-60"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl bg-[#F7F8FA] p-4 text-xs">
                      <div className="space-y-2">
                        <h3 className="font-bold text-[#181A1A]">
                          Cross-Check Live (Stok vs Uang)
                        </h3>
                        <div className="flex justify-between">
                          <span className="text-[#5F666D]">Nilai Barang Terjual:</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatRp(liveCrossCheck.totalExpectedSales)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#5F666D]">Selisih Stok vs Uang:</span>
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
                          <span className="text-[#5F666D]">Setoran Seharusnya:</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatRp(liveCrossCheck.expectedDeposit)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-[#E3E6EC] pt-2">
                          <span className="font-bold text-[#181A1A]">
                            Total Selisih:
                          </span>
                          <span
                            className={`font-mono font-extrabold tabular-nums ${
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
                        <p className="mt-2 border-t border-[#E3E6EC] pt-2 text-[11px] text-[#5F666D]">
                          Ket: {activeReport.expenseNotes}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#ECEEF2] pt-4">
                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("APPROVE")}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#181A1A] px-4 text-sm font-semibold text-white transition hover:bg-[#333] disabled:opacity-50"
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
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#F4F5F8] px-4 text-sm font-semibold text-[#181A1A] transition hover:bg-[#E8EAEF] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Simpan Koreksi</span>
                </button>

                <button
                  type="button"
                  disabled={actionLoading || activeReport.status === "APPROVED"}
                  onClick={() => handleReportAction("HOLD")}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#FFE4E6] px-4 text-sm font-semibold text-[#9F1239] transition hover:bg-[#FECDD3] disabled:opacity-50"
                >
                  <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                  <span>Hold</span>
                </button>
              </div>
            </div>
          </div>

          {/* Agent Activity Trace + Restock & Clarification Cards */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)] lg:col-span-7">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#7C3AED]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#181A1A]">
                  Agent Activity Trace (5 Tool Calls)
                </h2>
              </div>
              <ol className="divide-y divide-[#ECEEF2]">
                {traceSteps.map((step) => {
                  const badge =
                    step.status === "FLAGGED"
                      ? "bg-[#FFE4E6] text-[#9F1239]"
                      : step.status === "WARNING"
                        ? "bg-[#FFC46D]/60 text-[#78350F]"
                        : "bg-[#A1E688]/60 text-[#14532D]";
                  return (
                    <li
                      key={step.step}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F4F5F8] font-mono text-xs font-bold text-[#181A1A]">
                        {step.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <code className="font-mono text-xs font-bold text-[#181A1A]">
                            {step.toolName}
                          </code>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#5F666D] tabular-nums">
                              {step.durationMs} ms
                            </span>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${badge}`}
                            >
                              {step.status}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#5F666D]">
                          {step.summary}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)]">
                <div className="mb-3 flex items-center gap-2">
                  <PackagePlus
                    className="h-4 w-4 text-[#D97706]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-bold text-[#181A1A]">
                    Draf Pengiriman Restock
                  </h2>
                </div>
                {activeReport.restockOrders.length === 0 ? (
                  <p className="text-xs text-[#5F666D]">
                    Semua stok cabang pada laporan ini masih aman di atas batas
                    minimum.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECEEF2]">
                    {activeReport.restockOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-3 text-xs first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#181A1A]">
                            {order.sku.name} ({order.sku.skuCode})
                          </span>
                          <span className="font-mono text-[11px] text-[#5F666D]">
                            Gudang: {order.sku.warehouseStock}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[#5F666D]">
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
                              className="min-h-[38px] w-16 rounded-lg border border-[#D8DCE3] bg-[#F7F8FA] px-2 text-center font-mono text-xs tabular-nums"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={restockLoadingId === order.id}
                            onClick={() => handleApproveRestock(order)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FFC46D] px-3.5 text-xs font-bold text-[#181A1A] hover:bg-[#F5B041] disabled:opacity-50"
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
                                ? `PDF (${order.suratJalanCode})`
                                : "Setujui & Surat Jalan"}
                            </span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {activeReport.clarificationDraft && (
                <div className="rounded-[28px] bg-[#FFF1F2] p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)]">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#9F1239]">
                      Draf Klarifikasi Cabang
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
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-[#9F1239]"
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
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#181A1A] px-3 text-xs font-semibold text-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-2xl bg-white p-3.5 font-sans text-xs leading-relaxed text-[#181A1A]">
                    {activeReport.clarificationDraft}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-[#181A1A]" aria-hidden="true" />
          <p className="text-sm text-[#5F666D]">Menyiapkan dashboard...</p>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
