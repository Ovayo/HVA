import React, { useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Boxes,
  FileText,
  Plus,
  Receipt,
  Users,
  WifiOff,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthGate } from './components/AuthGate';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView } from './components/InventoryView';
import { LedgerView } from './components/LedgerView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuickSaleSheet } from './components/QuickSaleSheet';
import { ReportsView } from './components/ReportsView';
import { StudioProvider, useStudio } from './context/StudioContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { AppTab, SaleOrder } from './types/hva';
import { getCurrentMonthKey } from './utils/format';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'ledger', label: 'Ledger', icon: BookOpen },
  { id: 'customers', label: 'Clients', icon: Users },
  { id: 'inventory', label: 'Stock', icon: Boxes },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: FileText },
];

const EDITORIAL_EASE = [0.16, 1, 0.3, 1] as const;

const tabPageVariants = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? 18 : -18,
    y: 4,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    transition: {
      duration: 0.22,
      ease: EDITORIAL_EASE,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir === 0 ? 0 : dir > 0 ? -12 : 12,
    transition: {
      duration: 0.13,
      ease: EDITORIAL_EASE,
    },
  }),
};

const StudioShell: React.FC = () => {
  const { user, authReady, workspaceLoading, pendingWriteCount } = useStudio();
  const { isOnline } = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [tabDirection, setTabDirection] = useState<number>(0);
  const prevTabIndexRef = useRef<number>(0);

  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [saleSheetOpen, setSaleSheetOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<SaleOrder | null>(null);
  const [prefilledClientName, setPrefilledClientName] = useState('');

  const navigateToTab = (nextTab: AppTab) => {
    if (nextTab === activeTab) return;
    const nextIdx = NAV_ITEMS.findIndex((i) => i.id === nextTab);
    const prevIdx = prevTabIndexRef.current;
    setTabDirection(nextIdx >= prevIdx ? 1 : -1);
    prevTabIndexRef.current = nextIdx;
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady || (user && workspaceLoading)) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
          className="text-center space-y-3"
        >
          <img
            src="/assets/aistudio/Logo_2f107348.png"
            alt="HVA Beauty Bar Logo"
            className="w-20 h-20 rounded-full object-cover border border-[#D8C7B8] mx-auto"
          />
          <p className="font-display text-2xl font-bold text-[#1A1715]">
            House of Vuyo April
          </p>
          <p className="text-xs text-[#6B625B]">Loading synchronized studio ledger...</p>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
      >
        <AuthGate />
      </motion.div>
    );
  }

  const openNewSale = () => {
    setEditingSale(null);
    setPrefilledClientName('');
    setSaleSheetOpen(true);
  };

  const openNewSaleForClient = (clientName: string) => {
    setEditingSale(null);
    setPrefilledClientName(clientName);
    setSaleSheetOpen(true);
  };

  const openEditSale = (sale: SaleOrder) => {
    setEditingSale(sale);
    setPrefilledClientName('');
    setSaleSheetOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#1A1715] flex flex-col">
      {/* Desktop & Mobile Top Bar (<= 52px on mobile, strict 3-zone contract on desktop) */}
      <header className="sticky top-0 z-30 bg-[#FAF9F7]/95 backdrop-blur-md border-b border-[#E7E3DC] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateToTab('overview')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer btn-tactile"
          >
            <img
              src="/assets/aistudio/Logo_2f107348.png"
              alt="HVA Beauty Bar"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-[#D8C7B8] shrink-0"
            />
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1A1715]">
              HVA Beauty Bar
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links with Gliding Bronze Underline */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'text-[#1A1715] font-semibold'
                      : 'text-[#5C544E] hover:text-[#1A1715]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                      className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#9A6B2F] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden lg:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={openNewSale}
              className="min-h-[38px] sm:min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-[#1A1715] text-[#FAF9F7] text-xs sm:text-sm font-semibold hover:bg-[#2F2A26] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer btn-tactile"
            >
              <Plus className="w-4 h-4 text-[#C4934F]" />
              <span>Log Sale</span>
            </button>
          </div>
        </div>
      </header>

      {/* Real Offline / Queued Sync Notice (only shown when offline or pending writes exist) */}
      <AnimatePresence initial={false}>
        {(!isOnline || pendingWriteCount > 0) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
            className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2 text-xs text-[#92400E] no-print"
          >
            <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 font-medium">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {!isOnline
                  ? 'Offline Mode — New sales and stock changes are saved on your phone and will sync automatically when connected.'
                  : `Syncing ${pendingWriteCount} offline change${pendingWriteCount > 1 ? 's' : ''} to linked devices...`}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Viewport with Smooth Page Transitions */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 overflow-x-clip">
        <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
          <motion.div
            key={activeTab}
            custom={tabDirection}
            variants={tabPageVariants}
            initial="enter"
            animate="center"
            exit="exit"
          >
            {activeTab === 'overview' && (
              <DashboardView
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                onOpenNewSale={openNewSale}
                onEditSale={openEditSale}
                onNavigateTab={navigateToTab}
              />
            )}
            {activeTab === 'ledger' && (
              <LedgerView
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                onOpenNewSale={openNewSale}
                onEditSale={openEditSale}
              />
            )}
            {activeTab === 'customers' && (
              <CustomersView
                onOpenNewSaleForClient={openNewSaleForClient}
                onEditSale={openEditSale}
              />
            )}
            {activeTab === 'inventory' && <InventoryView />}
            {activeTab === 'expenses' && (
              <ExpensesView selectedMonth={selectedMonth} onChangeMonth={setSelectedMonth} />
            )}
            {activeTab === 'reports' && (
              <ReportsView selectedMonth={selectedMonth} onChangeMonth={setSelectedMonth} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (58px + safe area, <= 15% cap with top bar) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E3DC] pb-safe no-print"
      >
        <div className="grid grid-cols-6 h-[58px] items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer btn-tactile ${
                  active ? 'text-[#1A1715]' : 'text-[#7D736B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute top-0 left-3 right-3 h-[2px] bg-[#9A6B2F] rounded-b-full"
                  />
                )}
                <Icon
                  className={`w-5 h-5 transition-transform duration-150 ${
                    active ? 'text-[#9A6B2F] scale-105' : ''
                  }`}
                />
                <span className={`text-[10px] tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Rapid Mobile / Desktop Sale Entry Sheet */}
      <QuickSaleSheet
        isOpen={saleSheetOpen}
        editingSale={editingSale}
        initialClientName={prefilledClientName}
        onClose={() => {
          setSaleSheetOpen(false);
          setEditingSale(null);
          setPrefilledClientName('');
        }}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StudioProvider>
          <StudioShell />
        </StudioProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
