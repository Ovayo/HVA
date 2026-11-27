export type WorkStatus = 'to_be_done' | 'in_progress' | 'completed';
export type PaymentMethod = 'Cash' | 'EFT' | 'Card' | 'Yoco' | 'Pending';
export type ExpensePaymentMethod = 'Cash' | 'EFT' | 'Card';
export type InventoryCategory =
  | 'Lace & Closures'
  | 'Hair & Bundles'
  | 'Treatments'
  | 'Tools & Needles'
  | 'Packaging & Courier';
export type ExpenseCategory =
  | 'Stock Restock'
  | 'Courier & Transport'
  | 'Salon Rent & Utilities'
  | 'Tools & Equipment'
  | 'Marketing'
  | 'Other';
export type MemberRole = 'owner' | 'staff' | 'accountant';
export type PreferredContactChannel = 'WhatsApp' | 'Call' | 'Email' | 'Walk-in';

export const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'Lace & Closures',
  'Hair & Bundles',
  'Treatments',
  'Tools & Needles',
  'Packaging & Courier',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Stock Restock',
  'Courier & Transport',
  'Salon Rent & Utilities',
  'Tools & Equipment',
  'Marketing',
  'Other',
];

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'EFT', 'Yoco', 'Card', 'Pending'];
export const EXPENSE_PAYMENT_METHODS: ExpensePaymentMethod[] = ['Cash', 'EFT', 'Card'];
export const PREFERRED_CONTACT_CHANNELS: PreferredContactChannel[] = [
  'WhatsApp',
  'Call',
  'Email',
  'Walk-in',
];

export const FIELD_LIMITS = {
  CLIENT_NAME_MAX: 100,
  CUSTOMER_PHONE_MAX: 32,
  CUSTOMER_EMAIL_MAX: 254,
  CUSTOMER_ADDRESS_MAX: 200,
  CUSTOMER_NOTES_MAX: 300,
  SERVICE_SUMMARY_MAX: 160,
  SERVICE_TAG_MAX: 60,
  SERVICE_TAGS_COUNT_MAX: 8,
  NOTES_MAX: 300,
  ITEM_NAME_MAX: 100,
  UNIT_MAX: 24,
  SUPPLIER_MAX: 80,
  EXPENSE_TITLE_MAX: 120,
  WORKSPACE_NAME_MAX: 100,
  AUTHORIZED_UIDS_MAX: 10,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeWorkspaceId: string;
  updatedAt?: unknown;
}

export interface Workspace {
  id: string;
  name: string;
  currency: 'ZAR';
  ownerUid: string;
  ownerEmail: string;
  authorizedUids: string[];
  authorizedEmails: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceMember {
  uid: string;
  email: string;
  displayName: string;
  role: MemberRole;
  ownerUid: string;
  joinedAt?: unknown;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  workspaceName: string;
  invitedEmail: string;
  ownerUid: string;
  role: 'staff' | 'accountant';
  status: 'pending' | 'accepted';
  acceptedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  shortCode: string;
  defaultPrice: number;
  defaultMaterialCost: number;
  defaultStockItemId: string;
  defaultStockQtyUsed: number;
  ownerUid: string;
  authorizedUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  sellingPrice: number;
  supplier: string;
  ownerUid: string;
  authorizedUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SaleOrder {
  id: string;
  clientName: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  quantity: number;
  serviceSummary: string;
  serviceTags: string[];
  price: number;
  courierFee: number;
  materialCost: number;
  paid: boolean;
  paymentMethod: PaymentMethod;
  checkedIn: boolean;
  checkedOut: boolean;
  workStatus: WorkStatus;
  stockItemId: string;
  stockQtyDeducted: number;
  notes: string;
  recordedByEmail: string;
  ownerUid: string;
  authorizedUids: string[];
  hasPendingWrites?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  category: ExpenseCategory;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  notes: string;
  linkedInventoryId: string;
  restockQty: number;
  ownerUid: string;
  authorizedUids: string[];
  hasPendingWrites?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  preferredChannel: PreferredContactChannel;
  address: string;
  hairNotes: string;
  ownerUid: string;
  authorizedUids: string[];
  hasPendingWrites?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppTab = 'overview' | 'ledger' | 'customers' | 'inventory' | 'expenses' | 'reports';
