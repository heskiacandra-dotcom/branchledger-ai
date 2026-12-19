"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Boxes,
  FileSpreadsheet,
  LayoutGrid,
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
    { href: "/", label: "Dashboard", icon: LayoutGrid },
    { href: "/branch", label: "Portal Cabang", icon: UploadCloud },
    { href: "/ledger", label: "Buku Besar", icon: BookOpen },
    { href: "/master", label: "Master & Gudang", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E5EB]/80 bg-[#ECEEF2]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Left: Minimalist Geometric Brand */}
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg border-[2.5px] border-[#181A1A] bg-white text-xs font-extrabold text-[#181A1A]"
          >
            B
          </span>
          <span className="text-lg font-bold tracking-tight text-[#181A1A]">
            BranchLedger<span className="text-[#7C3AED]">.</span>
          </span>
        </Link>

        {/* Center: Floating Segmented Pill Navigation (Reference-inspired) */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 rounded-2xl bg-white/75 p-1.5 shadow-[0_2px_12px_rgba(24,26,26,0.04)] ring-1 ring-[#E2E5EB] lg:flex"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                  active
                    ? "bg-[#181A1A] text-white shadow-sm"
                    : "text-[#646970] hover:bg-white hover:text-[#181A1A]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Action & Owner Profile Chip */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <a
            href="/api/export/excel"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 text-xs font-semibold text-[#181A1A] shadow-[0_2px_10px_rgba(24,26,26,0.04)] ring-1 ring-[#E2E5EB] transition hover:bg-[#181A1A] hover:text-white"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>Export .xlsx</span>
          </a>

          <div className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white/80 px-3 py-1.5 ring-1 ring-[#E2E5EB]">
            <div
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#AF6EFF]/25 text-xs font-bold text-[#6D28D9]"
            >
              OW
            </div>
            <div className="leading-tight">
              <span className="block text-xs font-bold text-[#181A1A]">
                Pemilik Pusat
              </span>
              <span className="block text-[10px] text-[#646970]">
                Admin UMKM
              </span>
            </div>
          </div>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          onClick={() => setMobileOpen((o) => !o)}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white text-[#181A1A] ring-1 ring-[#E2E5EB] lg:hidden"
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
          className="border-t border-[#E2E5EB] bg-white px-4 py-3 lg:hidden"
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
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold ${
                    active
                      ? "bg-[#181A1A] text-white"
                      : "text-[#181A1A] hover:bg-[#ECEEF2]"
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
              className="mt-1 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-4 text-sm font-semibold text-white"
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
