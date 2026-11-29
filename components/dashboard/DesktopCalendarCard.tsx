'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
} from 'date-fns';
import { id } from 'date-fns/locale';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { Transaction, Category, Wallet } from '@/lib/types';
import { formatRupiah } from '@/lib/utils/currency';
import {
  formatMonthYear,
  getPreviousMonth,
  getNextMonth,
  toISODateOnly,
  formatGroupDateHeader,
} from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TransactionItem } from '@/components/transactions/TransactionItem';

interface DesktopCalendarCardProps {
  transactions: Transaction[];
  categories: Map<string, Category>;
  wallets: Map<string, Wallet>;
  currentMonth: string;
  onMonthChange: (month: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onAddTransaction: (type: 'expense' | 'income', date?: string) => void;
}

const WEEKDAY_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function formatTinyAmount(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${Math.round(abs / 1_000)}k`;
  }
  return `${Math.round(abs)}`;
}

export function DesktopCalendarCard({
  transactions,
  categories,
  wallets,
  currentMonth,
  onMonthChange,
  onEditTransaction,
  onDeleteTransaction,
  onAddTransaction,
}: DesktopCalendarCardProps) {
  const todayStr = useMemo(() => toISODateOnly(new Date()), []);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Sync selectedDate when month changes
  useEffect(() => {
    if (!selectedDate.startsWith(currentMonth)) {
      if (todayStr.startsWith(currentMonth)) {
        setSelectedDate(todayStr);
      } else {
        setSelectedDate(`${currentMonth}-01`);
      }
    }
  }, [currentMonth, selectedDate, todayStr]);

  const currentMonthDate = useMemo(() => {
    try {
      return parseISO(`${currentMonth}-01`);
    } catch {
      return new Date();
    }
  }, [currentMonth]);

  // Aggregate transactions by date, excluding internal transfers
  const { transactionsByDate, totalExpenseByDate, totalIncomeByDate, maxExpenseAmount, maxExpenseDates } =
    useMemo(() => {
      const txMap = new Map<string, Transaction[]>();
      const expenseMap = new Map<string, number>();
      const incomeMap = new Map<string, number>();

      transactions.forEach((tx) => {
        const isInternalTransfer = Boolean(tx.transferPairId && tx.toWalletId);
        const cat = categories.get(tx.categoryId);
        const isTransferCategory = cat?.name === 'Transfer Keluar' || cat?.name === 'Transfer Masuk';
        const isTransferType = (tx.type as string) === 'transfer';

        if (isInternalTransfer || isTransferCategory || isTransferType) return;

        const list = txMap.get(tx.date) || [];
        list.push(tx);
        txMap.set(tx.date, list);

        if (tx.type === 'expense') {
          expenseMap.set(tx.date, (expenseMap.get(tx.date) || 0) + tx.amount);
        } else if (tx.type === 'income') {
          incomeMap.set(tx.date, (incomeMap.get(tx.date) || 0) + tx.amount);
        }
      });

      let maxAmount = 0;
      const maxDates = new Set<string>();
      expenseMap.forEach((amount, dateStr) => {
        if (dateStr.startsWith(currentMonth) && amount > 0) {
          if (amount > maxAmount) {
            maxAmount = amount;
            maxDates.clear();
            maxDates.add(dateStr);
          } else if (amount === maxAmount) {
            maxDates.add(dateStr);
          }
        }
      });

      return {
        transactionsByDate: txMap,
        totalExpenseByDate: expenseMap,
        totalIncomeByDate: incomeMap,
        maxExpenseAmount: maxAmount,
        maxExpenseDates: maxDates,
      };
    }, [transactions, currentMonth, categories]);

  const calendarDays = useMemo(() => {
    if (viewMode === 'week') {
      const anchor = parseISO(selectedDate);
      return eachDayOfInterval({
        start: startOfWeek(anchor, { weekStartsOn: 1 }),
        end: endOfWeek(anchor, { weekStartsOn: 1 }),
      });
    }
    const monthStart = startOfMonth(currentMonthDate);
    const monthEnd = endOfMonth(monthStart);
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 1 }),
      end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
    });
  }, [currentMonthDate, selectedDate, viewMode]);

  const activeDate = selectedDate;
  const activeTransactions = useMemo(
    () => transactionsByDate.get(activeDate) || [],
    [transactionsByDate, activeDate]
  );
  const activeExpense = totalExpenseByDate.get(activeDate) || 0;
  const activeIncome = totalIncomeByDate.get(activeDate) || 0;
  const activeNet = activeIncome - activeExpense;

  const activeFormattedDate = useMemo(() => {
    try {
      return format(parseISO(activeDate), 'd MMMM yyyy', { locale: id });
    } catch {
      return activeDate;
    }
  }, [activeDate]);

  const summaryPreviewText = useMemo(() => {
    if (activeTransactions.length === 0) return 'Belum ada transaksi tercatat';
    const items = activeTransactions.slice(0, 2).map((tx) => {
      const cat = categories.get(tx.categoryId);
      const label = tx.note?.trim() || cat?.name || 'Transaksi';
      const sign = tx.type === 'income' ? '+' : '-';
      return `${label} (${sign}${formatTinyAmount(tx.amount)})`;
    });
    const extra = activeTransactions.length > 2 ? `, +${activeTransactions.length - 2} lainnya` : '';
    return `${activeTransactions.length} transaksi: ${items.join(', ')}${extra}`;
  }, [activeTransactions, categories]);

  return (
    <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-text-primary leading-tight truncate">
              Kalender Transaksi
            </h3>
            <p className="text-[11px] text-text-secondary truncate">
              Ritme &amp; intensitas pengeluaran harian
            </p>
          </div>
        </div>

        {/* View Toggle: Bulan | Minggu */}
        <div className="flex items-center bg-surface-alt p-1 rounded-xl border border-border/60 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
              viewMode === 'month'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            Bulan
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer',
              viewMode === 'week'
                ? 'bg-surface text-text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            Minggu
          </button>
        </div>
      </div>

      {/* Month Navigator */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => onMonthChange(getPreviousMonth(currentMonth))}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
          aria-label="Bulan Sebelumnya"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-text-primary capitalize">
          {formatMonthYear(currentMonth)}
        </span>
        <button
          type="button"
          onClick={() => onMonthChange(getNextMonth(currentMonth))}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
          aria-label="Bulan Berikutnya"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Calendar Grid */}
      <div>
        <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
          {WEEKDAY_NAMES.map((day, idx) => (
            <span
              key={day}
              className={cn(
                'text-[10px] font-semibold py-1',
                idx === 6 ? 'text-danger' : 'text-text-muted'
              )}
            >
              {day}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map((date) => {
            const dateStr = format(date, 'yyyy-MM-dd');
            const inMonth = isSameMonth(date, currentMonthDate);
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === activeDate;
            const expense = totalExpenseByDate.get(dateStr) || 0;
            const income = totalIncomeByDate.get(dateStr) || 0;
            const isPeak = maxExpenseDates.has(dateStr) && maxExpenseAmount > 0;
            const isNetPositive = income > expense && income > 0;
            const hasActivity = expense > 0 || income > 0;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                className={cn(
                  'relative flex flex-col items-center justify-center rounded-xl py-1.5 px-0.5 min-h-[46px] border transition-all cursor-pointer select-none',
                  !inMonth && 'opacity-35',
                  isSelected
                    ? 'bg-[#0A4F9A] text-white border-[#0A4F9A] shadow-sm'
                    : isPeak
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-danger hover:border-danger/50'
                      : isNetPositive
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-secondary hover:border-secondary/50'
                        : 'bg-transparent border-transparent hover:bg-surface-alt/80 hover:border-border/60 text-text-primary'
                )}
              >
                <span
                  className={cn(
                    'text-[11px] font-bold leading-none',
                    isSelected
                      ? 'text-white'
                      : isToday
                        ? 'text-primary'
                        : date.getDay() === 0 && inMonth
                          ? 'text-danger'
                          : ''
                  )}
                >
                  {format(date, 'd')}
                </span>

                {hasActivity ? (
                  <div className="mt-1 flex flex-col items-center gap-0.5">
                    <span
                      className={cn(
                        'text-[9px] font-bold leading-none tracking-tight',
                        isSelected
                          ? 'text-white/90'
                          : isPeak
                            ? 'text-danger'
                            : isNetPositive
                              ? 'text-secondary'
                              : 'text-text-secondary'
                      )}
                    >
                      {isNetPositive
                        ? `+${formatTinyAmount(income - expense)}`
                        : `-${formatTinyAmount(expense)}`}
                    </span>
                    {!isSelected && (
                      <span
                        className={cn(
                          'w-1 h-1 rounded-full',
                          isPeak
                            ? 'bg-danger'
                            : isNetPositive
                              ? 'bg-secondary'
                              : 'bg-emerald-500'
                        )}
                      />
                    )}
                  </div>
                ) : (
                  <span className="mt-1 h-[13px]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Summary Box */}
      <div className="rounded-xl bg-surface-alt/60 border border-border/70 p-3.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
            <span className="text-xs font-bold text-text-primary truncate">
              {activeFormattedDate}
              {activeDate === todayStr ? ' (Hari Ini)' : ''}
            </span>
          </div>
          <span
            className={cn(
              'text-xs font-extrabold shrink-0',
              activeNet > 0
                ? 'text-secondary'
                : activeNet < 0
                  ? 'text-danger'
                  : 'text-text-secondary'
            )}
          >
            {activeNet > 0
              ? `+${formatRupiah(activeNet)}`
              : activeNet < 0
                ? `-${formatRupiah(Math.abs(activeNet))}`
                : 'Rp 0'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-text-secondary truncate">{summaryPreviewText}</p>
          <button
            type="button"
            onClick={() => setIsDetailOpen(true)}
            className="text-[11px] font-bold text-primary hover:underline shrink-0 cursor-pointer"
          >
            Rincian
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[10px] font-medium text-text-secondary">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#0A4F9A]" />
          Hari Ini
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-danger" />
          Puncak Belanja
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
          Pemasukan / Hemat
        </span>
      </div>

      {/* Day Detail Modal */}
      <BottomSheet
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        title={formatGroupDateHeader(activeDate)}
        description={
          activeTransactions.length > 0
            ? `${activeTransactions.length} transaksi tercatat`
            : 'Belum ada transaksi pada tanggal ini'
        }
      >
        <div className="flex flex-col gap-3">
          {activeTransactions.length > 0 ? (
            <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto pr-1">
              {activeTransactions.map((tx) => (
                <TransactionItem
                  key={tx.id}
                  transaction={tx}
                  category={categories.get(tx.categoryId)}
                  wallet={wallets.get(tx.walletId)}
                  onEdit={(item) => {
                    setIsDetailOpen(false);
                    onEditTransaction(item);
                  }}
                  onDelete={(id) => onDeleteTransaction(id)}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-secondary text-center py-4">
              Tidak ada pemasukan atau pengeluaran pada tanggal ini.
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setIsDetailOpen(false);
              onAddTransaction('expense', activeDate);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Transaksi di Tanggal Ini</span>
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
