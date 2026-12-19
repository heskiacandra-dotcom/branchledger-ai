import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const [branches, reports] = await Promise.all([
      prisma.branch.findMany({ orderBy: { code: "asc" } }),
      prisma.dailyReport.findMany({
        orderBy: { reportDate: "desc" },
        include: {
          branch: true,
          stockItems: { include: { matchedSku: true } },
        },
      }),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "BranchLedger AI";
    workbook.created = new Date();

    // Sheet 1: Rekap Gabungan Pusat
    const summarySheet = workbook.addWorksheet("Rekap Gabungan Pusat");
    summarySheet.columns = [
      { header: "Kode Cabang", key: "code", width: 14 },
      { header: "Nama Cabang", key: "name", width: 24 },
      { header: "Laporan Masuk", key: "totalReports", width: 15 },
      { header: "Disetujui (Approved)", key: "approvedReports", width: 20 },
      { header: "Total Pemasukan (Rp)", key: "totalCashIn", width: 22 },
      { header: "Total Pengeluaran (Rp)", key: "totalCashOut", width: 22 },
      { header: "Total Setoran (Rp)", key: "totalDeposit", width: 22 },
      { header: "Selisih Tertangkap (Rp)", key: "totalDiscrepancy", width: 24 },
    ];
    summarySheet.getRow(1).font = { bold: true };

    for (const branch of branches) {
      const bReports = reports.filter((r) => r.branchId === branch.id);
      const approved = bReports.filter((r) => r.status === "APPROVED");
      summarySheet.addRow({
        code: branch.code,
        name: branch.name,
        totalReports: bReports.length,
        approvedReports: approved.length,
        totalCashIn: approved.reduce((s, r) => s + r.cashIn, 0),
        totalCashOut: approved.reduce((s, r) => s + r.cashOut, 0),
        totalDeposit: approved.reduce((s, r) => s + r.cashDeposit, 0),
        totalDiscrepancy: bReports.reduce((s, r) => s + r.discrepancyAmount, 0),
      });
    }

    // Per-branch sheets
    for (const branch of branches) {
      const sheet = workbook.addWorksheet(branch.name.slice(0, 31));
      sheet.columns = [
        { header: "Tanggal", key: "date", width: 14 },
        { header: "Status", key: "status", width: 16 },
        { header: "Kode SKU", key: "skuCode", width: 14 },
        { header: "Nama Produk Baku", key: "skuName", width: 26 },
        { header: "Tulisan Asli", key: "rawName", width: 18 },
        { header: "Stok Awal", key: "stockStart", width: 12 },
        { header: "Masuk", key: "stockIn", width: 10 },
        { header: "Terjual", key: "stockSold", width: 10 },
        { header: "Sisa Akhir", key: "stockEnd", width: 12 },
        { header: "Flag", key: "flagColor", width: 10 },
      ];
      sheet.getRow(1).font = { bold: true };

      const bReports = reports.filter((r) => r.branchId === branch.id);
      for (const rep of bReports) {
        for (const item of rep.stockItems) {
          sheet.addRow({
            date: rep.reportDate.toISOString().slice(0, 10),
            status: rep.status,
            skuCode: item.matchedSku?.skuCode ?? "-",
            skuName: item.matchedSku?.name ?? item.rawName,
            rawName: item.rawName,
            stockStart: item.stockStart,
            stockIn: item.stockIn,
            stockSold: item.stockSold,
            stockEnd: item.stockEnd,
            flagColor: item.flagColor,
          });
        }
      }
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="BranchLedger-Master-Rekap.xlsx"`,
      },
    });
  } catch (error) {
    console.error("GET /api/export/excel error:", error);
    return NextResponse.json(
      { error: "Gagal membuat file Excel" },
      { status: 500 }
    );
  }
}
