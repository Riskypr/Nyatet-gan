'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Landmark,
  Eye,
  EyeOff,
  Plus,
  ListFilter,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet as WalletIcon,
  ArrowRight,
  Banknote,
  CreditCard,
  Smartphone,
  Clock,
  Search,
  ChevronRight,
  ChevronDown,
  Target,
  CheckCircle2,
  Lock,
  PiggyBank,
} from 'lucide-react';
import { format, parseISO, isToday, isYesterday } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { cn } from '@/lib/utils/cn';
import { formatRupiah } from '@/lib/utils/currency';
import { BudgetProgress, Category, MonthlySummary, Transaction, Wallet } from '@/lib/types';
import { useUIStore } from '@/lib/stores/uiStore';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { DesktopCalendarCard } from './DesktopCalendarCard';

interface DesktopDashboardProps {
  wallets: Wallet[];
  totalBalance: number;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
  monthlySummary: MonthlySummary | null;
  transactions: Transaction[];
  categories: Map<string, Category>;
  walletMap: Map<string, Wallet>;
  currentMonth: string;
  onMonthChange: (month: string) => void;
  overallBudget: BudgetProgress | null;
  categoryBudgets: BudgetProgress[];
  overallDailyQuota: number;
  onOpenWalletModal: () => void;
  onDeleteTransaction: (id: string) => void;
}

function getWalletTypeLabel(wallet: Wallet): string {
  const lower = wallet.name.toLowerCase();
  if (wallet.icon === 'CreditCard' || lower.includes('bank') || lower.includes('bca') || lower.includes('mandiri') || lower.includes('bri') || lower.includes('bni') || lower.includes('rekening')) {
    return 'REKENING BANK';
  }
  if (wallet.icon === 'Smartphone' || lower.includes('gopay') || lower.includes('ovo') || lower.includes('dana') || lower.includes('shopee') || lower.includes('e-wallet')) {
    return 'E-WALLET';
  }
  if (wallet.icon === 'Banknote' || wallet.icon === 'Wallet' || lower.includes('tunai') || lower.includes('cash')) {
    return 'TUNAI';
  }
  return 'DOMPET';
}

function isHighlightedBankWallet(wallet: Wallet): boolean {
  const lower = wallet.name.toLowerCase();
  return (
    wallet.icon === 'CreditCard' ||
    lower.includes('rekening') ||
    lower.includes('bank') ||
    lower.includes('bca') ||
    lower.includes('mandiri') ||
    lower.includes('bni') ||
    lower.includes('bri')
  );
}

function formatTxTimestamp(dateStr: string, createdAt?: string): string {
  let dayLabel = dateStr;
  try {
    const d = parseISO(dateStr);
    if (isToday(d)) dayLabel = 'Hari ini';
    else if (isYesterday(d)) dayLabel = 'Kemarin';
    else dayLabel = format(d, 'd MMM yyyy', { locale: idLocale });
  } catch {
    // fallback
  }

  let timeLabel = '';
  try {
    if (createdAt) {
      timeLabel = format(parseISO(createdAt), 'HH.mm');
    }
  } catch {
    // ignore
  }

  return timeLabel ? `${dayLabel}, ${timeLabel}` : dayLabel;
}

export function DesktopDashboard({
  wallets,
  totalBalance,
  isBalanceHidden,
  toggleBalanceHidden,
  monthlySummary,
  transactions,
  categories,
  walletMap,
  currentMonth,
  onMonthChange,
  overallBudget,
  categoryBudgets,
  overallDailyQuota,
  onOpenWalletModal,
  onDeleteTransaction,
}: DesktopDashboardProps) {
  const { openTransactionModal, openTransactionDetail, openTransferModal } = useUIStore();

  const [txQuery, setTxQuery] = useState('');
  const [txCategoryFilter, setTxCategoryFilter] = useState('all');
  const [visibleTxCount, setVisibleTxCount] = useState(5);

  const totalIncome = monthlySummary?.totalIncome || 0;
  const totalExpense = monthlySummary?.totalExpense || 0;
  const netSurplus = totalIncome - totalExpense;

  const formattedBalance = formatRupiah(totalBalance);
  const balanceNumberOnly = formattedBalance.replace(/^(-?)Rp\s*/, '$1');

  // Filter recent transactions
  const filteredTransactions = useMemo(() => {
    const q = txQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txCategoryFilter !== 'all' && tx.categoryId !== txCategoryFilter) {
        return false;
      }
      if (!q) return true;
      const cat = categories.get(tx.categoryId);
      const w = walletMap.get(tx.walletId);
      return (
        (tx.note || '').toLowerCase().includes(q) ||
        (cat?.name || '').toLowerCase().includes(q) ||
        (w?.name || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, txQuery, txCategoryFilter, categories, walletMap]);

  const visibleTransactions = filteredTransactions.slice(0, visibleTxCount);

  // Unique categories present in current month transactions for the filter dropdown
  const availableFilterCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: Category[] = [];
    transactions.forEach((tx) => {
      if (!seen.has(tx.categoryId)) {
        seen.add(tx.categoryId);
        const cat = categories.get(tx.categoryId);
        if (cat) list.push(cat);
      }
    });
    return list;
  }, [transactions, categories]);

  const hasAnyBudget = Boolean(overallBudget) || categoryBudgets.length > 0;
  const topCategoryBudgets = categoryBudgets.slice(0, 3);

  return (
    <div className="hidden md:flex flex-col gap-6 w-full">
      {/* 1. Hero Banner Card */}
      <div
        className="hero-total-card relative overflow-hidden rounded-2xl p-6 text-white shadow-lg"
        style={{
          backgroundColor: '#0A66C2',
          backgroundImage: 'linear-gradient(135deg, #064E9C 0%, #0A66C2 52%, #0073B1 100%)',
        }}
      >
        {/* Subtle decorative circles */}
        <div
          className="absolute -right-14 -top-14 w-56 h-56 rounded-full bg-white/5 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute right-24 -bottom-20 w-44 h-44 rounded-full bg-white/5 pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col gap-5">
          {/* Top Row: Total Saldo + Action Buttons */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-white/85">
                <Landmark className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Total Saldo Semua Dompet
                </span>
                <button
                  type="button"
                  onClick={toggleBalanceHidden}
                  className="p-1 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                  title={isBalanceHidden ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                  aria-label={isBalanceHidden ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                >
                  {isBalanceHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex items-baseline gap-2 mt-1.5 flex-wrap">
                <span className="text-lg font-bold text-white/90">Rp</span>
                <h2 className="text-3xl lg:text-4xl font-extrabold tracking-tight" suppressHydrationWarning>
                  {isBalanceHidden ? '••••••••' : balanceNumberOnly}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-white/95 self-center ml-1">
                  {wallets.length} Sumber Aktif
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openTransferModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Transfer Saldo</span>
              </button>
              <Link
                href="/wallets"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#0A66C2] text-xs font-bold shadow-xs transition-colors"
              >
                <ListFilter className="w-3.5 h-3.5" />
                <span>Lihat Rincian Saldo</span>
              </Link>
            </div>
          </div>

          {/* Bottom Row: 3 Glassmorphic Summary Sub-Cards */}
          <div className="grid grid-cols-3 gap-4">
            {/* Pemasukan */}
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-400/20 text-emerald-300 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/80 font-medium truncate">
                  Pemasukan Bulan Ini
                </p>
                <p className="text-base font-extrabold text-white truncate mt-0.5" suppressHydrationWarning>
                  {isBalanceHidden ? 'Rp ••••••••' : `+${formatRupiah(totalIncome)}`}
                </p>
              </div>
            </div>

            {/* Pengeluaran */}
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-rose-400/20 text-rose-300 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/80 font-medium truncate">
                  Pengeluaran Bulan Ini
                </p>
                <p className="text-base font-extrabold text-white truncate mt-0.5" suppressHydrationWarning>
                  {isBalanceHidden ? 'Rp ••••••••' : `-${formatRupiah(totalExpense)}`}
                </p>
              </div>
            </div>

            {/* Surplus Kas / Sisa Kuota */}
            <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-300/20 text-sky-200 flex items-center justify-center shrink-0">
                <WalletIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/80 font-medium truncate">
                  Surplus Kas / Sisa Kuota
                </p>
                <p className="text-base font-extrabold text-white truncate mt-0.5" suppressHydrationWarning>
                  {isBalanceHidden
                    ? 'Rp ••••••••'
                    : `${netSurplus >= 0 ? '+' : '-'}${formatRupiah(Math.abs(netSurplus))}`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Two-Column Main Content */}
      <div className="grid grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols) */}
        <div className="col-span-12 lg:col-span-7 flex flex-col gap-6">
          {/* Card A: Dompet dan Sumber Dana */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <WalletIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-text-primary leading-tight truncate">
                    Dompet dan Sumber Dana
                  </h3>
                  <p className="text-[11px] text-text-secondary truncate">
                    {wallets.length > 0
                      ? `${wallets.length} Sumber dana terdaftar aktif`
                      : 'Belum ada sumber dana'}
                  </p>
                </div>
              </div>

              <Link
                href="/wallets"
                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
              >
                <span>Kelola Dompet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {wallets.map((w) => {
                const isBank = isHighlightedBankWallet(w);
                const typeLabel = getWalletTypeLabel(w);

                if (isBank) {
                  const shortCode = w.name.split(' ')[0]?.toUpperCase().slice(0, 6) || 'BANK';
                  return (
                    <Link
                      key={w.id}
                      href="/wallets"
                      className="relative overflow-hidden rounded-xl p-4 text-white flex flex-col justify-between min-h-[116px] shadow-sm hover:shadow-md transition-all"
                      style={{
                        backgroundColor: w.color || '#0A66C2',
                        backgroundImage: `linear-gradient(135deg, ${w.color || '#0A66C2'} 0%, #004F9A 100%)`,
                      }}
                    >
                      <div className="absolute -right-2 -bottom-2 opacity-15 pointer-events-none">
                        <CreditCard className="w-16 h-16 text-white" strokeWidth={1.2} />
                      </div>
                      <div className="flex items-center justify-between gap-2 relative z-10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                          {typeLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold text-white">
                          {shortCode}
                        </span>
                      </div>
                      <div className="mt-4 relative z-10 min-w-0">
                        <p className="text-xs font-medium text-white/85 truncate">{w.name}</p>
                        <p className="text-lg font-extrabold tracking-tight text-white truncate mt-0.5" suppressHydrationWarning>
                          {isBalanceHidden ? 'Rp ••••••••' : formatRupiah(w.currentBalance)}
                        </p>
                      </div>
                    </Link>
                  );
                }

                const SmallIcon =
                  typeLabel === 'E-WALLET' ? Smartphone : typeLabel === 'TUNAI' ? Banknote : WalletIcon;

                return (
                  <Link
                    key={w.id}
                    href="/wallets"
                    className="rounded-xl p-4 bg-surface-alt/35 dark:bg-surface-alt/50 border border-border/80 hover:border-primary/40 flex flex-col justify-between min-h-[116px] transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                        {typeLabel}
                      </span>
                      <div className="w-6 h-6 rounded-lg bg-surface border border-border/60 flex items-center justify-center text-text-secondary">
                        <SmallIcon className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="mt-4 min-w-0">
                      <p className="text-xs font-medium text-text-secondary truncate">{w.name}</p>
                      <p className="text-lg font-extrabold tracking-tight text-text-primary truncate mt-0.5" suppressHydrationWarning>
                        {isBalanceHidden ? 'Rp ••••••••' : formatRupiah(w.currentBalance)}
                      </p>
                    </div>
                  </Link>
                );
              })}

              {/* Add Wallet Dashed Card */}
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="rounded-xl p-4 border-2 border-dashed border-border hover:border-primary/50 bg-surface-alt/20 hover:bg-surface-alt/50 flex flex-col items-center justify-center gap-1.5 min-h-[116px] transition-all cursor-pointer text-center"
              >
                <div className="w-7 h-7 rounded-full bg-surface-alt flex items-center justify-center text-text-secondary">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-text-primary">Tambah Dompet Baru</span>
                <span className="text-[10px] text-text-muted">Bank, e-wallet, atau pos cash</span>
              </button>
            </div>
          </div>

          {/* Card B: Transaksi Terbaru */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
            {/* Header + Inline Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-text-primary leading-tight">
                    Transaksi Terbaru
                  </h3>
                  <p className="text-[11px] text-text-secondary">
                    Mutasi keuangan tersinkron lokal
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Inline Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={txQuery}
                    onChange={(e) => setTxQuery(e.target.value)}
                    placeholder="Cari mutasi..."
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-surface-alt/50 border border-border/80 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary w-36"
                  />
                </div>

                {/* Category Select */}
                <select
                  value={txCategoryFilter}
                  onChange={(e) => setTxCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-surface-alt/50 border border-border/80 text-xs font-medium text-text-primary focus:outline-none focus:border-primary cursor-pointer"
                  aria-label="Filter Kategori"
                >
                  <option value="all">Semua Kategori</option>
                  {availableFilterCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <Link
                  href="/transactions"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5 ml-1"
                >
                  <span>Riwayat Lengkap</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Transaction Rows */}
            {visibleTransactions.length > 0 ? (
              <div className="divide-y divide-border/60">
                {visibleTransactions.map((tx) => {
                  const cat = categories.get(tx.categoryId);
                  const w = walletMap.get(tx.walletId);
                  const isIncome = tx.type === 'income';
                  const titleText = tx.note?.trim() || cat?.name || (isIncome ? 'Pemasukan' : 'Pengeluaran');

                  return (
                    <div
                      key={tx.id}
                      onClick={() => openTransactionDetail(tx)}
                      className="flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl hover:bg-surface-alt/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <CategoryIcon
                          name={cat?.icon || (isIncome ? 'Coins' : 'Tag')}
                          color={cat?.color || (isIncome ? '#057642' : '#0A66C2')}
                          size="md"
                          className="rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-text-primary truncate">
                            {titleText}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate mt-0.5">
                            {cat?.name || 'Umum'}
                            {w ? ` • ${w.name}` : ''}
                            {` • ${formatTxTimestamp(tx.date, tx.createdAt)}`}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={cn(
                            'text-xs font-extrabold tracking-tight',
                            isIncome ? 'text-secondary' : 'text-danger'
                          )}
                        >
                          {isIncome ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </p>
                        <p className="text-[10px] font-medium text-secondary flex items-center justify-end gap-1 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                          <span>Tersimpan Lokal</span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center flex flex-col items-center gap-2">
                <p className="text-xs font-semibold text-text-secondary">
                  {transactions.length === 0
                    ? 'Belum ada transaksi bulan ini'
                    : 'Tidak ada mutasi yang cocok dengan filter'}
                </p>
                {transactions.length === 0 && (
                  <button
                    type="button"
                    onClick={() => openTransactionModal('expense')}
                    className="px-3.5 py-1.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors cursor-pointer"
                  >
                    + Catat Sekarang
                  </button>
                )}
              </div>
            )}

            {/* Footer */}
            {filteredTransactions.length > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[11px] text-text-secondary">
                <span>
                  Menampilkan {visibleTransactions.length} dari {filteredTransactions.length} mutasi bulan ini
                </span>
                {visibleTransactions.length < filteredTransactions.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleTxCount((c) => c + 5)}
                    className="font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Muat Lebih Banyak</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols) */}
        <div className="col-span-12 lg:col-span-5 flex flex-col gap-6">
          {/* Card 1: Kalender Transaksi */}
          <DesktopCalendarCard
            transactions={transactions}
            categories={categories}
            wallets={walletMap}
            currentMonth={currentMonth}
            onMonthChange={onMonthChange}
            onEditTransaction={(tx) => openTransactionModal(tx.type, tx)}
            onDeleteTransaction={onDeleteTransaction}
            onAddTransaction={(type, date) => openTransactionModal(type, null, date)}
          />

          {/* Card 2: Target Anggaran Bulanan */}
          <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-text-primary leading-tight truncate">
                    Target Anggaran Bulanan
                  </h3>
                  <p className="text-[11px] text-text-secondary truncate">
                    Batas limit pengeluaran per pos belanja
                  </p>
                </div>
              </div>

              <Link
                href="/budget"
                className="px-3 py-1.5 rounded-xl border border-border bg-surface hover:bg-surface-alt text-text-primary text-[11px] font-bold transition-colors shrink-0"
              >
                Sesuaikan Limit
              </Link>
            </div>

            {!hasAnyBudget ? (
              <div className="rounded-xl bg-surface-alt/50 border border-dashed border-border p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PiggyBank className="w-5 h-5 text-primary shrink-0" />
                  <p className="text-xs text-text-secondary">
                    Belum ada target anggaran bulan ini.
                  </p>
                </div>
                <Link
                  href="/budget"
                  className="text-xs font-bold text-primary hover:underline shrink-0"
                >
                  Atur Sekarang →
                </Link>
              </div>
            ) : (
              <>
                {overallBudget && (
                  <div className="rounded-xl bg-surface-alt/50 border border-border/60 p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-text-primary truncate">
                          Batas Terpakai Bulan Ini
                        </span>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0',
                            overallBudget.isOverBudget || overallBudget.percentage >= 90
                              ? 'bg-danger/15 text-danger'
                              : overallBudget.percentage >= 70
                                ? 'bg-primary/15 text-primary'
                                : 'bg-secondary/15 text-secondary'
                          )}
                        >
                          {overallBudget.percentage}% Terpakai
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-text-primary shrink-0">
                        {formatRupiah(overallBudget.spentAmount)}{' '}
                        <span className="text-text-muted font-medium">
                          / {formatRupiah(overallBudget.budget.targetAmount)}
                        </span>
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-surface overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-700',
                          overallBudget.isOverBudget || overallBudget.percentage >= 90
                            ? 'bg-danger'
                            : overallBudget.percentage >= 70
                              ? 'bg-primary'
                              : 'bg-secondary'
                        )}
                        style={{ width: `${Math.min(overallBudget.percentage, 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 text-text-secondary">
                        <CheckCircle2
                          className={cn(
                            'w-3.5 h-3.5 shrink-0',
                            overallBudget.isOverBudget ? 'text-danger' : 'text-secondary'
                          )}
                        />
                        {overallBudget.isOverBudget ? (
                          <span className="text-danger font-bold">
                            Lebih: {formatRupiah(Math.abs(overallBudget.remainingAmount))}
                          </span>
                        ) : (
                          <span>
                            Sisa Kuota:{' '}
                            <strong className="text-text-primary font-bold">
                              {formatRupiah(overallBudget.remainingAmount)}
                            </strong>
                          </span>
                        )}
                      </span>
                      <span className="text-text-secondary font-medium shrink-0">
                        Saran: ≤ {formatRupiah(overallDailyQuota)}/hari
                      </span>
                    </div>
                  </div>
                )}

                {topCategoryBudgets.length > 0 && (
                  <div className="flex flex-col gap-3">
                    {topCategoryBudgets.map((cp) => {
                      const isCrit = cp.isOverBudget || cp.percentage >= 90;
                      const isWarn = !isCrit && cp.percentage >= 70;
                      return (
                        <Link
                          key={cp.budget.id}
                          href="/budget"
                          className="flex flex-col gap-1.5 group"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: cp.category?.color || '#0A66C2' }}
                              />
                              <span className="font-semibold text-text-primary group-hover:text-primary transition-colors truncate">
                                {cp.category?.name || 'Kategori'}
                              </span>
                            </span>
                            <span className="text-[11px] shrink-0">
                              <strong className="text-text-primary font-bold">
                                {formatRupiah(cp.spentAmount)}
                              </strong>{' '}
                              <span className="text-text-muted">
                                / {formatRupiah(cp.budget.targetAmount)} ({cp.percentage}%)
                              </span>
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-surface-alt overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-700',
                                isCrit ? 'bg-danger' : isWarn ? 'bg-primary' : 'bg-secondary'
                              )}
                              style={{ width: `${Math.min(cp.percentage, 100)}%` }}
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Card 3: Privasi Finansial Terjamin */}
          <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/40 p-4 flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-text-primary">
                Privasi Finansial Terjamin
              </h4>
              <p className="text-[11px] text-text-secondary leading-relaxed mt-0.5">
                Semua catatan transaksi Anda tersimpan secara offline di{' '}
                <strong className="text-text-primary font-semibold">IndexedDB browser lokal</strong>{' '}
                tanpa pelacak eksternal.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
