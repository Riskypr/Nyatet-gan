'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  X,
  History,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { db } from '@/lib/db/dexie';
import { categoryService } from '@/lib/services/categoryService';
import { useWalletStore } from '@/lib/stores/walletStore';
import { useTransactionStore } from '@/lib/stores/transactionStore';
import { useUIStore } from '@/lib/stores/uiStore';
import { Category, Transaction, TransactionType } from '@/lib/types';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { formatDateDisplay } from '@/lib/utils/date';
import { formatRupiah } from '@/lib/utils/currency';
import { cn } from '@/lib/utils/cn';

const RECENT_SEARCH_KEY = 'nyatet_recent_searches';

function parseSmartQuery(raw: string): {
  minAmount?: number;
  maxAmount?: number;
  textQuery: string;
} {
  const trimmed = raw.trim().toLowerCase();
  const match = trimmed.match(/^([<>]=?)\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?$/i);
  if (match) {
    const op = match[1];
    let num = parseFloat(match[2].replace(',', '.'));
    const unit = (match[3] || '').toLowerCase();
    if (unit === 'rb' || unit === 'ribu' || unit === 'k') num *= 1_000;
    if (unit === 'jt' || unit === 'juta') num *= 1_000_000;
    if (op.startsWith('>')) return { minAmount: num, textQuery: '' };
    return { maxAmount: num, textQuery: '' };
  }
  return { textQuery: trimmed };
}

export function DesktopHeaderSearch() {
  const { wallets } = useWalletStore();
  const { transactions: monthlyTransactions } = useTransactionStore();
  const { openTransactionDetail } = useUIStore();

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load transactions & categories when dropdown opens or monthly data changes
  useEffect(() => {
    if (!isOpen) return;

    Promise.all([
      db.transactions.orderBy('date').reverse().toArray(),
      categoryService.getAll(),
    ]).then(([txs, cats]) => {
      setAllTransactions(txs);
      setCategories(cats);
    });

    try {
      const saved = localStorage.getItem(RECENT_SEARCH_KEY);
      if (saved) setRecentSearches(JSON.parse(saved));
    } catch {
      // ignore storage error
    }
  }, [isOpen, monthlyTransactions]);

  // Focus input on Cmd+K / Ctrl+K on desktop
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (window.innerWidth >= 768) {
          e.preventDefault();
          inputRef.current?.focus();
          setIsOpen(true);
        }
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const walletMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter((r) => r !== clean)].slice(0, 5);
    setRecentSearches(updated);
    try {
      localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const filteredResults = useMemo(() => {
    const { minAmount, maxAmount, textQuery } = parseSmartQuery(query);

    return allTransactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (minAmount !== undefined && tx.amount < minAmount) return false;
      if (maxAmount !== undefined && tx.amount > maxAmount) return false;

      if (textQuery) {
        const cat = categoryMap.get(tx.categoryId);
        const wallet = walletMap.get(tx.walletId);
        const searchable = [
          tx.note || '',
          cat?.name || '',
          wallet?.name || '',
          String(tx.amount),
        ]
          .join(' ')
          .toLowerCase();
        if (!searchable.includes(textQuery)) return false;
      }

      return true;
    });
  }, [allTransactions, query, typeFilter, categoryMap, walletMap]);

  const hasActiveFilter = query.trim().length > 0 || typeFilter !== 'all';
  const displayResults = hasActiveFilter
    ? filteredResults.slice(0, 8)
    : allTransactions.slice(0, 5);

  const handleSelectTransaction = (tx: Transaction) => {
    if (query.trim()) {
      saveRecentSearch(query);
    }
    setIsOpen(false);
    openTransactionDetail(tx);
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-[300px]">
      {/* Real Interactive Search Input in Header */}
      <div
        className={cn(
          'flex items-center gap-2 w-full px-3 py-1.5 rounded-xl border transition-all',
          isOpen
            ? 'bg-white/16 border-sky-300/60 ring-2 ring-sky-400/20'
            : 'bg-white/8 hover:bg-white/12 border-white/12'
        )}
      >
        <Search className="w-3.5 h-3.5 text-slate-300/90 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder="Cari transaksi, pos belanja..."
          aria-label="Cari transaksi atau pos belanja"
          className="w-full bg-transparent text-xs text-white placeholder:text-slate-300/75 focus:outline-none min-w-0"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="p-0.5 rounded-md text-slate-300 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            aria-label="Bersihkan pencarian"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-semibold text-slate-200 shrink-0 select-none">
            ⌘K
          </kbd>
        )}
      </div>

      {/* Anchored Live Search Dropdown */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-[420px] max-w-[90vw] rounded-2xl bg-surface border border-border shadow-2xl text-text-primary overflow-hidden z-50">
          {/* Type Filter Pills */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border/70 bg-surface-alt/40">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'expense', label: 'Pengeluaran' },
                  { id: 'income', label: 'Pemasukan' },
                  { id: 'transfer', label: 'Transfer' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
                    typeFilter === tab.id
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-text-muted">
              Tip: <code className="text-primary font-semibold">&gt;50rb</code>
            </span>
          </div>

          {/* Recent Searches (only when query is empty) */}
          {!query.trim() && recentSearches.length > 0 && (
            <div className="px-3.5 py-2 border-b border-border/60 flex items-center gap-1.5 flex-wrap">
              <History className="w-3 h-3 text-text-muted shrink-0" />
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="px-2 py-0.5 rounded-full bg-surface-alt hover:bg-primary/10 text-[11px] font-medium text-text-secondary hover:text-primary transition-colors cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          )}

          {/* Results List */}
          <div className="max-h-[340px] overflow-y-auto divide-y divide-border/50">
            <div className="px-3.5 py-1.5 bg-surface-alt/20 text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                {hasActiveFilter
                  ? `Hasil Pencarian (${filteredResults.length})`
                  : 'Transaksi Terbaru'}
              </span>
            </div>

            {displayResults.length > 0 ? (
              displayResults.map((tx) => {
                const cat = categoryMap.get(tx.categoryId);
                const w = walletMap.get(tx.walletId);
                const isIncome = tx.type === 'income';
                const title = tx.note?.trim() || cat?.name || (isIncome ? 'Pemasukan' : 'Pengeluaran');

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => handleSelectTransaction(tx)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-surface-alt/70 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CategoryIcon
                        name={cat?.icon || (isIncome ? 'Coins' : 'Tag')}
                        color={cat?.color || (isIncome ? '#057642' : '#0A66C2')}
                        size="sm"
                        className="rounded-xl shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-text-primary truncate">{title}</p>
                        <p className="text-[11px] text-text-secondary truncate">
                          {cat?.name || 'Umum'}
                          {w ? ` • ${w.name}` : ''}
                          {` • ${formatDateDisplay(tx.date)}`}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        'text-xs font-extrabold shrink-0',
                        isIncome ? 'text-secondary' : 'text-danger'
                      )}
                    >
                      {isIncome ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="py-8 px-4 text-center">
                <p className="text-xs font-semibold text-text-secondary">
                  Tidak ada transaksi yang cocok dengan &ldquo;{query}&rdquo;
                </p>
                <p className="text-[11px] text-text-muted mt-1">
                  Coba kata kunci lain atau filter nominal seperti &gt;100rb
                </p>
              </div>
            )}
          </div>

          {/* Footer Link */}
          <div className="px-3.5 py-2 border-t border-border/70 bg-surface-alt/30 flex items-center justify-between">
            <span className="text-[10px] text-text-muted">
              Tekan <kbd className="px-1 py-0.5 rounded bg-surface border border-border text-[9px]">Esc</kbd> untuk menutup
            </span>
            <Link
              href="/transactions"
              onClick={() => setIsOpen(false)}
              className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
            >
              <span>Lihat Semua Riwayat</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
