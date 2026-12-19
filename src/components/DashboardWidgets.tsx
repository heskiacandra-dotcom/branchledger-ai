"use client";

import { Package } from "lucide-react";

export function StockLiquidWidget({
  safeCount,
  totalCount,
}: {
  safeCount: number;
  totalCount: number;
}) {
  const pct = totalCount > 0 ? Math.round((safeCount / totalCount) * 100) : 100;
  const fillTop = Math.max(12, Math.min(88, 100 - pct));

  return (
    <div className="relative flex h-[156px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
      {/* Liquid mint wave fill */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 transition-all duration-500"
        style={{ height: `${100 - fillTop}%` }}
      >
        <svg
          viewBox="0 0 200 24"
          preserveAspectRatio="none"
          className="h-4 w-full -translate-y-[15px]"
        >
          <path
            d="M0,14 C40,0 75,24 120,10 C155,0 180,18 200,12 L200,24 L0,24 Z"
            fill="#A1E688"
            fillOpacity="0.58"
          />
        </svg>
        <div className="h-full w-full bg-gradient-to-b from-[#A1E688]/60 to-[#A1E688]/85" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl bg-[#181A1A] text-white">
          <Package className="h-4 w-4" aria-hidden="true" />
        </div>
        <span className="font-mono text-lg font-bold text-[#181A1A] tabular-nums">
          {safeCount}/{totalCount}
        </span>
        <span className="text-[11px] font-semibold text-[#181A1A]/75">
          {pct}% Stok Aman
        </span>
      </div>
    </div>
  );
}

export function AccuracyGaugeWidget({
  accuracyPct,
  discrepancyAmount,
}: {
  accuracyPct: number;
  discrepancyAmount: number;
}) {
  const clamped = Math.max(0, Math.min(100, accuracyPct));
  const radius = 52;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const strokeColor = discrepancyAmount > 0 ? "#FFC46D" : "#A1E688";

  return (
    <div className="flex h-[156px] flex-col justify-between rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
      <div>
        <h3 className="text-xs font-bold text-[#181A1A]">
          Skor Validasi Kas
        </h3>
        <p className="text-[10px] text-[#646970]">
          Kecocokan stok terjual vs setoran
        </p>
      </div>

      <div className="relative mx-auto flex w-full max-w-[140px] flex-col items-center">
        <svg viewBox="0 0 130 74" className="w-full overflow-visible">
          <path
            d="M 13 65 A 52 52 0 0 1 117 65"
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 13 65 A 52 52 0 0 1 117 65"
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="-mt-7 text-center">
          <span className="block font-mono text-xl font-bold leading-none text-[#181A1A] tabular-nums">
            {clamped}%
          </span>
          <span className="mt-1 block text-[10px] font-medium text-[#646970]">
            {discrepancyAmount > 0
              ? `Selisih Rp ${discrepancyAmount.toLocaleString("id-ID")}`
              : "Nol selisih"}
          </span>
        </div>
      </div>
    </div>
  );
}

export function RevenueSparklineWidget({
  totalSales,
  series,
  label,
}: {
  totalSales: number;
  series: number[];
  label: string;
}) {
  const points = series.length >= 2 ? series : [12, 16, 14, 19, 22, 20, 24];
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(max - min, 1);

  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * 220;
    const y = 58 - ((v - min) / span) * 42;
    return { x, y };
  });

  const linePath = coords
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L 220 68 L 0 68 Z`;
  const last = coords[coords.length - 1];

  return (
    <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="block text-xs font-semibold text-[#646970]">
            Omzet Konsolidasi
          </span>
          <span className="mt-0.5 block font-mono text-xl font-bold tracking-tight text-[#181A1A] tabular-nums">
            Rp {totalSales.toLocaleString("id-ID")}
          </span>
        </div>
        <span className="rounded-lg bg-[#AF6EFF]/15 px-2 py-1 text-[10px] font-bold text-[#6D28D9]">
          {label}
        </span>
      </div>

      <svg
        viewBox="0 0 220 68"
        className="mt-2 h-14 w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="violetArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#AF6EFF" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#AF6EFF" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#violetArea)" />
        <path
          d={linePath}
          fill="none"
          stroke="#AF6EFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1={last.x}
          y1={last.y}
          x2={last.x}
          y2={68}
          stroke="#AF6EFF"
          strokeDasharray="3 3"
          strokeWidth="1.2"
        />
        <circle
          cx={last.x}
          cy={last.y}
          r="4.5"
          fill="#FFFFFF"
          stroke="#7C3AED"
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
}

export function BranchMiniPerformanceBars({
  values,
  highlightPct,
}: {
  values: number[];
  highlightPct: number;
}) {
  const bars = values.length > 0 ? values : [55, 72, 64, 88, 92, 76, 84, 95, 70, 82, 90, 86];
  const max = Math.max(...bars, 1);

  return (
    <div className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_28px_rgba(24,26,26,0.06)] backdrop-blur-md">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-[#181A1A]">Performa Laporan</span>
        <span className="text-[11px] text-[#646970]">7 hari terakhir</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="flex h-10 flex-1 items-end gap-1" aria-hidden="true">
          {bars.map((val, idx) => {
            const h = Math.max(18, Math.round((val / max) * 100));
            const isLast = idx === bars.length - 1;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full ${
                  isLast ? "bg-[#FFC46D]" : "bg-[#E2E5EB]"
                }`}
                style={{ height: `${h}%` }}
              />
            );
          })}
        </div>
        <span className="font-mono text-sm font-bold text-[#181A1A] tabular-nums">
          {highlightPct}%
        </span>
      </div>
    </div>
  );
}

export function MiniBranchGraphic({ accent }: { accent: "violet" | "amber" | "mint" }) {
  const fill =
    accent === "violet"
      ? "#AF6EFF"
      : accent === "amber"
        ? "#FFC46D"
        : "#A1E688";

  return (
    <svg
      viewBox="0 0 72 44"
      className="h-10 w-16 shrink-0"
      aria-hidden="true"
    >
      {/* Minimalist isometric retail hub + crate silhouette */}
      <rect x="6" y="16" width="38" height="22" rx="4" fill="#F4F5F7" stroke="#D1D5DB" strokeWidth="1.5" />
      <rect x="11" y="21" width="12" height="12" rx="2" fill={fill} fillOpacity="0.65" />
      <rect x="26" y="21" width="12" height="12" rx="2" fill={fill} fillOpacity="0.35" />
      <path d="M44 22 H60 L66 29 V38 H44 Z" fill="#FFFFFF" stroke="#D1D5DB" strokeWidth="1.5" />
      <circle cx="51" cy="38" r="3.5" fill="#181A1A" />
      <circle cx="61" cy="38" r="3.5" fill="#181A1A" />
    </svg>
  );
}

export function CentralJavaBranchMap({
  branches,
  activeBranchCode,
  onSelectBranchCode,
}: {
  branches: {
    code: string;
    name: string;
    totalSales: number;
    hasAlert: boolean;
  }[];
  activeBranchCode: string;
  onSelectBranchCode: (code: string) => void;
}) {
  const pins: Record<string, { x: number; y: number }> = {
    "SMG-01": { x: 158, y: 54 },
    "SLO-02": { x: 205, y: 108 },
    "YOG-03": { x: 146, y: 132 },
  };

  const active =
    branches.find((b) => b.code === activeBranchCode) ?? branches[0];
  const highVolCount = branches.filter((b) => !b.hasAlert).length;
  const alertCount = branches.filter((b) => b.hasAlert).length;

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E2E5EB] bg-white p-5 shadow-[0_2px_12px_rgba(24,26,26,0.03)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#181A1A]">
          Peta Sebaran Cabang
        </h2>
        <span className="rounded-lg bg-[#F4F5F7] px-2.5 py-1 text-xs font-semibold text-[#181A1A]">
          Jawa Tengah &amp; DIY
        </span>
      </div>

      <div className="relative my-4 flex items-center justify-center">
        <svg viewBox="0 0 320 175" className="w-full max-w-[320px]">
          {/* Stylized Central Java & DIY silhouette */}
          <path
            d="M28,72 C55,52 96,46 135,44 C172,42 208,32 246,48 C275,60 296,82 292,108 C286,128 248,132 214,138 C184,144 166,158 136,150 C102,140 62,130 34,112 C18,100 16,82 28,72 Z"
            fill="#E8EAEE"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          {/* Subtle sub-region polygons */}
          <path
            d="M126,45 L186,43 L194,86 L132,88 Z"
            fill="#AF6EFF"
            fillOpacity="0.28"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          <path
            d="M188,78 L244,82 L236,126 L180,126 Z"
            fill="#FFC46D"
            fillOpacity="0.45"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          <path
            d="M114,104 L178,108 L170,150 L118,144 Z"
            fill="#A1E688"
            fillOpacity="0.45"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />

          {/* Connection lines from Semarang hub */}
          <line
            x1="158"
            y1="54"
            x2="205"
            y2="108"
            stroke="#181A1A"
            strokeOpacity="0.22"
            strokeDasharray="3 3"
          />
          <line
            x1="158"
            y1="54"
            x2="146"
            y2="132"
            stroke="#181A1A"
            strokeOpacity="0.22"
            strokeDasharray="3 3"
          />

          {/* Interactive Branch Nodes */}
          {branches.map((b, idx) => {
            const pos = pins[b.code] ?? { x: 85 + idx * 55, y: 95 };
            const isSelected = b.code === active?.code;
            const dotFill = b.hasAlert ? "#FFC46D" : "#AF6EFF";
            return (
              <g
                key={b.code}
                className="cursor-pointer"
                onClick={() => onSelectBranchCode(b.code)}
              >
                {isSelected && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="13"
                    fill={dotFill}
                    fillOpacity="0.28"
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="6.5"
                  fill={isSelected ? "#181A1A" : dotFill}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={pos.x}
                  y={pos.y - 12}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#181A1A"
                >
                  {b.name.replace("Cabang ", "")}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Floating dark tooltip like reference */}
        {active && (
          <div className="pointer-events-none absolute top-2 right-2 rounded-xl bg-[#181A1A] px-3 py-1.5 text-[11px] font-semibold text-white shadow-md">
            {active.name.replace("Cabang ", "")}: Rp{" "}
            {active.totalSales.toLocaleString("id-ID")}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#E2E5EB] pt-4">
        <div className="flex gap-6">
          <div>
            <span className="block text-[11px] text-[#646970]">
              Cabang Aktif
            </span>
            <span className="font-mono text-lg font-bold text-[#181A1A] tabular-nums">
              {branches.length}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#646970]">
              Status Normal
            </span>
            <span className="font-mono text-lg font-bold text-[#181A1A] tabular-nums">
              {branches.length > 0
                ? `${Math.round((highVolCount / branches.length) * 100)}%`
                : "100%"}
            </span>
          </div>
        </div>

        <div className="space-y-1 text-[11px] font-medium text-[#646970]">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#AF6EFF]" aria-hidden="true" />
            <span>{highVolCount} Normal</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#FFC46D]" aria-hidden="true" />
            <span>{alertCount} Perlu Cek</span>
          </div>
        </div>
      </div>
    </div>
  );
}
