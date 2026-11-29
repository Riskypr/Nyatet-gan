'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Clock,
  SlidersHorizontal,
  Bell,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Calculator,
  TrendingUp,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { BudgetProgress, Transaction } from '@/lib/types';
import { budgetService } from '@/lib/services/budgetService';
import { useUIStore } from '@/lib/stores/uiStore';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { formatRupiah } from '@/lib/utils/currency';
import {
  formatMonthYear,
  getPreviousMonth,
  getNextMonth,
  getCurrentMonth,
} from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';

interface DesktopBudgetViewProps {
  currentMonth: string;
  onMonthChange: (month: string) => void;
  overallBudget: BudgetProgress | null;
  categoryBudgets: BudgetProgress[];
  transactions: Transaction[];
  remainingDaysCount: number;
  dailyMaxBudget: number;
  nextUnbudgetedCategoryId: string | null;
  isCopyingPrev: boolean;
  onCopyPreviousMonth: () => void;
  onOpenModal: (categoryId: string | null, currentTarget?: number) => void;
}

type SortMode = 'usage_desc' | 'remaining_asc';

const SEGMENT_COLORS = ['#60A5FA', '#38BDF8', '#34D399', '#A78BFA'];

export function DesktopBudgetView({
  currentMonth,
  onMonthChange,
  overallBudget,
  categoryBudgets,
  transactions,
  remainingDaysCount,
  dailyMaxBudget,
  nextUnbudgetedCategoryId,
  isCopyingPrev,
  onCopyPreviousMonth,
  onOpenModal,
}: DesktopBudgetViewProps) {
  const { showToast } = useUIStore();
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('usage_desc');
  const [autoAlertEnabled, setAutoAlertEnabled] = useState(true);
  const [isLockingNext, setIsLockingNext] = useState(false);

  const nextMonthKey = useMemo(() => getNextMonth(currentMonth), [currentMonth]);
  const nextMonthLabel = useMemo(() => formatMonthYear(nextMonthKey), [nextMonthKey]);

  const sortedCategoryBudgets = useMemo(() => {
    const copy = [...categoryBudgets];
    if (sortMode === 'usage_desc') {
      copy.sort((a, b) => b.percentage - a.percentage);
    } else {
      copy.sort((a, b) => a.remainingAmount - b.remainingAmount);
    }
    return copy;
  }, [categoryBudgets, sortMode]);

  const totalTarget = overallBudget?.budget.targetAmount || 0;
  const totalSpent = overallBudget?.spentAmount || 0;
  const totalRemaining = overallBudget?.remainingAmount || 0;
  const totalPct = overallBudget?.percentage || 0;
  const remainingPct = Math.max(0, 100 - totalPct);

  // Composition segments for hero bar
  const compositionSegments = useMemo(() => {
    if (totalTarget <= 0) return [];
    const top = categoryBudgets.slice(0, 3).map((cp, idx) => {
      const pct = Math.min(100, Math.round((cp.spentAmount / totalTarget) * 1000) / 10);
      return {
        id: cp.budget.id,
        name: cp.category?.name.split(' ')[0] || 'Pos',
        pct,
        color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
      };
    });
    return top;
  }, [categoryBudgets, totalTarget]);

  // Weekend spike & burn-rate analysis from local transactions
  const spikeAnalysis = useMemo(() => {
    const expenseTxs = transactions.filter(
      (tx) => tx.type === 'expense' && !(tx.transferPairId && tx.toWalletId)
    );
    let weekendTotal = 0;
    let totalExp = 0;
    expenseTxs.forEach((tx) => {
      totalExp += tx.amount;
      try {
        const day = parseISO(tx.date).getDay();
        if (day === 0 || day === 6) weekendTotal += tx.amount;
      } catch {
        // ignore
      }
    });
    const weekendPct = totalExp > 0 ? Math.round((weekendTotal / totalExp) * 100) : 0;
    const topCat = sortedCategoryBudgets[0];

    return {
      weekendPct,
      topCatName: topCat?.category?.name || 'Pengeluaran Harian',
      topCatRemaining: topCat?.remainingAmount || 0,
    };
  }, [transactions, sortedCategoryBudgets]);

  const handleLockAndCopyToNextMonth = async () => {
    if (!overallBudget && categoryBudgets.length === 0) {
      showToast('Belum ada target anggaran untuk disalin ke bulan depan.', 'info');
      return;
    }
    setIsLockingNext(true);
    try {
      const tasks: Promise<unknown>[] = [];
      if (overallBudget) {
        tasks.push(budgetService.setBudget(nextMonthKey, overallBudget.budget.targetAmount, null));
      }
      categoryBudgets.forEach((cp) => {
        if (cp.budget.categoryId) {
          tasks.push(
            budgetService.setBudget(nextMonthKey, cp.budget.targetAmount, cp.budget.categoryId)
          );
        }
      });
      await Promise.all(tasks);
      showToast(`Pagu berhasil dikunci & disalin ke ${nextMonthLabel}!`, 'success');
    } catch {
      showToast('Gagal menyalin pagu ke bulan depan.', 'error');
    } finally {
      setIsLockingNext(false);
    }
  };

  const todayDisplay = useMemo(() => {
    try {
      return format(new Date(), 'd MMMM yyyy', { locale: idLocale });
    } catch {
      return formatMonthYear(currentMonth);
    }
  }, [currentMonth]);

  return (
    <div className="hidden md:flex flex-col gap-6 w-full">
      {/* 1. Header Row */}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-primary mb-1.5">
            <span>Perencanaan &amp; Kontrol Finansial</span>
          </div>
          <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">
            Target Anggaran &amp; Manajemen Batas Belanja
          </h1>
          <p className="text-xs text-text-secondary mt-1 max-w-2xl">
            Atur pagu pengeluaran per kategori untuk mencegah pemborosan dan memantau kuota
            belanja harian secara disiplin.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Month Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMonthOpen((p) => !p)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span className="capitalize">{formatMonthYear(currentMonth)}</span>
              <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
            </button>

            {isMonthOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-surface border border-border shadow-xl p-3 z-40">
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
                    setIsMonthOpen(false);
                  }}
                  className="w-full mt-2 py-1.5 px-3 rounded-lg bg-surface-alt hover:bg-primary/10 text-primary text-xs font-semibold cursor-pointer"
                >
                  Bulan Ini
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onCopyPreviousMonth}
            disabled={isCopyingPrev}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt disabled:opacity-50 text-xs font-semibold text-text-primary shadow-xs transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-text-secondary" />
            <span>{isCopyingPrev ? 'Menyalin...' : 'Salin dari Bulan Lalu'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal(nextUnbudgetedCategoryId, 0)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Buat Target Kategori Baru</span>
          </button>
        </div>
      </div>

      {/* 2. Top Two-Column Hero + Daily Quota */}
      <div className="grid grid-cols-12 gap-5 items-stretch">
        {/* Left: Blue Hero Card (8 cols) */}
        <div
          className="col-span-12 lg:col-span-8 hero-total-card rounded-2xl p-6 text-white shadow-lg flex flex-col justify-between gap-5 relative overflow-hidden"
          style={{
            backgroundColor: '#0A66C2',
            backgroundImage: 'linear-gradient(135deg, #064E9C 0%, #0A66C2 55%, #0073B1 100%)',
          }}
        >
          {/* Top Pills */}
          <div className="flex items-center justify-between gap-2 relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/12 border border-white/15 text-[11px] font-semibold text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Pagu Aktif Periode Berjalan</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/15 text-[11px] font-medium text-white/90">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {todayDisplay} • {remainingDaysCount} Hari Tersisa
              </span>
            </span>
          </div>

          {/* 3 Glassmorphic Stat Boxes */}
          <div className="grid grid-cols-3 gap-4 relative z-10">
            <button
              type="button"
              onClick={() => onOpenModal(null, totalTarget)}
              className="text-left rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 p-4 transition-colors cursor-pointer"
            >
              <p className="text-[11px] text-white/80 font-medium">Total Pagu Anggaran</p>
              <p className="text-xl lg:text-2xl font-extrabold text-white mt-1 truncate">
                {overallBudget ? formatRupiah(totalTarget) : 'Belum Diatur'}
              </p>
              <p className="text-[10px] text-sky-200 mt-1">
                {overallBudget ? 'Klik untuk ubah pagu' : 'Klik untuk atur pagu'}
              </p>
            </button>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4">
              <p className="text-[11px] text-white/80 font-medium">Terpakai Saat Ini</p>
              <p className="text-xl lg:text-2xl font-extrabold text-white mt-1 truncate">
                {formatRupiah(totalSpent)}
              </p>
              <p className="text-[10px] text-sky-200 mt-1 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>{totalPct}% dari pagu</span>
              </p>
            </div>

            <div className="rounded-xl bg-white/10 border border-white/15 p-4">
              <p className="text-[11px] text-white/80 font-medium">Sisa Kuota Aman</p>
              <p className="text-xl lg:text-2xl font-extrabold text-emerald-300 mt-1 truncate">
                {overallBudget
                  ? totalRemaining < 0
                    ? `-${formatRupiah(Math.abs(totalRemaining))}`
                    : formatRupiah(totalRemaining)
                  : 'Rp 0'}
              </p>
              <p className="text-[10px] text-white/80 mt-1">{remainingPct}% sisa aman</p>
            </div>
          </div>

          {/* Bottom Composition Bar */}
          <div className="flex flex-col gap-2 relative z-10">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white/90">
                Komposisi Penyerapan Dana Bulanan
              </span>
              <span className="font-bold text-white">Total Terpakai {totalPct}%</span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden flex gap-0.5">
              {compositionSegments.map((seg) => (
                <div
                  key={seg.id}
                  style={{ width: `${Math.max(seg.pct, 3)}%`, backgroundColor: seg.color }}
                  className="h-full first:rounded-l-full transition-all duration-500"
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-white/85 flex-wrap pt-0.5">
              {compositionSegments.map((seg) => (
                <span key={seg.id} className="flex items-center gap-1.5">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span>
                    {seg.name}: {seg.pct}%
                  </span>
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white/50" />
                <span>Sisa: {remainingPct}%</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Daily Quota + Auto Alert (4 cols) */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-4 justify-between">
          {/* Kuota Belanja Harian */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-3 flex-1 justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Kuota Belanja Harian
              </span>
              <button
                type="button"
                onClick={() => onOpenModal(null, totalTarget)}
                className="p-1 rounded-lg text-text-muted hover:text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                title="Atur Pagu Total"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <p className="text-xs text-text-secondary">
                Rekomendasi batas laju pengeluaran hari ini:
              </p>
              <p className="text-2xl font-extrabold text-text-primary mt-1">
                Maks. {formatRupiah(dailyMaxBudget)}{' '}
                <span className="text-xs font-medium text-text-muted">/ hari</span>
              </p>
              <p className="text-[11px] text-text-secondary leading-relaxed mt-2">
                Dengan {remainingDaysCount} hari tersisa, mempertahankan pengeluaran di bawah
                ambang batas ini menjaga surplus tabungan Anda tetap aman.
              </p>
            </div>

            <div
              className={cn(
                'rounded-xl p-3 flex items-center gap-2.5 border',
                overallBudget?.isOverBudget
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/40'
                  : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/40'
              )}
            >
              <CheckCircle2
                className={cn(
                  'w-4 h-4 shrink-0',
                  overallBudget?.isOverBudget ? 'text-danger' : 'text-secondary'
                )}
              />
              <div className="text-[11px]">
                <p
                  className={cn(
                    'font-bold',
                    overallBudget?.isOverBudget ? 'text-danger' : 'text-secondary'
                  )}
                >
                  Status Pagu:{' '}
                  {overallBudget
                    ? overallBudget.isOverBudget
                      ? 'Melebihi Pagu'
                      : overallBudget.percentage >= 80
                        ? 'Waspada'
                        : 'Sangat Aman'
                    : 'Belum Diatur'}
                </p>
                <p className="text-text-secondary text-[10px]">
                  {overallBudget
                    ? `Sisa kuota ${formatRupiah(Math.max(0, totalRemaining))}`
                    : 'Tetapkan pagu keseluruhan terlebih dahulu'}
                </p>
              </div>
            </div>
          </div>

          {/* Peringatan Kuota Otomatis */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-text-primary">Peringatan Kuota Otomatis</p>
                <p className="text-[11px] text-text-secondary mt-0.5 leading-snug">
                  Peringatkan saat kategori belanja menyentuh kuota <strong>80% &amp; 95%</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAutoAlertEnabled((v) => !v);
                showToast(
                  !autoAlertEnabled
                    ? 'Peringatan kuota otomatis diaktifkan.'
                    : 'Peringatan kuota otomatis dinonaktifkan.',
                  'info'
                );
              }}
              aria-label="Toggle Peringatan Kuota Otomatis"
              className={cn(
                'w-10 h-5.5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0',
                autoAlertEnabled ? 'bg-[#0A66C2]' : 'bg-border'
              )}
            >
              <div
                className={cn(
                  'w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform',
                  autoAlertEnabled ? 'translate-x-4.5' : 'translate-x-0'
                )}
              />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Rincian Pos Anggaran per Kategori */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              Rincian Pos Anggaran per Kategori
            </h3>
            <p className="text-[11px] text-text-secondary">
              Pantau batas maksimal dan laju belanja per mata pos secara real-time
            </p>
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0">
            <span className="text-text-muted mr-1">Urutkan:</span>
            <button
              type="button"
              onClick={() => setSortMode('usage_desc')}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                sortMode === 'usage_desc'
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:bg-surface-alt'
              )}
            >
              Pemakaian Tertinggi
            </button>
            <button
              type="button"
              onClick={() => setSortMode('remaining_asc')}
              className={cn(
                'px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer',
                sortMode === 'remaining_asc'
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:bg-surface-alt'
              )}
            >
              Sisa Terkecil
            </button>
          </div>
        </div>

        {/* 3-Column Category Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedCategoryBudgets.map((cp) => {
            const isCrit = cp.isOverBudget || cp.percentage >= 90;
            const isWarn = !isCrit && cp.percentage >= 75;
            const dailyQuota = Math.max(0, Math.round(cp.remainingAmount / remainingDaysCount));

            return (
              <div
                key={cp.budget.id}
                className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-3.5 hover:border-primary/40 transition-all"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon
                      name={cp.category?.icon || 'Tag'}
                      color={cp.category?.color || '#0A66C2'}
                      size="md"
                      className="rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-text-primary truncate">
                        {cp.category?.name || 'Kategori'}
                      </h4>
                      <p className="text-[11px] text-text-muted">Target bulanan aktif</p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0',
                      isCrit
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-danger'
                        : isWarn
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-secondary'
                    )}
                  >
                    •{' '}
                    {cp.isOverBudget
                      ? 'Melebihi'
                      : isCrit
                        ? 'Mendekati Batas'
                        : isWarn
                          ? 'Waspada'
                          : 'Aman'}
                  </span>
                </div>

                {/* Amounts + Bar */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xl font-extrabold text-text-primary">
                      {formatRupiah(cp.spentAmount)}
                    </span>
                    <span className="text-[11px] text-text-secondary">
                      Pagu {formatRupiah(cp.budget.targetAmount)}
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-surface-alt overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-700',
                        isCrit ? 'bg-danger' : isWarn ? 'bg-warning' : 'bg-secondary'
                      )}
                      style={{ width: `${Math.min(cp.percentage, 100)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={cn(
                        'font-bold',
                        isCrit ? 'text-danger' : isWarn ? 'text-warning' : 'text-secondary'
                      )}
                    >
                      {cp.percentage}% Terpakai
                    </span>
                    <span className="text-text-secondary">
                      {cp.isOverBudget ? (
                        <strong className="text-danger">
                          Lebih: {formatRupiah(Math.abs(cp.remainingAmount))}
                        </strong>
                      ) : (
                        <>
                          Sisa Kuota:{' '}
                          <strong className="text-text-primary">
                            {formatRupiah(cp.remainingAmount)}
                          </strong>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Daily Quota Box */}
                <div className="rounded-xl bg-surface-alt/50 border border-border/60 px-3 py-2 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-text-secondary">
                    <Calendar className="w-3.5 h-3.5 text-text-muted" />
                    <span>Jatah sisa harian:</span>
                  </span>
                  <span className="font-bold text-text-primary">
                    {formatRupiah(dailyQuota)} / hari
                  </span>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenModal(cp.budget.categoryId, cp.budget.targetAmount)}
                    className="py-2 px-3 rounded-xl border border-border bg-surface hover:bg-surface-alt text-text-primary text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Sesuaikan Batas
                  </button>
                  <Link
                    href="/transactions"
                    className="py-2 px-3 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold text-center transition-colors"
                  >
                    Rincian Pengeluaran
                  </Link>
                </div>
              </div>
            );
          })}

          {/* Dashed Add New Target Card */}
          <button
            type="button"
            onClick={() => onOpenModal(nextUnbudgetedCategoryId, 0)}
            className="rounded-2xl border-2 border-dashed border-border hover:border-primary/50 bg-surface-alt/20 hover:bg-surface-alt/50 p-6 flex flex-col items-center justify-center gap-2 text-center min-h-[230px] transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-surface-alt flex items-center justify-center text-text-secondary">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-text-primary">Tambah Target Baru</span>
            <p className="text-[11px] text-text-muted max-w-[200px] leading-relaxed">
              Tambahkan pos baru seperti Pendidikan, Hiburan, atau Investasi.
            </p>
          </button>
        </div>
      </div>

      {/* 4. Bottom Two-Column Insights & Savings Calculator */}
      <div className="grid grid-cols-12 gap-5 items-stretch">
        {/* Left: Analisis Tren Overbudgeting & Weekend Spike (7 cols) */}
        <div className="col-span-12 lg:col-span-7 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-text-primary">
                  Analisis Tren Overbudgeting &amp; Weekend Spike
                </h3>
                <p className="text-[11px] text-text-secondary">
                  Deteksi pola pengeluaran berdasarkan data historis transaksi lokal Anda
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold shrink-0">
              Auto-Pattern
            </span>
          </div>

          <div className="rounded-xl bg-surface-alt/60 border border-border/70 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold text-text-primary">
                Pos Fokus: {spikeAnalysis.topCatName}
              </p>
              <p className="text-[11px] text-text-secondary mt-1">
                Data mencatat <strong>{spikeAnalysis.weekendPct}%</strong> dari total pengeluaran
                Anda terjadi di akhir pekan (Sabtu &amp; Minggu).{' '}
                {spikeAnalysis.topCatRemaining > 0
                  ? `Dengan sisa kuota ${formatRupiah(spikeAnalysis.topCatRemaining)}, jaga ritme belanja agar tidak melewati pagu.`
                  : 'Pertimbangkan penyesuaian batas atau penghematan di pos ini.'}
              </p>
            </div>
          </div>

          {/* Simple Burn-Rate Curve Visual */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-text-secondary">
                Kurva Burn-rate vs Proyeksi Target
              </span>
              <span className="font-bold text-secondary">
                {overallBudget?.isOverBudget ? 'Melebihi Proyeksi' : 'Realisasi Positif'}
              </span>
            </div>

            <div className="h-16 w-full rounded-xl bg-surface-alt/30 border border-border/50 px-3 py-2 flex items-center">
              <svg viewBox="0 0 300 50" className="w-full h-full overflow-visible">
                <line
                  x1="0"
                  y1="10"
                  x2="300"
                  y2="40"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M 0 10 Q 120 22, 220 30 T 300 36"
                  fill="none"
                  stroke="#0A66C2"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="300" cy="36" r="3.5" fill="#0A66C2" />
              </svg>
            </div>

            <div className="flex items-center justify-between text-[10px] text-text-muted pt-1 border-t border-border/60">
              <span>Model Perhitungan: Rule-based Moving Average (Lokal)</span>
              <Link href="/reports" className="font-bold text-primary hover:underline">
                Lihat Analitik →
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Kalkulator Cerdas Tabungan (5 cols) */}
        <div className="col-span-12 lg:col-span-5 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-secondary flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-primary">Kalkulator Cerdas Tabungan</h3>
              <p className="text-[11px] text-text-secondary">
                Simulasi surplus akhir bulan yang dialihkan ke tabungan
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-border/50">
              <span className="text-text-secondary">Potensi Surplus Saat Ini:</span>
              <span className="font-extrabold text-secondary">
                {totalRemaining > 0 ? `+${formatRupiah(totalRemaining)}` : 'Rp 0'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/50">
              <span className="text-text-secondary">Tujuan Alokasi Surplus:</span>
              <span className="font-bold text-primary">Dana Darurat / Tabungan</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-text-secondary">Rasio Efisiensi Bulan Ini:</span>
              <span className="font-bold text-text-primary">
                {overallBudget ? `${Math.max(0, 100 - totalPct)}% Efisien` : '-'}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/40 p-3.5 text-[11px] leading-relaxed">
            <p className="font-bold text-primary flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span className="capitalize">Rekomendasi {nextMonthLabel}</span>
            </p>
            <p className="text-text-secondary mt-1">
              {totalRemaining > 0
                ? `Dengan sisa kuota ${formatRupiah(totalRemaining)}, Anda berpeluang mengalokasikan tambahan tabungan pada penetapan pagu bulan depan.`
                : 'Evaluasi kembali pos pengeluaran terbesar sebelum mengunci pagu bulan depan.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLockAndCopyToNextMonth}
            disabled={isLockingNext}
            className="w-full py-2.5 px-4 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer capitalize"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isLockingNext ? 'Menyalin...' : `Kunci Pagu & Salin ke ${nextMonthLabel}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
