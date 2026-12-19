import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const [branches, masterSkus, reports, cashLedgers] = await Promise.all([
      prisma.branch.findMany({ orderBy: { code: "asc" } }),
      prisma.masterSku.findMany({ orderBy: { skuCode: "asc" } }),
      prisma.dailyReport.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          branch: true,
          stockItems: { include: { matchedSku: true } },
          restockOrders: { include: { sku: true } },
        },
      }),
      prisma.cashLedger.findMany({
        orderBy: { date: "asc" },
      }),
    ]);

    const approvedCount = reports.filter((r) => r.status === "APPROVED").length;
    const pendingCount = reports.filter((r) => r.status === "PENDING_REVIEW").length;
    const heldCount = reports.filter((r) => r.status === "HELD").length;
    const totalDiscrepancyCaught = reports.reduce(
      (sum, r) => sum + r.discrepancyAmount,
      0
    );
    const pendingRestocks = reports
      .flatMap((r) => r.restockOrders)
      .filter((o) => o.status === "DRAFT").length;

    const branchPerformance = branches.map((b) => {
      const bLedgers = cashLedgers.filter((l) => l.branchId === b.id);
      const totalSales = bLedgers
        .filter((l) => l.type === "SALE")
        .reduce((s, l) => s + l.amount, 0);
      const totalExpense = bLedgers
        .filter((l) => l.type === "EXPENSE")
        .reduce((s, l) => s + l.amount, 0);
      return {
        branchId: b.id,
        branchName: b.name,
        totalSales,
        totalExpense,
      };
    });

    return NextResponse.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      branches,
      masterSkus: masterSkus.map((s) => ({
        ...s,
        aliases: JSON.parse(s.aliasesJson) as string[],
      })),
      reports,
      metrics: {
        approvedCount,
        pendingCount,
        heldCount,
        pendingRestocks,
        hoursSaved: Number((reports.length * 0.75).toFixed(1)),
        totalDiscrepancyCaught,
      },
      branchPerformance,
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Gagal memuat data dashboard" },
      { status: 500 }
    );
  }
}
