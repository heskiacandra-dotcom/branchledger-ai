import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { reconcileCashflow, reconcileStockRow, type MasterSkuRecord } from "@/lib/reconcile";

interface EditedStockInput {
  id: string;
  stockStart: number;
  stockIn: number;
  stockSold: number;
  stockEnd: number;
  matchedSkuId?: string | null;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      action: "SAVE_DRAFT" | "APPROVE" | "HOLD";
      editedItems?: EditedStockInput[];
      editedCash?: {
        cashOpening: number;
        cashIn: number;
        cashOut: number;
        cashDeposit: number;
      };
    };

    const report = await prisma.dailyReport.findUnique({
      where: { id },
      include: {
        branch: true,
        stockItems: { include: { matchedSku: true } },
      },
    });

    if (!report) {
      return NextResponse.json({ error: "Laporan tidak ditemukan" }, { status: 404 });
    }

    // Apply owner's inline corrections if provided before finalizing
    let cashOpening = body.editedCash?.cashOpening ?? report.cashOpening;
    let cashIn = body.editedCash?.cashIn ?? report.cashIn;
    let cashOut = body.editedCash?.cashOut ?? report.cashOut;
    let cashDeposit = body.editedCash?.cashDeposit ?? report.cashDeposit;

    if (body.editedItems && body.editedItems.length > 0) {
      const allSkus = await prisma.masterSku.findMany();
      const skuMap = new Map(allSkus.map((s) => [s.id, s]));
      const invs = await prisma.branchInventory.findMany({
        where: { branchId: report.branchId },
      });
      const invMap = new Map(invs.map((i) => [i.skuId, i.currentStock]));

      for (const edit of body.editedItems) {
        const existing = report.stockItems.find((i) => i.id === edit.id);
        if (!existing) continue;

        const skuId = edit.matchedSkuId ?? existing.matchedSkuId;
        const dbSku = skuId ? skuMap.get(skuId) : undefined;
        const masterSku: MasterSkuRecord | null = dbSku
          ? {
              id: dbSku.id,
              skuCode: dbSku.skuCode,
              name: dbSku.name,
              aliases: JSON.parse(dbSku.aliasesJson) as string[],
              sellPrice: dbSku.sellPrice,
              costPrice: dbSku.costPrice,
              minBranchStock: dbSku.minBranchStock,
              warehouseStock: dbSku.warehouseStock,
            }
          : null;

        const prevEnd = masterSku ? (invMap.get(masterSku.id) ?? null) : null;
        const reconciled = reconcileStockRow(
          {
            rawName: existing.rawName,
            stockStart: edit.stockStart,
            stockIn: edit.stockIn,
            stockSold: edit.stockSold,
            stockEnd: edit.stockEnd,
            confidenceScore: 1.0, // Owner verified manually
          },
          masterSku,
          prevEnd
        );

        await prisma.reportStockItem.update({
          where: { id: existing.id },
          data: {
            matchedSkuId: reconciled.matchedSkuId,
            stockStart: reconciled.stockStart,
            stockIn: reconciled.stockIn,
            stockSold: reconciled.stockSold,
            stockEnd: reconciled.stockEnd,
            confidenceScore: 1.0,
            flagColor: reconciled.flagColor,
            issuesJson: JSON.stringify(reconciled.issues),
          },
        });
      }
    }

    const refreshedItems = await prisma.reportStockItem.findMany({
      where: { reportId: report.id },
      include: { matchedSku: true },
    });
    const totalExpectedSales = refreshedItems.reduce(
      (sum, item) => sum + item.stockSold * (item.matchedSku?.sellPrice ?? 0),
      0
    );
    const cashResult = reconcileCashflow(
      cashOpening,
      cashIn,
      cashOut,
      cashDeposit,
      totalExpectedSales
    );
    const discrepancyAmount =
      Math.abs(cashResult.stockCashDiff) + Math.abs(cashResult.cashMathDiff);

    if (body.action === "APPROVE") {
      await prisma.$transaction(async (tx) => {
        await tx.dailyReport.update({
          where: { id: report.id },
          data: {
            status: "APPROVED",
            cashOpening,
            cashIn,
            cashOut,
            cashDeposit,
            expectedDeposit: cashResult.expectedDeposit,
            totalExpectedSales,
            discrepancyAmount,
          },
        });

        // Update branch closing stock
        for (const item of refreshedItems) {
          if (item.matchedSkuId) {
            await tx.branchInventory.upsert({
              where: {
                branchId_skuId: {
                  branchId: report.branchId,
                  skuId: item.matchedSkuId,
                },
              },
              update: { currentStock: item.stockEnd },
              create: {
                branchId: report.branchId,
                skuId: item.matchedSkuId,
                currentStock: item.stockEnd,
              },
            });
          }
        }

        // Write official ledger entries if not already written
        const existingLedger = await tx.cashLedger.count({
          where: { reportId: report.id },
        });
        if (existingLedger === 0) {
          await tx.cashLedger.createMany({
            data: [
              {
                branchId: report.branchId,
                reportId: report.id,
                date: report.reportDate,
                type: "SALE",
                amount: cashIn,
                description: `Penjualan disetujui (${report.branch.name})`,
              },
              {
                branchId: report.branchId,
                reportId: report.id,
                date: report.reportDate,
                type: "EXPENSE",
                amount: cashOut,
                description: report.expenseNotes ?? "Operasional harian",
              },
              {
                branchId: report.branchId,
                reportId: report.id,
                date: report.reportDate,
                type: "DEPOSIT",
                amount: cashDeposit,
                description: `Setoran kas (${report.branch.name})`,
              },
            ],
          });
        }
      });
    } else if (body.action === "HOLD") {
      await prisma.dailyReport.update({
        where: { id: report.id },
        data: {
          status: "HELD",
          cashOpening,
          cashIn,
          cashOut,
          cashDeposit,
          expectedDeposit: cashResult.expectedDeposit,
          totalExpectedSales,
          discrepancyAmount,
        },
      });
    } else {
      await prisma.dailyReport.update({
        where: { id: report.id },
        data: {
          cashOpening,
          cashIn,
          cashOut,
          cashDeposit,
          expectedDeposit: cashResult.expectedDeposit,
          totalExpectedSales,
          discrepancyAmount,
        },
      });
    }

    const updated = await prisma.dailyReport.findUnique({
      where: { id: report.id },
      include: {
        branch: true,
        stockItems: { include: { matchedSku: true } },
        restockOrders: { include: { sku: true } },
      },
    });

    return NextResponse.json({ report: updated });
  } catch (error) {
    console.error("PATCH /api/reports/[id]/action error:", error);
    return NextResponse.json(
      { error: "Gagal memproses aksi laporan" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.cashLedger.deleteMany({ where: { reportId: id } });
    await prisma.restockOrder.deleteMany({ where: { reportId: id } });
    await prisma.dailyReport.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/reports/[id]/action error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus laporan" },
      { status: 500 }
    );
  }
}
