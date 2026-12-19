"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  RefreshCw,
} from "lucide-react";
import { downloadSuratJalanPdf } from "@/lib/pdf";

interface Branch {
  id: string;
  code: string;
  name: string;
  location: string;
  managerName: string;
}

interface InventoryRow {
  id: string;
  currentStock: number;
  updatedAt: string;
  branch: Branch;
  sku: {
    skuCode: string;
    name: string;
    minBranchStock: number;
    warehouseStock: number;
  };
}

interface LedgerRow {
  id: string;
  date: string;
  type: string;
  amount: number;
  description: string;
  branch: Branch;
}

interface RestockRow {
  id: string;
  qty: number;
  status: string;
  suratJalanCode: string | null;
  createdAt: string;
  branch: Branch;
  sku: { skuCode: string; name: string };
}

interface LedgerPayload {
  branches: Branch[];
  inventories: InventoryRow[];
  ledgers: LedgerRow[];
  restocks: RestockRow[];
  summary: {
    totalSales: number;
    totalExpenses: number;
    totalDeposits: number;
    netCashflow: number;
    lowStockCount: number;
  };
}

function formatRp(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

export default function LedgerPage() {
  const [data, setData] = useState<LedgerPayload | null>(null);
  const [branchId, setBranchId] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLedger = useCallback(async () => {
    setError("");
    try {
      const params = new URLSearchParams();
      if (branchId) params.set("branchId", branchId);
      if (typeFilter) params.set("type", typeFilter);
      const res = await fetch(`/api/ledger?${params.toString()}`);
      if (!res.ok) throw new Error("Gagal memuat buku besar pusat.");
      setData((await res.json()) as LedgerPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [branchId, typeFilter]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1A1D1A] sm:text-3xl">
            Buku Besar Kas &amp; Stok Lintas Cabang
          </h1>
          <p className="mt-1 text-sm text-[#52574F]">
            Pantau posisi stok aktual tiap cabang, arus kas konsolidasi, dan
            riwayat Surat Jalan pengiriman restock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter cabang"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-[#D5CFC2] bg-white px-3 text-sm text-[#1A1D1A]"
          >
            <option value="">Semua Cabang</option>
            {(data?.branches ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenis transaksi"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="min-h-[44px] rounded-lg border border-[#D5CFC2] bg-white px-3 text-sm text-[#1A1D1A]"
          >
            <option value="">Semua Jenis Kas</option>
            <option value="SALE">Penjualan (SALE)</option>
            <option value="EXPENSE">Pengeluaran (EXPENSE)</option>
            <option value="DEPOSIT">Setoran (DEPOSIT)</option>
          </select>

          <a
            href="/api/export/excel"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#164E3B] px-4 text-sm font-semibold text-white hover:bg-[#113D2E]"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Export .xlsx</span>
          </a>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between rounded-xl border border-[#BE123C]/30 bg-[#FFF1F2] p-4 text-sm text-[#9F1239]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadLedger}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#BE123C]/30 bg-white px-3 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-[#164E3B]" aria-hidden="true" />
          <p className="text-sm text-[#52574F]">Memuat buku besar dan stok...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Financial Summary Strip */}
          <dl className="grid gap-4 rounded-2xl border border-[#E5E0D5] bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#52574F]">
                Total Penjualan Tercatat
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-bold text-[#164E3B] tabular-nums">
                {formatRp(data?.summary.totalSales ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#52574F]">
                Total Pengeluaran Ops
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-bold text-[#B45309] tabular-nums">
                {formatRp(data?.summary.totalExpenses ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#52574F]">
                Arus Kas Bersih
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-bold text-[#1A1D1A] tabular-nums">
                {formatRp(data?.summary.netCashflow ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#52574F]">
                SKU Stok Kritis Cabang
              </dt>
              <dd className="mt-1.5 font-mono text-xl font-bold text-[#BE123C] tabular-nums">
                {data?.summary.lowStockCount ?? 0} Item
              </dd>
            </div>
          </dl>

          {/* Branch Inventory Matrix */}
          <section className="rounded-2xl border border-[#E5E0D5] bg-white p-6">
            <div className="mb-4 flex items-center gap-2">
              <Package className="h-5 w-5 text-[#164E3B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
                Posisi Stok Real-Time per Cabang
              </h2>
            </div>

            <div className="overflow-x-auto border-y border-[#E5E0D5]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-[#52574F]">
                  <tr>
                    <th className="py-2.5 pr-3">Cabang</th>
                    <th className="px-3 py-2.5">Produk (SKU)</th>
                    <th className="px-3 py-2.5 text-center">Stok Cabang</th>
                    <th className="px-3 py-2.5 text-center">Batas Aman</th>
                    <th className="px-3 py-2.5 text-center">Gudang Pusat</th>
                    <th className="py-2.5 pl-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE4]">
                  {(data?.inventories ?? []).map((inv) => {
                    const isLow = inv.currentStock < inv.sku.minBranchStock;
                    return (
                      <tr key={inv.id} className={isLow ? "bg-[#FFFBEB]" : "bg-white"}>
                        <td className="py-2.5 pr-3 font-semibold text-[#1A1D1A]">
                          {inv.branch.name}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-[#1A1D1A]">
                            {inv.sku.name}
                          </span>{" "}
                          <span className="font-mono text-[11px] text-[#52574F]">
                            ({inv.sku.skuCode})
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums">
                          {inv.currentStock}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[#52574F] tabular-nums">
                          {inv.sku.minBranchStock}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[#52574F] tabular-nums">
                          {inv.sku.warehouseStock}
                        </td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              isLow
                                ? "bg-[#FEF3C7] text-[#92400E]"
                                : "bg-[#DCFCE7] text-[#166534]"
                            }`}
                          >
                            {isLow ? "KRITIS" : "AMAN"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cash Ledger + Restock History */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
              <div className="mb-4 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#164E3B]" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
                  Buku Besar Kas ({data?.ledgers.length ?? 0} Entri)
                </h2>
              </div>
              <div className="max-h-[420px] overflow-auto border-y border-[#E5E0D5]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E5E0D5] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-[#52574F]">
                    <tr>
                      <th className="py-2.5 pr-3">Tanggal</th>
                      <th className="px-2 py-2.5">Cabang</th>
                      <th className="px-2 py-2.5">Jenis</th>
                      <th className="px-2 py-2.5">Keterangan</th>
                      <th className="py-2.5 pl-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {(data?.ledgers ?? []).map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[#52574F]">
                          {new Date(l.date).toLocaleDateString("id-ID")}
                        </td>
                        <td className="px-2 py-2.5 font-semibold text-[#1A1D1A]">
                          {l.branch.name}
                        </td>
                        <td className="px-2 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              l.type === "SALE"
                                ? "bg-[#DCFCE7] text-[#166534]"
                                : l.type === "EXPENSE"
                                  ? "bg-[#FFE4E6] text-[#9F1239]"
                                  : "bg-[#EFECE4] text-[#1A1D1A]"
                            }`}
                          >
                            {l.type}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-[#52574F]">
                          {l.description}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-semibold text-[#1A1D1A] tabular-nums">
                          {formatRp(l.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5">
              <div className="mb-4 flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#B45309]" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
                  Riwayat Surat Jalan Restock
                </h2>
              </div>

              {(data?.restocks.length ?? 0) === 0 ? (
                <p className="text-xs text-[#52574F]">
                  Belum ada draf atau pengiriman restock yang tercatat.
                </p>
              ) : (
                <div className="divide-y divide-[#EFECE4]">
                  {(data?.restocks ?? []).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 py-3 text-xs first:pt-0 last:pb-0"
                    >
                      <div>
                        <div className="font-semibold text-[#1A1D1A]">
                          {r.sku.name} ({r.qty} unit)
                        </div>
                        <div className="text-[11px] text-[#52574F]">
                          {r.branch.name} • {r.status}
                        </div>
                      </div>
                      {r.status === "APPROVED" && r.suratJalanCode ? (
                        <button
                          type="button"
                          onClick={() =>
                            downloadSuratJalanPdf({
                              suratJalanCode: r.suratJalanCode!,
                              branchName: r.branch.name,
                              branchLocation: r.branch.location,
                              managerName: r.branch.managerName,
                              skuCode: r.sku.skuCode,
                              skuName: r.sku.name,
                              qty: r.qty,
                              createdAt: r.createdAt,
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] px-3 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{r.suratJalanCode}</span>
                        </button>
                      ) : (
                        <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                          DRAFT
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
