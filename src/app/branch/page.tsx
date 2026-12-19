"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  FileSearch,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { SAMPLE_PRESETS, type SampleKey } from "@/lib/ai/samples";

interface BranchOption {
  id: string;
  code: string;
  name: string;
  location: string;
  managerName: string;
}

export default function BranchPortalPage() {
  const router = useRouter();
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [branchLoadError, setBranchLoadError] = useState("");

  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [reportDate, setReportDate] = useState<string>("");
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [imageBase64, setImageBase64] = useState<string>("");
  const [mimeType, setMimeType] = useState<string>("");
  const [activeSample, setActiveSample] = useState<SampleKey | undefined>(
    undefined
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>("");

  const loadBranches = useCallback(async () => {
    setLoadingBranches(true);
    setBranchLoadError("");
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Gagal mengambil daftar cabang dari server.");
      const data = await res.json();
      setGeminiConfigured(Boolean(data.geminiConfigured));
      if (data.branches?.length) {
        setBranches(data.branches);
        setSelectedBranchId((prev) => prev || data.branches[0].id);
      }
    } catch (err) {
      setBranchLoadError(
        err instanceof Error ? err.message : "Gagal memuat daftar cabang."
      );
    } finally {
      setLoadingBranches(false);
    }
  }, []);

  useEffect(() => {
    setReportDate(new Date().toISOString().slice(0, 10));
    loadBranches();
  }, [loadBranches]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setActiveSample(undefined);
    setError("");
    setMimeType(file.type || "image/jpeg");

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setPreviewUrl(result);
      const base64 = result.split(",")[1] ?? "";
      setImageBase64(base64);
    };
    reader.readAsDataURL(file);
  }

  async function runSample(key: SampleKey) {
    const preset = SAMPLE_PRESETS[key];
    const targetBranch =
      branches.find((b) => b.code === preset.branchCode)?.id ?? selectedBranchId;
    if (!targetBranch) {
      setError("Daftar cabang belum tersedia. Muat ulang halaman terlebih dahulu.");
      return;
    }

    setSelectedBranchId(targetBranch);
    setActiveSample(key);
    setPreviewUrl(preset.imageUrl);
    setError("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/reports/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: targetBranch,
          reportDate,
          imageUrl: preset.imageUrl,
          sampleKey: key,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses laporan sampel.");
      }
      router.push(`/?reportId=${data.report.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBranchId || !previewUrl) {
      setError("Pilih cabang dan unggah foto laporan terlebih dahulu.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/reports/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId,
          reportDate,
          imageUrl: previewUrl,
          imageBase64: imageBase64 || undefined,
          mimeType: mimeType || undefined,
          sampleKey: activeSample,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menganalisis foto laporan.");
      }
      router.push(`/?reportId=${data.report.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
      <header className="mb-8 max-w-2xl">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1A1D1A] sm:text-4xl">
          Unggah Foto Buku Kas &amp; Mutasi Stok Cabang
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#52574F] sm:text-base">
          Staf cabang cukup memfoto catatan harian tulisan tangan. Agen AI akan
          membaca angka, mencocokkan singkatan ke Master SKU pusat, dan
          memvalidasi stok terjual terhadap uang setoran.
        </p>
      </header>

      {branchLoadError && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BE123C]/30 bg-[#FFF1F2] p-4 text-sm text-[#9F1239]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{branchLoadError}</span>
          </div>
          <button
            type="button"
            onClick={loadBranches}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#BE123C]/30 bg-white px-3.5 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-[#BE123C]/30 bg-[#FFF1F2] p-4 text-sm text-[#9F1239]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Main asymmetric layout: Left = Upload Form, Right = 1-Click Demo Scenarios */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Upload custom handwritten photo */}
        <section
          aria-labelledby="custom-upload-heading"
          className="rounded-2xl border border-[#E5E0D5] bg-white p-6 shadow-sm lg:col-span-7"
        >
          <h2
            id="custom-upload-heading"
            className="font-display text-xl font-semibold text-[#1A1D1A]"
          >
            Kirim Foto Laporan Harian
          </h2>
          <p className="mt-1 text-xs text-[#52574F]">
            Mendukung foto kamera HP (JPG, PNG, WebP). Pastikan angka stok dan
            total setoran terbaca jelas.
          </p>

          <form onSubmit={handleCustomSubmit} className="mt-5 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="branch-select"
                  className="block text-sm font-semibold text-[#1A1D1A]"
                >
                  Cabang Pengirim
                </label>
                <select
                  id="branch-select"
                  disabled={loadingBranches || branches.length === 0}
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3.5 text-sm text-[#1A1D1A] transition hover:border-[#164E3B]"
                >
                  {loadingBranches ? (
                    <option value="">Memuat daftar cabang...</option>
                  ) : (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-date"
                  className="block text-sm font-semibold text-[#1A1D1A]"
                >
                  Tanggal Laporan
                </label>
                <input
                  id="report-date"
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#D5CFC2] bg-[#FCFBF8] px-3.5 font-mono text-sm text-[#1A1D1A]"
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-sm font-semibold text-[#1A1D1A]">
                  Lembar Foto Tulisan Tangan
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    geminiConfigured
                      ? "bg-[#DCFCE7] text-[#166534]"
                      : "bg-[#FEF3C7] text-[#92400E]"
                  }`}
                >
                  {geminiConfigured
                    ? "Gemini Vision OCR Aktif"
                    : "Isi GEMINI_API_KEY di .env untuk foto asli"}
                </span>
              </div>

              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label
                  htmlFor="report-camera-input"
                  className="flex min-h-[120px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#164E3B]/40 bg-[#FAF8F4] px-4 py-5 text-center transition hover:border-[#164E3B] hover:bg-[#164E3B]/5"
                >
                  <Camera
                    className="h-6 w-6 text-[#164E3B]"
                    aria-hidden="true"
                  />
                  <span className="mt-2 text-xs font-semibold text-[#1A1D1A]">
                    Ambil Foto Langsung (Kamera)
                  </span>
                  <input
                    id="report-camera-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <label
                  htmlFor="report-photo-input"
                  className="flex min-h-[120px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D5CFC2] bg-[#FAF8F4] px-4 py-5 text-center transition hover:border-[#164E3B] hover:bg-[#164E3B]/5"
                >
                  <UploadCloud
                    className="h-6 w-6 text-[#52574F]"
                    aria-hidden="true"
                  />
                  <span className="mt-2 text-xs font-semibold text-[#1A1D1A]">
                    Pilih File dari Galeri / PC
                  </span>
                  <input
                    id="report-photo-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {previewUrl && (
              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52574F]">
                  Pratinjau Lembar Terpilih
                </span>
                <div className="overflow-hidden rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    width={800}
                    height={620}
                    alt="Pratinjau foto laporan tulisan tangan cabang"
                    className="aspect-[40/31] w-full rounded-lg object-contain"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !previewUrl || loadingBranches}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#164E3B] px-5 text-sm font-semibold text-white transition hover:bg-[#113D2E] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Menjalankan 5 Langkah Validasi Agen...</span>
                </>
              ) : (
                <>
                  <FileSearch className="h-4 w-4" aria-hidden="true" />
                  <span>Analisis &amp; Validasi Laporan</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* 1-Click Judge / Demo Presets (Editorial stacked list, not uniform card grid) */}
        <aside
          aria-labelledby="demo-presets-heading"
          className="flex flex-col justify-between rounded-2xl border border-[#E5E0D5] bg-[#EFECE4]/70 p-6 lg:col-span-5"
        >
          <div>
            <h2
              id="demo-presets-heading"
              className="font-display text-xl font-semibold text-[#1A1D1A]"
            >
              Skenario Uji Mandiri (1-Klik)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#52574F]">
              Uji langsung alur validasi stok, cross-check kas, dan draf restock
              menggunakan 3 sampel buku kas tulisan tangan tanpa perlu memfoto
              kertas baru.
            </p>

            <div className="mt-5 divide-y divide-[#DDD7C9] border-y border-[#DDD7C9]">
              {(Object.keys(SAMPLE_PRESETS) as SampleKey[]).map((key) => {
                const preset = SAMPLE_PRESETS[key];
                const isRunning = submitting && activeSample === key;
                const statusColor =
                  key === "semarang"
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : key === "solo"
                      ? "bg-[#FFE4E6] text-[#9F1239]"
                      : "bg-[#FEF3C7] text-[#92400E]";

                return (
                  <div key={key} className="py-4 first:pt-3 last:pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#1A1D1A]">
                        {preset.label}
                      </h3>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${statusColor}`}
                      >
                        {preset.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#52574F]">
                      {preset.description}
                    </p>
                    <button
                      type="button"
                      disabled={submitting || loadingBranches}
                      onClick={() => runSample(key)}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#164E3B]/25 bg-white px-4 text-xs font-semibold text-[#164E3B] transition hover:border-[#164E3B] hover:bg-[#164E3B] hover:text-white disabled:opacity-50"
                    >
                      {isRunning ? (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Memproses Sampel...</span>
                        </>
                      ) : (
                        <span>Uji Skenario Ini</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-5 text-xs text-[#52574F]">
            Semua sampel langsung masuk ke antrean{" "}
            <strong className="font-semibold text-[#1A1D1A]">
              PENDING_REVIEW
            </strong>{" "}
            agar pemilik dapat memeriksa foto dan angka sebelum pembukuan
            disahkan.
          </p>
        </aside>
      </div>
    </div>
  );
}
