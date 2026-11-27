import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Download,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio, type NewInventoryInput } from '../context/StudioContext';
import {
  FIELD_LIMITS,
  INVENTORY_CATEGORIES,
  type InventoryCategory,
  type InventoryItem,
} from '../types/hva';
import { exportInventoryCSV } from '../utils/exportCsv';
import { formatZAR, getTodayISO } from '../utils/format';

type ThresholdMode = 'per_item' | 'custom';

const STORAGE_MODE_KEY = 'hva_inventory_threshold_mode';
const STORAGE_VALUE_KEY = 'hva_inventory_custom_threshold';

export const InventoryView: React.FC = () => {
  const {
    inventory,
    addInventoryItem,
    updateInventoryItem,
    adjustInventoryQty,
    applyReorderLevelToAll,
    addExpense,
  } = useStudio();

  const [categoryFilter, setCategoryFilter] = useState<'all' | 'alerts' | InventoryCategory>('all');
  const [thresholdMode, setThresholdMode] = useState<ThresholdMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MODE_KEY);
      return saved === 'custom' ? 'custom' : 'per_item';
    } catch {
      return 'per_item';
    }
  });
  const [customThreshold, setCustomThreshold] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_VALUE_KEY));
      return Number.isFinite(saved) && saved >= 1 ? saved : 6;
    } catch {
      return 6;
    }
  });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [restockItem, setRestockItem] = useState<InventoryItem | null>(null);

  // Item form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Lace & Closures');
  const [unit, setUnit] = useState('pcs');
  const [quantity, setQuantity] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('4');
  const [unitCost, setUnitCost] = useState('0');
  const [sellingPrice, setSellingPrice] = useState('0');
  const [supplier, setSupplier] = useState('');

  // Restock modal state
  const [restockQty, setRestockQty] = useState('5');
  const [restockCostTotal, setRestockCostTotal] = useState('0');
  const [recordAsExpense, setRecordAsExpense] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MODE_KEY, thresholdMode);
      localStorage.setItem(STORAGE_VALUE_KEY, String(customThreshold));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [thresholdMode, customThreshold]);

  const getItemThreshold = (item: InventoryItem): number =>
    thresholdMode === 'custom' ? customThreshold : item.reorderLevel;

  const isItemBelowThreshold = (item: InventoryItem): boolean =>
    item.quantity === 0 || item.quantity < getItemThreshold(item);

  // Re-open notification banner if new alerts appear when threshold changes
  const alertItems = useMemo(() => {
    return inventory
      .filter((item) => item.quantity === 0 || item.quantity < (thresholdMode === 'custom' ? customThreshold : item.reorderLevel))
      .sort((a, b) => a.quantity - b.quantity);
  }, [inventory, thresholdMode, customThreshold]);

  const outOfStockCount = useMemo(
    () => alertItems.filter((i) => i.quantity === 0).length,
    [alertItems]
  );

  const filtered = useMemo(() => {
    const base =
      categoryFilter === 'all'
        ? inventory
        : categoryFilter === 'alerts'
          ? alertItems
          : inventory.filter((i) => i.category === categoryFilter);

    // Surface out-of-stock and low-stock items first for immediate visibility
    return [...base].sort((a, b) => {
      const aAlert = a.quantity === 0 ? 0 : a.quantity < getItemThreshold(a) ? 1 : 2;
      const bAlert = b.quantity === 0 ? 0 : b.quantity < getItemThreshold(b) ? 1 : 2;
      if (aAlert !== bAlert) return aAlert - bAlert;
      return a.name.localeCompare(b.name);
    });
  }, [inventory, alertItems, categoryFilter, thresholdMode, customThreshold]);

  const totals = useMemo(() => {
    let totalValue = 0;
    for (const item of inventory) {
      totalValue += item.quantity * item.unitCost;
    }
    return {
      totalValue,
      lowCount: alertItems.length,
      skuCount: inventory.length,
    };
  }, [inventory, alertItems]);

  const openNewModal = () => {
    setEditingItem(null);
    setName('');
    setCategory('Lace & Closures');
    setUnit('pcs');
    setQuantity('10');
    setReorderLevel(String(thresholdMode === 'custom' ? customThreshold : 5));
    setUnitCost('120');
    setSellingPrice('0');
    setSupplier('');
    setShowItemModal(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setUnit(item.unit);
    setQuantity(String(item.quantity));
    setReorderLevel(String(item.reorderLevel));
    setUnitCost(String(item.unitCost));
    setSellingPrice(String(item.sellingPrice));
    setSupplier(item.supplier);
    setShowItemModal(true);
  };

  const openRestockModal = (item: InventoryItem) => {
    setRestockItem(item);
    const shortfall = Math.max(5, Math.ceil(getItemThreshold(item) - item.quantity + 3));
    setRestockQty(String(shortfall));
    setRestockCostTotal(String(Math.round(item.unitCost * shortfall)));
    setRecordAsExpense(true);
  };

  const handleCustomThresholdChange = (nextVal: number) => {
    const safe = Math.max(0, Math.min(1000, Math.round(nextVal)));
    setCustomThreshold(safe);
    setThresholdMode('custom');
    setBannerDismissed(false);
    setAppliedNotice(null);
  };

  const handleApplyThresholdToAll = async () => {
    setApplyingAll(true);
    setAppliedNotice(null);
    try {
      await applyReorderLevelToAll(customThreshold);
      setThresholdMode('per_item');
      setAppliedNotice(`Saved ${customThreshold} units as the reorder threshold for all items.`);
    } finally {
      setApplyingAll(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const payload: NewInventoryInput = {
      name: name.trim(),
      category,
      unit: unit.trim() || 'pcs',
      quantity: Math.max(0, Number(quantity) || 0),
      reorderLevel: Math.max(0, Number(reorderLevel) || 0),
      unitCost: Math.max(0, Number(unitCost) || 0),
      sellingPrice: Math.max(0, Number(sellingPrice) || 0),
      supplier: supplier.trim(),
    };
    if (editingItem) {
      await updateInventoryItem(editingItem.id, payload);
    } else {
      await addInventoryItem(payload);
    }
    setShowItemModal(false);
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockItem) return;
    const qtyAdd = Math.max(0, Number(restockQty) || 0);
    const totalSpent = Math.max(0, Number(restockCostTotal) || 0);
    if (qtyAdd <= 0) return;

    if (recordAsExpense) {
      await addExpense({
        title: `Restock: ${restockItem.name} (+${qtyAdd} ${restockItem.unit})`,
        date: getTodayISO(),
        category: 'Stock Restock',
        amount: totalSpent,
        paymentMethod: 'EFT',
        notes: restockItem.supplier ? `Supplier: ${restockItem.supplier}` : '',
        linkedInventoryId: restockItem.id,
        restockQty: qtyAdd,
      });
    } else {
      await adjustInventoryQty(restockItem, qtyAdd);
    }
    setRestockItem(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            Stock Room &amp; Material Costs
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1A1715]">
            Weave &amp; Lace Inventory
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportInventoryCSV(inventory)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#E7E3DC] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Valuation CSV</span>
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold hover:bg-[#2F2A26] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C4934F]" />
            <span>Add Stock Item</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4">
          <p className="text-xs text-[#6B625B]">Stock Value (Cost)</p>
          <p className="font-mono-nums text-xl sm:text-2xl font-bold text-[#1A1715] mt-1">
            {formatZAR(totals.totalValue)}
          </p>
        </div>
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4">
          <p className="text-xs text-[#6B625B]">Active SKUs</p>
          <p className="font-mono-nums text-xl sm:text-2xl font-bold text-[#1A1715] mt-1">
            {totals.skuCount}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setCategoryFilter((prev) => (prev === 'alerts' ? 'all' : 'alerts'))
          }
          className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
            totals.lowCount > 0
              ? outOfStockCount > 0
                ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                : 'bg-[#FFFBEB] border-[#FCD34D]'
              : 'bg-white border-[#E7E3DC]'
          }`}
        >
          <p className="text-xs text-[#6B625B]">Below Threshold</p>
          <p
            className={`font-mono-nums text-xl sm:text-2xl font-bold mt-1 ${
              outOfStockCount > 0
                ? 'text-[#B91C1C]'
                : totals.lowCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#15803D]'
            }`}
          >
            {totals.lowCount}
          </p>
        </button>
      </div>

      {/* User-Defined Alert Threshold Control Bar */}
      <section className="bg-white border border-[#E7E3DC] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <SlidersHorizontal className="w-4 h-4 text-[#9A6B2F] shrink-0 mt-0.5 sm:mt-0" />
          <div>
            <p className="text-sm font-semibold text-[#1A1715]">
              Low-Stock Notification Threshold
            </p>
            <p className="text-xs text-[#6B625B]">
              {thresholdMode === 'custom'
                ? `Highlighting every stock item with quantity below ${customThreshold}.`
                : 'Highlighting items falling below their individual reorder level.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EFEAE2]">
            <button
              type="button"
              onClick={() => {
                setThresholdMode('per_item');
                setBannerDismissed(false);
              }}
              className={`relative min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                thresholdMode === 'per_item'
                  ? 'text-[#1A1715]'
                  : 'text-[#5C544E] hover:text-[#1A1715]'
              }`}
            >
              {thresholdMode === 'per_item' && (
                <motion.span
                  layoutId="threshold-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 bg-white rounded-lg"
                />
              )}
              <span className="relative z-10">Per-Item Levels</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setThresholdMode('custom');
                setBannerDismissed(false);
              }}
              className={`relative min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                thresholdMode === 'custom'
                  ? 'text-[#1A1715]'
                  : 'text-[#5C544E] hover:text-[#1A1715]'
              }`}
            >
              {thresholdMode === 'custom' && (
                <motion.span
                  layoutId="threshold-mode-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute inset-0 bg-white rounded-lg"
                />
              )}
              <span className="relative z-10">Custom Threshold</span>
            </button>
          </div>

          {thresholdMode === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-[#D8D1C7] bg-[#FAF9F7] p-0.5">
                <button
                  type="button"
                  onClick={() => handleCustomThresholdChange(customThreshold - 1)}
                  aria-label="Decrease threshold"
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-white cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min="0"
                  max="1000"
                  aria-label="Custom stock alert threshold"
                  value={customThreshold}
                  onChange={(e) => handleCustomThresholdChange(Number(e.target.value) || 0)}
                  className="w-12 text-center bg-transparent font-mono-nums text-sm font-bold text-[#1A1715] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCustomThresholdChange(customThreshold + 1)}
                  aria-label="Increase threshold"
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={applyingAll || inventory.length === 0}
                onClick={() => void handleApplyThresholdToAll()}
                className="min-h-[40px] px-3 rounded-xl border border-[#D8D1C7] bg-white text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] disabled:opacity-50 cursor-pointer"
              >
                {applyingAll ? 'Saving...' : 'Save to all items'}
              </button>
            </div>
          )}
        </div>
      </section>

      <AnimatePresence initial={false}>
      {appliedNotice && (
        <motion.div
          key="applied-notice"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs font-medium text-[#15803D] flex items-center justify-between gap-2"
        >
          <span>{appliedNotice}</span>
          <button
            type="button"
            onClick={() => setAppliedNotice(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-lg hover:bg-[#DCFCE7] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Visual Stock Notification Banner */}
      <AnimatePresence mode="wait" initial={false}>
      {alertItems.length > 0 && !bannerDismissed ? (
        <motion.section
          key="stock-alert-banner"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
            outOfStockCount > 0
              ? 'bg-[#FEF2F2] border-[#FCA5A5]'
              : 'bg-[#FFFBEB] border-[#FCD34D]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              {outOfStockCount > 0 ? (
                <AlertOctagon className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              ) : (
                <BellRing className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <h2
                  className={`text-sm font-bold ${
                    outOfStockCount > 0 ? 'text-[#991B1B]' : 'text-[#92400E]'
                  }`}
                >
                  {outOfStockCount > 0
                    ? `Urgent Stock Alert · ${outOfStockCount} out of stock, ${alertItems.length} total below threshold`
                    : `Low Stock Notification · ${alertItems.length} item${alertItems.length > 1 ? 's' : ''} below threshold`}
                </h2>
                <p
                  className={`text-xs ${
                    outOfStockCount > 0 ? 'text-[#991B1B]/90' : 'text-[#92400E]/90'
                  }`}
                >
                  Restock these materials to avoid delays on client closures, lace repairs, or treatments.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setCategoryFilter((prev) => (prev === 'alerts' ? 'all' : 'alerts'))
                }
                className="min-h-[36px] px-3 rounded-xl bg-white border border-[#E7E3DC] text-xs font-semibold text-[#1A1715] hover:bg-[#FAF9F7] cursor-pointer"
              >
                {categoryFilter === 'alerts' ? 'Show All' : 'Filter Alerts'}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Hide alert banner"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#5C544E] hover:bg-white/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-black/5 bg-white/80 rounded-xl border border-black/5 px-3">
            {alertItems.map((item) => {
              const threshold = getItemThreshold(item);
              const isOut = item.quantity === 0;
              const shortBy = Math.max(0, Math.ceil((threshold - item.quantity) * 100) / 100);
              return (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A1715] truncate">{item.name}</p>
                    <p className="font-mono-nums text-[#5C544E]">
                      {isOut ? (
                        <span className="font-semibold text-[#B91C1C]">Out of stock (0 {item.unit})</span>
                      ) : (
                        <>
                          <span className="font-semibold text-[#B45309]">
                            {item.quantity} {item.unit} left
                          </span>{' '}
                          &middot; {shortBy} below threshold ({threshold})
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRestockModal(item)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                      isOut
                        ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                        : 'bg-[#1A1715] text-white hover:bg-[#2F2A26]'
                    }`}
                  >
                    Restock
                  </button>
                </div>
              );
            })}
          </div>
        </motion.section>
      ) : alertItems.length === 0 && inventory.length > 0 ? (
        <motion.div
          key="stock-healthy-banner"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-[#15803D]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            All {inventory.length} stock items meet or exceed your{' '}
            {thresholdMode === 'custom'
              ? `custom threshold (${customThreshold} units)`
              : 'configured reorder thresholds'}
            .
          </span>
        </motion.div>
      ) : (
        <motion.div key="stock-alert-collapsed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-end">
          <button
            type="button"
            onClick={() => setBannerDismissed(false)}
            className="text-xs font-semibold text-[#B45309] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>Show {alertItems.length} stock alert{alertItems.length > 1 ? 's' : ''}</span>
          </button>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Category & Alert Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-[#1A1715] border-[#1A1715] text-white'
              : 'bg-white border-[#E7E3DC] text-[#4A433D]'
          }`}
        >
          All Categories
        </button>
        <button
          type="button"
          onClick={() => setCategoryFilter('alerts')}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-1.5 cursor-pointer ${
            categoryFilter === 'alerts'
              ? 'bg-[#B45309] border-[#B45309] text-white'
              : alertItems.length > 0
                ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                : 'bg-white border-[#E7E3DC] text-[#4A433D]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Needs Restock ({alertItems.length})</span>
        </button>
        {INVENTORY_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[#1A1715] border-[#1A1715] text-white'
                : 'bg-white border-[#E7E3DC] text-[#4A433D]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Inventory Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#1A1715]">
            {categoryFilter === 'alerts'
              ? 'No items are currently below your stock threshold.'
              : 'No stock items in this category yet.'}
          </p>
          {categoryFilter === 'alerts' && (
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="min-h-[40px] px-4 rounded-xl border border-[#D8D1C7] text-xs font-semibold text-[#1A1715] cursor-pointer"
            >
              View All Inventory
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const threshold = getItemThreshold(item);
            const isOut = item.quantity === 0;
            const isLow = !isOut && isItemBelowThreshold(item);
            const ratioPct =
              threshold > 0
                ? Math.min(100, Math.round((item.quantity / threshold) * 100))
                : 100;
            const shortBy = Math.max(0, Math.ceil((threshold - item.quantity) * 100) / 100);

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between space-y-4 transition-colors ${
                  isOut
                    ? 'bg-[#FEF2F2]/70 border-[#EF4444]'
                    : isLow
                      ? 'bg-[#FFFBEB]/75 border-[#D97706]'
                      : 'bg-white border-[#E7E3DC]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#6B625B]">
                        {item.category}
                        {item.supplier ? ` · ${item.supplier}` : ''}
                      </p>
                      <h3 className="text-base font-bold text-[#1A1715] leading-snug">
                        {item.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      aria-label={`Edit ${item.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#5C544E] hover:bg-black/5 shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Explicit Status Indicator + Visual Threshold Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      {isOut ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#B91C1C]">
                          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                          <span>Out of stock</span>
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#B45309]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Low stock &middot; {shortBy} below threshold</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Healthy stock</span>
                        </span>
                      )}
                      <span className="font-mono-nums text-[11px] text-[#5C544E]">
                        Min {threshold} {item.unit}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOut
                            ? 'bg-[#DC2626]'
                            : isLow
                              ? 'bg-[#D97706]'
                              : 'bg-[#15803D]'
                        }`}
                        style={{ width: `${isOut ? 4 : Math.max(8, ratioPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-mono-nums pt-2 border-t border-black/10">
                  <div>
                    <span className="text-[#6B625B]">Unit Cost: </span>
                    <strong className="text-[#1A1715]">{formatZAR(item.unitCost)}</strong>
                  </div>
                  <div>
                    <span className="text-[#6B625B]">Value: </span>
                    <strong className="text-[#1A1715]">
                      {formatZAR(item.quantity * item.unitCost)}
                    </strong>
                  </div>
                </div>

                {/* Rapid 1-Tap Stock Controls */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-xl border border-[#D8D1C7] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => void adjustInventoryQty(item, -1)}
                      aria-label={`Use 1 ${item.name}`}
                      className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span
                      className={`px-3 font-mono-nums text-sm font-bold ${
                        isOut
                          ? 'text-[#B91C1C]'
                          : isLow
                            ? 'text-[#B45309]'
                            : 'text-[#1A1715]'
                      }`}
                    >
                      {item.quantity}{' '}
                      <span className="text-xs font-normal text-[#6B625B]">{item.unit}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void adjustInventoryQty(item, 1)}
                      aria-label={`Add 1 ${item.name}`}
                      className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-lg hover:bg-[#F3EFEA] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openRestockModal(item)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      isOut
                        ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                        : isLow
                          ? 'bg-[#1A1715] text-white hover:bg-[#2F2A26]'
                          : 'border border-[#1A1715] bg-white text-[#1A1715] hover:bg-[#1A1715] hover:text-white'
                    }`}
                  >
                    <PackagePlus className="w-4 h-4" />
                    <span>Restock</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      <AnimatePresence>
      {showItemModal && (
        <motion.div
          key="inv-item-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowItemModal(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="inv-item-panel"
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E7E3DC] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#1A1715]">
                {editingItem ? 'Edit Stock Item' : 'New Stock Item'}
              </h2>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#F3EFEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#4A433D]">Item Name</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ITEM_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. HD Swiss Lace Closure 5x5"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D8D1C7] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-xs bg-white"
                  >
                    {INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Unit</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.UNIT_MAX}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="pcs / bottles / packs"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Qty On Hand</label>
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Alert Below</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Unit Cost (R)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">
                    Retail Price (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">Supplier</label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.SUPPLIER_MAX}
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="Supplier name"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#1A1715] text-white text-sm font-semibold btn-tactile cursor-pointer"
              >
                {editingItem ? 'Save Stock Changes' : 'Add to Inventory'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Restock + Expense Modal */}
      <AnimatePresence>
      {restockItem && (
        <motion.div
          key="inv-restock-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setRestockItem(null);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="inv-restock-panel"
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E7E3DC] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1A1715]">
                  Restock Item
                </h2>
                <p className="text-xs text-[#6B625B]">{restockItem.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setRestockItem(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#F3EFEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRestockSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">
                    Qty Added ({restockItem.unit})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={restockQty}
                    onChange={(e) => {
                      setRestockQty(e.target.value);
                      setRestockCostTotal(
                        String(Math.round((Number(e.target.value) || 0) * restockItem.unitCost))
                      );
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#4A433D]">
                    Total Paid (R)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={restockCostTotal}
                    onChange={(e) => setRestockCostTotal(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D8D1C7] font-mono-nums text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#3A342F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordAsExpense}
                  onChange={(e) => setRecordAsExpense(e.target.checked)}
                  className="w-4 h-4 accent-[#1A1715]"
                />
                <span>Also log this purchase in Monthly Expenses</span>
              </label>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#1A1715] text-white text-sm font-semibold btn-tactile cursor-pointer"
              >
                Confirm Restock
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
