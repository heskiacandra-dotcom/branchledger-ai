import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const skus = await prisma.masterSku.findMany({
    orderBy: { skuCode: "asc" },
  });
  return NextResponse.json({
    skus: skus.map((s) => ({
      ...s,
      aliases: JSON.parse(s.aliasesJson) as string[],
    })),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      skuCode?: string;
      name?: string;
      aliases?: string[];
      sellPrice?: number;
      costPrice?: number;
      minBranchStock?: number;
      warehouseStock?: number;
    };

    const skuCode = body.skuCode?.trim().toUpperCase();
    const name = body.name?.trim();
    if (!skuCode || !name) {
      return NextResponse.json(
        { error: "Kode SKU dan nama produk wajib diisi." },
        { status: 400 }
      );
    }

    const sellPrice = Math.max(0, Math.round(Number(body.sellPrice) || 0));
    const costPrice = Math.max(0, Math.round(Number(body.costPrice) || 0));
    const minBranchStock = Math.max(0, Math.round(Number(body.minBranchStock) || 0));
    const warehouseStock = Math.max(0, Math.round(Number(body.warehouseStock) || 0));
    const aliases = (body.aliases ?? [])
      .map((a) => a.trim())
      .filter(Boolean);

    const created = await prisma.masterSku.create({
      data: {
        skuCode,
        name,
        aliasesJson: JSON.stringify(aliases),
        sellPrice,
        costPrice,
        minBranchStock,
        warehouseStock,
      },
    });

    return NextResponse.json(
      {
        sku: {
          ...created,
          aliases,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/skus error:", error);
    return NextResponse.json(
      { error: "Gagal menambah Master SKU (pastikan kode SKU unik)." },
      { status: 400 }
    );
  }
}
