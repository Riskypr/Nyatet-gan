'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ReceiptText,
  Wallet,
  Target,
  PieChart,
  Settings,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bell,
  Plus,
  ArrowRightLeft,
} from 'lucide-react';
import { useTransactionStore } from '@/lib/stores/transactionStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { DesktopHeaderSearch } from '@/components/search/DesktopHeaderSearch';
import { cn } from '@/lib/utils/cn';
import {
  formatMonthYear,
  formatMonthYearShort,
  getPreviousMonth,
  getNextMonth,
  getCurrentMonth,
} from '@/lib/utils/date';

const NAV_LINKS = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Transaksi & Mutasi', href: '/transactions', icon: ReceiptText },
  { label: 'Dompet & Rekening', href: '/wallets', icon: Wallet },
  { label: 'Target Anggaran', href: '/budget', icon: Target },
  { label: 'Analitik & Laporan', href: '/reports', icon: PieChart },
  { label: 'Pengaturan & Backup', href: '/settings', icon: Settings },
];

export function DesktopHeader() {
  const pathname = usePathname();
  const { currentMonth, setCurrentMonth } = useTransactionStore();
  const { openTransactionModal, openTransferModal, showToast } = useUIStore();

  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);
  const monthMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (monthMenuRef.current && !monthMenuRef.current.contains(e.target as Node)) {
        setIsMonthMenuOpen(false);
      }
    }
    if (isMonthMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isMonthMenuOpen]);

  return (
    <div className="hidden md:block sticky top-0 z-50 w-full shadow-xs">
      {/* Tier 1: Dark Navy Top Bar */}
      <div className="bg-[#0B2545] dark:bg-[#0D1829] text-white border-b border-white/10">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand + Search */}
          <div className="flex items-center gap-5 min-w-0 flex-1">
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center overflow-hidden shadow-xs group-hover:scale-105 transition-transform">
                <img src="/Logo.png" alt="Nyatet Gan" className="w-full h-full object-cover" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm tracking-tight text-white">
                    Nyatet Gan
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-sky-400/20 border border-sky-400/30 text-[9px] font-bold tracking-wider text-sky-300 uppercase leading-none">
                    SAAS
                  </span>
                </div>
                <p className="text-[11px] text-slate-300/80 leading-tight">
                  Pencatatan Keuangan Pribadi
                </p>
              </div>
            </Link>

            {/* Quick Search Bar */}
            <DesktopHeaderSearch />
          </div>

          {/* Right: Status, Month Picker, Bell, + Transaksi Baru, Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Local Storage Status Pill */}
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/8 border border-white/12 text-[11px] font-medium text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Penyimpanan Lokal Aktif (IndexedDB)</span>
            </div>

            {/* Month Dropdown */}
            <div className="relative" ref={monthMenuRef}>
              <button
                type="button"
                onClick={() => setIsMonthMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-sky-300" />
                <span className="whitespace-nowrap">{formatMonthYearShort(currentMonth)}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
              </button>

              {isMonthMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-surface border border-border shadow-xl p-3 text-text-primary z-50">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
                    <button
                      type="button"
                      onClick={() => setCurrentMonth(getPreviousMonth(currentMonth))}
                      className="p-1.5 rounded-lg hover:bg-surface-alt text-text-secondary hover:text-text-primary cursor-pointer"
                      aria-label="Bulan Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-bold text-text-primary">
                      {formatMonthYear(currentMonth)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentMonth(getNextMonth(currentMonth))}
                      className="p-1.5 rounded-lg hover:bg-surface-alt text-text-secondary hover:text-text-primary cursor-pointer"
                      aria-label="Bulan Berikutnya"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentMonth(getCurrentMonth());
                      setIsMonthMenuOpen(false);
                    }}
                    className="w-full mt-2 py-1.5 px-3 rounded-lg bg-surface-alt hover:bg-primary/10 text-primary text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Kembali ke Bulan Ini
                  </button>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <button
              type="button"
              onClick={() =>
                showToast('Semua catatan keuangan tersinkron aman secara lokal di perangkat Anda.', 'info')
              }
              className="relative w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              title="Status Penyimpanan"
              aria-label="Notifikasi"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-rose-400" />
            </button>

            {/* Primary CTA: + Transaksi Baru */}
            <button
              type="button"
              onClick={() => openTransactionModal('expense')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A66C2] hover:bg-[#1275D8] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.75]" />
              <span>Transaksi Baru</span>
            </button>

            {/* User Profile Pill */}
            <Link
              href="/settings"
              className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-white/10 transition-colors"
              title="Pengaturan & Backup"
            >
              <div className="w-8 h-8 rounded-full bg-[#1C4E88] border border-white/20 flex items-center justify-center text-xs font-bold text-white shrink-0">
                UN
              </div>
              <div className="hidden lg:block text-left leading-tight">
                <p className="text-xs font-bold text-white whitespace-nowrap">User Nyatet</p>
                <p className="text-[10px] text-emerald-300 flex items-center gap-1 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Offline Ready
                </p>
              </div>
            </Link>
          </div>
        </div>
      </div>

      {/* Tier 2: Sub-Navigation Bar */}
      <div className="bg-surface border-b border-border/80">
        <div className="max-w-[1280px] mx-auto px-6 h-12 flex items-center justify-between gap-4">
          <nav className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {NAV_LINKS.map((link) => {
              const isActive = pathname === link.href;
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap',
                    isActive
                      ? 'bg-[#0A66C2] text-white font-semibold shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-alt font-medium'
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-white' : 'text-text-muted')} />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openTransferModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface hover:bg-surface-alt text-text-primary text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
              <span>Transfer Antar Dompet</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </div>
  );
}
