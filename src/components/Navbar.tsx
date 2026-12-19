"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Boxes,
  FileSpreadsheet,
  Menu,
  ShieldCheck,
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
    { href: "/", label: "Verifikasi", icon: ShieldCheck },
    { href: "/branch", label: "Portal Cabang", icon: UploadCloud },
    { href: "/ledger", label: "Buku Besar & Stok", icon: BookOpen },
    { href: "/master", label: "Master & Gudang", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-3 rounded-lg pr-2"
        >
          <div
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#164E3B] font-display text-base font-bold tracking-tight text-[#F6F4EF]"
          >
            BL
          </div>
          <div>
            <span className="block font-display text-lg font-semibold leading-tight tracking-tight text-[#1A1D1A]">
              BranchLedger AI
            </span>
            <span className="block text-xs text-[#52574F]">
              Pembukuan Pusat &amp; Stok Multi-Cabang
            </span>
          </div>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-1.5 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${
                  active
                    ? "bg-[#164E3B]/10 text-[#164E3B] ring-1 ring-inset ring-[#164E3B]/25"
                    : "text-[#52574F] hover:bg-[#F6F4EF] hover:text-[#1A1D1A]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="mx-1.5 h-6 w-px bg-[#E5E0D5]" aria-hidden="true" />

          <a
            href="/api/export/excel"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#164E3B] px-4 text-sm font-semibold text-white transition hover:bg-[#113D2E]"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Export .xlsx</span>
          </a>
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          onClick={() => setMobileOpen((o) => !o)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E5E0D5] text-[#1A1D1A] transition hover:bg-[#F6F4EF] lg:hidden"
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
          className="border-t border-[#E5E0D5] bg-white px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-2">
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
                      ? "bg-[#164E3B]/10 text-[#164E3B]"
                      : "text-[#1A1D1A] hover:bg-[#F6F4EF]"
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
              className="mt-1 flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#164E3B] px-4 text-sm font-semibold text-white hover:bg-[#113D2E]"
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
