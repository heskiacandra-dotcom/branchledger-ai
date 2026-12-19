import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { qty?: number };

    const order = await prisma.restockOrder.findUnique({
      where: { id },
      include: { branch: true, sku: true },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Order restock tidak ditemukan" },
        { status: 404 }
      );
    }

    if (order.status === "APPROVED") {
      return NextResponse.json({ order });
    }

    const sendQty = body.qty && body.qty > 0 ? body.qty : order.qty;
    if (order.sku.warehouseStock < sendQty) {
      return NextResponse.json(
        {
          error: `Stok Gudang Pusat (${order.sku.warehouseStock}) tidak mencukupi untuk kirim ${sendQty}.`,
        },
        { status: 400 }
      );
    }

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const suratJalanCode = `SJ-${dateTag}-${order.id.slice(-4).toUpperCase()}`;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.masterSku.update({
        where: { id: order.skuId },
        data: { warehouseStock: { decrement: sendQty } },
      });

      return tx.restockOrder.update({
        where: { id: order.id },
        data: {
          qty: sendQty,
          status: "APPROVED",
          suratJalanCode,
        },
        include: { branch: true, sku: true },
      });
    });

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error("POST /api/restocks/[id]/approve error:", error);
    return NextResponse.json(
      { error: "Gagal menyetujui restock" },
      { status: 500 }
    );
  }
}
