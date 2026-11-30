'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import {
  Printer,
  FileSpreadsheet,
  ArrowDown,
  ArrowUp,
  Wallet as WalletIcon,
  PieChart as PieIcon,
  TrendingUp,
  TrendingDown,
  SlidersHorizontal,
  CheckCircle2,
  Info,
  Landmark,
  Smartphone,
  Banknote,
  Calendar,
} from 'lucide-react';
import { format, parseISO, subMonths, startOfMonth, endOfMonth, startOfYear, endOfYear } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { transactionService } from '@/lib/services/transactionService';
import { categoryService } from '@/lib/services/categoryService';
import { useUIStore } from '@/lib/stores/uiStore';
import {
  Category,
  ExpenseByCategorySummary,
  MonthlySummary,
  Transaction,
  Wallet,
} from '@/lib/types';
import { formatRupiah, formatCompactNumber } from '@/lib/utils/currency';
import {
  formatMonthYear,
  formatMonthYearShort,
  getPreviousMonth,
  getWeeksForMonth,
  toISODateOnly,
} from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';

interface DesktopReportsViewProps {
  currentMonth: string;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  prevSummary: MonthlySummary | null;
  expenseByCategory: ExpenseByCategorySummary[];
  transactions: Transaction[];
  wallets: Wallet[];
  categories: Map<string, Category>;
  isDark: boolean;
}

type RangePreset = 'month' | '3months' | 'year';

const DONUT_COLORS = ['#0A66C2', '#38BDF8', '#057642', '#E7A33E', '#7C3AED', '#56687A'];

export function DesktopReportsView({
  currentMonth,
  totalIncome,
  totalExpense,
  netSavings,
  prevSummary,
  expenseByCategory,
  transactions,
  wallets,
  categories,
  isDark,
}: DesktopReportsViewProps) {
  const { showToast } = useUIStore();
  const [rangePreset, setRangePreset] = useState<RangePreset>('month');

  // Range-specific aggregated data (null = use props / current month)
  const [rangeData, setRangeData] = useState<{
    totalIncome: number;
    totalExpense: number;
    netSavings: number;
    expenseByCategory: ExpenseByCategorySummary[];
    transactions: Transaction[];
    label: string;
  } | null>(null);
  const [rangeLoading, setRangeLoading] = useState(false);

  useEffect(() => {
    if (rangePreset === 'month') {
      setRangeData(null);
      setRangeLoading(false);
      return;
    }

    let cancelled = false;
    setRangeLoading(true);

    const fetchRange = async () => {
      let startDate: string;
      let endDate: string;
      let label: string;

      if (rangePreset === '3months') {
        // Last 3 months including current
        const anchor = parseISO(`${currentMonth}-01`);
        const start = startOfMonth(subMonths(anchor, 2));
        const end = endOfMonth(anchor);
        startDate = format(start, 'yyyy-MM-dd');
        endDate = format(end, 'yyyy-MM-dd');
        label = `${format(start, 'MMM', { locale: idLocale })} – ${format(end, 'MMM yyyy', { locale: idLocale })}`;
      } else {
        // Full year of currentMonth's year
        const year = parseInt(currentMonth.split('-')[0], 10);
        const anchor = new Date(year, 0, 1);
        startDate = format(startOfYear(anchor), 'yyyy-MM-dd');
        endDate = format(endOfYear(anchor), 'yyyy-MM-dd');
        label = `Tahun ${year}`;
      }

      const txs = await transactionService.filter({ startDate, endDate });

      let calcIncome = 0;
      let calcExpense = 0;
      const categoryAmountMap = new Map<string, { amount: number; count: number }>();

      for (const tx of txs) {
        const isInternalTransfer = Boolean(tx.transferPairId && tx.toWalletId);
        if (isInternalTransfer) continue;

        if (tx.type === 'income') {
          calcIncome += tx.amount;
        } else if (tx.type === 'expense') {
          calcExpense += tx.amount;
          const existing = categoryAmountMap.get(tx.categoryId) || { amount: 0, count: 0 };
          existing.amount += tx.amount;
          existing.count += 1;
          categoryAmountMap.set(tx.categoryId, existing);
        }
      }

      const calcNet = calcIncome - calcExpense;

      // Build expenseByCategory from aggregated data
      const expCats = await categoryService.getAll('expense');
      const catLookup = new Map(expCats.map((c) => [c.id, c]));
      const calcExpenseByCategory: ExpenseByCategorySummary[] = [];
      categoryAmountMap.forEach((val, catId) => {
        const cat = catLookup.get(catId);
        const percentage = calcExpense > 0 ? Math.round((val.amount / calcExpense) * 100) : 0;
        calcExpenseByCategory.push({
          categoryId: catId,
          categoryName: cat?.name || 'Kategori Lain',
          categoryIcon: cat?.icon || 'Tag',
          color: cat?.color || '#A8562D',
          totalAmount: val.amount,
          percentage,
          count: val.count,
        });
      });
      calcExpenseByCategory.sort((a, b) => b.totalAmount - a.totalAmount);

      if (!cancelled) {
        setRangeData({
          totalIncome: calcIncome,
          totalExpense: calcExpense,
          netSavings: calcNet,
          expenseByCategory: calcExpenseByCategory,
          transactions: txs,
          label,
        });
        setRangeLoading(false);
      }
    };

    fetchRange().catch(() => {
      if (!cancelled) setRangeLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [rangePreset, currentMonth, transactions]);

  // Display values: use rangeData when a non-month preset is active
  const displayIncome = rangeData?.totalIncome ?? totalIncome;
  const displayExpense = rangeData?.totalExpense ?? totalExpense;
  const displayNet = rangeData?.netSavings ?? netSavings;
  const displayTransactions = rangeData?.transactions ?? transactions;
  const displayExpenseByCat = rangeData?.expenseByCategory ?? expenseByCategory;
  const displayLabel = rangeData?.label ?? formatMonthYear(currentMonth);

  const [comparativeRows, setComparativeRows] = useState<
    Array<{
      monthKey: string;
      label: string;
      income: number;
      expense: number;
      net: number;
      savingRate: number;
    }>
  >([]);

  // Load 3-month comparative data
  useEffect(() => {
    const m1 = getPreviousMonth(getPreviousMonth(currentMonth));
    const m2 = getPreviousMonth(currentMonth);
    const m3 = currentMonth;

    Promise.all([
      transactionService.getMonthlySummary(m1),
      transactionService.getMonthlySummary(m2),
      transactionService.getMonthlySummary(m3),
    ]).then(([s1, s2, s3]) => {
      const list = [
        { key: m1, s: s1 },
        { key: m2, s: s2 },
        { key: m3, s: s3 },
      ].map(({ key, s }) => {
        const inc = s?.totalIncome || 0;
        const exp = s?.totalExpense || 0;
        const net = inc - exp;
        const rate = inc > 0 ? Math.round((net / inc) * 1000) / 10 : 0;
        return {
          monthKey: key,
          label: formatMonthYear(key),
          income: inc,
          expense: exp,
          net,
          savingRate: rate,
        };
      });
      setComparativeRows(list);
    });
  }, [currentMonth, transactions]);

  const savingsRate = useMemo(
    () => (displayIncome > 0 ? Math.round((displayNet / displayIncome) * 1000) / 10 : 0),
    [displayIncome, displayNet]
  );

  // Month-over-month deltas (only meaningful for single-month view)
  const incomeDeltaPct = useMemo(() => {
    if (rangePreset !== 'month') return null;
    const prev = prevSummary?.totalIncome || 0;
    if (prev <= 0) return null;
    return (((displayIncome - prev) / prev) * 100).toFixed(1);
  }, [displayIncome, prevSummary, rangePreset]);

  const expenseDeltaPct = useMemo(() => {
    if (rangePreset !== 'month') return null;
    const prev = prevSummary?.totalExpense || 0;
    if (prev <= 0) return null;
    return (((displayExpense - prev) / prev) * 100).toFixed(1);
  }, [displayExpense, prevSummary, rangePreset]);

  // Weekly / Monthly Timeline Bars for Tren Arus Kas
  const timelineBars = useMemo(() => {
    const nonTransferTxs = displayTransactions.filter((tx) => {
      const cat = categories.get(tx.categoryId);
      const isTr =
        (tx.transferPairId && tx.toWalletId) ||
        cat?.name === 'Transfer Keluar' ||
        cat?.name === 'Transfer Masuk';
      return !isTr;
    });

    if (rangePreset === 'month') {
      const weeks = getWeeksForMonth(currentMonth).filter((w) => w.id !== 'all');
      const bars = weeks.map((w, idx) => {
        let inc = 0;
        let exp = 0;
        nonTransferTxs.forEach((tx) => {
          if (tx.date >= w.startDate && tx.date <= w.endDate) {
            if (tx.type === 'income') inc += tx.amount;
            else if (tx.type === 'expense') exp += tx.amount;
          }
        });
        return {
          id: w.id,
          label: `M${idx + 1} (${w.startDay}-${w.endDay})`,
          income: inc,
          expense: exp,
        };
      });

      const maxVal = Math.max(...bars.flatMap((b) => [b.income, b.expense]), 1);
      return { bars, maxVal };
    }

    // Monthly buckets for '3months' or 'year'
    const monthKeys: string[] = [];
    if (rangePreset === '3months') {
      monthKeys.push(
        getPreviousMonth(getPreviousMonth(currentMonth)),
        getPreviousMonth(currentMonth),
        currentMonth
      );
    } else {
      const year = currentMonth.split('-')[0];
      for (let m = 1; m <= 12; m++) {
        monthKeys.push(`${year}-${String(m).padStart(2, '0')}`);
      }
    }

    const bars = monthKeys.map((mk) => {
      let inc = 0;
      let exp = 0;
      nonTransferTxs.forEach((tx) => {
        if (tx.date.startsWith(mk)) {
          if (tx.type === 'income') inc += tx.amount;
          else if (tx.type === 'expense') exp += tx.amount;
        }
      });
      let shortLabel = mk;
      try {
        shortLabel = format(parseISO(`${mk}-01`), rangePreset === '3months' ? 'MMM yyyy' : 'MMM', {
          locale: idLocale,
        });
      } catch {
        // ignore
      }
      return {
        id: mk,
        label: shortLabel,
        income: inc,
        expense: exp,
      };
    });

    const maxVal = Math.max(...bars.flatMap((b) => [b.income, b.expense]), 1);
    return { bars, maxVal };
  }, [currentMonth, displayTransactions, categories, rangePreset]);

  // Highlight biggest income/expense event for the insight banner
  const highlightEvent = useMemo(() => {
    const nonTransferTxs = displayTransactions.filter((tx) => {
      const cat = categories.get(tx.categoryId);
      return !(
        (tx.transferPairId && tx.toWalletId) ||
        cat?.name === 'Transfer Keluar' ||
        cat?.name === 'Transfer Masuk'
      );
    });
    const topIncome = nonTransferTxs
      .filter((t) => t.type === 'income')
      .sort((a, b) => b.amount - a.amount)[0];
    if (topIncome) {
      let d = topIncome.date;
      try {
        d = format(parseISO(topIncome.date), 'd MMMM', { locale: idLocale });
      } catch {
        // ignore
      }
      return {
        text: `Pemasukan terbesar diterima pada ${d} sebesar ${formatRupiah(topIncome.amount)}`,
        sub: topIncome.note || categories.get(topIncome.categoryId)?.name || '',
      };
    }
    const topExp = nonTransferTxs
      .filter((t) => t.type === 'expense')
      .sort((a, b) => b.amount - a.amount)[0];
    if (topExp) {
      let d = topExp.date;
      try {
        d = format(parseISO(topExp.date), 'd MMMM', { locale: idLocale });
      } catch {
        // ignore
      }
      return {
        text: `Pengeluaran terbesar tercatat pada ${d} sebesar ${formatRupiah(topExp.amount)}`,
        sub: topExp.note || categories.get(topExp.categoryId)?.name || '',
      };
    }
    return null;
  }, [displayTransactions, categories]);

  // Wallet usage analysis (based on expense transactions)
  const walletAnalytics = useMemo(() => {
    const expenseTxs = displayTransactions.filter((tx) => {
      const cat = categories.get(tx.categoryId);
      const isTr =
        (tx.transferPairId && tx.toWalletId) ||
        cat?.name === 'Transfer Keluar' ||
        cat?.name === 'Transfer Masuk';
      return tx.type === 'expense' && !isTr;
    });

    const totalTxCount = expenseTxs.length;
    const totalVol = expenseTxs.reduce((s, t) => s + t.amount, 0);

    return wallets
      .map((w) => {
        const wTxs = expenseTxs.filter((t) => t.walletId === w.id);
        const count = wTxs.length;
        const amount = wTxs.reduce((s, t) => s + t.amount, 0);
        const freqPct = totalTxCount > 0 ? Math.round((count / totalTxCount) * 100) : 0;
        const volPct = totalVol > 0 ? Math.round((amount / totalVol) * 100) : 0;
        const avg = count > 0 ? Math.round(amount / count) : 0;

        const lower = w.name.toLowerCase();
        const isBank =
          w.icon === 'CreditCard' ||
          lower.includes('bank') ||
          lower.includes('bca') ||
          lower.includes('rekening');
        const isEwallet =
          w.icon === 'Smartphone' ||
          lower.includes('gopay') ||
          lower.includes('ovo') ||
          lower.includes('dana') ||
          lower.includes('e-wallet');

        return {
          wallet: w,
          count,
          amount,
          freqPct,
          volPct,
          avg,
          typeLabel: isBank
            ? 'Bank Transfer & Debit'
            : isEwallet
              ? 'Dompet Digital'
              : 'Dompet Fisik',
          roleBadge: isBank ? 'Utama' : isEwallet ? 'Harian' : 'Konvensional',
          Icon: isBank ? Landmark : isEwallet ? Smartphone : Banknote,
          intensityLabel:
            volPct >= 50 ? 'Mayoritas Nilai' : freqPct >= 40 ? 'Tinggi' : 'Terkendali',
        };
      })
      .slice(0, 3);
  }, [wallets, displayTransactions, categories]);

  const handleExportCSV = () => {
    const header = ['Kategori', 'Total Pengeluaran', 'Persentase', 'Jumlah Transaksi'];
    const rows = displayExpenseByCat.map((c) => [
      `"${c.categoryName.replace(/"/g, '""')}"`,
      c.totalAmount,
      `${c.percentage}%`,
      c.count,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      rangePreset === 'month'
        ? currentMonth || toISODateOnly()
        : rangePreset === '3months'
          ? `${currentMonth}-3bulan`
          : `tahun-${currentMonth.split('-')[0]}`;
    link.setAttribute('download', `nyatet-gan-laporan-${suffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Laporan berhasil diekspor ke CSV.', 'success');
  };

  return (
    <div className="hidden md:flex flex-col gap-6 w-full">
      {/* 1. Header Row */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-primary mb-1.5">
            <span>Laporan Finansial Mandiri</span>
          </div>
          <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">
            Laporan Keuangan &amp; Analisis Tren Kas
          </h1>
          <p className="text-xs text-text-secondary mt-1 max-w-2xl">
            Evaluasi performa finansial, tren pengeluaran bulanan, dan rasio tabungan pribadi Anda.
          </p>
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          {/* Period Preset Pills */}
          <div className="flex items-center bg-surface border border-border rounded-xl p-1 text-xs shadow-xs">
            <button
              type="button"
              onClick={() => setRangePreset('month')}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                rangePreset === 'month'
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              Bulan Ini ({formatMonthYearShort(currentMonth)})
            </button>
            <button
              type="button"
              onClick={() => setRangePreset('3months')}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                rangePreset === '3months'
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              3 Bulan Terakhir
            </button>
            <button
              type="button"
              onClick={() => setRangePreset('year')}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                rangePreset === 'year'
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              )}
            >
              Tahun {currentMonth.split('-')[0]}
            </button>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-text-secondary" />
              <span>Cetak PDF Laporan</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-secondary" />
              <span>Ekspor Spreadsheet (CSV)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top 4-Column KPI Row */}
      <div className={cn('grid grid-cols-12 gap-4 transition-opacity', rangeLoading && 'opacity-60')}>
        {/* Card 1: Total Pemasukan */}
        <div className="col-span-3 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">Total Pemasukan</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-secondary flex items-center justify-center">
              <ArrowDown className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-text-primary tracking-tight">
            {formatRupiah(displayIncome)}
          </p>
          <p className="text-[11px] font-semibold text-secondary flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            <span>
              {incomeDeltaPct !== null
                ? `${Number(incomeDeltaPct) >= 0 ? '+' : ''}${incomeDeltaPct}% vs bulan lalu`
                : rangePreset === 'month'
                  ? 'Periode berjalan'
                  : displayLabel}
            </span>
          </p>
        </div>

        {/* Card 2: Total Pengeluaran */}
        <div className="col-span-3 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">Total Pengeluaran</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-danger flex items-center justify-center">
              <ArrowUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-text-primary tracking-tight">
            {formatRupiah(displayExpense)}
          </p>
          <p
            className={cn(
              'text-[11px] font-semibold flex items-center gap-1',
              expenseDeltaPct !== null && Number(expenseDeltaPct) <= 0
                ? 'text-secondary'
                : 'text-danger'
            )}
          >
            <TrendingDown className="w-3 h-3" />
            <span>
              {expenseDeltaPct !== null
                ? `${Number(expenseDeltaPct) <= 0 ? '' : '+'}${expenseDeltaPct}% vs bulan lalu`
                : rangePreset === 'month'
                  ? 'Periode berjalan'
                  : displayLabel}
            </span>
          </p>
        </div>

        {/* Card 3: Arus Kas Bersih (Net) */}
        <div
          className="col-span-3 hero-total-card rounded-2xl p-5 text-white shadow-md flex flex-col justify-between gap-3"
          style={{
            backgroundColor: '#0A66C2',
            backgroundImage: 'linear-gradient(135deg, #064E9C 0%, #0A66C2 55%, #0073B1 100%)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/90">Arus Kas Bersih (Net)</span>
            <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center text-white">
              <WalletIcon className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-white tracking-tight">
            {displayNet >= 0 ? '+' : '-'}
            {formatRupiah(Math.abs(displayNet))}
          </p>
          <p className="text-[11px] font-semibold text-sky-200 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>{displayNet >= 0 ? 'Surplus Arus Kas Aman' : 'Defisit Arus Kas'}</span>
          </p>
        </div>

        {/* Card 4: Rasio Menabung */}
        <div className="col-span-3 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">Rasio Menabung</span>
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <PieIcon className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-text-primary">{savingsRate}%</span>
            <span
              className={cn(
                'px-2 py-0.5 rounded-full text-[10px] font-bold',
                savingsRate >= 30
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-secondary'
                  : savingsRate >= 10
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-warning'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-danger'
              )}
            >
              {savingsRate >= 30 ? 'Sangat Baik' : savingsRate >= 10 ? 'Cukup' : 'Rendah'}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <div className="w-full h-1.5 rounded-full bg-surface-alt overflow-hidden">
              <div
                className="h-full rounded-full bg-secondary transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(0, savingsRate))}%` }}
              />
            </div>
            <span className="text-[10px] text-text-muted">Target minimum: 50.0%</span>
          </div>
        </div>
      </div>

      {/* 3. Middle Two-Column Charts */}
      <div className="grid grid-cols-12 gap-5 items-stretch">
        {/* Left: Tren Arus Kas Harian / Mingguan (7 cols) */}
        <div className="col-span-12 lg:col-span-7 min-w-0 overflow-hidden bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary capitalize">
                Tren Arus Kas ({displayLabel})
              </h3>
              <p className="text-[11px] text-text-secondary">
                Volatilitas pemasukan dan pengeluaran {rangePreset === 'month' ? 'per periode mingguan' : 'per periode bulanan'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-text-secondary shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-secondary" />
                Pemasukan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                Pengeluaran
              </span>
            </div>
          </div>

          {/* Bar Chart */}
          <div
            className={cn(
              'flex items-end justify-between h-44 pt-7 pb-2 px-1 border-b border-border/60',
              rangePreset === 'year' ? 'gap-1' : 'gap-4 px-2'
            )}
          >
            {timelineBars.bars.map((bar) => {
              const incH = Math.round((bar.income / timelineBars.maxVal) * 110);
              const expH = Math.round((bar.expense / timelineBars.maxVal) * 110);
              const isCompact = rangePreset === 'year';
              return (
                <div
                  key={bar.id}
                  className="flex-1 min-w-0 flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className={cn('flex items-end h-[120px]', isCompact ? 'gap-0.5' : 'gap-1.5')}>
                    {/* Income Bar */}
                    <div className="relative group flex flex-col items-center gap-1">
                      {bar.income > 0 && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md bg-secondary text-white text-[9px] font-bold whitespace-nowrap',
                            isCompact &&
                              'absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 pointer-events-none z-10 shadow-xs transition-opacity'
                          )}
                        >
                          +{formatCompactNumber(bar.income)}
                        </span>
                      )}
                      <div
                        className={cn(
                          'rounded-t-md bg-secondary transition-all duration-500',
                          isCompact ? 'w-2.5' : 'w-4'
                        )}
                        style={{ height: `${Math.max(bar.income > 0 ? 8 : 3, incH)}px` }}
                        title={`Pemasukan: ${formatRupiah(bar.income)}`}
                      />
                    </div>
                    {/* Expense Bar */}
                    <div className="relative group flex flex-col items-center gap-1">
                      {bar.expense > 0 && (
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-primary text-[9px] font-bold whitespace-nowrap',
                            isCompact &&
                              'absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 pointer-events-none z-10 shadow-xs transition-opacity'
                          )}
                        >
                          -{formatCompactNumber(bar.expense)}
                        </span>
                      )}
                      <div
                        className={cn(
                          'rounded-t-md bg-[#38BDF8] transition-all duration-500',
                          isCompact ? 'w-2.5' : 'w-4'
                        )}
                        style={{ height: `${Math.max(bar.expense > 0 ? 8 : 3, expH)}px` }}
                        title={`Pengeluaran: ${formatRupiah(bar.expense)}`}
                      />
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-text-muted truncate max-w-full">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Bottom Highlight Box */}
          <div className="rounded-xl bg-surface-alt/50 border border-border/60 px-3.5 py-2.5 flex items-center justify-between gap-3 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-primary shrink-0" />
              <p className="text-text-secondary truncate">
                {highlightEvent
                  ? `${highlightEvent.text}${highlightEvent.sub ? ` (${highlightEvent.sub})` : ''}.`
                  : 'Belum ada aktivitas arus kas signifikan pada periode ini.'}
              </p>
            </div>
            <Link href="/transactions" className="font-bold text-primary hover:underline shrink-0">
              Detail Log
            </Link>
          </div>
        </div>

        {/* Right: Distribusi Pengeluaran Donut (5 cols) */}
        <div className="col-span-12 lg:col-span-5 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Distribusi Pengeluaran</h3>
              <p className="text-[11px] text-text-secondary">
                Rincian proporsi per kategori belanja
              </p>
            </div>
            <Link
              href="/budget"
              className="p-1.5 rounded-lg text-text-muted hover:text-primary hover:bg-surface-alt transition-colors"
              title="Kelola Pos Kategori"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </Link>
          </div>

          {displayExpenseByCat.length > 0 ? (
            <div className="grid grid-cols-12 gap-3 items-center my-auto">
              {/* Donut */}
              <div className="col-span-5 h-40 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={displayExpenseByCat.slice(0, 6)}
                      dataKey="totalAmount"
                      nameKey="categoryName"
                      innerRadius={44}
                      outerRadius={66}
                      paddingAngle={3}
                      stroke={isDark ? '#262B30' : '#FFFFFF'}
                      strokeWidth={2}
                    >
                      {displayExpenseByCat.slice(0, 6).map((entry, idx) => (
                        <Cell
                          key={entry.categoryId}
                          fill={entry.color || DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatRupiah(val)}
                      contentStyle={{
                        borderRadius: '12px',
                        fontSize: '11px',
                        backgroundColor: isDark ? '#262B30' : '#FFFFFF',
                        borderColor: isDark ? '#3D4449' : '#D4D7DC',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[9px] text-text-muted">Total Belanja</span>
                  <span className="text-xs font-extrabold text-text-primary">
                    {formatCompactNumber(displayExpense)}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="col-span-7 flex flex-col gap-2">
                {displayExpenseByCat.slice(0, 4).map((cat, idx) => (
                  <div
                    key={cat.categoryId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-surface-alt/40 px-2.5 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: cat.color || DONUT_COLORS[idx % DONUT_COLORS.length],
                        }}
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-text-primary truncate">
                          {cat.categoryName}
                        </p>
                        <p className="text-[10px] text-text-secondary">
                          {formatRupiah(cat.totalAmount)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-text-primary shrink-0">
                      {cat.percentage}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-text-secondary">
              Belum ada pengeluaran tercatat pada periode ini.
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] pt-2 border-t border-border/60">
            <span className="text-text-muted">
              {displayExpenseByCat.length} Kategori tercatat {rangePreset === 'month' ? 'bulan ini' : 'pada periode ini'}
            </span>
            <Link href="/budget" className="font-bold text-primary hover:underline">
              Kelola Pos Kategori
            </Link>
          </div>
        </div>
      </div>

      {/* 4. Analisis Penggunaan Sumber Dompet */}
      <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Analisis Penggunaan Sumber Dompet
            </h3>
            <p className="text-[11px] text-text-secondary">
              Komparasi kanal pembayaran berdasarkan intensitas transaksi dan nilai rupiah keluar
            </p>
          </div>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
            <CheckCircle2 className="w-3.5 h-3.5 text-secondary" />
            <span>Sinkronisasi Rekening Otomatis</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {walletAnalytics.map((item) => {
            const Icon = item.Icon;
            return (
              <div
                key={item.wallet.id}
                className="rounded-xl bg-surface-alt/35 border border-border/70 p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-text-primary truncate">
                        {item.wallet.name}
                      </h4>
                      <p className="text-[10px] text-text-muted">{item.typeLabel}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-surface border border-border text-[10px] font-semibold text-primary shrink-0">
                    {item.roleBadge}
                  </span>
                </div>

                <div className="flex flex-col gap-2 text-[11px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-text-secondary">Frekuensi Transaksi</span>
                      <span className="font-bold text-text-primary">
                        {item.freqPct}% ({item.count} kali)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#38BDF8]"
                        style={{ width: `${item.freqPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-text-secondary">Volume Nilai Belanja</span>
                      <span className="font-bold text-text-primary">
                        {item.volPct}% ({formatRupiah(item.amount)})
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0A66C2]"
                        style={{ width: `${item.volPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] pt-2 border-t border-border/60">
                  <span className="text-text-secondary">
                    Rata-rata: <strong className="text-text-primary">{formatRupiah(item.avg)}/tx</strong>
                  </span>
                  <span className="font-bold text-primary">{item.intensityLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Tabel Rangkuman Bulanan Komparatif */}
      <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              Tabel Rangkuman Bulanan Komparatif
            </h3>
            <p className="text-[11px] text-text-secondary">
              Perbandingan Month-over-Month arus kas 3 bulan terakhir
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-secondary text-[10px] font-bold">
            {displayNet >= 0 ? 'Arus Kas Positif' : 'Perlu Evaluasi'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/70 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                <th className="py-2.5 pr-3">Bulan Periode</th>
                <th className="py-2.5 px-3">Pemasukan</th>
                <th className="py-2.5 px-3">Pengeluaran</th>
                <th className="py-2.5 px-3">Surplus / (Defisit)</th>
                <th className="py-2.5 px-3">Rasio Tabung</th>
                <th className="py-2.5 pl-3 text-right">Status Kinerja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-xs">
              {comparativeRows.map((row) => {
                const isActive = row.monthKey === currentMonth;
                return (
                  <tr
                    key={row.monthKey}
                    className={cn(
                      'transition-colors',
                      isActive ? 'bg-primary/5 font-semibold' : 'hover:bg-surface-alt/40'
                    )}
                  >
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 capitalize text-text-primary">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        <span>
                          {row.label}
                          {isActive ? ' (Aktif)' : ''}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-text-primary whitespace-nowrap">
                      {formatRupiah(row.income)}
                    </td>
                    <td className="py-3 px-3 text-text-primary whitespace-nowrap">
                      {formatRupiah(row.expense)}
                    </td>
                    <td
                      className={cn(
                        'py-3 px-3 font-bold whitespace-nowrap',
                        row.net >= 0 ? 'text-secondary' : 'text-danger'
                      )}
                    >
                      {row.net >= 0 ? '+' : '-'}
                      {formatRupiah(Math.abs(row.net))}
                    </td>
                    <td className="py-3 px-3 text-text-secondary whitespace-nowrap">
                      Rasio Tabung: <strong className="text-text-primary">{row.savingRate}%</strong>
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <span
                        className={cn(
                          'inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold',
                          isActive
                            ? 'bg-[#0A66C2] text-white'
                            : row.net > 0
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-secondary'
                              : 'bg-surface-alt text-text-muted'
                        )}
                      >
                        {row.net > 0
                          ? isActive
                            ? 'Periode Aktif'
                            : 'Surplus Aman'
                          : 'Belum Ada Surplus'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-[10px] text-text-muted pt-2 border-t border-border/60">
          <span>Data tersimpan secara lokal melalui IndexedDB Engine pada peramban ini.</span>
          <div className="flex items-center gap-3 font-semibold text-primary">
            <Link href="/transactions" className="hover:underline">
              Audit Log Lengkap
            </Link>
            <span>•</span>
            <Link href="/budget" className="hover:underline">
              Konfigurasi Target
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
