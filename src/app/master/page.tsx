"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

interface MasterSku {
  id: string;
  skuCode: string;
  name: string;
  aliases: string[];
  sellPrice: number;
  costPrice: number;
  minBranchStock: number;
  warehouseStock: number;
}

interface Branch {
  id: string;
  code: string;
  name: string;
  location: string;
  managerName: string;
  phone: string;
  _count?: { reports: number; restocks: number };
}

function formatRp(n: number) {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

export default function MasterDataPage() {
  const [skus, setSkus] = useState<MasterSku[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busyId, setBusyId] = useState("");

  // New SKU form
  const [skuForm, setSkuForm] = useState({
    skuCode: "",
    name: "",
    aliasesText: "",
    sellPrice: "",
    costPrice: "",
    minBranchStock: "10",
    warehouseStock: "50",
  });

  // New Branch form
  const [branchForm, setBranchForm] = useState({
    code: "",
    name: "",
    location: "",
    managerName: "",
    phone: "",
  });

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [skuRes, brRes] = await Promise.all([
        fetch("/api/skus"),
        fetch("/api/branches"),
      ]);
      if (!skuRes.ok || !brRes.ok) {
        throw new Error("Gagal memuat data Master SKU dan Cabang.");
      }
      const skuJson = await skuRes.json();
      const brJson = await brRes.json();
      setSkus(skuJson.skus ?? []);
      setBranches(brJson.branches ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleAddSku(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("add-sku");
    setError("");
    try {
      const res = await fetch("/api/skus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skuCode: skuForm.skuCode,
          name: skuForm.name,
          aliases: skuForm.aliasesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          sellPrice: Number(skuForm.sellPrice) || 0,
          costPrice: Number(skuForm.costPrice) || 0,
          minBranchStock: Number(skuForm.minBranchStock) || 0,
          warehouseStock: Number(skuForm.warehouseStock) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menambah SKU.");
      setSkuForm({
        skuCode: "",
        name: "",
        aliasesText: "",
        sellPrice: "",
        costPrice: "",
        minBranchStock: "10",
        warehouseStock: "50",
      });
      await loadAll();
      setToast(`Master SKU ${json.sku.skuCode} berhasil ditambahkan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah SKU.");
    } finally {
      setBusyId("");
    }
  }

  async function handleTopUpWarehouse(sku: MasterSku, delta: number) {
    setBusyId(sku.id);
    setError("");
    try {
      const res = await fetch(`/api/skus/${sku.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ warehouseDelta: delta }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal update stok gudang.");
      await loadAll();
      setToast(
        `Stok Gudang Pusat ${sku.name} diperbarui menjadi ${json.sku.warehouseStock}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal update stok.");
    } finally {
      setBusyId("");
    }
  }

  async function handleDeleteSku(sku: MasterSku) {
    if (!window.confirm(`Hapus Master SKU "${sku.name}" (${sku.skuCode})?`)) {
      return;
    }
    setBusyId(sku.id);
    try {
      const res = await fetch(`/api/skus/${sku.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus SKU.");
      await loadAll();
      setToast(`Master SKU ${sku.skuCode} dihapus.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus SKU.");
    } finally {
      setBusyId("");
    }
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("add-branch");
    setError("");
    try {
      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(branchForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menambah cabang.");
      setBranchForm({
        code: "",
        name: "",
        location: "",
        managerName: "",
        phone: "",
      });
      await loadAll();
      setToast(`Cabang ${json.branch.name} berhasil ditambahkan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah cabang.");
    } finally {
      setBusyId("");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-[#164E3B]" aria-hidden="true" />
        <p className="text-sm text-[#52574F]">
          Memuat Master SKU, Gudang Pusat, dan data cabang...
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1A1D1A] sm:text-3xl">
            Master SKU, Gudang Pusat &amp; Cabang
          </h1>
          <p className="mt-1 text-sm text-[#52574F]">
            Kelola daftar produk baku, singkatan tulisan tangan untuk pencocokan
            AI, stok Gudang Pusat, dan jaringan cabang aktif.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadAll();
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D5CFC2] bg-white px-4 text-sm font-semibold text-[#1A1D1A] hover:border-[#164E3B]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Segarkan Data</span>
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-[#BE123C]/30 bg-[#FFF1F2] p-4 text-sm text-[#9F1239]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="mb-5 flex items-center justify-between rounded-xl border border-[#164E3B]/30 bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#14532D]"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="text-xs font-bold text-[#164E3B] underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Master SKU Section */}
      <section className="mb-10 rounded-2xl border border-[#E5E0D5] bg-white p-6">
        <div className="mb-4 flex items-center gap-2">
          <Package className="h-5 w-5 text-[#164E3B]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
            Master SKU &amp; Stok Gudang Pusat ({skus.length} Produk)
          </h2>
        </div>

        <div className="overflow-x-auto border-y border-[#E5E0D5]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[11px] font-semibold uppercase tracking-wide text-[#52574F]">
              <tr>
                <th className="py-2.5 pr-3">Kode &amp; Nama Baku</th>
                <th className="px-3 py-2.5">Alias Tulisan Tangan</th>
                <th className="px-3 py-2.5 text-right">Harga Jual</th>
                <th className="px-3 py-2.5 text-center">Min Cabang</th>
                <th className="px-3 py-2.5 text-center">Stok Gudang</th>
                <th className="py-2.5 pl-3 text-right">Aksi Gudang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {skus.map((sku) => (
                <tr key={sku.id}>
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-[#1A1D1A]">
                      {sku.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#52574F]">
                      {sku.skuCode}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[#52574F]">
                    {sku.aliases.length > 0 ? sku.aliases.join(", ") : "-"}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-[#1A1D1A] tabular-nums">
                    {formatRp(sku.sellPrice)}
                  </td>
                  <td className="px-3 py-3 text-center font-mono text-[#52574F] tabular-nums">
                    {sku.minBranchStock}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-block rounded px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                        sku.warehouseStock < sku.minBranchStock * 2
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#DCFCE7] text-[#166534]"
                      }`}
                    >
                      {sku.warehouseStock}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === sku.id}
                        onClick={() => handleTopUpWarehouse(sku, 20)}
                        className="min-h-[36px] rounded border border-[#164E3B]/30 bg-[#FAF8F4] px-2.5 font-mono text-[11px] font-semibold text-[#164E3B] hover:bg-[#164E3B] hover:text-white disabled:opacity-50"
                      >
                        +20
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sku.id}
                        onClick={() => handleTopUpWarehouse(sku, 50)}
                        className="min-h-[36px] rounded border border-[#164E3B]/30 bg-[#FAF8F4] px-2.5 font-mono text-[11px] font-semibold text-[#164E3B] hover:bg-[#164E3B] hover:text-white disabled:opacity-50"
                      >
                        +50
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sku.id}
                        onClick={() => handleDeleteSku(sku)}
                        aria-label={`Hapus ${sku.name}`}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[#D5CFC2] text-[#52574F] hover:border-[#BE123C] hover:text-[#BE123C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Master SKU Form */}
        <form
          onSubmit={handleAddSku}
          className="mt-6 grid gap-3 rounded-xl bg-[#FAF8F4] p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sm:col-span-2 lg:col-span-4">
            <h3 className="text-sm font-bold text-[#1A1D1A]">
              Tambah Master SKU Baru
            </h3>
          </div>
          <div>
            <label htmlFor="sku-code" className="block text-xs font-semibold text-[#52574F]">
              Kode SKU
            </label>
            <input
              id="sku-code"
              required
              placeholder="Contoh: BRS-10KG"
              value={skuForm.skuCode}
              onChange={(e) => setSkuForm((p) => ({ ...p, skuCode: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-name" className="block text-xs font-semibold text-[#52574F]">
              Nama Produk Baku
            </label>
            <input
              id="sku-name"
              required
              placeholder="Contoh: Beras Ramos 10kg"
              value={skuForm.name}
              onChange={(e) => setSkuForm((p) => ({ ...p, name: e.target.value }))}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-aliases" className="block text-xs font-semibold text-[#52574F]">
              Alias Tulisan Tangan (pisah koma)
            </label>
            <input
              id="sku-aliases"
              placeholder="Brs 10kg, Ramos 10"
              value={skuForm.aliasesText}
              onChange={(e) =>
                setSkuForm((p) => ({ ...p, aliasesText: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-sell" className="block text-xs font-semibold text-[#52574F]">
              Harga Jual (Rp)
            </label>
            <input
              id="sku-sell"
              type="number"
              required
              placeholder="145000"
              value={skuForm.sellPrice}
              onChange={(e) =>
                setSkuForm((p) => ({ ...p, sellPrice: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-cost" className="block text-xs font-semibold text-[#52574F]">
              Harga Modal / HPP (Rp)
            </label>
            <input
              id="sku-cost"
              type="number"
              placeholder="130000"
              value={skuForm.costPrice}
              onChange={(e) =>
                setSkuForm((p) => ({ ...p, costPrice: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-min" className="block text-xs font-semibold text-[#52574F]">
              Min Stok Cabang
            </label>
            <input
              id="sku-min"
              type="number"
              value={skuForm.minBranchStock}
              onChange={(e) =>
                setSkuForm((p) => ({ ...p, minBranchStock: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="sku-wh" className="block text-xs font-semibold text-[#52574F]">
              Stok Awal Gudang Pusat
            </label>
            <input
              id="sku-wh"
              type="number"
              value={skuForm.warehouseStock}
              onChange={(e) =>
                setSkuForm((p) => ({ ...p, warehouseStock: e.target.value }))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-white px-3 font-mono text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busyId === "add-sku"}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#164E3B] px-4 text-sm font-semibold text-white hover:bg-[#113D2E] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Simpan SKU</span>
            </button>
          </div>
        </form>
      </section>

      {/* Branches Section */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#164E3B]" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
              Jaringan Cabang Aktif ({branches.length})
            </h2>
          </div>

          <div className="divide-y divide-[#EFECE4]">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#1A1D1A]">{b.name}</span>
                    <span className="rounded bg-[#EFECE4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#52574F]">
                      {b.code}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#52574F]">{b.location}</p>
                  <p className="mt-0.5 text-xs text-[#52574F]">
                    Kepala Cabang: {b.managerName} ({b.phone})
                  </p>
                </div>
                <div className="text-right font-mono text-xs text-[#52574F]">
                  <div>{b._count?.reports ?? 0} laporan</div>
                  <div>{b._count?.restocks ?? 0} restock</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleAddBranch}
          className="rounded-2xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5"
        >
          <h2 className="font-display text-xl font-semibold text-[#1A1D1A]">
            Daftarkan Cabang Baru
          </h2>
          <p className="mt-1 text-xs text-[#52574F]">
            Cabang baru langsung tersedia di Portal Unggah Cabang dan ekspor
            sheet Excel.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="br-code" className="block text-xs font-semibold text-[#52574F]">
                Kode Cabang
              </label>
              <input
                id="br-code"
                required
                placeholder="Contoh: MGL-04"
                value={branchForm.code}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, code: e.target.value }))
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="br-name" className="block text-xs font-semibold text-[#52574F]">
                Nama Cabang
              </label>
              <input
                id="br-name"
                required
                placeholder="Contoh: Cabang Magelang"
                value={branchForm.name}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, name: e.target.value }))
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="br-loc" className="block text-xs font-semibold text-[#52574F]">
                Alamat Lengkap
              </label>
              <input
                id="br-loc"
                required
                placeholder="Jl. Pemuda No. 18, Magelang"
                value={branchForm.location}
                onChange={(e) =>
                  setBranchForm((p) => ({ ...p, location: e.target.value }))
                }
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="br-mgr" className="block text-xs font-semibold text-[#52574F]">
                  Kepala Cabang
                </label>
                <input
                  id="br-mgr"
                  required
                  placeholder="Nama penanggung jawab"
                  value={branchForm.managerName}
                  onChange={(e) =>
                    setBranchForm((p) => ({ ...p, managerName: e.target.value }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="br-phone" className="block text-xs font-semibold text-[#52574F]">
                  No. WhatsApp
                </label>
                <input
                  id="br-phone"
                  required
                  placeholder="0812-xxxx-xxxx"
                  value={branchForm.phone}
                  onChange={(e) =>
                    setBranchForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyId === "add-branch"}
              className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#164E3B] px-5 text-sm font-semibold text-white hover:bg-[#113D2E] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Cabang</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
