"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Boxes,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  UploadCloud,
  X,
} from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navItems = [
    { href: "/", label: "Pusat Verifikasi", icon: LayoutDashboard },
    { href: "/branch", label: "Portal Cabang", icon: UploadCloud },
    { href: "/ledger", label: "Buku Besar & Stok", icon: BookOpen },
    { href: "/master", label: "Master & Gudang", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E3DED4] bg-white">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Original Brand Mark */}
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-3 rounded-xl pr-2"
        >
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F5257] font-mono text-sm font-bold text-[#F5F3EE]"
          >
            BL
          </span>
          <div className="leading-tight">
            <span className="block text-base font-extrabold tracking-tight text-[#14191F]">
              BranchLedger<span className="text-[#C85A32]"> AI</span>
            </span>
            <span className="block text-[11px] font-medium text-[#56606B]">
              Konsolidasi Keuangan &amp; Stok UMKM
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition ${
                  active
                    ? "bg-[#0F5257]/10 text-[#0F5257]"
                    : "text-[#56606B] hover:bg-[#F5F3EE] hover:text-[#14191F]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <a
            href="/api/export/excel"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F5257] px-4 text-xs font-semibold text-white transition hover:bg-[#0B3D41]"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Export Master .xlsx</span>
          </a>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          onClick={() => setMobileOpen((o) => !o)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E3DED4] text-[#14191F] lg:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <nav
          id="mobile-nav"
          aria-label="Navigasi seluler"
          className="border-t border-[#E3DED4] bg-white px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3.5 text-sm font-semibold ${
                    active
                      ? "bg-[#0F5257]/10 text-[#0F5257]"
                      : "text-[#14191F] hover:bg-[#F5F3EE]"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <a
              href="/api/export/excel"
              onClick={() => setMobileOpen(false)}
              className="mt-1 flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0F5257] px-4 text-sm font-semibold text-white"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Export Master Excel (.xlsx)</span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
