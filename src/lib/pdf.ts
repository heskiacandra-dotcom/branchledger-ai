import { jsPDF } from "jspdf";

export interface SuratJalanPayload {
  suratJalanCode: string;
  branchName: string;
  branchLocation: string;
  managerName: string;
  skuCode: string;
  skuName: string;
  qty: number;
  createdAt: string;
}

export function downloadSuratJalanPdf(data: SuratJalanPayload) {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text("SURAT JALAN PENGIRIMAN STOK (RESTOCK)", 14, 22);

  doc.setFontSize(10);
  doc.text("BranchLedger AI — Gudang Pusat Konsolidasi UMKM", 14, 29);
  doc.line(14, 33, 196, 33);

  doc.setFontSize(11);
  doc.text(`No. Surat Jalan : ${data.suratJalanCode}`, 14, 43);
  doc.text(`Tanggal Terbit  : ${new Date(data.createdAt).toLocaleDateString("id-ID")}`, 14, 50);
  doc.text(`Tujuan Cabang   : ${data.branchName}`, 14, 57);
  doc.text(`Alamat          : ${data.branchLocation}`, 14, 64);
  doc.text(`Penerima (Ka.Cab): ${data.managerName}`, 14, 71);

  doc.line(14, 78, 196, 78);
  doc.setFontSize(11);
  doc.text("Kode SKU", 14, 86);
  doc.text("Nama Produk", 55, 86);
  doc.text("Jumlah Kirim", 150, 86);
  doc.line(14, 90, 196, 90);

  doc.text(data.skuCode, 14, 99);
  doc.text(data.skuName, 55, 99);
  doc.text(`${data.qty} unit`, 150, 99);
  doc.line(14, 106, 196, 106);

  doc.setFontSize(10);
  doc.text("Disetujui Oleh (Pusat),", 14, 130);
  doc.text("Diterima Oleh (Cabang),", 140, 130);
  doc.text("______________________", 14, 155);
  doc.text("______________________", 140, 155);

  doc.save(`${data.suratJalanCode}.pdf`);
}
