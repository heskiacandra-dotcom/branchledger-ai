import { NextRequest, NextResponse } from "next/server";
import { runBranchReportAgent } from "@/lib/ai/agent";
import type { SampleKey } from "@/lib/ai/samples";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      branchId?: string;
      imageUrl?: string;
      imageBase64?: string;
      mimeType?: string;
      sampleKey?: SampleKey;
    };

    if (!body.branchId || !body.imageUrl) {
      return NextResponse.json(
        { error: "branchId dan imageUrl wajib diisi." },
        { status: 400 }
      );
    }

    const report = await runBranchReportAgent({
      branchId: body.branchId,
      imageUrl: body.imageUrl,
      imageBase64: body.imageBase64,
      mimeType: body.mimeType,
      sampleKey: body.sampleKey,
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal menganalisis laporan.";
    console.error("POST /api/reports/analyze error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
