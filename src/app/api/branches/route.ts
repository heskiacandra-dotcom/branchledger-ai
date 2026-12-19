import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const branches = await prisma.branch.findMany({
    orderBy: { code: "asc" },
    include: {
      _count: { select: { reports: true, restocks: true } },
    },
  });
  return NextResponse.json({ branches });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      name?: string;
      location?: string;
      managerName?: string;
      phone?: string;
    };

    const code = body.code?.trim().toUpperCase();
    const name = body.name?.trim();
    const location = body.location?.trim();
    const managerName = body.managerName?.trim();
    const phone = body.phone?.trim();

    if (!code || !name || !location || !managerName || !phone) {
      return NextResponse.json(
        { error: "Semua kolom cabang wajib diisi." },
        { status: 400 }
      );
    }

    const branch = await prisma.branch.create({
      data: { code, name, location, managerName, phone },
    });

    return NextResponse.json({ branch }, { status: 201 });
  } catch (error) {
    console.error("POST /api/branches error:", error);
    return NextResponse.json(
      { error: "Gagal menambah cabang (pastikan kode cabang unik)." },
      { status: 400 }
    );
  }
}
