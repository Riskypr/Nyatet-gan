'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  Download,
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet as WalletIcon,
  Search,
  RotateCcw,
  Cloud,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  ArrowRightLeft,
} from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Transaction, Category, Wallet } from '@/lib/types';
import { FilterState } from '@/components/transactions/TransactionSearchBar';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { useUIStore } from '@/lib/stores/uiStore';
import { formatRupiah } from '@/lib/utils/currency';
import {
  formatDateDisplay,
  formatMonthYear,
  getPreviousMonth,
  getNextMonth,
  getCurrentMonth,
  toISODateOnly,
} from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';

interface DesktopTransactionsViewProps {
  filteredTransactions: Transaction[];
  categories: Category[];
  categoryMap: Map<string, Category>;
  wallets: Wallet[];
  walletMap: Map<string, Wallet>;
  currentMonth: string;
  onMonthChange: (month: string) => void;
  filters: FilterState;
  onFiltersChange: (next: FilterState) => void;
}

type SortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

function isTransferTx(tx: Transaction, cat?: Category): boolean {
  return Boolean(
    (tx.transferPairId && tx.toWalletId) ||
      cat?.name === 'Transfer Keluar' ||
      cat?.name === 'Transfer Masuk' ||
      (tx.type as string) === 'transfer'
  );
}

export function DesktopTransactionsView({
  filteredTransactions,
  categories,
  categoryMap,
  wallets,
  walletMap,
  currentMonth,
  onMonthChange,
  filters,
  onFiltersChange,
}: DesktopTransactionsViewProps) {
  const { openTransactionModal, openTransactionDetail, showToast } = useUIStore();

  const [sortBy, setSortBy] = useState<SortOption>('date_desc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);

  // Reset to page 1 when filters or sort change
  useEffect(() => {
    setCurrentPage(1);
  }, [filteredTransactions.length, sortBy, pageSize, currentMonth]);

  // Period label (e.g., 1 Nov 2026 - 30 Nov 2026)
  const periodLabel = useMemo(() => {
    if (filters.startDate || filters.endDate) {
      return `${filters.startDate ? formatDateDisplay(filters.startDate) : '...'} - ${filters.endDate ? formatDateDisplay(filters.endDate) : '...'}`;
    }
    try {
      const mStart = startOfMonth(parseISO(`${currentMonth}-01`));
      const mEnd = endOfMonth(mStart);
      return `${format(mStart, 'd MMM yyyy', { locale: idLocale })} - ${format(mEnd, 'd MMM yyyy', { locale: idLocale })}`;
    } catch {
      return formatMonthYear(currentMonth);
    }
  }, [currentMonth, filters.startDate, filters.endDate]);

  // Summary metrics (excluding internal transfers from income/expense totals)
  const summaryStats = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    filteredTransactions.forEach((tx) => {
      const cat = categoryMap.get(tx.categoryId);
      if (isTransferTx(tx, cat)) return;
      if (tx.type === 'income') {
        totalIncome += tx.amount;
        incomeCount += 1;
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount;
        expenseCount += 1;
      }
    });

    const net = totalIncome - totalExpense;
    const daysInMonth = (() => {
      try {
        const [y, m] = currentMonth.split('-').map(Number);
        return new Date(y, m, 0).getDate();
      } catch {
        return 30;
      }
    })();
    const dailyAvg = Math.round(totalExpense / Math.max(1, daysInMonth));
    const savingRatio = totalIncome > 0 ? Math.max(0, Math.round((net / totalIncome) * 1000) / 10) : 0;

    return { totalIncome, totalExpense, incomeCount, expenseCount, net, dailyAvg, savingRatio };
  }, [filteredTransactions, categoryMap, currentMonth]);

  // Sorted transactions
  const sortedTransactions = useMemo(() => {
    const copy = [...filteredTransactions];
    copy.sort((a, b) => {
      if (sortBy === 'date_desc') {
        const cmp = b.date.localeCompare(a.date);
        return cmp !== 0 ? cmp : (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (sortBy === 'date_asc') {
        const cmp = a.date.localeCompare(b.date);
        return cmp !== 0 ? cmp : (a.createdAt || '').localeCompare(b.createdAt || '');
      }
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      return a.amount - b.amount;
    });
    return copy;
  }, [filteredTransactions, sortBy]);

  const totalPages = Math.max(1, Math.ceil(sortedTransactions.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedTransactions = sortedTransactions.slice(startIdx, startIdx + pageSize);

  const handleResetFilters = () => {
    onFiltersChange({
      keyword: '',
      type: 'all',
      categoryId: '',
      walletId: '',
      startDate: '',
      endDate: '',
    });
    setSortBy('date_desc');
  };

  const handleExportCSV = () => {
    const header = ['Tanggal', 'Judul / Catatan', 'Kategori', 'Dompet', 'Tipe', 'Nominal'];
    const rows = sortedTransactions.map((tx) => {
      const cat = categoryMap.get(tx.categoryId);
      const w = walletMap.get(tx.walletId);
      const isTr = isTransferTx(tx, cat);
      const typeLabel = isTr ? 'Transfer' : tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran';
      return [
        tx.date,
        `"${(tx.note || cat?.name || '').replace(/"/g, '""')}"`,
        `"${(cat?.name || 'Umum').replace(/"/g, '""')}"`,
        `"${(w?.name || 'Dompet').replace(/"/g, '""')}"`,
        typeLabel,
        tx.amount,
      ];
    });
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nyatet-gan-transaksi-${currentMonth || toISODateOnly()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Riwayat transaksi berhasil diekspor ke CSV.', 'success');
  };

  return (
    <div className="hidden md:flex flex-col gap-5 w-full">
      {/* 1. Header Row */}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-extrabold uppercase tracking-wider">
              Modul Buku Kas
            </span>
            <span className="text-[11px] text-secondary font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              Sinkronisasi Instan
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">
            Daftar Transaksi &amp; Riwayat Mutasi
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Semua catatan pengeluaran, pemasukan, dan transfer dana yang tersimpan aman di
            IndexedDB peramban Anda.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Period Picker Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPeriodOpen((p) => !p)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>{periodLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
            </button>

            {isPeriodOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-surface border border-border shadow-xl p-3 z-40">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
                  <button
                    type="button"
                    onClick={() => onMonthChange(getPreviousMonth(currentMonth))}
                    className="p-1.5 rounded-lg hover:bg-surface-alt text-text-secondary cursor-pointer"
                    aria-label="Bulan Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold text-text-primary">
                    {formatMonthYear(currentMonth)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onMonthChange(getNextMonth(currentMonth))}
                    className="p-1.5 rounded-lg hover:bg-surface-alt text-text-secondary cursor-pointer"
                    aria-label="Bulan Berikutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onMonthChange(getCurrentMonth());
                    onFiltersChange({ ...filters, startDate: '', endDate: '' });
                    setIsPeriodOpen(false);
                  }}
                  className="w-full mt-2 py-1.5 px-3 rounded-lg bg-surface-alt hover:bg-primary/10 text-primary text-xs font-semibold cursor-pointer"
                >
                  Bulan Berjalan
                </button>
              </div>
            )}
          </div>

          {/* Export CSV */}
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-text-secondary" />
            <span>Unduh CSV / Excel</span>
          </button>

          {/* Add Transaction */}
          <button
            type="button"
            onClick={() => openTransactionModal('expense')}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Tambah Catatan Transaksi</span>
          </button>
        </div>
      </div>

      {/* 2. 3-Column Summary Cards */}
      <div className="grid grid-cols-12 gap-4">
        {/* Card 1: Total Pemasukan */}
        <div className="col-span-4 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Total Pemasukan
              </p>
              <p className="text-2xl lg:text-3xl font-extrabold text-secondary tracking-tight mt-1">
                {formatRupiah(summaryStats.totalIncome)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-surface-alt flex items-center justify-center text-text-primary shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-text-secondary">Akumulasi kas masuk</span>
            <span className="px-2 py-0.5 rounded-md bg-surface-alt font-bold text-text-primary">
              {summaryStats.incomeCount} Transaksi
            </span>
          </div>
        </div>

        {/* Card 2: Total Pengeluaran */}
        <div className="col-span-4 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4 relative overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Total Pengeluaran
              </p>
              <p className="text-2xl lg:text-3xl font-extrabold text-danger tracking-tight mt-1">
                {formatRupiah(summaryStats.totalExpense)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/30 flex items-center justify-center text-danger shrink-0">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-text-secondary">
              Rata-rata:{' '}
              <strong className="text-text-primary font-bold">
                {formatRupiah(summaryStats.dailyAvg)} / hari
              </strong>
            </span>
            <span className="px-2 py-0.5 rounded-md bg-surface-alt font-bold text-text-primary">
              {summaryStats.expenseCount} Transaksi
            </span>
          </div>
        </div>

        {/* Card 3: Surplus Mutasi Bersih */}
        <div
          className="col-span-4 hero-total-card rounded-2xl p-5 text-white shadow-md flex flex-col justify-between gap-4 relative overflow-hidden"
          style={{
            backgroundColor: '#0A66C2',
            backgroundImage: 'linear-gradient(135deg, #064E9C 0%, #0A66C2 55%, #0073B1 100%)',
          }}
        >
          <div className="flex items-start justify-between gap-2 relative z-10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/85">
                Surplus Mutasi Bersih
              </p>
              <p className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight mt-1">
                {summaryStats.net >= 0 ? '+' : '-'}
                {formatRupiah(Math.abs(summaryStats.net))}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-white shrink-0">
              <WalletIcon className="w-4 h-4" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] relative z-10">
            <span className="px-2.5 py-0.5 rounded-md bg-white/15 border border-white/20 font-semibold text-white">
              Rasio Tabung: {summaryStats.savingRatio}%
            </span>
            <span className="font-semibold text-white/90">
              {summaryStats.net > 0
                ? 'Kondisi Prima'
                : summaryStats.net === 0
                  ? 'Seimbang'
                  : 'Perlu Kontrol'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Filter Toolbar */}
      <div className="bg-surface rounded-2xl border border-border/80 shadow-xs px-4 py-3 flex items-center gap-2.5 flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.keyword}
            onChange={(e) => onFiltersChange({ ...filters, keyword: e.target.value })}
            placeholder="Cari transaksi berdasarkan catatan, nominal, atau kategori..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/70 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary"
          />
        </div>

        {/* Tipe */}
        <select
          value={filters.type}
          onChange={(e) =>
            onFiltersChange({ ...filters, type: e.target.value as FilterState['type'] })
          }
          className="px-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/70 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer"
          aria-label="Filter Tipe"
        >
          <option value="all">Tipe: Semua Tipe</option>
          <option value="expense">Tipe: Pengeluaran</option>
          <option value="income">Tipe: Pemasukan</option>
        </select>

        {/* Kategori */}
        <select
          value={filters.categoryId}
          onChange={(e) => onFiltersChange({ ...filters, categoryId: e.target.value })}
          className="px-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/70 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer max-w-[175px]"
          aria-label="Filter Kategori"
        >
          <option value="">Kategori: Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {/* Dompet */}
        <select
          value={filters.walletId}
          onChange={(e) => onFiltersChange({ ...filters, walletId: e.target.value })}
          className="px-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/70 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer max-w-[165px]"
          aria-label="Filter Dompet"
        >
          <option value="">Dompet: Semua Dompet</option>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>

        {/* Urutan */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          className="px-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/70 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer"
          aria-label="Urutan"
        >
          <option value="date_desc">Urutan: Terbaru ke Terlama</option>
          <option value="date_asc">Urutan: Terlama ke Terbaru</option>
          <option value="amount_desc">Urutan: Nominal Terbesar</option>
          <option value="amount_asc">Urutan: Nominal Terkecil</option>
        </select>

        {/* Reset */}
        <button
          type="button"
          onClick={handleResetFilters}
          title="Reset Filter"
          aria-label="Reset Filter"
          className="w-8 h-8 rounded-xl border border-border/70 bg-surface-alt/40 hover:bg-surface-alt flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 4. Data Table Card */}
      <div className="bg-surface rounded-2xl border border-border/80 shadow-xs overflow-hidden">
        {paginatedTransactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-alt/40 border-b border-border/70 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  <th className="py-3 pl-5 pr-3">Tanggal &amp; Waktu</th>
                  <th className="py-3 px-3">Transaksi &amp; Keterangan</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Sumber Dompet</th>
                  <th className="py-3 px-3">Tipe</th>
                  <th className="py-3 px-3 text-right">Nominal</th>
                  <th className="py-3 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-xs">
                {paginatedTransactions.map((tx) => {
                  const cat = categoryMap.get(tx.categoryId);
                  const w = walletMap.get(tx.walletId);
                  const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
                  const isTr = isTransferTx(tx, cat);
                  const isIncome = tx.type === 'income';
                  const title =
                    tx.note?.trim() || cat?.name || (isIncome ? 'Pemasukan' : 'Pengeluaran');

                  let dateStr = tx.date;
                  let timeStr = '';
                  try {
                    dateStr = format(parseISO(tx.date), 'd MMM yyyy', { locale: idLocale });
                    if (tx.createdAt) {
                      timeStr = format(parseISO(tx.createdAt), 'HH:mm') + ' WIB';
                    }
                  } catch {
                    // ignore
                  }

                  return (
                    <tr
                      key={tx.id}
                      onClick={() => openTransactionDetail(tx)}
                      className="hover:bg-surface-alt/50 transition-colors cursor-pointer"
                    >
                      {/* Tanggal & Waktu */}
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <p className="font-bold text-text-primary">{dateStr}</p>
                        {timeStr && <p className="text-[10px] text-text-muted">{timeStr}</p>}
                      </td>

                      {/* Transaksi & Keterangan */}
                      <td className="py-3.5 px-3 max-w-[300px]">
                        <div className="flex items-center gap-3 min-w-0">
                          <CategoryIcon
                            name={cat?.icon || (isIncome ? 'Coins' : 'Tag')}
                            color={cat?.color || (isIncome ? '#057642' : '#0A66C2')}
                            size="sm"
                            className="rounded-xl shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-text-primary truncate">{title}</p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {cat?.name || 'Umum'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Kategori */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-lg bg-surface-alt border border-border/60 text-[11px] font-semibold text-primary">
                          {isTr ? 'Pindah Dana' : cat?.name || 'Umum'}
                        </span>
                      </td>

                      {/* Sumber Dompet */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isTr && toW ? (
                          <span className="text-[11px] font-semibold text-text-primary">
                            {w?.name || 'Asal'} <span className="text-text-muted">→</span>{' '}
                            <span className="text-primary">{toW.name}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-primary">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: w?.color || '#0A66C2' }}
                            />
                            <span>{w?.name || 'Dompet'}</span>
                          </span>
                        )}
                      </td>

                      {/* Tipe */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isTr ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/40 text-primary text-[10px] font-bold">
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Transfer</span>
                          </span>
                        ) : isIncome ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-secondary text-[10px] font-bold">
                            <ArrowUp className="w-3 h-3" />
                            <span>Pemasukan</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-danger text-[10px] font-bold">
                            <ArrowDown className="w-3 h-3" />
                            <span>Pengeluaran</span>
                          </span>
                        )}
                      </td>

                      {/* Nominal */}
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={cn(
                            'text-xs font-extrabold tracking-tight',
                            isTr
                              ? 'text-primary'
                              : isIncome
                                ? 'text-secondary'
                                : 'text-danger'
                          )}
                        >
                          {isTr ? '' : isIncome ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 text-secondary text-[10px] font-semibold">
                          <Cloud className="w-3 h-3" />
                          <span>IndexedDB</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center flex flex-col items-center gap-2">
            <p className="text-sm font-bold text-text-primary">
              Belum ada transaksi yang sesuai
            </p>
            <p className="text-xs text-text-secondary">
              Ubah filter pencarian atau tambahkan catatan transaksi baru.
            </p>
            <button
              type="button"
              onClick={() => openTransactionModal('expense')}
              className="mt-2 px-4 py-2 rounded-xl bg-[#0A66C2] text-white text-xs font-bold hover:bg-[#0958A8] transition-colors cursor-pointer"
            >
              + Tambah Catatan Transaksi
            </button>
          </div>
        )}

        {/* Pagination Footer */}
        {sortedTransactions.length > 0 && (
          <div className="px-5 py-3.5 border-t border-border/70 flex items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-3 text-text-secondary">
              <span>
                Menampilkan{' '}
                <strong className="text-text-primary">
                  {startIdx + 1} - {Math.min(startIdx + pageSize, sortedTransactions.length)}
                </strong>{' '}
                dari <strong className="text-text-primary">{sortedTransactions.length}</strong>{' '}
                transaksi
              </span>
              <span className="flex items-center gap-1.5">
                <span>Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg border border-border bg-surface text-xs font-bold text-text-primary cursor-pointer"
                  aria-label="Jumlah per halaman"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <span>per halaman</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-alt disabled:opacity-40 text-xs font-semibold text-text-secondary cursor-pointer disabled:cursor-not-allowed"
              >
                Sebelumnya
              </button>

              {Array.from({ length: Math.min(totalPages, 5) }, (_, idx) => idx + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    'w-7 h-7 rounded-lg text-xs font-bold transition-colors cursor-pointer',
                    safePage === page
                      ? 'bg-[#0A66C2] text-white'
                      : 'border border-border bg-surface hover:bg-surface-alt text-text-primary'
                  )}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-border bg-surface hover:bg-surface-alt disabled:opacity-40 text-xs font-semibold text-text-primary cursor-pointer disabled:cursor-not-allowed"
              >
                Selanjutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
