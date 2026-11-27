import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio } from '../context/StudioContext';
import type { AppTab, SaleOrder } from '../types/hva';
import {
  calcSaleProfit,
  computeMonthlySummary,
  formatMonthLabel,
  formatShortDate,
  formatZAR,
  shiftMonthKey,
} from '../utils/format';

interface DashboardViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
  onOpenNewSale: () => void;
  onEditSale: (sale: SaleOrder) => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  selectedMonth,
  onChangeMonth,
  onOpenNewSale,
  onEditSale,
  onNavigateTab,
}) => {
  const { sales, expenses, inventory, toggleSaleQuickField } = useStudio();
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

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

  const dailySeries = useMemo(() => {
    const byDay = new Map<string, { date: string; label: string; revenue: number; profit: number }>();
    for (const s of monthSales) {
      const { grossProfit } = calcSaleProfit(s);
      const dayNum = s.date.slice(8, 10);
      const existing = byDay.get(s.date) || {
        date: s.date,
        label: dayNum,
        revenue: 0,
        profit: 0,
      };
      existing.revenue += s.price;
      existing.profit += grossProfit;
      byDay.set(s.date, existing);
    }
    return Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [monthSales]);

  const maxDailyVal = useMemo(
    () => Math.max(500, ...dailySeries.map((d) => d.revenue)),
    [dailySeries]
  );

  const serviceBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; count: number; revenue: number; profit: number }>();
    for (const s of monthSales) {
      const tags = s.serviceTags.length > 0 ? s.serviceTags : [s.serviceSummary];
      const splitRev = s.price / tags.length;
      const splitProfit = (s.price - s.materialCost) / tags.length;
      for (const tag of tags) {
        const cur = map.get(tag) || { name: tag, count: 0, revenue: 0, profit: 0 };
        cur.count += 1;
        cur.revenue += splitRev;
        cur.profit += splitProfit;
        map.set(tag, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
  }, [monthSales]);

  const priorityQueue = useMemo(() => {
    return monthSales
      .filter((s) => !s.paid || !s.checkedOut || s.workStatus !== 'completed')
      .slice(0, 5);
  }, [monthSales]);

  const lowStockItems = useMemo(
    () => inventory.filter((i) => i.quantity <= i.reorderLevel),
    [inventory]
  );

  const activeDayPoint = dailySeries.find((d) => d.date === hoveredDay) || dailySeries[dailySeries.length - 1] || null;

  return (
    <div className="space-y-6">
      {/* Studio Month Header & Quick Record Action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            House of Vuyo April &middot; Performance Overview
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1715] text-balance">
            {formatMonthLabel(selectedMonth)}
          </h1>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center rounded-xl border border-[#E7E3DC] bg-white p-1">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, -1))}
              aria-label="Previous month"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] text-[#4A433D] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs font-semibold font-mono-nums text-[#1A1715] whitespace-nowrap">
              {selectedMonth}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthKey(selectedMonth, 1))}
              aria-label="Next month"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] text-[#4A433D] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNewSale}
            className="hidden sm:inline-flex items-center gap-2 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1A1715] text-[#FAF9F7] text-sm font-semibold hover:bg-[#2F2A26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C4934F]" />
            <span>Record Sale</span>
          </button>
        </div>
      </div>

      {/* Month-Scoped Analytics Content with Smooth Crossfade */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedMonth}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 space-y-1 card-interactive"
        >
          <p className="text-xs font-medium text-[#6B625B]">Service Revenue</p>
          <p className="font-mono-nums text-2xl sm:text-3xl font-semibold text-[#1A1715] tracking-tight">
            {formatZAR(summary.serviceRevenue)}
          </p>
          <p className="text-xs text-[#6B625B] font-mono-nums">
            {summary.orderCount} orders &middot; CF {formatZAR(summary.courierCollected)}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.035, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 space-y-1 card-interactive"
        >
          <p className="text-xs font-medium text-[#6B625B]">Net Profit &amp; Margin</p>
          <p
            className={`font-mono-nums text-2xl sm:text-3xl font-semibold tracking-tight ${
              summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {formatZAR(summary.netProfit)}
          </p>
          <p className="text-xs text-[#6B625B] font-mono-nums">
            {summary.netMarginPct}% net &middot; {summary.grossMarginPct}% gross
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.07, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 space-y-1 card-interactive"
        >
          <p className="text-xs font-medium text-[#6B625B]">Unpaid Receivables</p>
          <p
            className={`font-mono-nums text-2xl sm:text-3xl font-semibold tracking-tight ${
              summary.unpaidReceivables > 0 ? 'text-[#B45309]' : 'text-[#1A1715]'
            }`}
          >
            {formatZAR(summary.unpaidReceivables)}
          </p>
          <p className="text-xs text-[#6B625B] font-mono-nums">
            {summary.unpaidCount} unpaid &middot; {summary.paidCount} paid
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.105, ease: [0.16, 1, 0.3, 1] }}
          className="bg-white border border-[#E7E3DC] rounded-2xl p-4 sm:p-5 space-y-1 card-interactive"
        >
          <p className="text-xs font-medium text-[#6B625B]">Stock Value (Cost)</p>
          <p className="font-mono-nums text-2xl sm:text-3xl font-semibold text-[#1A1715] tracking-tight">
            {formatZAR(summary.stockValueAtCost)}
          </p>
          <p
            className={`text-xs font-mono-nums ${
              summary.lowStockCount > 0 ? 'text-[#B45309] font-medium' : 'text-[#6B625B]'
            }`}
          >
            {summary.lowStockCount > 0
              ? `${summary.lowStockCount} low stock alert${summary.lowStockCount > 1 ? 's' : ''}`
              : 'All stock healthy'}
          </p>
        </motion.div>
      </div>

      {/* Main Bento Grid: Chart + Service Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Daily Revenue vs Profit Chart */}
        <section className="lg:col-span-7 bg-white border border-[#E7E3DC] rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1A1715]">
                Daily Revenue &amp; Gross Profit
              </h2>
              <p className="text-xs text-[#6B625B]">
                Tap or hover any trading day to inspect figures
              </p>
            </div>
            {activeDayPoint && (
              <div className="text-right font-mono-nums text-xs">
                <p className="font-semibold text-[#1A1715]">
                  {formatShortDate(activeDayPoint.date)}
                </p>
                <p className="text-[#5C544E]">
                  Rev {formatZAR(activeDayPoint.revenue)} &middot;{' '}
                  <span className="text-[#15803D]">Profit {formatZAR(activeDayPoint.profit)}</span>
                </p>
              </div>
            )}
          </div>

          {dailySeries.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[#6B625B]">
                No sales recorded for {formatMonthLabel(selectedMonth)} yet.
              </p>
              <button
                type="button"
                onClick={onOpenNewSale}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#1A1715] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Log First Sale</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-44 flex items-end gap-2 sm:gap-3 pt-4 border-b border-[#E7E3DC] overflow-x-auto pb-1">
                {dailySeries.map((day) => {
                  const revH = Math.max(8, Math.round((day.revenue / maxDailyVal) * 100));
                  const profH = Math.max(4, Math.round((Math.max(0, day.profit) / maxDailyVal) * 100));
                  const isFocused = activeDayPoint?.date === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHoveredDay(day.date)}
                      onClick={() => setHoveredDay(day.date)}
                      className="flex-1 min-w-[34px] h-full flex flex-col justify-end items-center gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full max-w-[36px] flex-1 flex items-end justify-center gap-1">
                        <div
                          style={{ height: `${revH}%` }}
                          className={`w-3 sm:w-3.5 rounded-t-md transition-opacity ${
                            isFocused ? 'bg-[#1A1715]' : 'bg-[#1A1715]/75 group-hover:bg-[#1A1715]'
                          }`}
                        />
                        <div
                          style={{ height: `${profH}%` }}
                          className={`w-3 sm:w-3.5 rounded-t-md transition-opacity ${
                            isFocused ? 'bg-[#9A6B2F]' : 'bg-[#9A6B2F]/70 group-hover:bg-[#9A6B2F]'
                          }`}
                        />
                      </div>
                      <span className="font-mono-nums text-[11px] text-[#6B625B]">
                        {day.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-5 text-xs text-[#5C544E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1A1715]" />
                  Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#9A6B2F]" />
                  Gross Profit
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Top Services Breakdown */}
        <section className="lg:col-span-5 bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#1A1715]">
              Service Mix &amp; Margins
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-semibold text-[#9A6B2F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full P&amp;L</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {serviceBreakdown.length === 0 ? (
            <p className="text-sm text-[#6B625B] py-8 text-center">
              Service breakdown appears after your first logged job.
            </p>
          ) : (
            <div className="space-y-3.5">
              {serviceBreakdown.map((srv) => {
                const maxRev = serviceBreakdown[0]?.revenue || 1;
                const widthPct = Math.max(8, Math.round((srv.revenue / maxRev) * 100));
                const margin = srv.revenue > 0 ? Math.round((srv.profit / srv.revenue) * 100) : 0;
                return (
                  <div key={srv.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1A1715] truncate pr-2">
                        {srv.name}
                      </span>
                      <span className="font-mono-nums text-[#4A433D] shrink-0">
                        {formatZAR(srv.revenue)} &middot; {margin}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F3EFEA] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1A1715]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Split: Workshop Priority Queue & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1A1715]">
                Active Workshop &amp; Unpaid Queue
              </h2>
              <p className="text-xs text-[#6B625B]">
                1-tap Mark Paid or Check Out straight from your queue
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('ledger')}
              className="text-xs font-semibold text-[#9A6B2F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open Ledger</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {priorityQueue.length === 0 ? (
            <p className="text-sm text-[#6B625B] py-6 text-center">
              All jobs for {formatMonthLabel(selectedMonth)} are paid and checked out.
            </p>
          ) : (
            <div className="divide-y divide-[#F0ECE5]">
              {priorityQueue.map((sale) => (
                <div
                  key={sale.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onEditSale(sale)}
                    className="text-left space-y-0.5 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#1A1715]">
                      {sale.clientName}{' '}
                      <span className="font-mono-nums font-normal text-xs text-[#6B625B]">
                        &middot; QT {sale.quantity} &middot; {formatShortDate(sale.date)}
                      </span>
                    </p>
                    <p className="text-xs text-[#5C544E]">
                      {sale.serviceSummary} &middot;{' '}
                      <span className="font-mono-nums font-medium text-[#1A1715]">
                        {formatZAR(sale.price)}
                      </span>
                      {sale.courierFee > 0 && (
                        <span className="font-mono-nums text-[#6B625B]">
                          {' '}
                          + {formatZAR(sale.courierFee)} CF
                        </span>
                      )}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleSaleQuickField(sale, {
                          paid: !sale.paid,
                          paymentMethod: !sale.paid ? 'Cash' : 'Pending',
                        })
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        sale.paid
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                      }`}
                    >
                      {sale.paid ? 'Paid' : 'Mark Paid'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void toggleSaleQuickField(sale, {
                          checkedOut: !sale.checkedOut,
                          workStatus: !sale.checkedOut ? 'completed' : 'in_progress',
                        })
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        sale.checkedOut
                          ? 'bg-[#1A1715] border-[#1A1715] text-white'
                          : 'bg-white border-[#D8D1C7] text-[#4A433D] hover:bg-[#F3EFEA]'
                      }`}
                    >
                      {sale.checkedOut && <Check className="w-3.5 h-3.5" />}
                      <span>{sale.checkedOut ? 'Out' : 'Check Out'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#1A1715]">
              Stock Reorder Watch
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-semibold text-[#9A6B2F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Manage Stock</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="py-6 text-center space-y-1">
              <p className="text-sm font-medium text-[#15803D]">All stock above reorder levels</p>
              <p className="text-xs text-[#6B625B]">
                Total inventory value: {formatZAR(summary.stockValueAtCost)}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0ECE5]">
              {lowStockItems.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A1715] truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-[#6B625B] font-mono-nums">
                        {item.quantity} {item.unit} left &middot; Reorder at {item.reorderLevel}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-nums text-xs font-semibold text-[#B45309] shrink-0">
                    {formatZAR(item.unitCost)}/u
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
