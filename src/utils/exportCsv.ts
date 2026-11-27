import type { ExpenseEntry, InventoryItem, SaleOrder } from '../types/hva';
import { calcSaleProfit, computeMonthlySummary, formatMonthLabel } from './format';

function csvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsv(filename: string, rows: Array<Array<string | number | boolean>>): void {
  const content = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSalesLedgerCSV(sales: SaleOrder[], monthKey: string): void {
  const header = [
    'Date',
    'Client Name',
    'QT',
    'Service',
    'Service Revenue (ZAR)',
    'Courier Fee CF (ZAR)',
    'Total Billed (ZAR)',
    'Material Cost (ZAR)',
    'Gross Profit (ZAR)',
    'Margin %',
    'Paid Status',
    'Payment Method',
    'Checked In',
    'Checked Out',
    'Work Status',
    'Notes',
  ];

  const rows = sales.map((s) => {
    const { grossProfit, marginPct } = calcSaleProfit(s);
    return [
      s.date,
      s.clientName,
      s.quantity,
      s.serviceSummary,
      s.price.toFixed(2),
      s.courierFee.toFixed(2),
      (s.price + s.courierFee).toFixed(2),
      s.materialCost.toFixed(2),
      grossProfit.toFixed(2),
      `${marginPct}%`,
      s.paid ? 'Paid' : 'Unpaid',
      s.paymentMethod,
      s.checkedIn ? 'Yes' : 'No',
      s.checkedOut ? 'Yes' : 'No',
      s.workStatus,
      s.notes,
    ];
  });

  downloadCsv(`HVA_Sales_Ledger_${monthKey}.csv`, [header, ...rows]);
}

export function exportExpensesCSV(expenses: ExpenseEntry[], monthKey: string): void {
  const header = [
    'Date',
    'Description',
    'Category',
    'Amount (ZAR)',
    'Payment Method',
    'Restock Qty',
    'Notes',
  ];

  const rows = expenses.map((e) => [
    e.date,
    e.title,
    e.category,
    e.amount.toFixed(2),
    e.paymentMethod,
    e.restockQty,
    e.notes,
  ]);

  downloadCsv(`HVA_Expenses_${monthKey}.csv`, [header, ...rows]);
}

export function exportInventoryCSV(inventory: InventoryItem[]): void {
  const header = [
    'Item Name',
    'Category',
    'Unit',
    'Qty On Hand',
    'Reorder Level',
    'Stock Status',
    'Unit Cost (ZAR)',
    'Total Stock Value (ZAR)',
    'Supplier',
  ];

  const rows = inventory.map((item) => [
    item.name,
    item.category,
    item.unit,
    item.quantity,
    item.reorderLevel,
    item.quantity <= item.reorderLevel ? 'Low Stock' : 'Healthy',
    item.unitCost.toFixed(2),
    (item.quantity * item.unitCost).toFixed(2),
    item.supplier,
  ]);

  downloadCsv(`HVA_Inventory_Valuation.csv`, [header, ...rows]);
}

export function exportAccountantPackCSV(
  workspaceName: string,
  monthKey: string,
  sales: SaleOrder[],
  expenses: ExpenseEntry[],
  inventory: InventoryItem[]
): void {
  const summary = computeMonthlySummary(sales, expenses, inventory);
  const label = formatMonthLabel(monthKey);

  const rows: Array<Array<string | number | boolean>> = [
    ['HOUSE OF VUYO APRIL (HVA) — ACCOUNTANT FINANCIAL PACK'],
    ['Studio', workspaceName],
    ['Reporting Period', label],
    ['Currency', 'ZAR (South African Rand)'],
    [],
    ['PROFIT & LOSS SUMMARY', 'Amount (ZAR)'],
    ['Service Revenue (Billed)', summary.serviceRevenue.toFixed(2)],
    ['Courier Fees Billed (CF)', summary.courierCollected.toFixed(2)],
    ['Total Billed Revenue', summary.totalBilled.toFixed(2)],
    ['Collected Cash/EFT/Card', summary.collectedRevenue.toFixed(2)],
    ['Outstanding Unpaid Receivables', summary.unpaidReceivables.toFixed(2)],
    ['Direct Material Costs', summary.materialCosts.toFixed(2)],
    ['Gross Profit', summary.grossProfit.toFixed(2)],
    ['Gross Profit Margin %', `${summary.grossMarginPct}%`],
    ['Operating & Restock Expenses', summary.operatingExpenses.toFixed(2)],
    ['Net Operating Profit', summary.netProfit.toFixed(2)],
    ['Net Profit Margin %', `${summary.netMarginPct}%`],
    ['Closing Inventory Valuation (at Cost)', summary.stockValueAtCost.toFixed(2)],
    [],
    ['ITEMIZED SALES LEDGER'],
    [
      'Date',
      'Client',
      'QT',
      'Service',
      'Price (ZAR)',
      'CF (ZAR)',
      'Material Cost (ZAR)',
      'Gross Profit (ZAR)',
      'Paid',
      'Method',
      'In',
      'Out',
    ],
    ...sales.map((s) => [
      s.date,
      s.clientName,
      s.quantity,
      s.serviceSummary,
      s.price.toFixed(2),
      s.courierFee.toFixed(2),
      s.materialCost.toFixed(2),
      (s.price - s.materialCost).toFixed(2),
      s.paid ? 'Paid' : 'Unpaid',
      s.paymentMethod,
      s.checkedIn ? 'Yes' : 'No',
      s.checkedOut ? 'Yes' : 'No',
    ]),
    [],
    ['ITEMIZED EXPENSES'],
    ['Date', 'Description', 'Category', 'Amount (ZAR)', 'Method', 'Notes'],
    ...expenses.map((e) => [
      e.date,
      e.title,
      e.category,
      e.amount.toFixed(2),
      e.paymentMethod,
      e.notes,
    ]),
  ];

  downloadCsv(`HVA_Accountant_Pack_${monthKey}.csv`, rows);
}
