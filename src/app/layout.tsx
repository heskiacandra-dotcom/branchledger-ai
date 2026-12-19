import type { Metadata } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const ibmMono = IBM_Plex_Mono({
  variable: "--font-ibm-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "BranchLedger AI: Konsolidasi Keuangan & Stok Multi-Cabang",
  description:
    "Konsolidasi laporan tulisan tangan cabang UMKM ke pembukuan pusat, validasi silang stok vs kas, dan restock otomatis dengan kendali pemilik.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${ibmMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#ECEEF2] text-[#181A1A]">
        <Navbar />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
