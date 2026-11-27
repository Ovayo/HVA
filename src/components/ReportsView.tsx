import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Laptop,
  LogOut,
  Printer,
  RefreshCw,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio } from '../context/StudioContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  computeMonthlySummary,
  formatMonthLabel,
  formatZAR,
  shiftMonthKey,
} from '../utils/format';
import {
  exportAccountantPackCSV,
  exportExpensesCSV,
  exportInventoryCSV,
  exportSalesLedgerCSV,
} from '../utils/exportCsv';
import { PWAInstallButton } from './PWAInstallButton';

interface ReportsViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  selectedMonth,
  onChangeMonth,
}) => {
  const {
    user,
    workspace,
    members,
    sentInvites,
    incomingInvites,
    availableWorkspaces,
    sales,
    expenses,
    inventory,
    inviteCompanyDevice,
    acceptWorkspaceInvite,
    switchWorkspace,
    syncLinkedDevicesToRecords,
    logout,
  } = useStudio();

  const { isOnline, lastSyncedAt } = useOnlineStatus();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'staff' | 'accountant'>('staff');
  const [inviting, setInviting] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const monthSales = useMemo(
    () => sales.filter((s) => s.monthKey === selectedMonth),
    [sales, selectedMonth]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.monthKey === selectedMonth),
    [expenses, selectedMonth]
  );
  const summary = useMemo(
    () => computeMonthlySummary(monthSales, monthExpenses, inventory),
    [monthSales, monthExpenses, inventory]
  );

  // Last 6 months comparative trend
  const sixMonthTrend = useMemo(() => {
    const keys: string[] = [];
    for (let i = -5; i <= 0; i++) {
      keys.push(shiftMonthKey(selectedMonth, i));
    }
    return keys.map((k) => {
      const ms = sales.filter((s) => s.monthKey === k);
      const me = expenses.filter((e) => e.monthKey === k);
      const sum = computeMonthlySummary(ms, me, inventory);
      return {
        monthKey: k,
        label: formatMonthLabel(k),
        revenue: sum.serviceRevenue,
        netProfit: sum.netProfit,
        orders: sum.orderCount,
      };
    });
  }, [sales, expenses, inventory, selectedMonth]);

  const isOwner = workspace && user && workspace.ownerUid === user.uid;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setSyncMessage(null);
    try {
      await inviteCompanyDevice(inviteEmail.trim(), inviteRole);
      setInviteEmail('');
      setSyncMessage('Invite sent. Once they sign in with Google and accept, click Sync Records.');
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Unable to send invite.');
    } finally {
      setInviting(false);
    }
  };

  const handleSyncRecords = async () => {
    const count = await syncLinkedDevicesToRecords();
    setSyncMessage(
      count > 0
        ? `Synchronized ${count} historical studio records with linked devices.`
        : 'All studio records are already synchronized across linked devices.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            Financial Reporting &amp; Multi-Device Sync
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1715]">
            Monthly Reports &amp; Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[#E7E3DC] bg-white p-1">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
              aria-label="Previous month"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-semibold font-mono-nums">
              {selectedMonth}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
              aria-label="Next month"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Pending Workspace Invites Banner (for linked staff devices) */}
      {incomingInvites.length > 0 && (
        <div className="bg-white border border-[#9A6B2F] rounded-2xl p-4 space-y-3 no-print">
          <h2 className="text-sm font-bold text-[#1A1715]">
            Studio Workspace Invitation Available
          </h2>
          {incomingInvites.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#F0ECE5]"
            >
              <p className="text-xs text-[#4A433D]">
                You were invited to join <strong>{inv.workspaceName}</strong> as{' '}
                <strong>{inv.role}</strong>.
              </p>
              <button
                type="button"
                onClick={() => void acceptWorkspaceInvite(inv)}
                className="min-h-[40px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold cursor-pointer"
              >
                Join &amp; Sync Studio
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Monthly Profit & Loss Statement + Accountant Exports */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedMonth}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E7E3DC] rounded-2xl p-5 sm:p-6 space-y-4 print-break-inside-avoid">
          <div className="flex items-start justify-between gap-4 border-b border-[#E7E3DC] pb-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/Logo_2f107348.png"
                alt="HVA Beauty Bar"
                className="w-12 h-12 rounded-full object-cover border border-[#D8C7B8] shrink-0"
              />
              <div>
                <p className="text-xs font-semibold text-[#9A6B2F]">
                  HVA Beauty Bar &mdash; House of Vuyo April
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1A1715]">
                  Profit &amp; Loss Statement &mdash; {formatMonthLabel(selectedMonth)}
                </h2>
              </div>
            </div>
            <span className="font-mono-nums text-xs text-[#6B625B]">ZAR</span>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between py-1">
              <span className="text-[#4A433D]">Service Revenue ({summary.orderCount} orders)</span>
              <span className="font-mono-nums font-semibold text-[#1A1715]">
                {formatZAR(summary.serviceRevenue, true)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-[#4A433D]">Courier Fees Billed (CF)</span>
              <span className="font-mono-nums font-medium text-[#1A1715]">
                {formatZAR(summary.courierCollected, true)}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-t border-[#F0ECE5] font-semibold">
              <span>Total Billed Revenue</span>
              <span className="font-mono-nums">{formatZAR(summary.totalBilled, true)}</span>
            </div>

            <div className="flex items-center justify-between py-1 text-[#5C544E]">
              <span>Less: Direct Material Costs (Lace, Thread, Serums)</span>
              <span className="font-mono-nums">-{formatZAR(summary.materialCosts, true)}</span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-t border-[#F0ECE5] font-semibold">
              <span>Gross Profit ({summary.grossMarginPct}% margin)</span>
              <span className="font-mono-nums text-[#15803D]">
                {formatZAR(summary.grossProfit, true)}
              </span>
            </div>

            <div className="flex items-center justify-between py-1 text-[#5C544E]">
              <span>Less: Operating &amp; Restock Expenses</span>
              <span className="font-mono-nums">-{formatZAR(summary.operatingExpenses, true)}</span>
            </div>
            <div className="flex items-center justify-between py-2.5 border-t-2 border-[#1A1715] text-base font-bold">
              <span>Net Operating Profit ({summary.netMarginPct}% margin)</span>
              <span
                className={`font-mono-nums ${
                  summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatZAR(summary.netProfit, true)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#F0ECE5] grid grid-cols-3 gap-3 text-xs font-mono-nums">
            <div>
              <span className="block text-[#6B625B] font-sans">Collected Cash/EFT</span>
              <strong className="text-[#1A1715]">{formatZAR(summary.collectedRevenue)}</strong>
            </div>
            <div>
              <span className="block text-[#6B625B] font-sans">Unpaid Receivables</span>
              <strong className="text-[#B45309]">{formatZAR(summary.unpaidReceivables)}</strong>
            </div>
            <div>
              <span className="block text-[#6B625B] font-sans">Closing Stock Value</span>
              <strong className="text-[#1A1715]">{formatZAR(summary.stockValueAtCost)}</strong>
            </div>
          </div>
        </section>

        {/* Accountant Export Hub */}
        <section className="lg:col-span-5 bg-white border border-[#E7E3DC] rounded-2xl p-5 sm:p-6 space-y-4 no-print">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1A1715]">
              Accountant Export Pack
            </h2>
            <p className="text-xs text-[#6B625B] mt-1">
              Download clean Excel-compatible CSV spreadsheets formatted in South African Rand (ZAR).
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() =>
                exportAccountantPackCSV(
                  workspace?.name || 'HVA Studio',
                  selectedMonth,
                  monthSales,
                  monthExpenses,
                  inventory
                )
              }
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#1A1715] text-white text-sm font-semibold hover:bg-[#2F2A26] flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-[#C4934F]" />
                <span>Complete Monthly Pack (P&amp;L + Ledger)</span>
              </span>
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => exportSalesLedgerCSV(monthSales, selectedMonth)}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] flex items-center justify-between cursor-pointer"
            >
              <span>Sales &amp; Repairs Ledger ({monthSales.length} rows)</span>
              <Download className="w-4 h-4 text-[#5C544E]" />
            </button>

            <button
              type="button"
              onClick={() => exportExpensesCSV(monthExpenses, selectedMonth)}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] flex items-center justify-between cursor-pointer"
            >
              <span>Monthly Expenses ({monthExpenses.length} rows)</span>
              <Download className="w-4 h-4 text-[#5C544E]" />
            </button>

            <button
              type="button"
              onClick={() => exportInventoryCSV(inventory)}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] flex items-center justify-between cursor-pointer"
            >
              <span>Closing Inventory Valuation ({inventory.length} SKUs)</span>
              <Download className="w-4 h-4 text-[#5C544E]" />
            </button>
          </div>
        </section>
      </div>

      {/* 6-Month Comparative Performance Table */}
      <section className="bg-white border border-[#E7E3DC] rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[#1A1715]">
          6-Month Financial Trend
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E7E3DC] text-xs font-semibold text-[#5C544E]">
                <th className="py-2.5 pr-4">Month</th>
                <th className="py-2.5 px-3 text-right">Orders</th>
                <th className="py-2.5 px-3 text-right">Service Revenue</th>
                <th className="py-2.5 pl-3 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE5]">
              {sixMonthTrend.map((row) => (
                <tr
                  key={row.monthKey}
                  className={row.monthKey === selectedMonth ? 'bg-[#FAF9F7] font-semibold' : ''}
                >
                  <td className="py-2.5 pr-4 text-[#1A1715]">{row.label}</td>
                  <td className="py-2.5 px-3 text-right font-mono-nums text-xs">
                    {row.orders}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-nums">
                    {formatZAR(row.revenue)}
                  </td>
                  <td
                    className={`py-2.5 pl-3 text-right font-mono-nums ${
                      row.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {formatZAR(row.netProfit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
        </motion.div>
      </AnimatePresence>

      {/* Linked Company Devices, Offline Sync & PWA Install */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
        <section className="lg:col-span-7 bg-white border border-[#E7E3DC] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1A1715]">
                Linked Company Devices
              </h2>
              <p className="text-xs text-[#6B625B]">
                Sign in with the same Google account on your phone and laptop for automatic sync, or link staff &amp; accountant emails below.
              </p>
            </div>
            <Laptop className="w-5 h-5 text-[#9A6B2F] shrink-0" />
          </div>

          {availableWorkspaces.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[#4A433D]">Active Studio:</span>
              {availableWorkspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => void switchWorkspace(ws.id)}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    workspace?.id === ws.id
                      ? 'bg-[#1A1715] border-[#1A1715] text-white'
                      : 'bg-white border-[#D8D1C7] text-[#1A1715]'
                  }`}
                >
                  {ws.name}
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-[#F0ECE5] border-t border-b border-[#F0ECE5]">
            {members.map((m) => (
              <div key={m.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#1A1715]">{m.displayName}</p>
                  <p className="text-[#6B625B]">{m.email}</p>
                </div>
                <span className="font-mono-nums capitalize text-[#5C544E]">{m.role}</span>
              </div>
            ))}
            {sentInvites
              .filter((i) => i.status === 'pending')
              .map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#1A1715]">{inv.invitedEmail}</p>
                    <p className="text-[#B45309]">Pending acceptance &middot; {inv.role}</p>
                  </div>
                </div>
              ))}
          </div>

          {isOwner && (
            <div className="space-y-3">
              <form onSubmit={(e) => void handleInvite(e)} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="staff.device@gmail.com"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D8D1C7] text-sm"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'staff' | 'accountant')}
                  className="min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-xs bg-white"
                >
                  <option value="staff">Staff Phone</option>
                  <option value="accountant">Accountant</option>
                </select>
                <button
                  type="submit"
                  disabled={inviting}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Link Email</span>
                </button>
              </form>

              <button
                type="button"
                onClick={() => void handleSyncRecords()}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#D8D1C7] text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync All Records to Linked Devices</span>
              </button>

              {syncMessage && (
                <p className="text-xs text-[#15803D] font-medium">{syncMessage}</p>
              )}
            </div>
          )}
        </section>

        {/* Phone Install & Offline Persistence Card */}
        <section className="lg:col-span-5 bg-white border border-[#E7E3DC] rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#1A1715]">
              Phone App &amp; Offline Sync
            </h2>
            <div className="flex items-start gap-2.5 text-xs text-[#4A433D]">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              ) : (
                <WifiOff className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold text-[#1A1715]">
                  {isOnline ? 'Connected & Synchronized' : 'Offline Mode Active'}
                </p>
                <p className="text-[#6B625B] mt-0.5">
                  {lastSyncedAt
                    ? `Last cloud sync at ${lastSyncedAt.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}.`
                    : 'Local IndexedDB cache stores all sales, stock, and expenses offline.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-[#4A433D]">
              <CheckCircle2 className="w-4 h-4 text-[#9A6B2F] shrink-0 mt-0.5" />
              <span>
                Install HVA Ledger to your phone home screen for instant 1-tap access without opening a browser.
              </span>
            </div>

            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>

          <div className="pt-4 border-t border-[#F0ECE5] flex items-center justify-between gap-3">
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-[#1A1715] truncate">
                {user?.displayName || 'Studio Account'}
              </p>
              <p className="text-[#6B625B] truncate">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#E7E3DC] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
