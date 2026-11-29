'use client';

import React from 'react';
import Link from 'next/link';
import {
  LayoutGrid,
  History,
  HelpCircle,
  Database,
  Download,
  Upload,
  FileSpreadsheet,
  Trash2,
  HardDrive,
  Keyboard,
  Smartphone,
  Shield,
  CheckCircle2,
} from 'lucide-react';
import { useUIStore } from '@/lib/stores/uiStore';

export function DesktopFooter() {
  const { showToast } = useUIStore();

  const handleShortcutClick = () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })
    );
  };

  return (
    <footer className="hidden md:block bg-surface border-t border-border/80 mt-auto">
      <div className="max-w-[1280px] mx-auto px-6 py-10">
        {/* Top 4-Column Grid */}
        <div className="grid grid-cols-12 gap-8">
          {/* Col 1: Brand & Privacy Summary */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-3.5 pr-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 border border-border/60 flex items-center justify-center overflow-hidden shrink-0">
                <img src="/Logo.png" alt="Nyatet Gan" className="w-full h-full object-cover" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-text-primary tracking-tight">
                    Nyatet Gan
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-surface-alt border border-border text-[9px] font-bold tracking-wider text-primary uppercase leading-none">
                    SAAS
                  </span>
                </div>
                <p className="text-[11px] text-text-secondary leading-tight mt-0.5">
                  Pencatatan Keuangan Pribadi Berbasis Privasi
                </p>
              </div>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Aplikasi pencatatan arus kas dan anggaran harian yang mengutamakan privasi penuh.
              Seluruh data transaksi, mutasi saldo, serta rincian dompet tersimpan secara lokal
              dan terenkripsi di IndexedDB peramban Anda tanpa pengiriman data ke server pihak
              ketiga.
            </p>

            <div className="flex items-center gap-2.5 flex-wrap pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 text-[11px] font-semibold text-secondary">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                Offline Ready &amp; Encrypted
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-alt/70 border border-border text-[11px] font-medium text-text-secondary">
                <Database className="w-3 h-3 text-text-muted" />
                IndexedDB Storage
              </span>
            </div>
          </div>

          {/* Col 2: Navigasi Modul */}
          <div className="col-span-4 lg:col-span-2 flex flex-col gap-3">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-primary">
              <LayoutGrid className="w-3.5 h-3.5 text-primary" />
              <span>Navigasi Modul</span>
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-text-secondary">
              <li>
                <Link href="/" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Ringkasan Saldo</span>
                </Link>
              </li>
              <li>
                <Link href="/transactions" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Mutasi Transaksi</span>
                </Link>
              </li>
              <li>
                <Link href="/wallets" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Dompet &amp; Sumber Dana</span>
                </Link>
              </li>
              <li>
                <Link href="/budget" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Alokasi Target Anggaran</span>
                </Link>
              </li>
              <li>
                <Link href="/" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Kalender Belanja</span>
                </Link>
              </li>
              <li>
                <Link href="/reports" className="hover:text-primary transition-colors flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-text-muted/60" />
                  <span>Laporan &amp; Analitik</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Cadangan & Berkas */}
          <div className="col-span-4 lg:col-span-3 flex flex-col gap-3">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-primary">
              <History className="w-3.5 h-3.5 text-primary" />
              <span>Cadangan &amp; Berkas</span>
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-text-secondary">
              <li>
                <Link href="/settings" className="hover:text-primary transition-colors flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Buat Cadangan (Backup .json)</span>
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-primary transition-colors flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Impor / Pulihkan Data</span>
                </Link>
              </li>
              <li>
                <Link href="/reports" className="hover:text-primary transition-colors flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Ekspor PDF &amp; Spreadsheet</span>
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-primary transition-colors flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Hapus Cache Lokal</span>
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-primary transition-colors flex items-center gap-2">
                  <HardDrive className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Manajemen Kuota Browser</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Bantuan & Info */}
          <div className="col-span-4 lg:col-span-2 flex flex-col gap-3">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-text-primary">
              <HelpCircle className="w-3.5 h-3.5 text-primary" />
              <span>Bantuan &amp; Info</span>
            </h4>
            <ul className="flex flex-col gap-2 text-xs text-text-secondary">
              <li>
                <button
                  type="button"
                  onClick={handleShortcutClick}
                  className="hover:text-primary transition-colors flex items-center gap-2 cursor-pointer text-left"
                >
                  <Keyboard className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Shortcut Tombol (⌘K)</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    showToast('Nyatet Gan mendukung PWA: install ke desktop/HP untuk akses offline penuh.', 'info')
                  }
                  className="hover:text-primary transition-colors flex items-center gap-2 cursor-pointer text-left"
                >
                  <Smartphone className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Panduan Offline PWA</span>
                </button>
              </li>
              <li>
                <Link href="/settings" className="hover:text-primary transition-colors flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-text-muted shrink-0" />
                  <span>Kebijakan Privasi Mandiri</span>
                </Link>
              </li>
              <li className="pt-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-secondary">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Versi Web v2.4.0</span>
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-border/70 mt-8 pt-5 flex items-center justify-between gap-4 text-[11px] text-text-muted">
          <p>
            &copy; {new Date().getFullYear()} Nyatet Gan. Hak Cipta Dilindungi. Simpanan Lokal Mandiri.
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 text-secondary font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              Data aman di perangkat Anda
            </span>
            <span className="flex items-center gap-1.5">
              <span>•</span>
              <span>Bebas pelacak analitik</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
