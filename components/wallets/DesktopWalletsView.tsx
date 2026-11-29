'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  Plus,
  Eye,
  EyeOff,
  Clock,
  Landmark,
  Smartphone,
  Banknote,
  Wallet as WalletIcon,
  MoreVertical,
  ArrowDown,
  ArrowUp,
  ArrowRight,
  SlidersHorizontal,
  CheckCircle2,
  Lock,
  Download,
  Info,
  Pencil,
  Trash2,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { db } from '@/lib/db/dexie';
import { categoryService } from '@/lib/services/categoryService';
import { useTransactionStore } from '@/lib/stores/transactionStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { Wallet, Transaction } from '@/lib/types';
import { formatRupiah } from '@/lib/utils/currency';
import { toISODateOnly } from '@/lib/utils/date';
import { cn } from '@/lib/utils/cn';
import { NumberInput } from '@/components/ui/NumberInput';

interface DesktopWalletsViewProps {
  wallets: Wallet[];
  totalBalance: number;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
  onAddNew: () => void;
  onEdit: (w: Wallet) => void;
  onDelete: (w: Wallet) => void;
  onOpenTransfer: () => void;
}

type SortOption = 'balance_desc' | 'balance_asc' | 'name_asc';

const ALLOCATION_COLORS = ['#60A5FA', '#38BDF8', '#34D399', '#A78BFA', '#FBBF24'];

function getWalletMeta(w: Wallet) {
  const lower = w.name.toLowerCase();
  if (
    w.icon === 'CreditCard' ||
    lower.includes('bank') ||
    lower.includes('bca') ||
    lower.includes('mandiri') ||
    lower.includes('bni') ||
    lower.includes('bri') ||
    lower.includes('rekening')
  ) {
    return {
      badge: 'Sumber Utama',
      sublabel: 'Tabungan IDR',
      badgeClass: 'bg-sky-50 text-[#0A66C2] dark:bg-sky-950/40 dark:text-sky-300',
      iconBg: 'bg-sky-50 text-[#0A66C2] dark:bg-sky-950/40 dark:text-sky-300',
      Icon: Landmark,
      primaryActionLabel: 'Transfer',
      secondaryActionLabel: 'Mutasi',
      isPrimaryActionFilled: true,
    };
  }
  if (
    w.icon === 'Smartphone' ||
    lower.includes('gopay') ||
    lower.includes('ovo') ||
    lower.includes('dana') ||
    lower.includes('shopee') ||
    lower.includes('e-wallet')
  ) {
    return {
      badge: 'E-Money Aktif',
      sublabel: 'QRIS & Online',
      badgeClass: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300',
      iconBg: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300',
      Icon: Smartphone,
      primaryActionLabel: 'Pindah Dana',
      secondaryActionLabel: 'Top Up',
      isPrimaryActionFilled: false,
    };
  }
  return {
    badge: 'Kas Fisik',
    sublabel: 'Non-Digital',
    badgeClass: 'bg-emerald-50 text-secondary dark:bg-emerald-950/40 dark:text-emerald-300',
    iconBg: 'bg-emerald-50 text-secondary dark:bg-emerald-950/40 dark:text-emerald-300',
    Icon: Banknote,
    primaryActionLabel: 'Mutasi Kas',
    secondaryActionLabel: 'Hitung Fisik',
    isPrimaryActionFilled: false,
  };
}

const RECONCILE_REASONS = [
  'Penyesuaian Fisik / Uang Kembalian Tercecer',
  'Bunga Bank / Bagi Hasil',
  'Biaya Admin / Pajak Bank',
  'Koreksi Salah Catat',
];

export function DesktopWalletsView({
  wallets,
  totalBalance,
  isBalanceHidden,
  toggleBalanceHidden,
  onAddNew,
  onEdit,
  onDelete,
  onOpenTransfer,
}: DesktopWalletsViewProps) {
  const { transactions, monthlySummary, addTransaction } = useTransactionStore();
  const { showToast } = useUIStore();

  const [sortBy, setSortBy] = useState<SortOption>('balance_desc');
  const [openMenuWalletId, setOpenMenuWalletId] = useState<string | null>(null);
  const [transferHistory, setTransferHistory] = useState<
    Array<{
      id: string;
      date: string;
      createdAt: string;
      fromWalletName: string;
      toWalletName: string;
      amount: number;
      fee: number;
      note: string;
    }>
  >([]);

  // Reconcile state
  const [reconcileWalletId, setReconcileWalletId] = useState<string>('');
  const [physicalAmount, setPhysicalAmount] = useState<number>(0);
  const [reconcileReason, setReconcileReason] = useState<string>(RECONCILE_REASONS[0]);
  const [isReconciling, setIsReconciling] = useState(false);

  // Sync default selected wallet for reconciliation
  useEffect(() => {
    if (wallets.length === 0) return;
    const found = wallets.find((w) => w.id === reconcileWalletId);
    if (!found) {
      const cashOrFirst =
        wallets.find((w) => w.name.toLowerCase().includes('tunai') || w.name.toLowerCase().includes('cash')) ||
        wallets[0];
      setReconcileWalletId(cashOrFirst.id);
      setPhysicalAmount(cashOrFirst.currentBalance);
    }
  }, [wallets, reconcileWalletId]);

  const selectedReconcileWallet = useMemo(
    () => wallets.find((w) => w.id === reconcileWalletId) || wallets[0],
    [wallets, reconcileWalletId]
  );

  // Close card dropdown on outside click
  useEffect(() => {
    if (!openMenuWalletId) return;
    const handleClick = () => setOpenMenuWalletId(null);
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [openMenuWalletId]);

  // Load transfer history from IndexedDB
  useEffect(() => {
    async function loadTransfers() {
      const allTxs = await db.transactions.orderBy('date').reverse().toArray();
      const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

      // Group fee transactions by transferPairId
      const feeByPair = new Map<string, number>();
      allTxs.forEach((tx: Transaction) => {
        if (tx.transferPairId && !tx.toWalletId && tx.type === 'expense') {
          feeByPair.set(tx.transferPairId, (feeByPair.get(tx.transferPairId) || 0) + tx.amount);
        }
      });

      const outTransfers = allTxs
        .filter((tx: Transaction) => Boolean(tx.transferPairId && tx.toWalletId && tx.type === 'expense'))
        .slice(0, 6)
        .map((tx: Transaction) => ({
          id: tx.id,
          date: tx.date,
          createdAt: tx.createdAt,
          fromWalletName: walletMap.get(tx.walletId) || 'Dompet Asal',
          toWalletName: (tx.toWalletId && walletMap.get(tx.toWalletId)) || 'Dompet Tujuan',
          amount: tx.amount,
          fee: (tx.transferPairId && feeByPair.get(tx.transferPairId)) || 0,
          note:
            tx.note?.replace(/^Transfer ke [^:]+:\s*/i, '') ||
            `Transfer ke ${(tx.toWalletId && walletMap.get(tx.toWalletId)) || 'Dompet Tujuan'}`,
        }));

      setTransferHistory(outTransfers);
    }
    loadTransfers();
  }, [wallets, transactions]);

  // Monthly cashflow per wallet
  const walletCashflow = useMemo(() => {
    const map = new Map<string, { inflow: number; outflow: number }>();
    transactions.forEach((tx) => {
      const curr = map.get(tx.walletId) || { inflow: 0, outflow: 0 };
      if (tx.type === 'income') curr.inflow += tx.amount;
      else if (tx.type === 'expense') curr.outflow += tx.amount;
      map.set(tx.walletId, curr);
    });
    return map;
  }, [transactions]);

  // Sorted wallets
  const sortedWallets = useMemo(() => {
    const copy = [...wallets];
    if (sortBy === 'balance_desc') copy.sort((a, b) => b.currentBalance - a.currentBalance);
    else if (sortBy === 'balance_asc') copy.sort((a, b) => a.currentBalance - b.currentBalance);
    else copy.sort((a, b) => a.name.localeCompare(b.name));
    return copy;
  }, [wallets, sortBy]);

  // Positive allocation breakdown for Hero Card
  const allocationItems = useMemo(() => {
    const positiveWallets = wallets.filter((w) => w.currentBalance > 0);
    const positiveSum = positiveWallets.reduce((acc, w) => acc + w.currentBalance, 0);
    return positiveWallets.slice(0, 4).map((w, idx) => {
      const pct = positiveSum > 0 ? (w.currentBalance / positiveSum) * 100 : 0;
      return {
        id: w.id,
        shortName: w.name.split(' ')[0],
        amount: w.currentBalance,
        pct,
        color: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length],
      };
    });
  }, [wallets]);

  const formattedBalance = formatRupiah(totalBalance);
  const balanceNumberOnly = formattedBalance.replace(/^(-?)Rp\s*/, '$1');

  const lastUpdatedText = useMemo(() => {
    if (wallets.length === 0) return 'Belum ada data';
    const latest = wallets.reduce((a, b) => (a.updatedAt > b.updatedAt ? a : b));
    try {
      return format(parseISO(latest.updatedAt), 'd MMM, HH:mm', { locale: idLocale }) + ' WIB';
    } catch {
      return 'Hari ini';
    }
  }, [wallets]);

  const monthlyGrowthPct = useMemo(() => {
    if (!monthlySummary || totalBalance <= 0) return null;
    const net = monthlySummary.totalIncome - monthlySummary.totalExpense;
    const prev = totalBalance - net;
    if (prev <= 0) return null;
    const pct = (net / prev) * 100;
    return pct.toFixed(1);
  }, [monthlySummary, totalBalance]);

  const reconcileDiff = selectedReconcileWallet
    ? physicalAmount - selectedReconcileWallet.currentBalance
    : 0;

  const handleApplyReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReconcileWallet) return;
    if (reconcileDiff === 0) {
      showToast('Saldo tercatat dan hasil hitung fisik sudah sama.', 'info');
      return;
    }

    setIsReconciling(true);
    try {
      const cats = await categoryService.getAll();
      const targetType = reconcileDiff > 0 ? 'income' : 'expense';
      const fallbackCat =
        cats.find((c) => c.type === targetType && c.name.toLowerCase().includes('lainnya')) ||
        cats.find((c) => c.type === targetType);

      if (!fallbackCat) {
        throw new Error('Kategori penyesuaian tidak ditemukan.');
      }

      await addTransaction({
        walletId: selectedReconcileWallet.id,
        categoryId: fallbackCat.id,
        type: targetType,
        amount: Math.abs(reconcileDiff),
        date: toISODateOnly(),
        note: `Penyesuaian Saldo: ${reconcileReason}`,
      });

      showToast(
        `Rekonsiliasi saldo "${selectedReconcileWallet.name}" berhasil diterapkan.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menerapkan rekonsiliasi saldo.';
      showToast(msg, 'error');
    } finally {
      setIsReconciling(false);
    }
  };

  const handleExportLedgerCSV = () => {
    const header = ['Nama Dompet', 'Saldo Awal', 'Saldo Saat Ini', 'Diperbarui'];
    const rows = wallets.map((w) => [
      `"${w.name.replace(/"/g, '""')}"`,
      w.initialBalance,
      w.currentBalance,
      w.updatedAt,
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nyatet-gan-ledger-${toISODateOnly()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Ledger CSV berhasil diekspor.', 'success');
  };

  return (
    <div className="hidden md:flex flex-col gap-6 w-full">
      {/* 1. Top Page Header */}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-extrabold uppercase tracking-wider">
              Keuangan Likuid
            </span>
            <span className="text-[11px] text-text-muted font-medium">
              • Multi-Account Vault
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">
            Dompet &amp; Sumber Rekening Dana
          </h1>
          <p className="text-xs text-text-secondary mt-1 max-w-2xl">
            Kelola saldo kas tunai, rekening bank, dan dompet digital yang aktif digunakan untuk
            pencatatan transaksi harian.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenTransfer}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-text-primary text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
            <span>Pindah Saldo Antar-Dompet</span>
          </button>
          <button
            type="button"
            onClick={onAddNew}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Tambah Sumber Dompet Baru</span>
          </button>
        </div>
      </div>

      {/* 2. Blue Hero Card with Allocation Bar */}
      <div
        className="hero-total-card relative overflow-hidden rounded-2xl p-6 text-white shadow-lg"
        style={{
          backgroundColor: '#0A66C2',
          backgroundImage: 'linear-gradient(135deg, #064E9C 0%, #0A66C2 55%, #0073B1 100%)',
        }}
      >
        <div className="relative z-10 grid grid-cols-12 gap-6 items-center">
          {/* Left: Total Wealth */}
          <div className="col-span-12 lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center gap-2 text-white/85">
              <WalletIcon className="w-3.5 h-3.5" />
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Total Kekayaan Bersih / Kas Likuid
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

            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-lg font-bold text-white/90">Rp</span>
              <h2 className="text-3xl lg:text-4xl font-extrabold tracking-tight" suppressHydrationWarning>
                {isBalanceHidden ? '••••••••' : balanceNumberOnly}
              </h2>
              {monthlyGrowthPct !== null && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/30 text-[11px] font-bold text-emerald-200 self-center ml-1">
                  {Number(monthlyGrowthPct) >= 0 ? `+${monthlyGrowthPct}%` : `${monthlyGrowthPct}%`} bln ini
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 text-[11px] text-white/80 flex-wrap mt-0.5">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{wallets.length} Sumber Aktif Terhubung</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                <span>Terakhir di-update: {lastUpdatedText}</span>
              </span>
            </div>

            <p className="text-[10px] text-white/60 mt-1">
              Simpanan Lokal Mandiri • Bebas Biaya Admin Sistem
            </p>
          </div>

          {/* Right: Komposisi Alokasi Likuid */}
          <div className="col-span-12 lg:col-span-5 rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white/90">Komposisi Alokasi Likuid</span>
              <span className="font-bold text-sky-200">100% Terpetakan</span>
            </div>

            {/* Segmented Bar */}
            <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden flex gap-0.5">
              {allocationItems.length > 0 ? (
                allocationItems.map((item) => (
                  <div
                    key={item.id}
                    style={{ width: `${Math.max(item.pct, 4)}%`, backgroundColor: item.color }}
                    className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                    title={`${item.shortName}: ${item.pct.toFixed(1)}%`}
                  />
                ))
              ) : (
                <div className="w-full h-full bg-white/20 rounded-full" />
              )}
            </div>

            {/* Legend Grid */}
            {allocationItems.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                {allocationItems.slice(0, 3).map((item) => (
                  <div key={item.id} className="min-w-0">
                    <div className="flex items-center gap-1 text-[10px] text-white/80">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.shortName}</span>
                    </div>
                    <p className="text-xs font-extrabold text-white mt-0.5">
                      {item.pct.toFixed(1)}%
                    </p>
                    <p className="text-[10px] text-white/75 truncate">
                      {isBalanceHidden
                        ? '••••'
                        : formatRupiah(item.amount).replace(/^Rp\s*/, '')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Daftar Akun Kas & Saldo Riil */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              Daftar Akun Kas &amp; Saldo Riil
            </h3>
            <p className="text-[11px] text-text-secondary">
              Klik tindakan pada masing-masing kartu untuk mutasi, transfer, atau rekonsiliasi manual.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span className="text-text-muted">Urutkan:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-surface border border-border rounded-xl px-3 py-1.5 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer"
              aria-label="Urutkan Dompet"
            >
              <option value="balance_desc">Saldo Terbesar</option>
              <option value="balance_asc">Saldo Terkecil</option>
              <option value="name_asc">Nama A-Z</option>
            </select>
          </div>
        </div>

        {/* 4-Column Wallet Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {sortedWallets.map((w) => {
            const meta = getWalletMeta(w);
            const flow = walletCashflow.get(w.id) || { inflow: 0, outflow: 0 };
            const Icon = meta.Icon;

            return (
              <div
                key={w.id}
                className="relative bg-surface rounded-2xl border border-border/80 shadow-xs p-4 flex flex-col justify-between gap-3.5 hover:border-primary/40 transition-all"
              >
                {/* Top Row: Icon + Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={cn(
                      'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                      meta.iconBg
                    )}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-right">
                    <span
                      className={cn(
                        'inline-block px-2 py-0.5 rounded-full text-[10px] font-bold',
                        meta.badgeClass
                      )}
                    >
                      {meta.badge}
                    </span>
                    <p className="text-[10px] text-text-muted mt-0.5">{meta.sublabel}</p>
                  </div>
                </div>

                {/* Name & Balance */}
                <div>
                  <h4 className="text-xs font-bold text-text-primary truncate">{w.name}</h4>
                  <p className="text-[10px] text-text-muted mt-0.5">
                    {w.isArchived ? 'Diarsipkan' : 'Aktif • Tersinkron Lokal'}
                  </p>
                  <p
                    className={cn(
                      'text-xl font-extrabold tracking-tight mt-2 truncate',
                      w.currentBalance < 0 ? 'text-danger' : 'text-text-primary'
                    )}
                    suppressHydrationWarning
                  >
                    {isBalanceHidden ? 'Rp ••••••••' : formatRupiah(w.currentBalance)}
                  </p>
                </div>

                {/* Monthly Inflow / Outflow */}
                <div className="border-t border-border/60 pt-2.5 flex flex-col gap-1 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-text-secondary">
                      <ArrowDown className="w-3 h-3 text-secondary" />
                      <span>Masuk</span>
                    </span>
                    <span className="font-bold text-secondary">
                      {flow.inflow > 0 ? `+${formatRupiah(flow.inflow)}` : 'Rp 0'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-text-secondary">
                      <ArrowUp className="w-3 h-3 text-danger" />
                      <span>Keluar</span>
                    </span>
                    <span className="font-bold text-danger">
                      {flow.outflow > 0 ? `-${formatRupiah(flow.outflow)}` : 'Rp 0'}
                    </span>
                  </div>
                </div>

                {/* Bottom Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  {meta.secondaryActionLabel === 'Hitung Fisik' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReconcileWalletId(w.id);
                        setPhysicalAmount(w.currentBalance);
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-surface-alt hover:bg-border/40 text-text-primary text-[11px] font-semibold text-center transition-colors cursor-pointer"
                    >
                      {meta.secondaryActionLabel}
                    </button>
                  ) : (
                    <Link
                      href="/transactions"
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-surface-alt hover:bg-border/40 text-text-primary text-[11px] font-semibold text-center transition-colors"
                    >
                      {meta.secondaryActionLabel}
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={onOpenTransfer}
                    className={cn(
                      'flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold text-center transition-colors cursor-pointer',
                      meta.isPrimaryActionFilled
                        ? 'bg-[#0A66C2] hover:bg-[#0958A8] text-white'
                        : 'bg-primary/10 hover:bg-primary/20 text-primary'
                    )}
                  >
                    {meta.primaryActionLabel}
                  </button>

                  {/* More Menu (Edit / Delete) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuWalletId((prev) => (prev === w.id ? null : w.id));
                      }}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
                      aria-label="Opsi Dompet"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>

                    {openMenuWalletId === w.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 bottom-full mb-1 w-36 rounded-xl bg-surface border border-border shadow-lg p-1 z-30"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuWalletId(null);
                            onEdit(w);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-text-primary hover:bg-surface-alt cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-primary" />
                          <span>Ubah Dompet</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuWalletId(null);
                            onDelete(w);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-danger hover:bg-danger/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus / Arsip</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add New Wallet Dashed Card */}
          <button
            type="button"
            onClick={onAddNew}
            className="rounded-2xl border-2 border-dashed border-border hover:border-primary/50 bg-surface-alt/20 hover:bg-surface-alt/50 p-5 flex flex-col items-center justify-center gap-2 text-center min-h-[240px] transition-all cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-surface-alt flex items-center justify-center text-text-secondary">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-text-primary">Tambah Sumber Dana</span>
            <p className="text-[11px] text-text-muted leading-relaxed max-w-[180px]">
              Hubungkan Rekening Bank, E-Wallet, Kartu Kredit, atau Kas Khusus.
            </p>
            <span className="text-[11px] font-bold text-primary mt-1 flex items-center gap-1">
              <span>Pilih Template Sumber</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        </div>
      </div>

      {/* 4. Bottom Two-Column Section */}
      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Left: Riwayat Pindah Dana Antar-Dompet (7 cols) */}
        <div className="col-span-12 lg:col-span-7 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <ArrowRightLeft className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-text-primary leading-tight">
                  Riwayat Pindah Dana Antar-Dompet
                </h3>
                <p className="text-[11px] text-text-secondary truncate">
                  Arus saldo internal tanpa mempengaruhi kalkulasi laba/rugi pengeluaran neto.
                </p>
              </div>
            </div>

            <Link
              href="/transactions"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Lihat Semua Log</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {transferHistory.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/70 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    <th className="py-2.5 pr-3">Tanggal</th>
                    <th className="py-2.5 px-3">Alur Sumber</th>
                    <th className="py-2.5 px-3">Nominal Pokok</th>
                    <th className="py-2.5 px-3">Biaya Admin</th>
                    <th className="py-2.5 px-3">Catatan / Alasan</th>
                    <th className="py-2.5 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 text-xs">
                  {transferHistory.map((tr) => {
                    let dateLabel = tr.date;
                    let timeLabel = '';
                    try {
                      dateLabel = format(parseISO(tr.date), 'd MMM yyyy', { locale: idLocale });
                      if (tr.createdAt) {
                        timeLabel = format(parseISO(tr.createdAt), 'HH:mm') + ' WIB';
                      }
                    } catch {
                      // ignore
                    }

                    return (
                      <tr key={tr.id} className="hover:bg-surface-alt/40 transition-colors">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-semibold text-text-primary">{dateLabel}</p>
                          {timeLabel && (
                            <p className="text-[10px] text-text-muted">{timeLabel}</p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-semibold text-primary">{tr.fromWalletName}</span>
                          <span className="mx-1.5 text-text-muted">→</span>
                          <span className="font-semibold text-primary">{tr.toWalletName}</span>
                        </td>
                        <td className="py-3 px-3 font-bold text-text-primary whitespace-nowrap">
                          {formatRupiah(tr.amount)}
                        </td>
                        <td
                          className={cn(
                            'py-3 px-3 font-semibold whitespace-nowrap',
                            tr.fee > 0 ? 'text-danger' : 'text-secondary'
                          )}
                        >
                          {formatRupiah(tr.fee)}
                        </td>
                        <td className="py-3 px-3 text-text-secondary max-w-[180px] truncate">
                          {tr.note}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-secondary text-[10px] font-bold">
                            Berhasil
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center flex flex-col items-center gap-2 border border-dashed border-border rounded-xl bg-surface-alt/20">
              <p className="text-xs font-semibold text-text-secondary">
                Belum ada riwayat pindah dana antar-dompet
              </p>
              <button
                type="button"
                onClick={onOpenTransfer}
                className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors cursor-pointer"
              >
                + Buat Transfer Pertama
              </button>
            </div>
          )}

          {/* Info Note Footer */}
          <div className="rounded-xl bg-surface-alt/50 border border-border/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] text-text-secondary">
            <span className="flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-text-muted shrink-0" />
              <span>
                Pemindahan saldo antar akun internal{' '}
                <strong className="text-text-primary">tidak dihitung</strong> sebagai beban belanja
                konsumtif.
              </span>
            </span>
            <Link href="/reports" className="text-primary font-semibold hover:underline shrink-0">
              Lihat Laporan
            </Link>
          </div>
        </div>

        {/* Right: Rekonsiliasi Saldo Cepat (5 cols) */}
        <form
          onSubmit={handleApplyReconciliation}
          className="col-span-12 lg:col-span-5 bg-surface rounded-2xl border border-border/80 shadow-xs p-5 flex flex-col gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-secondary flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-primary leading-tight">
                Rekonsiliasi Saldo Cepat
              </h3>
              <p className="text-[11px] text-text-secondary leading-relaxed mt-0.5">
                Cocokkan saldo catatan dengan kas aktual. Gunakan fitur ini jika ada uang receh
                terselip atau selisih fisik tanpa perlu menyusun entri transaksi ganda rumit.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {/* Pilih Dompet / Akun */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-text-primary">
                Pilih Dompet / Akun
              </label>
              <select
                value={selectedReconcileWallet?.id || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setReconcileWalletId(nextId);
                  const w = wallets.find((item) => item.id === nextId);
                  if (w) setPhysicalAmount(w.currentBalance);
                }}
                className="w-full rounded-xl border border-border bg-surface-alt/40 px-3 py-2 text-xs font-semibold text-text-primary focus:outline-none focus:border-primary cursor-pointer"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatRupiah(w.currentBalance)})
                  </option>
                ))}
              </select>
            </div>

            {/* Saldo Tercatat Saat Ini */}
            <div className="flex items-center justify-between text-xs py-1">
              <span className="text-text-secondary">Saldo Tercatat Saat Ini:</span>
              <span className="font-extrabold text-text-primary">
                {selectedReconcileWallet
                  ? formatRupiah(selectedReconcileWallet.currentBalance)
                  : 'Rp 0'}
              </span>
            </div>

            {/* Hasil Hitung Fisik Sebenarnya */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-text-primary">
                Hasil Hitung Fisik Sebenarnya
              </label>
              <NumberInput
                value={physicalAmount}
                onChange={(val) => setPhysicalAmount(val)}
                placeholder="0"
              />
            </div>

            {/* Penyebab Koreksi Saldo */}
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-text-primary">
                Penyebab Koreksi Saldo
              </label>
              <select
                value={reconcileReason}
                onChange={(e) => setReconcileReason(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface-alt/40 px-3 py-2 text-xs font-medium text-text-primary focus:outline-none focus:border-primary cursor-pointer"
              >
                {RECONCILE_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {/* Kalkulasi Selisih */}
            <div className="flex items-center justify-between text-xs pt-1 border-t border-border/60">
              <span className="text-text-secondary">Kalkulasi Selisih:</span>
              <span
                className={cn(
                  'font-bold',
                  reconcileDiff > 0
                    ? 'text-secondary'
                    : reconcileDiff < 0
                      ? 'text-danger'
                      : 'text-text-muted'
                )}
              >
                {reconcileDiff > 0
                  ? `+${formatRupiah(reconcileDiff)}`
                  : reconcileDiff < 0
                    ? `-${formatRupiah(Math.abs(reconcileDiff))}`
                    : 'Belum ada selisih'}
              </span>
            </div>

            <button
              type="submit"
              disabled={isReconciling || !selectedReconcileWallet}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0A66C2] hover:bg-[#0958A8] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isReconciling ? 'Menerapkan...' : 'Terapkan Rekonsiliasi Saldo'}</span>
            </button>

            <p className="text-[10px] text-center text-text-muted leading-relaxed">
              Sistem akan otomatis membukukan selisih ke pos &lsquo;Penyesuaian Saldo Kas&rsquo;.
            </p>
          </div>
        </form>
      </div>

      {/* 5. Bottom Privacy & Export Ledger Banner */}
      <div className="bg-surface rounded-2xl border border-border/80 shadow-xs p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-text-primary">
              Semua Rekening Dikelola Secara Privat (Offline First)
            </h4>
            <p className="text-[11px] text-text-secondary truncate mt-0.5">
              Nomor rekening dan informasi saldo tidak pernah dikirim ke server pihak ketiga
              manapun. Data tersimpan aman dalam browser IndexedDB Anda.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportLedgerCSV}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-alt text-text-primary text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-primary" />
          <span>Export Ledger CSV</span>
        </button>
      </div>
    </div>
  );
}
