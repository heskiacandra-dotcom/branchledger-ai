import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      aliases?: string[];
      sellPrice?: number;
      costPrice?: number;
      minBranchStock?: number;
      warehouseStock?: number;
      warehouseDelta?: number;
    };

    const existing = await prisma.masterSku.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Master SKU tidak ditemukan." },
        { status: 404 }
      );
    }

    const nextWarehouseStock =
      typeof body.warehouseDelta === "number"
        ? Math.max(0, existing.warehouseStock + Math.round(body.warehouseDelta))
        : typeof body.warehouseStock === "number"
          ? Math.max(0, Math.round(body.warehouseStock))
          : existing.warehouseStock;

    const updated = await prisma.masterSku.update({
      where: { id },
      data: {
        name: body.name?.trim() || existing.name,
        aliasesJson: body.aliases
          ? JSON.stringify(body.aliases.map((a) => a.trim()).filter(Boolean))
          : existing.aliasesJson,
        sellPrice:
          typeof body.sellPrice === "number"
            ? Math.max(0, Math.round(body.sellPrice))
            : existing.sellPrice,
        costPrice:
          typeof body.costPrice === "number"
            ? Math.max(0, Math.round(body.costPrice))
            : existing.costPrice,
        minBranchStock:
          typeof body.minBranchStock === "number"
            ? Math.max(0, Math.round(body.minBranchStock))
            : existing.minBranchStock,
        warehouseStock: nextWarehouseStock,
      },
    });

    return NextResponse.json({
      sku: {
        ...updated,
        aliases: JSON.parse(updated.aliasesJson) as string[],
      },
    });
  } catch (error) {
    console.error("PATCH /api/skus/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui Master SKU." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.branchInventory.deleteMany({ where: { skuId: id } });
    await prisma.restockOrder.deleteMany({ where: { skuId: id } });
    await prisma.reportStockItem.updateMany({
      where: { matchedSkuId: id },
      data: { matchedSkuId: null },
    });
    await prisma.masterSku.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/skus/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus Master SKU." },
      { status: 400 }
    );
  }
}
