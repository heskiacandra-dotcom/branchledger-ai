import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const branchId = req.nextUrl.searchParams.get("branchId") || undefined;
  const type = req.nextUrl.searchParams.get("type") || undefined;

  try {

    const [branches, inventories, ledgers, restocks] = await Promise.all([
      prisma.branch.findMany({ orderBy: { code: "asc" } }),
      prisma.branchInventory.findMany({
        where: branchId ? { branchId } : undefined,
        include: { branch: true, sku: true },
        orderBy: [{ branch: { code: "asc" } }, { sku: { skuCode: "asc" } }],
      }),
      prisma.cashLedger.findMany({
        where: {
          ...(branchId ? { branchId } : {}),
          ...(type ? { type } : {}),
        },
        include: { branch: true },
        orderBy: { date: "desc" },
        take: 200,
      }),
      prisma.restockOrder.findMany({
        where: branchId ? { branchId } : undefined,
        include: { branch: true, sku: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const totalSales = ledgers
      .filter((l) => l.type === "SALE")
      .reduce((s, l) => s + l.amount, 0);
    const totalExpenses = ledgers
      .filter((l) => l.type === "EXPENSE")
      .reduce((s, l) => s + l.amount, 0);
    const totalDeposits = ledgers
      .filter((l) => l.type === "DEPOSIT")
      .reduce((s, l) => s + l.amount, 0);

    return NextResponse.json({
      branches,
      inventories,
      ledgers,
      restocks,
      summary: {
        totalSales,
        totalExpenses,
        totalDeposits,
        netCashflow: totalSales - totalExpenses,
        lowStockCount: inventories.filter(
          (inv) => inv.currentStock < inv.sku.minBranchStock
        ).length,
      },
    });
  } catch (error) {
    console.error("GET /api/ledger error:", error);
    return NextResponse.json(
      { error: "Gagal memuat buku besar dan stok cabang." },
      { status: 500 }
    );
  }
}
