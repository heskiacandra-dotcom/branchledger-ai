"use client";

export function PaperToLedgerPipeline({
  totalReports,
  discrepancyAmount,
  pendingCount,
  approvedCount,
  pendingRestocks,
}: {
  totalReports: number;
  discrepancyAmount: number;
  pendingCount: number;
  approvedCount: number;
  pendingRestocks: number;
}) {
  const stages = [
    {
      step: "01",
      title: "Foto Buku Kas Masuk",
      value: `${totalReports} Laporan`,
      note: "Unggahan tulisan tangan cabang",
      accent: "border-t-[#0F5257]",
    },
    {
      step: "02",
      title: "Cross-Check Stok vs Uang",
      value: `Rp ${discrepancyAmount.toLocaleString("id-ID")}`,
      note: "Total selisih tertangkap backend",
      accent: discrepancyAmount > 0 ? "border-t-[#C85A32]" : "border-t-[#1E7F5C]",
    },
    {
      step: "03",
      title: "Antrean Verifikasi Pemilik",
      value: `${pendingCount} Menunggu`,
      note: "Kendali Human-in-the-Loop",
      accent: pendingCount > 0 ? "border-t-[#C85A32]" : "border-t-[#0F5257]",
    },
    {
      step: "04",
      title: "Buku Besar & Restock",
      value: `${approvedCount} Sah · ${pendingRestocks} Restock`,
      note: "Siap Export Excel & Surat Jalan",
      accent: "border-t-[#1E7F5C]",
    },
  ];

  return (
    <section
      aria-label="Alur rekonsiliasi laporan multi-cabang"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {stages.map((s) => (
        <div
          key={s.step}
          className={`rounded-xl border border-[#E3DED4] border-t-[3px] ${s.accent} bg-white p-4`}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#56606B]">
            <span>{s.title}</span>
            <span className="font-mono text-[#0F5257]">{s.step}</span>
          </div>
          <p className="mt-2 font-mono text-lg font-bold text-[#14191F] tabular-nums">
            {s.value}
          </p>
          <p className="mt-0.5 text-[11px] text-[#56606B]">{s.note}</p>
        </div>
      ))}
    </section>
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
  const normalCount = branches.filter((b) => !b.hasAlert).length;
  const alertCount = branches.filter((b) => b.hasAlert).length;

  return (
    <div className="rounded-2xl border border-[#E3DED4] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#14191F]">
            Jaringan Cabang Regional
          </h2>
          <p className="text-[11px] text-[#56606B]">
            Klik titik cabang untuk fokus data
          </p>
        </div>
        <span className="rounded-md bg-[#F5F3EE] px-2.5 py-1 text-[11px] font-semibold text-[#0F5257]">
          Jateng &amp; DIY
        </span>
      </div>

      <div className="relative my-3 flex items-center justify-center">
        <svg viewBox="0 0 320 175" className="w-full max-w-[310px]">
          <path
            d="M28,72 C55,52 96,46 135,44 C172,42 208,32 246,48 C275,60 296,82 292,108 C286,128 248,132 214,138 C184,144 166,158 136,150 C102,140 62,130 34,112 C18,100 16,82 28,72 Z"
            fill="#EDE9E0"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <path
            d="M126,45 L186,43 L194,86 L132,88 Z"
            fill="#0F5257"
            fillOpacity="0.16"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          <path
            d="M188,78 L244,82 L236,126 L180,126 Z"
            fill="#C85A32"
            fillOpacity="0.22"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
          <path
            d="M114,104 L178,108 L170,150 L118,144 Z"
            fill="#1E7F5C"
            fillOpacity="0.2"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />

          <line
            x1="158"
            y1="54"
            x2="205"
            y2="108"
            stroke="#0F5257"
            strokeOpacity="0.3"
            strokeDasharray="3 3"
          />
          <line
            x1="158"
            y1="54"
            x2="146"
            y2="132"
            stroke="#0F5257"
            strokeOpacity="0.3"
            strokeDasharray="3 3"
          />

          {branches.map((b, idx) => {
            const pos = pins[b.code] ?? { x: 85 + idx * 55, y: 95 };
            const isSelected = b.code === active?.code;
            const dotFill = b.hasAlert ? "#C85A32" : "#0F5257";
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
                    fillOpacity="0.22"
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="6"
                  fill={isSelected ? "#14191F" : dotFill}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={pos.x}
                  y={pos.y - 11}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#14191F"
                >
                  {b.name.replace("Cabang ", "")}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between border-t border-[#E3DED4] pt-3 text-[11px] font-medium text-[#56606B]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#0F5257]" aria-hidden="true" />
            {normalCount} Normal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C85A32]" aria-hidden="true" />
            {alertCount} Ada Temuan
          </span>
        </div>
        {active && (
          <span className="font-mono font-semibold text-[#14191F] tabular-nums">
            {active.code}: Rp {active.totalSales.toLocaleString("id-ID")}
          </span>
        )}
      </div>
    </div>
  );
}
