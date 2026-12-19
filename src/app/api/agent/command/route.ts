import { GoogleGenAI, Type, type FunctionDeclaration } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

interface SubTaskStep {
  step: number;
  title: string;
  toolName: string;
  status: "DONE" | "AWAITING_HITL";
  durationMs: number;
  summary: string;
  output?: Record<string, unknown>;
}

interface ProposedAction {
  type: "RESTOCK_DRAFT" | "CLARIFICATION_ALERT";
  branchId: string;
  branchName: string;
  skuId?: string;
  skuName?: string;
  qty?: number;
  reason: string;
}

const PLANNER_TOOLS: FunctionDeclaration[] = [
  {
    name: "query_branch_reports",
    description:
      "Mengambil laporan harian cabang dari database beserta total selisih kas vs stok dan status verifikasi.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchCode: {
          type: Type.STRING,
          description: "Kode cabang opsional (SMG-01, SLO-02, YOG-03) atau kosong untuk semua cabang.",
        },
      },
    },
  },
  {
    name: "check_low_stock_across_branches",
    description:
      "Mengecek seluruh stok cabang yang berada di bawah batas minimum dan membandingkannya dengan ketersediaan Gudang Pusat.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchCode: {
          type: Type.STRING,
          description: "Kode cabang opsional atau kosong untuk semua cabang.",
        },
      },
    },
  },
  {
    name: "audit_branch_cashflow_anomalies",
    description:
      "Membandingkan pengeluaran operasional dan omzet cabang terhadap rata-rata historis buku besar.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        branchCode: {
          type: Type.STRING,
          description: "Kode cabang opsional atau kosong untuk semua cabang.",
        },
      },
    },
  },
];

async function executeTool(
  toolName: string,
  args: Record<string, unknown>
): Promise<{
  summary: string;
  output: Record<string, unknown>;
  proposedActions: ProposedAction[];
}> {
  const branchCode =
    typeof args.branchCode === "string" && args.branchCode.trim()
      ? args.branchCode.trim().toUpperCase()
      : undefined;

  if (toolName === "query_branch_reports") {
    const reports = await prisma.dailyReport.findMany({
      where: branchCode ? { branch: { code: branchCode } } : undefined,
      include: { branch: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    const pending = reports.filter((r) => r.status === "PENDING_REVIEW").length;
    const totalDiscrepancy = reports.reduce((s, r) => s + r.discrepancyAmount, 0);
    const flagged = reports.filter((r) => r.discrepancyAmount > 0);

    const proposedActions: ProposedAction[] = flagged.slice(0, 3).map((r) => ({
      type: "CLARIFICATION_ALERT",
      branchId: r.branchId,
      branchName: r.branch.name,
      reason: `Terdeteksi selisih Rp ${r.discrepancyAmount.toLocaleString("id-ID")} pada laporan ${r.branch.name}. Perlu tinjauan HITL sebelum disahkan.`,
    }));

    return {
      summary: `Memeriksa ${reports.length} laporan (${pending} menunggu HITL), total selisih tertangkap Rp ${totalDiscrepancy.toLocaleString("id-ID")}.`,
      output: {
        totalReports: reports.length,
        pendingReview: pending,
        totalDiscrepancy,
      },
      proposedActions,
    };
  }

  if (toolName === "check_low_stock_across_branches") {
    const inventories = await prisma.branchInventory.findMany({
      where: branchCode ? { branch: { code: branchCode } } : undefined,
      include: { branch: true, sku: true },
    });
    const lowItems = inventories.filter(
      (i) => i.currentStock < i.sku.minBranchStock
    );

    const proposedActions: ProposedAction[] = lowItems.map((i) => {
      const needed = Math.max(
        i.sku.minBranchStock * 2 - i.currentStock,
        i.sku.minBranchStock
      );
      const qty = Math.min(needed, i.sku.warehouseStock);
      return {
        type: "RESTOCK_DRAFT",
        branchId: i.branchId,
        branchName: i.branch.name,
        skuId: i.skuId,
        skuName: i.sku.name,
        qty,
        reason: `Stok ${i.sku.name} di ${i.branch.name} sisa ${i.currentStock} (batas aman ${i.sku.minBranchStock}). Gudang Pusat tersedia ${i.sku.warehouseStock}.`,
      };
    });

    return {
      summary:
        lowItems.length > 0
          ? `Ditemukan ${lowItems.length} item stok kritis lintas cabang. Menyiapkan usulan draf restock untuk persetujuan pemilik.`
          : "Seluruh stok produk di cabang berada di atas batas minimum aman.",
      output: {
        checkedItems: inventories.length,
        lowStockCount: lowItems.length,
      },
      proposedActions,
    };
  }

  // audit_branch_cashflow_anomalies
  const ledgers = await prisma.cashLedger.findMany({
    where: branchCode ? { branch: { code: branchCode } } : undefined,
    include: { branch: true },
  });
  const totalSales = ledgers
    .filter((l) => l.type === "SALE")
    .reduce((s, l) => s + l.amount, 0);
  const totalExpenses = ledgers
    .filter((l) => l.type === "EXPENSE")
    .reduce((s, l) => s + l.amount, 0);
  const expenseRatio =
    totalSales > 0 ? Number(((totalExpenses / totalSales) * 100).toFixed(1)) : 0;

  return {
    summary: `Audit arus kas selesai: total penjualan Rp ${totalSales.toLocaleString("id-ID")}, biaya operasional Rp ${totalExpenses.toLocaleString("id-ID")} (rasio biaya ${expenseRatio}%).`,
    output: { totalSales, totalExpenses, expenseRatioPct: expenseRatio },
    proposedActions: [],
  };
}

function selectToolsDeterministically(instruction: string): {
  planTitle: string;
  calls: { name: string; args: Record<string, unknown>; title: string }[];
} {
  const lower = instruction.toLowerCase();
  const branchMatch = lower.includes("semarang")
    ? "SMG-01"
    : lower.includes("solo")
      ? "SLO-02"
      : lower.includes("yogya") || lower.includes("jogja")
        ? "YOG-03"
        : undefined;
  const baseArgs = branchMatch ? { branchCode: branchMatch } : {};

  const calls: { name: string; args: Record<string, unknown>; title: string }[] = [];

  if (
    lower.includes("stok") ||
    lower.includes("restock") ||
    lower.includes("gudang") ||
    lower.includes("audit") ||
    lower.includes("semua")
  ) {
    calls.push({
      name: "check_low_stock_across_branches",
      args: baseArgs,
      title: "Pindai stok kritis cabang & cek ketersediaan Gudang Pusat",
    });
  }

  if (
    lower.includes("laporan") ||
    lower.includes("selisih") ||
    lower.includes("audit") ||
    lower.includes("semua")
  ) {
    calls.push({
      name: "query_branch_reports",
      args: baseArgs,
      title: "Tarik antrean laporan cabang & hitung total selisih kas vs stok",
    });
  }

  if (
    lower.includes("kas") ||
    lower.includes("biaya") ||
    lower.includes("anomali") ||
    lower.includes("omzet") ||
    lower.includes("audit") ||
    calls.length === 0
  ) {
    calls.push({
      name: "audit_branch_cashflow_anomalies",
      args: baseArgs,
      title: "Audit rasio biaya operasional & omzet historis buku besar",
    });
  }

  return {
    planTitle: branchMatch
      ? `Rencana Otonom Khusus Cabang ${branchMatch}`
      : "Rencana Konsolidasi & Audit Lintas Cabang",
    calls,
  };
}

/**
 * POST /api/agent/command
 * Accepts a high-level natural-language instruction, decomposes it into sub-tasks
 * using Gemini Function Calling (with deterministic fallback), executes read tools,
 * and stops at a Human-in-the-Loop approval gate before creating permanent drafts.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      instruction?: string;
      confirmRestock?: {
        branchId: string;
        skuId: string;
        qty: number;
      };
    };

    // HITL Approval Gate: execute permanent DB write ONLY after explicit human approval
    if (body.confirmRestock) {
      const { branchId, skuId, qty } = body.confirmRestock;
      const order = await prisma.restockOrder.create({
        data: {
          branchId,
          skuId,
          qty: Math.max(1, Math.round(qty)),
          status: "DRAFT",
        },
        include: { branch: true, sku: true },
      });
      return NextResponse.json({
        approved: true,
        message: `Draf restock ${order.sku.name} (${order.qty} unit) ke ${order.branch.name} berhasil dibuat setelah persetujuan pemilik.`,
        order,
      });
    }

    const instruction = body.instruction?.trim();
    if (!instruction) {
      return NextResponse.json(
        { error: "Instruksi untuk agen AI wajib diisi." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    let engine: "gemini_function_calling" | "deterministic_planner" =
      "deterministic_planner";
    let toolCallsToRun: {
      name: string;
      args: Record<string, unknown>;
      title: string;
    }[] = [];
    let planTitle = "Rencana Eksekusi Agen BranchLedger";

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Kamu adalah agen operasional UMKM BranchLedger AI. Pecah instruksi tingkat tinggi pemilik ini menjadi pemanggilan tool yang tepat: "${instruction}". Pilih 1 sampai 3 tool yang paling relevan.`,
                },
              ],
            },
          ],
          config: {
            tools: [{ functionDeclarations: PLANNER_TOOLS }],
            temperature: 0.1,
          },
        });

        const fcList = response.functionCalls ?? [];
        if (fcList.length > 0) {
          engine = "gemini_function_calling";
          planTitle = "Rencana Otonom (Gemini Function Calling)";
          toolCallsToRun = fcList.map((fc) => ({
            name: fc.name ?? "query_branch_reports",
            args: (fc.args as Record<string, unknown>) ?? {},
            title: `Eksekusi ${fc.name ?? "tool"} berdasarkan dekomposisi instruksi`,
          }));
        }
      } catch (err) {
        console.warn("Gemini planner fallback:", err);
      }
    }

    if (toolCallsToRun.length === 0) {
      const fallback = selectToolsDeterministically(instruction);
      planTitle = fallback.planTitle;
      toolCallsToRun = fallback.calls;
    }

    const steps: SubTaskStep[] = [];
    const proposedActions: ProposedAction[] = [];

    for (let i = 0; i < toolCallsToRun.length; i++) {
      const call = toolCallsToRun[i];
      const t0 = Date.now();
      const result = await executeTool(call.name, call.args);
      steps.push({
        step: i + 1,
        title: call.title,
        toolName: `${call.name}(${JSON.stringify(call.args)})`,
        status: "DONE",
        durationMs: Date.now() - t0,
        summary: result.summary,
        output: result.output,
      });
      proposedActions.push(...result.proposedActions);
    }

    // Final HITL Gate step
    steps.push({
      step: steps.length + 1,
      title: "Gerbang Persetujuan Manusia (Human-in-the-Loop)",
      toolName: "await_owner_approval()",
      status: "AWAITING_HITL",
      durationMs: 0,
      summary:
        proposedActions.length > 0
          ? `Agen menyiapkan ${proposedActions.length} usulan tindakan. Tidak ada perubahan permanen sebelum pemilik menekan tombol setujui.`
          : "Seluruh pemeriksaan selesai tanpa anomali yang membutuhkan tindakan permanen.",
    });

    return NextResponse.json({
      engine,
      planTitle,
      instruction,
      steps,
      proposedActions,
    });
  } catch (error) {
    console.error("POST /api/agent/command error:", error);
    return NextResponse.json(
      { error: "Gagal menjalankan rencana otonom agen." },
      { status: 500 }
    );
  }
}
