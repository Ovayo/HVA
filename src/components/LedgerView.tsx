import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio } from '../context/StudioContext';
import type { SaleOrder } from '../types/hva';
import { exportSalesLedgerCSV } from '../utils/exportCsv';
import {
  calcSaleProfit,
  formatMonthLabel,
  formatShortDate,
  formatZAR,
  shiftMonthKey,
} from '../utils/format';

interface LedgerViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
  onOpenNewSale: () => void;
  onEditSale: (sale: SaleOrder) => void;
}

type LedgerFilter = 'all' | 'to_be_done' | 'unpaid' | 'completed';

export const LedgerView: React.FC<LedgerViewProps> = ({
  selectedMonth,
  onChangeMonth,
  onOpenNewSale,
  onEditSale,
}) => {
  const { sales, toggleSaleQuickField, deleteSale } = useStudio();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const monthSales = useMemo(
    () => sales.filter((s) => s.monthKey === selectedMonth),
    [sales, selectedMonth]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthSales.filter((s) => {
      if (filter === 'to_be_done' && s.workStatus === 'completed' && s.checkedOut) return false;
      if (filter === 'unpaid' && s.paid) return false;
      if (filter === 'completed' && !s.checkedOut) return false;
      if (
        q &&
        !s.clientName.toLowerCase().includes(q) &&
        !s.serviceSummary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [monthSales, filter, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, s) => {
        acc.price += s.price;
        acc.cf += s.courierFee;
        acc.cost += s.materialCost;
        acc.qt += s.quantity;
        return acc;
      },
      { price: 0, cf: 0, cost: 0, qt: 0 }
    );
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            Client Repairs &amp; Sales Book
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1715]">
            {formatMonthLabel(selectedMonth)}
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
            onClick={() => exportSalesLedgerCSV(filtered, selectedMonth)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewSale}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold hover:bg-[#2F2A26] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C4934F]" />
            <span>New Entry</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#7D736B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name or service..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border border-[#E7E3DC] text-sm text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFEAE2] overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Entries' },
              { id: 'to_be_done', label: 'To Be Done' },
              { id: 'unpaid', label: 'Unpaid' },
              { id: 'completed', label: 'Checked Out' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active ? 'text-[#1A1715]' : 'text-[#5C544E] hover:text-[#1A1715]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ledger-filter-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 bg-white rounded-lg"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${selectedMonth}-${filter}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-5"
        >

      {/* Totals Strip */}
      <div className="bg-white border border-[#E7E3DC] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-nums">
        <span className="text-[#5C544E]">
          Showing <strong className="text-[#1A1715]">{filtered.length}</strong> entries &middot;{' '}
          <strong className="text-[#1A1715]">{totals.qt}</strong> units
        </span>
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Price: <strong className="text-[#1A1715]">{formatZAR(totals.price)}</strong>
          </span>
          <span>
            CF: <strong className="text-[#1A1715]">{formatZAR(totals.cf)}</strong>
          </span>
          <span>
            Gross Profit:{' '}
            <strong className="text-[#15803D]">{formatZAR(totals.price - totals.cost)}</strong>
          </span>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-[#5C544E]">
            No client orders match your current filter for {formatMonthLabel(selectedMonth)}.
          </p>
          <button
            type="button"
            onClick={onOpenNewSale}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Client Entry</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Card Ledger */}
          <div className="lg:hidden space-y-3">
            {filtered.map((sale) => {
              const { grossProfit, marginPct } = calcSaleProfit(sale);
              return (
                <div
                  key={sale.id}
                  className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-[#1A1715] truncate">
                          {sale.clientName}
                        </h3>
                        {sale.hasPendingWrites && (
                          <span className="text-[11px] font-medium text-[#B45309]">
                            &middot; Pending sync
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B625B] font-mono-nums">
                        {formatShortDate(sale.date)} &middot; QT {sale.quantity} &middot;{' '}
                        {sale.serviceSummary}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono-nums">
                      <p className="text-base font-bold text-[#1A1715]">
                        {formatZAR(sale.price)}
                      </p>
                      <p className="text-[11px] text-[#15803D]">
                        +{formatZAR(grossProfit)} ({marginPct}%)
                      </p>
                    </div>
                  </div>

                  {/* Quick 1-Tap Notebook Columns */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0ECE5]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSaleQuickField(sale, {
                            paid: !sale.paid,
                            paymentMethod: !sale.paid ? 'Cash' : 'Pending',
                          })
                        }
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                          sale.paid
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                            : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                        }`}
                      >
                        {sale.paid ? `Paid (${sale.paymentMethod})` : 'Unpaid'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void toggleSaleQuickField(sale, { checkedIn: !sale.checkedIn })
                        }
                        className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          sale.checkedIn
                            ? 'bg-[#1A1715] border-[#1A1715] text-white'
                            : 'bg-white border-[#D8D1C7] text-[#5C544E]'
                        }`}
                      >
                        {sale.checkedIn && <Check className="w-3 h-3 text-[#C4934F]" />}
                        <span>In</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void toggleSaleQuickField(sale, {
                            checkedOut: !sale.checkedOut,
                            workStatus: !sale.checkedOut ? 'completed' : 'in_progress',
                          })
                        }
                        className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          sale.checkedOut
                            ? 'bg-[#15803D] border-[#15803D] text-white'
                            : 'bg-white border-[#D8D1C7] text-[#5C544E]'
                        }`}
                      >
                        {sale.checkedOut && <Check className="w-3 h-3" />}
                        <span>Out</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-xs font-mono-nums text-[#6B625B] mr-1">
                        CF {sale.courierFee > 0 ? formatZAR(sale.courierFee) : 'None'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditSale(sale)}
                        aria-label={`Edit ${sale.clientName}`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4A433D] hover:bg-[#F3EFEA] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Notebook Table */}
          <div className="hidden lg:block bg-white border border-[#E7E3DC] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E3DC] bg-[#FAF9F7] text-[11px] font-semibold text-[#5C544E]">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-2 text-right">QT</th>
                    <th className="py-3 px-3">Service</th>
                    <th className="py-3 px-3 text-right">Price</th>
                    <th className="py-3 px-3 text-right">CF</th>
                    <th className="py-3 px-3 text-right">Profit (Margin)</th>
                    <th className="py-3 px-3 text-center">Paid</th>
                    <th className="py-3 px-2 text-center">In</th>
                    <th className="py-3 px-2 text-center">Out</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE5] text-sm">
                  {filtered.map((sale) => {
                    const { grossProfit, marginPct } = calcSaleProfit(sale);
                    return (
                      <tr key={sale.id} className="hover:bg-[#FAF9F7] transition-colors">
                        <td className="py-3 px-4 font-semibold text-[#1A1715]">
                          {sale.clientName}
                          {sale.hasPendingWrites && (
                            <span className="block text-[10px] font-normal text-[#B45309]">
                              Queued offline
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono-nums text-xs text-[#5C544E] whitespace-nowrap">
                          {formatShortDate(sale.date)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono-nums text-xs">
                          {sale.quantity}
                        </td>
                        <td className="py-3 px-3 text-xs text-[#3A342F] max-w-[220px] truncate">
                          {sale.serviceSummary}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-nums font-semibold text-[#1A1715]">
                          {formatZAR(sale.price)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-nums text-xs text-[#5C544E]">
                          {sale.courierFee > 0 ? formatZAR(sale.courierFee) : 'None'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-nums text-xs">
                          <span className="font-semibold text-[#15803D]">
                            {formatZAR(grossProfit)}
                          </span>{' '}
                          <span className="text-[#6B625B]">({marginPct}%)</span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleSaleQuickField(sale, {
                                paid: !sale.paid,
                                paymentMethod: !sale.paid ? 'Cash' : 'Pending',
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                              sale.paid
                                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                            }`}
                          >
                            {sale.paid ? 'Paid' : 'Unpaid'}
                          </button>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleSaleQuickField(sale, { checkedIn: !sale.checkedIn })
                            }
                            aria-label="Toggle Checked In"
                            className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                              sale.checkedIn
                                ? 'bg-[#1A1715] border-[#1A1715] text-[#C4934F]'
                                : 'bg-white border-[#D8D1C7] text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleSaleQuickField(sale, {
                                checkedOut: !sale.checkedOut,
                                workStatus: !sale.checkedOut ? 'completed' : 'in_progress',
                              })
                            }
                            aria-label="Toggle Checked Out"
                            className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                              sale.checkedOut
                                ? 'bg-[#15803D] border-[#15803D] text-white'
                                : 'bg-white border-[#D8D1C7] text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onEditSale(sale)}
                            aria-label={`Edit ${sale.clientName}`}
                            className="p-1.5 rounded-lg text-[#5C544E] hover:bg-[#F3EFEA] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === sale.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                void deleteSale(sale.id);
                                setConfirmDeleteId(null);
                              }}
                              className="ml-1 px-2 py-1 rounded-lg bg-[#B91C1C] text-white text-xs font-medium cursor-pointer"
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sale.id)}
                              aria-label={`Delete ${sale.clientName}`}
                              className="p-1.5 rounded-lg text-[#7D736B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
