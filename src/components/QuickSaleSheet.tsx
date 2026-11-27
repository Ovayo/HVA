import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio, type NewSaleInput } from '../context/StudioContext';
import {
  FIELD_LIMITS,
  PAYMENT_METHODS,
  type PaymentMethod,
  type SaleOrder,
  type WorkStatus,
} from '../types/hva';
import { formatZAR, getTodayISO } from '../utils/format';

interface QuickSaleSheetProps {
  isOpen: boolean;
  editingSale: SaleOrder | null;
  initialClientName?: string;
  onClose: () => void;
}

const COURIER_PRESETS = [0, 40, 60];

export const QuickSaleSheet: React.FC<QuickSaleSheetProps> = ({
  isOpen,
  editingSale,
  initialClientName = '',
  onClose,
}) => {
  const { services, inventory, sales, customers, addSale, updateSale } = useStudio();

  const [clientName, setClientName] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [quantity, setQuantity] = useState(1);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Closure vent']);
  const [customSummary, setCustomSummary] = useState('');
  const [price, setPrice] = useState<string>('340');
  const [courierFee, setCourierFee] = useState<string>('0');
  const [materialCost, setMaterialCost] = useState<string>('48');
  const [paid, setPaid] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [checkedIn, setCheckedIn] = useState(true);
  const [checkedOut, setCheckedOut] = useState(false);
  const [workStatus, setWorkStatus] = useState<WorkStatus>('to_be_done');
  const [stockItemId, setStockItemId] = useState('');
  const [stockQtyDeducted, setStockQtyDeducted] = useState<string>('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingSale) {
      setClientName(editingSale.clientName);
      setDate(editingSale.date);
      setQuantity(editingSale.quantity);
      setSelectedTags(editingSale.serviceTags);
      setCustomSummary(editingSale.serviceSummary);
      setPrice(String(editingSale.price));
      setCourierFee(String(editingSale.courierFee));
      setMaterialCost(String(editingSale.materialCost));
      setPaid(editingSale.paid);
      setPaymentMethod(editingSale.paymentMethod);
      setCheckedIn(editingSale.checkedIn);
      setCheckedOut(editingSale.checkedOut);
      setWorkStatus(editingSale.workStatus);
      setStockItemId(editingSale.stockItemId);
      setStockQtyDeducted(String(editingSale.stockQtyDeducted));
      setNotes(editingSale.notes);
    } else {
      const defaultSrv = services[0];
      setClientName(initialClientName);
      setDate(getTodayISO());
      setQuantity(1);
      setSelectedTags(defaultSrv ? [defaultSrv.shortCode] : ['Closure vent']);
      setCustomSummary('');
      setPrice(defaultSrv ? String(defaultSrv.defaultPrice) : '340');
      setCourierFee('0');
      setMaterialCost(defaultSrv ? String(defaultSrv.defaultMaterialCost) : '48');
      setPaid(true);
      setPaymentMethod('Cash');
      setCheckedIn(true);
      setCheckedOut(false);
      setWorkStatus('to_be_done');
      setStockItemId(defaultSrv?.defaultStockItemId || '');
      setStockQtyDeducted(defaultSrv ? String(defaultSrv.defaultStockQtyUsed) : '0');
      setNotes('');
    }
  }, [isOpen, editingSale, initialClientName, services]);

  const allClientNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const s of sales) {
      const clean = s.clientName.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    for (const c of customers) {
      const clean = c.name.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    return list;
  }, [sales, customers]);

  const recentClients = useMemo(() => allClientNames.slice(0, 6), [allClientNames]);

  const toggleServiceTag = (shortCode: string) => {
    let nextTags: string[];
    if (selectedTags.includes(shortCode)) {
      nextTags = selectedTags.filter((t) => t !== shortCode);
    } else {
      nextTags = [...selectedTags, shortCode].slice(0, FIELD_LIMITS.SERVICE_TAGS_COUNT_MAX);
    }
    setSelectedTags(nextTags);

    // Auto-recompute suggested price & material cost from selected presets
    if (!editingSale && nextTags.length > 0) {
      let sumPrice = 0;
      let sumCost = 0;
      let primaryStockId = '';
      let primaryStockQty = 0;
      for (const tag of nextTags) {
        const srv = services.find((s) => s.shortCode === tag);
        if (srv) {
          sumPrice += srv.defaultPrice;
          sumCost += srv.defaultMaterialCost;
          if (!primaryStockId && srv.defaultStockItemId) {
            primaryStockId = srv.defaultStockItemId;
            primaryStockQty = srv.defaultStockQtyUsed;
          }
        }
      }
      setPrice(String(sumPrice * quantity));
      setMaterialCost(String(sumCost * quantity));
      if (primaryStockId) {
        setStockItemId(primaryStockId);
        setStockQtyDeducted(String(primaryStockQty * quantity));
      }
    }
  };

  const handleQtyChange = (nextQty: number) => {
    const clamped = Math.max(1, nextQty);
    const ratio = clamped / Math.max(1, quantity);
    setQuantity(clamped);
    if (!editingSale) {
      const currentP = Number(price) || 0;
      const currentC = Number(materialCost) || 0;
      const currentStock = Number(stockQtyDeducted) || 0;
      setPrice(String(Math.round(currentP * ratio)));
      setMaterialCost(String(Math.round(currentC * ratio)));
      if (currentStock > 0) {
        setStockQtyDeducted(String(Math.round(currentStock * ratio * 100) / 100));
      }
    }
  };

  const numericPrice = Math.max(0, Number(price) || 0);
  const numericCF = Math.max(0, Number(courierFee) || 0);
  const numericCost = Math.max(0, Number(materialCost) || 0);
  const profit = numericPrice - numericCost;
  const marginPct = numericPrice > 0 ? Math.round((profit / numericPrice) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    setSaving(true);
    try {
      const tags = selectedTags.length > 0 ? selectedTags : ['Closure vent'];
      const payload: NewSaleInput = {
        clientName: clientName.trim(),
        date,
        quantity,
        serviceTags: tags,
        serviceSummary: customSummary.trim() || tags.join(' + '),
        price: numericPrice,
        courierFee: numericCF,
        materialCost: numericCost,
        paid,
        paymentMethod: paid ? (paymentMethod === 'Pending' ? 'Cash' : paymentMethod) : 'Pending',
        checkedIn,
        checkedOut,
        workStatus: checkedOut ? 'completed' : workStatus,
        stockItemId,
        stockQtyDeducted: stockItemId ? Math.max(0, Number(stockQtyDeducted) || 0) : 0,
        notes,
      };
      if (editingSale) {
        await updateSale(editingSale.id, payload);
      } else {
        await addSale(payload);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="quick-sale-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="quick-sale-sheet"
            initial={{ opacity: 0, y: 28, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full lg:max-w-xl max-h-[92vh] bg-[#FAF9F7] border-t lg:border border-[#E7E3DC] rounded-t-3xl lg:rounded-3xl flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={editingSale ? 'Edit Client Entry' : 'Record Daily Sale'}
          >
        {/* Mobile grab handle */}
        <div className="lg:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#D8D1C7]" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 py-3 border-b border-[#E7E3DC] flex items-center justify-between gap-4 shrink-0 bg-white">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1A1715]">
              {editingSale ? 'Update Client Entry' : 'Quick Sale Entry'}
            </h2>
            <p className="text-xs text-[#6B625B]">
              {editingSale ? 'Edit order details or stock cost' : 'Tap service presets for instant pricing & profit'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#5C544E] hover:bg-[#F3EFEA] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Client Name + Date */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">
                Client Name
              </label>
              <input
                type="text"
                required
                list="hva-client-list"
                maxLength={FIELD_LIMITS.CLIENT_NAME_MAX}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Bombire, Pinky, Mbali"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
              />
              <datalist id="hva-client-list">
                {allClientNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              {!editingSale && recentClients.length > 0 && !clientName && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {recentClients.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setClientName(name)}
                      className="px-2.5 py-1 rounded-lg bg-[#F3EFEA] text-xs font-medium text-[#4A433D] hover:bg-[#E7E3DC] cursor-pointer"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="sm:col-span-5 space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-sm text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
              />
            </div>
          </div>

          {/* 1-Tap Service Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#4A433D]">
                Services (Tap to combine)
              </label>
              <span className="text-xs text-[#6B625B] font-mono-nums">
                {selectedTags.length} selected
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {services.map((srv) => {
                const active = selectedTags.includes(srv.shortCode);
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleServiceTag(srv.shortCode)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A1715] border-[#1A1715] text-[#FAF9F7]'
                        : 'bg-white border-[#E7E3DC] text-[#1A1715] hover:bg-[#F3EFEA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{srv.shortCode}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#C4934F] shrink-0" />}
                    </div>
                    <span
                      className={`block text-[11px] font-mono-nums mt-0.5 ${
                        active ? 'text-[#D8D1C7]' : 'text-[#6B625B]'
                      }`}
                    >
                      {formatZAR(srv.defaultPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              maxLength={FIELD_LIMITS.SERVICE_SUMMARY_MAX}
              value={customSummary}
              onChange={(e) => setCustomSummary(e.target.value)}
              placeholder={`Label in ledger: ${selectedTags.join(' + ') || 'Closure vent'}`}
              className="w-full min-h-[40px] px-3.5 rounded-xl bg-white border border-[#E7E3DC] text-xs text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
            />
          </div>

          {/* QT, Price, Material Cost */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">QT (Units)</label>
              <div className="flex items-center justify-between min-h-[44px] rounded-xl bg-white border border-[#D8D1C7] px-1">
                <button
                  type="button"
                  onClick={() => handleQtyChange(quantity - 1)}
                  aria-label="Decrease quantity"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono-nums text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => handleQtyChange(quantity + 1)}
                  aria-label="Increase quantity"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">Price (R)</label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-sm font-semibold text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">Mat. Cost (R)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={materialCost}
                onChange={(e) => setMaterialCost(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-sm text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
              />
            </div>
          </div>

          {/* Courier Fee (CF) + Paid Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">
                Courier Fee (CF)
              </label>
              <div className="flex items-center gap-1.5">
                {COURIER_PRESETS.map((cf) => {
                  const active = Number(courierFee) === cf;
                  return (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setCourierFee(String(cf))}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-mono-nums font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1A1715] border-[#1A1715] text-white'
                          : 'bg-white border-[#D8D1C7] text-[#4A433D] hover:bg-[#F3EFEA]'
                      }`}
                    >
                      {cf === 0 ? 'None' : `R${cf}`}
                    </button>
                  );
                })}
                <input
                  type="number"
                  min="0"
                  step="5"
                  value={courierFee}
                  onChange={(e) => setCourierFee(e.target.value)}
                  aria-label="Custom courier fee"
                  className="w-20 min-h-[44px] px-2.5 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-xs text-[#1A1715]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#4A433D]">
                Payment Status
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaid(!paid)}
                  className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    paid
                      ? 'bg-[#15803D] border-[#15803D] text-white'
                      : 'bg-white border-[#D97706] text-[#B45309]'
                  }`}
                >
                  {paid ? 'Paid' : 'Unpaid / Pending'}
                </button>
                {paid && (
                  <select
                    value={paymentMethod === 'Pending' ? 'Cash' : paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] text-xs font-medium text-[#1A1715]"
                  >
                    {PAYMENT_METHODS.filter((m) => m !== 'Pending').map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* In / Out / Work Status */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#4A433D]">
              Workshop Check-In / Out & Progress
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setCheckedIn(!checkedIn)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  checkedIn
                    ? 'bg-[#1A1715] border-[#1A1715] text-white'
                    : 'bg-white border-[#D8D1C7] text-[#4A433D]'
                }`}
              >
                {checkedIn && <Check className="w-3.5 h-3.5 text-[#C4934F]" />}
                <span>In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !checkedOut;
                  setCheckedOut(next);
                  if (next) setWorkStatus('completed');
                }}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  checkedOut
                    ? 'bg-[#15803D] border-[#15803D] text-white'
                    : 'bg-white border-[#D8D1C7] text-[#4A433D]'
                }`}
              >
                {checkedOut && <Check className="w-3.5 h-3.5" />}
                <span>Out</span>
              </button>
              {(
                [
                  { id: 'to_be_done', label: 'To Be Done' },
                  { id: 'in_progress', label: 'Working' },
                  { id: 'completed', label: 'Done' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setWorkStatus(st.id)}
                  className={`min-h-[44px] px-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    workStatus === st.id
                      ? 'bg-[#9A6B2F] border-[#9A6B2F] text-white'
                      : 'bg-white border-[#E7E3DC] text-[#5C544E]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Stock Deduction */}
          {!editingSale && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
              <div className="sm:col-span-8 space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">
                  Deduct From Stock (Optional)
                </label>
                <select
                  value={stockItemId}
                  onChange={(e) => {
                    setStockItemId(e.target.value);
                    if (e.target.value && Number(stockQtyDeducted) === 0) {
                      setStockQtyDeducted('1');
                    }
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] text-xs text-[#1A1715]"
                >
                  <option value="">No automatic stock deduction</option>
                  {inventory.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.quantity} {item.unit} left)
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4 space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">Qty Used</label>
                <input
                  type="number"
                  min="0"
                  step="0.25"
                  disabled={!stockItemId}
                  value={stockQtyDeducted}
                  onChange={(e) => setStockQtyDeducted(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-sm text-[#1A1715] disabled:opacity-50"
                />
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#4A433D]">Notes</label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Low hairline lace replacement, pickup Friday"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E7E3DC] text-xs text-[#1A1715]"
            />
          </div>
        </form>

        {/* Sticky Profit Preview + Save CTA */}
        <div className="px-5 py-3.5 bg-white border-t border-[#E7E3DC] space-y-3 shrink-0 pb-safe">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#5C544E]">
              Total Billed:{' '}
              <strong className="font-mono-nums text-[#1A1715]">
                {formatZAR(numericPrice + numericCF)}
              </strong>
            </span>
            <span className="font-mono-nums">
              <span className="text-[#5C544E]">Est. Gross Profit: </span>
              <strong className={profit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                {formatZAR(profit)} ({marginPct}%)
              </strong>
            </span>
          </div>
          <button
            type="button"
            disabled={saving || !clientName.trim()}
            onClick={(e) => void handleSubmit(e)}
            className="w-full min-h-[48px] rounded-xl bg-[#1A1715] text-[#FAF9F7] text-sm font-semibold hover:bg-[#2F2A26] btn-tactile disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? 'Saving...'
              : editingSale
                ? 'Save Changes'
                : 'Record Sale & Update Stock'}
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
