'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Database,
  Sliders,
  Tag,
  CloudUpload,
  Shield,
  Wallet as WalletIcon,
  Info,
  Sun,
  Moon,
  Monitor,
  Check,
  CheckCircle2,
  Download,
  Upload,
  FileSpreadsheet,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { seedInitialDataIfNeeded } from '@/lib/db/seed';
import { ThemeMode } from '@/lib/stores/themeStore';
import { useWalletStore } from '@/lib/stores/walletStore';
import { useTransactionStore } from '@/lib/stores/transactionStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { Category, Transaction, TransactionType, Wallet } from '@/lib/types';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { confirmWithToast } from '@/lib/utils/confirmToast';
import { toISODateOnly } from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';

interface DesktopSettingsViewProps {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  wallets: Wallet[];
  transactions: Transaction[];
  categories: Category[];
  expenseCategories: Category[];
  incomeCategories: Category[];
  activeCatTab: TransactionType;
  setActiveCatTab: (tab: TransactionType) => void;
  txCountByCategory: Map<string, number>;
  isExporting: boolean;
  isImporting: boolean;
  onExportJson: () => void;
  onTriggerImport: () => void;
  onOpenCatModal: () => void;
  onDeleteCategory: (cat: Category) => void;
  onReloadCategories: () => Promise<void>;
}

type ActiveNav = 'preferences' | 'categories' | 'backup' | 'danger';

export function DesktopSettingsView({
  theme,
  setTheme,
  wallets,
  transactions,
  categories,
  expenseCategories,
  incomeCategories,
  activeCatTab,
  setActiveCatTab,
  txCountByCategory,
  isExporting,
  isImporting,
  onExportJson,
  onTriggerImport,
  onOpenCatModal,
  onDeleteCategory,
  onReloadCategories,
}: DesktopSettingsViewProps) {
  const { fetchWallets } = useWalletStore();
  const { fetchMonthlyData, currentMonth } = useTransactionStore();
  const { showToast } = useUIStore();

  const [activeNav, setActiveNav] = useState<ActiveNav>('preferences');
  const [dateFormatPref, setDateFormatPref] = useState('dd/MM/yyyy');
  const [weekStartPref, setWeekStartPref] = useState('monday');

  const displayedCategories =
    activeCatTab === 'expense' ? expenseCategories : incomeCategories;

  const scrollToSection = (nav: ActiveNav, elementId: string) => {
    setActiveNav(nav);
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleExportAllCSV = async () => {
    const allTxs = await db.transactions.orderBy('date').reverse().toArray();
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const walMap = new Map(wallets.map((w) => [w.id, w.name]));

    const header = ['Tanggal', 'Tipe', 'Kategori', 'Dompet', 'Nominal', 'Catatan'];
    const rows = allTxs.map((tx) => [
      tx.date,
      tx.type,
      `"${(catMap.get(tx.categoryId) || 'Umum').replace(/"/g, '""')}"`,
      `"${(walMap.get(tx.walletId) || 'Dompet').replace(/"/g, '""')}"`,
      tx.amount,
      `"${(tx.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nyatet-gan-semua-transaksi-${toISODateOnly()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Seluruh data transaksi berhasil diekspor ke CSV.', 'success');
  };

  const handleFactoryReset = () => {
    confirmWithToast({
      title: 'Reset Basis Data Lokal (Pabrik)',
      message:
        'Seluruh dompet, riwayat transaksi, target anggaran, dan kategori kustom akan dihapus permanen. Lanjutkan?',
      confirmLabel: 'Ya, Hapus Semua Data',
      cancelLabel: 'Batal',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await Promise.all([
            db.transactions.clear(),
            db.budgets.clear(),
            db.wallets.clear(),
            db.categories.clear(),
          ]);
          await seedInitialDataIfNeeded();
          await Promise.all([
            fetchWallets(),
            fetchMonthlyData(currentMonth),
            onReloadCategories(),
          ]);
          showToast('Basis data lokal berhasil di-reset ke pengaturan awal.', 'success');
        } catch {
          showToast('Gagal mereset basis data lokal.', 'error');
        }
      },
    });
  };

  const themeOptions: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: 'Terang (Aktif)', Icon: Sun },
    { value: 'dark', label: 'Gelap', Icon: Moon },
    { value: 'system', label: 'Ikuti Sistem', Icon: Monitor },
  ];

  return (
    <div className="hidden md:flex flex-col gap-6 w-full">
      {/* 1. Header Row */}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
              Sistem &amp; Keamanan Lokal
            </span>
            <span className="text-[11px] text-secondary font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              Zero-Server Sync
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">
            Pengaturan Akun &amp; Cadangan Data Lokal
          </h1>
          <p className="text-xs text-text-secondary mt-1 max-w-2xl">
            Konfigurasi preferensi aplikasi, kelola kategori transaksi, dan ekspor/impor data
            IndexedDB secara aman tanpa lalu lintas pelacak eksternal.
          </p>
        </div>

        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface border border-border shadow-xs shrink-0">
          <Database className="w-4 h-4 text-primary" />
          <div className="text-left leading-tight">
            <p className="text-[10px] text-text-muted">Status Storage</p>
            <p className="text-xs font-bold text-text-primary">IndexedDB • Aktif</p>
          </div>
        </div>
      </div>

      {/* 2. Two-Column Layout */}
      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Left Navigation Sidebar (3 cols) */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4 sticky top-32">
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-3 flex flex-col gap-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted px-2.5 py-1.5">
              Navigasi Pengaturan
            </p>

            <button
              type="button"
              onClick={() => scrollToSection('preferences', 'section-preferences')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                activeNav === 'preferences'
                  ? 'bg-[#0A66C2] text-white'
                  : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Preferensi &amp; Tampilan</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('categories', 'section-categories')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                activeNav === 'categories'
                  ? 'bg-[#0A66C2] text-white'
                  : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Manajemen Kategori</span>
              </span>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-md text-[10px] font-bold',
                  activeNav === 'categories'
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-alt text-text-secondary'
                )}
              >
                {categories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('backup', 'section-backup')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                activeNav === 'backup'
                  ? 'bg-[#0A66C2] text-white'
                  : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Cadangan &amp; Pemulihan</span>
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('danger', 'section-danger')}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left',
                activeNav === 'danger'
                  ? 'bg-[#0A66C2] text-white'
                  : 'text-text-secondary hover:bg-surface-alt hover:text-text-primary'
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Keamanan &amp; Reset Data</span>
              </span>
            </button>

            <Link
              href="/wallets"
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-text-secondary hover:bg-surface-alt hover:text-text-primary transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <WalletIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Manajemen Multi-Dompet</span>
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-surface-alt text-[10px] font-bold text-text-secondary">
                {wallets.length} Akun
              </span>
            </Link>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-text-muted">
              <span className="flex items-center gap-2 truncate">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>Tentang Nyatet Gan</span>
              </span>
              <span className="text-[10px] font-bold">v2.4</span>
            </div>
          </div>

          {/* Kapasitas IndexedDB Card */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="uppercase tracking-wider text-text-muted">
                Kapasitas IndexedDB
              </span>
              <span className="text-secondary">Aman</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-surface-alt overflow-hidden">
              <div className="h-full rounded-full bg-[#0A66C2] w-[8%]" />
            </div>
            <p className="text-[10px] text-text-secondary leading-relaxed">
              Penyimpanan browser lokal terisolasi. Tidak ada data finansial yang meninggalkan
              memori perangkat Anda.
            </p>
          </div>
        </div>

        {/* Right Main Sections (9 cols) */}
        <div className="col-span-12 lg:col-span-9 flex flex-col gap-6">
          {/* Section 1: Preferensi Tampilan & Regional */}
          <section
            id="section-preferences"
            className="bg-surface rounded-2xl border border-border/80 shadow-xs p-6 flex flex-col gap-5 scroll-mt-32"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-text-primary">
                  Preferensi Tampilan &amp; Regional
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Sesuaikan visualisasi, mata uang, kalender, dan mode antarmuka.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <label className="text-xs font-bold text-text-primary">Mode Tema Antarmuka</label>
              <div className="grid grid-cols-3 gap-3.5">
                {themeOptions.map((opt) => {
                  const isSelected = theme === opt.value;
                  const Icon = opt.Icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      className={cn(
                        'relative rounded-xl border p-3 flex flex-col items-center gap-2.5 transition-all cursor-pointer bg-surface',
                        isSelected
                          ? 'border-[#0A66C2] ring-2 ring-[#0A66C2]/15'
                          : 'border-border hover:border-primary/40'
                      )}
                    >
                      {isSelected && (
                        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0A66C2] text-white flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}

                      <div className="w-full h-14 rounded-lg border border-border/70 overflow-hidden flex items-center justify-center">
                        {opt.value === 'light' && (
                          <div className="w-full h-full bg-white flex items-center justify-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-[#0A66C2]" />
                            <span className="w-4 h-1.5 rounded-full bg-slate-200" />
                          </div>
                        )}
                        {opt.value === 'dark' && (
                          <div className="w-full h-full bg-[#111827] flex items-center justify-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-[#3B82F6]" />
                            <span className="w-4 h-1.5 rounded-full bg-slate-600" />
                          </div>
                        )}
                        {opt.value === 'system' && (
                          <div className="w-full h-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                            <Monitor className="w-5 h-5 text-text-secondary" />
                          </div>
                        )}
                      </div>

                      <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-primary" />
                        <span>{opt.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-text-primary">
                  Mata Uang Utama
                </label>
                <select
                  disabled
                  value="IDR"
                  className="rounded-xl border border-border bg-surface-alt/40 px-3 py-2 text-xs font-semibold text-text-primary"
                >
                  <option value="IDR">IDR (Rupiah Indonesia - Rp)</option>
                </select>
                <span className="text-[10px] text-text-muted">Format kalkulasi tabel</span>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-text-primary">Format Tanggal</label>
                <select
                  value={dateFormatPref}
                  onChange={(e) => setDateFormatPref(e.target.value)}
                  className="rounded-xl border border-border bg-surface-alt/40 px-3 py-2 text-xs font-semibold text-text-primary cursor-pointer"
                >
                  <option value="dd/MM/yyyy">DD/MM/YYYY (18/11/2026)</option>
                  <option value="d MMM yyyy">d MMM yyyy (18 Nov 2026)</option>
                </select>
                <span className="text-[10px] text-text-muted">Tampilan ledger mutasi</span>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-bold text-text-primary">
                  Awal Hari Kalender
                </label>
                <select
                  value={weekStartPref}
                  onChange={(e) => setWeekStartPref(e.target.value)}
                  className="rounded-xl border border-border bg-surface-alt/40 px-3 py-2 text-xs font-semibold text-text-primary cursor-pointer"
                >
                  <option value="monday">Hari Senin (Rekomendasi)</option>
                  <option value="sunday">Hari Minggu</option>
                </select>
                <span className="text-[10px] text-text-muted">Grid matriks pelacakan</span>
              </div>
            </div>
          </section>

          {/* Section 2: Cadangan & Pemulihan Data */}
          <section
            id="section-backup"
            className="bg-surface rounded-2xl border border-border/80 shadow-xs p-6 flex flex-col gap-5 scroll-mt-32"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <CloudUpload className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-text-primary">
                    Cadangan &amp; Pemulihan Data
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Cadangkan struktur database lokal ke drive fisik atau pulihkan file lama.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-950/40 text-primary text-[10px] font-bold shrink-0">
                <CheckCircle2 className="w-3 h-3" />
                <span>Validasi Skema JSON v2</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Export Backup Card */}
              <div className="rounded-xl border border-border/80 bg-surface-alt/25 p-4 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-primary" />
                      <span>Ekspor Backup Lengkap (.json)</span>
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-secondary text-[10px] font-bold">
                      Siap Unduh
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed mt-2">
                    Unduh seluruh riwayat transaksi, saldo dompet, dan target anggaran ke dalam file
                    backup `.json` di perangkat Anda.
                  </p>
                  <p className="text-[11px] font-semibold text-text-primary mt-2.5">
                    {transactions.length} Transaksi • {wallets.length} Dompet • {categories.length}{' '}
                    Kategori
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onExportJson}
                  disabled={isExporting}
                  className="w-full py-2 px-4 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExporting ? 'Mengekspor...' : 'Unduh File Backup (.json)'}</span>
                </button>
              </div>

              {/* Import Restore Card */}
              <div className="rounded-xl border border-border/80 bg-surface-alt/25 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-primary" />
                      <span>Pulihkan Data (Restore)</span>
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-surface border border-border text-text-muted text-[10px] font-semibold">
                      JSON Format
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed mt-2">
                    Impor file cadangan terdahulu untuk memulihkan database lokal browser saat ini.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onTriggerImport}
                  disabled={isImporting}
                  className="rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-surface p-3 flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-primary" />
                  <span className="text-[11px] font-bold text-text-primary">
                    {isImporting ? 'Memulihkan...' : 'Pilih file .json dari perangkat'}
                  </span>
                </button>
              </div>
            </div>

            {/* Spreadsheet Export Strip */}
            <div className="rounded-xl bg-surface-alt/40 border border-border/70 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-text-primary">
                    Ekspor Format Spreadsheet &amp; Laporan Akuntansi
                  </p>
                  <p className="text-[11px] text-text-secondary truncate">
                    Buka di Microsoft Excel, Google Spreadsheet, atau Numbers tanpa konversi manual.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportAllCSV}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-secondary" />
                <span>Ekspor CSV (.csv)</span>
              </button>
            </div>
          </section>

          {/* Section 3: Manajemen Kategori Transaksi */}
          <section
            id="section-categories"
            className="bg-surface rounded-2xl border border-border/80 shadow-xs p-6 flex flex-col gap-4 scroll-mt-32"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-text-primary">
                    Manajemen Kategori Transaksi
                  </h2>
                  <p className="text-[11px] text-text-secondary">
                    Kelompokkan pengeluaran dan pemasukan dengan ikon dan label kustom.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenCatModal}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Tambah Kategori Baru</span>
              </button>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-2 border-b border-border/70 pb-3">
              <button
                type="button"
                onClick={() => setActiveCatTab('expense')}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                  activeCatTab === 'expense'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-danger border border-rose-200 dark:border-rose-800/40'
                    : 'text-text-secondary hover:bg-surface-alt'
                )}
              >
                Kategori Pengeluaran ({expenseCategories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveCatTab('income')}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                  activeCatTab === 'income'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-secondary border border-emerald-200 dark:border-emerald-800/40'
                    : 'text-text-secondary hover:bg-surface-alt'
                )}
              >
                Kategori Pemasukan ({incomeCategories.length})
              </button>
            </div>

            {/* 4-Column Category Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {displayedCategories.map((cat) => {
                const count = txCountByCategory.get(cat.id) || 0;
                return (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-border/70 bg-surface-alt/25 p-3 flex items-center justify-between gap-2 hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryIcon
                        name={cat.icon || 'Tag'}
                        color={cat.color || '#0A66C2'}
                        size="sm"
                        className="rounded-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text-primary truncate">{cat.name}</p>
                        <p className="text-[10px] text-text-muted">{count} Transaksi</p>
                      </div>
                    </div>

                    {!cat.isDefault && (
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat)}
                        className="p-1.5 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer shrink-0"
                        title="Hapus Kategori"
                        aria-label={`Hapus ${cat.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 4: Zona Pengaturan Sensitif & Hapus Data */}
          <section
            id="section-danger"
            className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/15 p-6 flex flex-col gap-4 scroll-mt-32"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-danger flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-danger">
                  Zona Pengaturan Sensitif &amp; Hapus Data
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Tindakan berikut akan menghapus data permanen dari peramban dan tidak dapat
                  dibatalkan.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-surface border border-rose-200/80 dark:border-rose-900/40 p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-text-primary">
                    Reset Basis Data Lokal (Pabrik)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-danger text-[10px] font-bold">
                    Permanen
                  </span>
                </div>
                <p className="text-[11px] text-text-secondary mt-1">
                  Menghapus database akan membersihkan seluruh {wallets.length} dompet,{' '}
                  {transactions.length} riwayat mutasi bulan ini, dan pengaturan kategori kustom.
                </p>
              </div>

              <button
                type="button"
                onClick={handleFactoryReset}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-danger hover:bg-danger/90 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Seluruh Data</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
