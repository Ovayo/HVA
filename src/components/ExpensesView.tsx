import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio } from '../context/StudioContext';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  FIELD_LIMITS,
  type ExpenseCategory,
  type ExpensePaymentMethod,
} from '../types/hva';
import { exportExpensesCSV } from '../utils/exportCsv';
import {
  formatMonthLabel,
  formatShortDate,
  formatZAR,
  getTodayISO,
  shiftMonthKey,
} from '../utils/format';

interface ExpensesViewProps {
  selectedMonth: string;
  onChangeMonth: (next: string) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  selectedMonth,
  onChangeMonth,
}) => {
  const { expenses, addExpense, deleteExpense } = useStudio();
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [category, setCategory] = useState<ExpenseCategory>('Stock Restock');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('EFT');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.monthKey === selectedMonth),
    [expenses, selectedMonth]
  );

  const totalSpent = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const byCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of monthExpenses) {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [monthExpenses]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await addExpense({
        title: title.trim(),
        date,
        category,
        amount: Math.max(0, Number(amount) || 0),
        paymentMethod,
        notes: notes.trim(),
        linkedInventoryId: '',
        restockQty: 0,
      });
      setTitle('');
      setAmount('');
      setNotes('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            Operating &amp; Restock Costs
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1715]">
            Expenses &mdash; {formatMonthLabel(selectedMonth)}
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
            onClick={() => exportExpensesCSV(monthExpenses, selectedMonth)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold hover:bg-[#2F2A26] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C4934F]" />
            <span>Log Expense</span>
          </button>
        </div>
      </div>

      {/* Category Breakdown & Total with Smooth Month Transition */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedMonth}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-5"
        >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#6B625B]">Monthly Total Outflow</p>
          <p className="font-mono-nums text-3xl font-bold text-[#B91C1C]">
            {formatZAR(totalSpent)}
          </p>
          <p className="text-xs text-[#6B625B] font-mono-nums">
            {monthExpenses.length} expense entr{monthExpenses.length === 1 ? 'y' : 'ies'}
          </p>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#1A1715]">Spend by Category</h2>
          {byCategory.length === 0 ? (
            <p className="text-xs text-[#6B625B]">No expenses recorded this month.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {byCategory.map(([cat, amt]) => {
                const pct = totalSpent > 0 ? Math.round((amt / totalSpent) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1A1715]">{cat}</span>
                      <span className="font-mono-nums text-[#5C544E]">
                        {formatZAR(amt)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3EFEA] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#9A6B2F]"
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Itemized Expense List */}
      <div className="bg-white border border-[#E7E3DC] rounded-2xl overflow-hidden">
        {monthExpenses.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#5C544E]">
              No expenses recorded for {formatMonthLabel(selectedMonth)}.
            </p>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record First Expense</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE5]">
            {monthExpenses.map((exp) => (
              <div
                key={exp.id}
                className="p-4 flex items-center justify-between gap-4 hover:bg-[#FAF9F7]"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-[#1A1715] truncate">{exp.title}</p>
                  <p className="text-xs text-[#6B625B] font-mono-nums">
                    {formatShortDate(exp.date)} &middot; {exp.category} &middot; {exp.paymentMethod}
                    {exp.notes ? ` · ${exp.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-nums text-sm font-bold text-[#B91C1C]">
                    -{formatZAR(exp.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void deleteExpense(exp.id)}
                    aria-label={`Delete ${exp.title}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#7D736B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </motion.div>
      </AnimatePresence>

      {/* Log Expense Modal */}
      <AnimatePresence>
      {showAdd && (
        <motion.div
          key="expense-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAdd(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="expense-modal-panel"
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E7E3DC] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#1A1715]">Log Expense</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#F3EFEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#4A433D]">Description</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.EXPENSE_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. PostNet courier, studio electricity, lace packs"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D1C7] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Amount (R)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="250"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-xs bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Payment</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-xs bg-white"
                  >
                    {EXPENSE_PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#4A433D]">Notes (Optional)</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Receipt number or supplier"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E7E3DC] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-xl bg-[#1A1715] text-white text-sm font-semibold btn-tactile disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Expense'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
