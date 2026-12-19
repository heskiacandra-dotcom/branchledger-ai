import { NextRequest, NextResponse } from "next/server";
import { runBranchReportAgent } from "@/lib/ai/agent";
import type { SampleKey } from "@/lib/ai/samples";
import { saveUploadedReportImage } from "@/lib/storage";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      branchId?: string;
      reportDate?: string;
      imageUrl?: string;
      imageBase64?: string;
      mimeType?: string;
      sampleKey?: SampleKey;
    };

    if (!body.branchId || (!body.imageUrl && !body.imageBase64)) {
      return NextResponse.json(
        { error: "branchId dan foto laporan wajib diisi." },
        { status: 400 }
      );
    }

    let persistedImageUrl = body.imageUrl ?? "";
    if (body.imageBase64 && body.mimeType && !body.sampleKey) {
      persistedImageUrl = await saveUploadedReportImage(
        body.imageBase64,
        body.mimeType
      );
    }

    const report = await runBranchReportAgent({
      branchId: body.branchId,
      reportDate: body.reportDate,
      imageUrl: persistedImageUrl,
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
