import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const BRANCHES = [
  {
    code: "SMG-01",
    name: "Cabang Semarang",
    location: "Jl. Pandanaran No. 45, Semarang",
    managerName: "Budi Santoso",
    phone: "0812-3456-7801",
  },
  {
    code: "SLO-02",
    name: "Cabang Solo",
    location: "Jl. Slamet Riyadi No. 112, Surakarta",
    managerName: "Siti Aminah",
    phone: "0812-3456-7802",
  },
  {
    code: "YOG-03",
    name: "Cabang Yogyakarta",
    location: "Jl. Kaliurang Km 6, Sleman, Yogyakarta",
    managerName: "Andi Wijaya",
    phone: "0812-3456-7803",
  },
];

const MASTER_SKUS = [
  {
    skuCode: "BRS-5KG",
    name: "Beras Premium 5kg",
    aliases: ["Beras 5kg", "Brs Prem 5", "Beras P 5kg"],
    sellPrice: 75000,
    costPrice: 64000,
    minBranchStock: 10,
    warehouseStock: 120,
  },
  {
    skuCode: "MYK-2L",
    name: "Minyak Goreng 2L",
    aliases: ["Mnyk Grg 2L", "MG 2L", "Minyak 2L"],
    sellPrice: 36000,
    costPrice: 31000,
    minBranchStock: 15,
    warehouseStock: 150,
  },
  {
    skuCode: "GUL-1KG",
    name: "Gula Pasir 1kg",
    aliases: ["Gula P. 1kg", "Gula 1kg", "GP 1kg"],
    sellPrice: 18000,
    costPrice: 15000,
    minBranchStock: 20,
    warehouseStock: 200,
  },
  {
    skuCode: "TLR-1KG",
    name: "Telur Ayam 1kg",
    aliases: ["Telur 1kg", "Tlr Ayam", "Telor 1kg"],
    sellPrice: 28000,
    costPrice: 24000,
    minBranchStock: 12,
    warehouseStock: 80,
  },
  {
    skuCode: "TPG-1KG",
    name: "Tepung Terigu 1kg",
    aliases: ["Terigu 1kg", "Tpg Trg", "Terigu"],
    sellPrice: 14000,
    costPrice: 11000,
    minBranchStock: 15,
    warehouseStock: 100,
  },
  {
    skuCode: "MIE-DUS",
    name: "Mie Instan Goreng (1 Dus)",
    aliases: ["Mie Grg Dus", "Indomie Dus", "Mie 1 Dus"],
    sellPrice: 115000,
    costPrice: 102000,
    minBranchStock: 8,
    warehouseStock: 60,
  },
  {
    skuCode: "KCP-600",
    name: "Kecap Manis 600ml",
    aliases: ["Kecap 600ml", "Kcp Mns", "Kecap Bsr"],
    sellPrice: 22000,
    costPrice: 18000,
    minBranchStock: 10,
    warehouseStock: 90,
  },
  {
    skuCode: "KOP-200",
    name: "Kopi Bubuk 200g",
    aliases: ["Kopi 200g", "Kopi Bpk", "Kp Bubuk"],
    sellPrice: 25000,
    costPrice: 20000,
    minBranchStock: 10,
    warehouseStock: 85,
  },
  {
    skuCode: "TEH-BOX",
    name: "Teh Celup (Box 25)",
    aliases: ["Teh Box", "Teh Celup", "Teh 25"],
    sellPrice: 10000,
    costPrice: 7500,
    minBranchStock: 15,
    warehouseStock: 140,
  },
  {
    skuCode: "SUS-KLG",
    name: "Susu Kental Manis (Kaleng)",
    aliases: ["SKM Klg", "Susu Klg", "SKM"],
    sellPrice: 13000,
    costPrice: 10500,
    minBranchStock: 15,
    warehouseStock: 110,
  },
  {
    skuCode: "GRM-500",
    name: "Garam Dapur 500g",
    aliases: ["Garam 500g", "Grm Halus", "Garam"],
    sellPrice: 5000,
    costPrice: 3500,
    minBranchStock: 20,
    warehouseStock: 200,
  },
  {
    skuCode: "SAB-900",
    name: "Sabun Cuci Bubuk 900g",
    aliases: ["Detergen 900", "Sabun Cuci", "Rinso 900"],
    sellPrice: 24000,
    costPrice: 19500,
    minBranchStock: 10,
    warehouseStock: 75,
  },
];

async function main() {
  console.log("Seeding BranchLedger AI database...");

  // Upsert branches
  const branchRecords = [];
  for (const b of BRANCHES) {
    const rec = await prisma.branch.upsert({
      where: { code: b.code },
      update: b,
      create: b,
    });
    branchRecords.push(rec);
  }

  // Upsert Master SKUs
  const skuRecords = [];
  for (const s of MASTER_SKUS) {
    const rec = await prisma.masterSku.upsert({
      where: { skuCode: s.skuCode },
      update: {
        name: s.name,
        aliasesJson: JSON.stringify(s.aliases),
        sellPrice: s.sellPrice,
        costPrice: s.costPrice,
        minBranchStock: s.minBranchStock,
        warehouseStock: s.warehouseStock,
      },
      create: {
        skuCode: s.skuCode,
        name: s.name,
        aliasesJson: JSON.stringify(s.aliases),
        sellPrice: s.sellPrice,
        costPrice: s.costPrice,
        minBranchStock: s.minBranchStock,
        warehouseStock: s.warehouseStock,
      },
    });
    skuRecords.push(rec);
  }

  // Initial branch inventory aligned with yesterday's closing stock
  const initialStockByBranch: Record<string, Record<string, number>> = {
    "SMG-01": {
      "BRS-5KG": 25,
      "MYK-2L": 30,
      "GUL-1KG": 40,
      "TLR-1KG": 20,
      "MIE-DUS": 15,
    },
    "SLO-02": {
      "BRS-5KG": 20,
      "MYK-2L": 30,
      "GUL-1KG": 30,
      "KOP-200": 20,
    },
    "YOG-03": {
      "MYK-2L": 20,
      "KOP-200": 15,
      "GUL-1KG": 30,
      "SUS-KLG": 25,
    },
  };

  for (const branch of branchRecords) {
    const stockMap = initialStockByBranch[branch.code] ?? {};
    for (const sku of skuRecords) {
      const qty = stockMap[sku.skuCode] ?? 25;
      await prisma.branchInventory.upsert({
        where: { branchId_skuId: { branchId: branch.id, skuId: sku.id } },
        update: { currentStock: qty },
        create: { branchId: branch.id, skuId: sku.id, currentStock: qty },
      });
    }
  }

  // Seed 7 days of historical CashLedger entries for anomaly baseline
  const existingLedgerCount = await prisma.cashLedger.count();
  if (existingLedgerCount === 0) {
    const today = new Date();
    const dailyBaseline: Record<string, { sale: number; expense: number }> = {
      "SMG-01": { sale: 2200000, expense: 55000 },
      "SLO-02": { sale: 1600000, expense: 40000 },
      "YOG-03": { sale: 1250000, expense: 50000 },
    };

    for (const branch of branchRecords) {
      const base = dailyBaseline[branch.code];
      for (let d = 7; d >= 1; d--) {
        const date = new Date(today);
        date.setDate(today.getDate() - d);
        const variance = 1 + ((d % 3) - 1) * 0.08;
        const saleAmt = Math.round(base.sale * variance);
        const expAmt = Math.round(base.expense * variance);

        await prisma.cashLedger.createMany({
          data: [
            {
              branchId: branch.id,
              date,
              type: "SALE",
              amount: saleAmt,
              description: `Penjualan harian historis H-${d}`,
            },
            {
              branchId: branch.id,
              date,
              type: "EXPENSE",
              amount: expAmt,
              description: `Operasional harian historis H-${d}`,
            },
          ],
        });
      }
    }
  }

  console.log("Seed complete: 3 branches, 12 Master SKUs, 7-day ledger history.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
