import type { ExpenseEntry, InventoryItem, SaleOrder } from '../types/hva';

export function formatZAR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatShortDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y.slice(2)}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function clampNonNeg(val: number, max = 100000000): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.min(Math.round(val * 100) / 100, max);
}

export function calcSaleProfit(sale: Pick<SaleOrder, 'price' | 'materialCost'>): {
  grossProfit: number;
  marginPct: number;
} {
  const grossProfit = sale.price - sale.materialCost;
  const marginPct = sale.price > 0 ? Math.round((grossProfit / sale.price) * 100) : 0;
  return { grossProfit, marginPct };
}

export interface MonthlySummary {
  serviceRevenue: number;
  courierCollected: number;
  totalBilled: number;
  collectedRevenue: number;
  unpaidReceivables: number;
  materialCosts: number;
  operatingExpenses: number;
  grossProfit: number;
  netProfit: number;
  grossMarginPct: number;
  netMarginPct: number;
  orderCount: number;
  unitsProcessed: number;
  paidCount: number;
  unpaidCount: number;
  stockValueAtCost: number;
  lowStockCount: number;
}

export function computeMonthlySummary(
  sales: SaleOrder[],
  expenses: ExpenseEntry[],
  inventory: InventoryItem[]
): MonthlySummary {
  let serviceRevenue = 0;
  let courierCollected = 0;
  let collectedRevenue = 0;
  let unpaidReceivables = 0;
  let materialCosts = 0;
  let unitsProcessed = 0;
  let paidCount = 0;
  let unpaidCount = 0;

  for (const s of sales) {
    serviceRevenue += s.price;
    courierCollected += s.courierFee;
    materialCosts += s.materialCost;
    unitsProcessed += s.quantity;
    if (s.paid) {
      paidCount += 1;
      collectedRevenue += s.price + s.courierFee;
    } else {
      unpaidCount += 1;
      unpaidReceivables += s.price + s.courierFee;
    }
  }

  let operatingExpenses = 0;
  for (const e of expenses) {
    operatingExpenses += e.amount;
  }

  let stockValueAtCost = 0;
  let lowStockCount = 0;
  for (const item of inventory) {
    stockValueAtCost += item.quantity * item.unitCost;
    if (item.quantity <= item.reorderLevel) {
      lowStockCount += 1;
    }
  }

  const totalBilled = serviceRevenue + courierCollected;
  const grossProfit = serviceRevenue - materialCosts;
  const netProfit = grossProfit - operatingExpenses;
  const grossMarginPct = serviceRevenue > 0 ? Math.round((grossProfit / serviceRevenue) * 100) : 0;
  const netMarginPct = serviceRevenue > 0 ? Math.round((netProfit / serviceRevenue) * 100) : 0;

  return {
    serviceRevenue,
    courierCollected,
    totalBilled,
    collectedRevenue,
    unpaidReceivables,
    materialCosts,
    operatingExpenses,
    grossProfit,
    netProfit,
    grossMarginPct,
    netMarginPct,
    orderCount: sales.length,
    unitsProcessed,
    paidCount,
    unpaidCount,
    stockValueAtCost,
    lowStockCount,
  };
}
