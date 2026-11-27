import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Edit3,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStudio, type NewCustomerInput } from '../context/StudioContext';
import {
  FIELD_LIMITS,
  PREFERRED_CONTACT_CHANNELS,
  type CustomerProfile,
  type PreferredContactChannel,
  type SaleOrder,
} from '../types/hva';
import { calcSaleProfit, formatShortDate, formatZAR } from '../utils/format';

interface CustomersViewProps {
  onOpenNewSaleForClient: (clientName: string) => void;
  onEditSale: (sale: SaleOrder) => void;
}

type CustomerFilter = 'all' | 'saved' | 'needs_profile' | 'unpaid';

interface DirectoryEntry {
  key: string;
  name: string;
  profile: CustomerProfile | null;
  orders: SaleOrder[];
  totalSpent: number;
  totalCourier: number;
  totalProfit: number;
  unpaidTotal: number;
  unpaidCount: number;
  totalUnits: number;
  lastVisitDate: string;
  topServices: Array<{ name: string; count: number }>;
}

const EMPTY_FORM: NewCustomerInput = {
  name: '',
  phone: '',
  email: '',
  preferredChannel: 'WhatsApp',
  address: '',
  hairNotes: '',
};

function normalizeName(val: string): string {
  return val.trim().toLowerCase();
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('0') && digits.length >= 10) return `27${digits.slice(1)}`;
  return digits;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'H';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  onOpenNewSaleForClient,
  onEditSale,
}) => {
  const {
    customers,
    sales,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    toggleSaleQuickField,
  } = useStudio();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'unpaid'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerProfile | null>(null);
  const [form, setForm] = useState<NewCustomerInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // Merge saved CustomerProfile records with any client names from sales history
  const directory = useMemo<DirectoryEntry[]>(() => {
    const profileByNorm = new Map<string, CustomerProfile>();
    for (const c of customers) {
      const k = normalizeName(c.name);
      if (k && !profileByNorm.has(k)) {
        profileByNorm.set(k, c);
      }
    }

    const ordersByNorm = new Map<string, SaleOrder[]>();
    const displayByNorm = new Map<string, string>();
    for (const s of sales) {
      const clean = s.clientName.trim();
      const k = normalizeName(clean);
      if (!k) continue;
      if (!displayByNorm.has(k)) displayByNorm.set(k, clean);
      const list = ordersByNorm.get(k) || [];
      list.push(s);
      ordersByNorm.set(k, list);
    }

    const allKeys = new Set<string>([
      ...profileByNorm.keys(),
      ...ordersByNorm.keys(),
    ]);

    const entries: DirectoryEntry[] = [];
    for (const key of allKeys) {
      const profile = profileByNorm.get(key) || null;
      const name = profile?.name || displayByNorm.get(key) || 'Client';
      const orders = [...(ordersByNorm.get(key) || [])].sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      let totalSpent = 0;
      let totalCourier = 0;
      let totalProfit = 0;
      let unpaidTotal = 0;
      let unpaidCount = 0;
      let totalUnits = 0;
      const serviceCounts = new Map<string, number>();

      for (const o of orders) {
        totalSpent += o.price + o.courierFee;
        totalCourier += o.courierFee;
        totalProfit += calcSaleProfit(o).grossProfit;
        totalUnits += o.quantity;
        if (!o.paid) {
          unpaidCount += 1;
          unpaidTotal += o.price + o.courierFee;
        }
        const tags = o.serviceTags.length > 0 ? o.serviceTags : [o.serviceSummary];
        for (const tag of tags) {
          const cleanTag = tag.trim();
          if (cleanTag) {
            serviceCounts.set(cleanTag, (serviceCounts.get(cleanTag) || 0) + 1);
          }
        }
      }

      const topServices = Array.from(serviceCounts.entries())
        .map(([srvName, count]) => ({ name: srvName, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4);

      entries.push({
        key,
        name,
        profile,
        orders,
        totalSpent,
        totalCourier,
        totalProfit,
        unpaidTotal,
        unpaidCount,
        totalUnits,
        lastVisitDate: orders[0]?.date || '',
        topServices,
      });
    }

    entries.sort((a, b) => {
      if (a.unpaidTotal !== b.unpaidTotal) return b.unpaidTotal - a.unpaidTotal;
      if (a.lastVisitDate !== b.lastVisitDate) {
        return b.lastVisitDate.localeCompare(a.lastVisitDate);
      }
      return a.name.localeCompare(b.name);
    });

    return entries;
  }, [customers, sales]);

  const stats = useMemo(() => {
    const savedCount = customers.length;
    const unprofiledCount = directory.filter((d) => !d.profile).length;
    const totalLifetimeRevenue = directory.reduce((acc, d) => acc + d.totalSpent, 0);
    const totalOutstanding = directory.reduce((acc, d) => acc + d.unpaidTotal, 0);
    const unpaidClientsCount = directory.filter((d) => d.unpaidCount > 0).length;
    return {
      savedCount,
      unprofiledCount,
      totalClients: directory.length,
      totalLifetimeRevenue,
      totalOutstanding,
      unpaidClientsCount,
    };
  }, [customers.length, directory]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return directory.filter((entry) => {
      if (filter === 'saved' && !entry.profile) return false;
      if (filter === 'needs_profile' && entry.profile) return false;
      if (filter === 'unpaid' && entry.unpaidCount === 0) return false;

      if (!q) return true;
      const inProfile =
        entry.name.toLowerCase().includes(q) ||
        (entry.profile?.phone.toLowerCase().includes(q) ?? false) ||
        (entry.profile?.email.toLowerCase().includes(q) ?? false) ||
        (entry.profile?.address.toLowerCase().includes(q) ?? false) ||
        (entry.profile?.hairNotes.toLowerCase().includes(q) ?? false);
      if (inProfile) return true;
      return entry.orders.some(
        (o) =>
          o.serviceSummary.toLowerCase().includes(q) ||
          o.notes.toLowerCase().includes(q)
      );
    });
  }, [directory, filter, search]);

  // Keep a sensible desktop selection synced when list changes
  useEffect(() => {
    if (filteredDirectory.length === 0) {
      setSelectedKey(null);
      return;
    }
    if (!selectedKey || !filteredDirectory.some((d) => d.key === selectedKey)) {
      setSelectedKey(filteredDirectory[0].key);
    }
  }, [filteredDirectory, selectedKey]);

  const selectedEntry = useMemo(
    () => directory.find((d) => d.key === selectedKey) || null,
    [directory, selectedKey]
  );

  const visibleHistoryOrders = useMemo(() => {
    if (!selectedEntry) return [];
    if (historyFilter === 'unpaid') {
      return selectedEntry.orders.filter((o) => !o.paid);
    }
    return selectedEntry.orders;
  }, [selectedEntry, historyFilter]);

  const openAddCustomerModal = (prefillName = '') => {
    setEditingCustomer(null);
    setForm({
      ...EMPTY_FORM,
      name: prefillName,
    });
    setModalOpen(true);
  };

  const openEditCustomerModal = (profile: CustomerProfile) => {
    setEditingCustomer(profile);
    setForm({
      name: profile.name,
      phone: profile.phone,
      email: profile.email,
      preferredChannel: profile.preferredChannel,
      address: profile.address,
      hairNotes: profile.hairNotes,
    });
    setModalOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;
    setSaving(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, form, editingCustomer.name);
      } else {
        await addCustomer(form);
      }
      setSelectedKey(normalizeName(cleanName));
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleDeleteCustomer = async (customerId: string) => {
    await deleteCustomer(customerId);
    setConfirmDeleteId(null);
    setMobileDetailOpen(false);
  };

  const waDigits = selectedEntry?.profile?.phone
    ? toWhatsAppDigits(selectedEntry.profile.phone)
    : '';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#9A6B2F]">
            House of Vuyo April &middot; Client Directory &amp; History
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1A1715]">
            Customers &amp; Service History
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openAddCustomerModal()}
          className="min-h-[44px] px-4 rounded-xl bg-[#1A1715] text-white text-xs sm:text-sm font-semibold hover:bg-[#2F2A26] inline-flex items-center justify-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 text-[#C4934F]" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#6B625B]">Saved Contacts</p>
          <p className="font-mono-nums text-2xl font-semibold text-[#1A1715]">
            {stats.savedCount}
          </p>
          <p className="text-xs font-mono-nums text-[#6B625B]">
            {stats.unprofiledCount > 0
              ? `${stats.unprofiledCount} ledger client${stats.unprofiledCount > 1 ? 's' : ''} need card`
              : 'All ledger clients profiled'}
          </p>
        </div>

        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#6B625B]">Total Studio Clients</p>
          <p className="font-mono-nums text-2xl font-semibold text-[#1A1715]">
            {stats.totalClients}
          </p>
          <p className="text-xs font-mono-nums text-[#6B625B]">
            {sales.length} logged services
          </p>
        </div>

        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#6B625B]">Client Lifetime Billed</p>
          <p className="font-mono-nums text-2xl font-semibold text-[#15803D]">
            {formatZAR(stats.totalLifetimeRevenue)}
          </p>
          <p className="text-xs text-[#6B625B]">Services &amp; courier fees</p>
        </div>

        <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#6B625B]">Outstanding Balances</p>
          <p
            className={`font-mono-nums text-2xl font-semibold ${
              stats.totalOutstanding > 0 ? 'text-[#B45309]' : 'text-[#1A1715]'
            }`}
          >
            {formatZAR(stats.totalOutstanding)}
          </p>
          <p className="text-xs font-mono-nums text-[#6B625B]">
            {stats.unpaidClientsCount > 0
              ? `${stats.unpaidClientsCount} client${stats.unpaidClientsCount > 1 ? 's' : ''} with balance`
              : 'All accounts settled'}
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white border border-[#E7E3DC] rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8C8279] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name, phone, pickup area, hair notes, or service..."
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] text-sm text-[#1A1715] focus:outline-none focus:border-[#1A1715]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFEAE2] overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${directory.length})` },
              { id: 'saved', label: `Saved (${stats.savedCount})` },
              { id: 'needs_profile', label: `Needs Card (${stats.unprofiledCount})` },
              { id: 'unpaid', label: `Unpaid (${stats.unpaidClientsCount})` },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`relative min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  active ? 'text-[#1A1715]' : 'text-[#5C544E] hover:text-[#1A1715]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="customer-filter-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 bg-white rounded-lg"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Directory List (Hidden on mobile when viewing client detail) */}
        <section
          className={`lg:col-span-5 bg-white border border-[#E7E3DC] rounded-2xl overflow-hidden ${
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="px-4 py-3 border-b border-[#E7E3DC] bg-[#FAF9F7] flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6B625B]">
              Client Directory ({filteredDirectory.length})
            </h2>
            <span className="text-xs text-[#8C8279]">Tap to view history</span>
          </div>

          {filteredDirectory.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Users className="w-7 h-7 text-[#9A6B2F] mx-auto" />
              <p className="text-sm font-semibold text-[#1A1715]">No matching customers</p>
              <p className="text-xs text-[#6B625B]">
                Adjust your search or create a new customer contact card.
              </p>
              <button
                type="button"
                onClick={() => openAddCustomerModal(search.trim())}
                className="min-h-[42px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#C4934F]" />
                <span>Add Customer</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F0ECE5] max-h-[68vh] overflow-y-auto">
              {filteredDirectory.map((entry) => {
                const isSelected = selectedEntry?.key === entry.key;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(entry.key);
                      setMobileDetailOpen(true);
                      setConfirmDeleteId(null);
                    }}
                    className={`w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F5F1EB]' : 'hover:bg-[#FAF9F7]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-sm shrink-0 border ${
                          isSelected
                            ? 'bg-[#1A1715] text-[#FAF9F7] border-[#1A1715]'
                            : 'bg-[#F3EFEA] text-[#1A1715] border-[#E7E3DC]'
                        }`}
                      >
                        {getInitials(entry.name)}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#1A1715] truncate">
                            {entry.name}
                          </span>
                          {!entry.profile && (
                            <span className="text-[11px] font-semibold text-[#9A6B2F] shrink-0">
                              &middot; Ledger only
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6B625B] truncate font-mono-nums">
                          {entry.profile?.phone || entry.profile?.address || 'No contact saved yet'}
                        </p>
                        <p className="text-xs text-[#5C544E] font-mono-nums">
                          {entry.orders.length} visit{entry.orders.length === 1 ? '' : 's'}
                          {entry.lastVisitDate ? ` · Last ${formatShortDate(entry.lastVisitDate)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5 font-mono-nums">
                      <p className="text-sm font-semibold text-[#1A1715]">
                        {formatZAR(entry.totalSpent)}
                      </p>
                      {entry.unpaidTotal > 0 ? (
                        <p className="text-[11px] font-semibold text-[#B45309]">
                          {formatZAR(entry.unpaidTotal)} due
                        </p>
                      ) : (
                        <p className="text-[11px] text-[#15803D]">
                          {entry.orders.length > 0 ? 'Settled' : 'New'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Client Detail & Personal Service History */}
        <section
          className={`lg:col-span-7 space-y-4 ${
            mobileDetailOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
          {!selectedEntry ? (
            <motion.div
              key="empty-client"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white border border-[#E7E3DC] rounded-2xl p-10 text-center space-y-2"
            >
              <Users className="w-8 h-8 text-[#9A6B2F] mx-auto" />
              <h3 className="font-display text-2xl font-bold text-[#1A1715]">
                Select a Client
              </h3>
              <p className="text-xs text-[#6B625B] max-w-sm mx-auto">
                Choose any client from the directory to view contact details, lace &amp; hair notes,
                and their complete service history.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key={selectedEntry.key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* Mobile Back Button */}
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="lg:hidden min-h-[42px] px-3 rounded-xl bg-white border border-[#E7E3DC] text-xs font-semibold text-[#1A1715] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Customers</span>
              </button>

              {/* Client Profile Card */}
              <div className="bg-white border border-[#E7E3DC] rounded-2xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[#1A1715] text-[#FAF9F7] flex items-center justify-center font-display text-xl font-bold shrink-0">
                      {getInitials(selectedEntry.name)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1A1715] truncate">
                        {selectedEntry.name}
                      </h2>
                      <p className="text-xs text-[#6B625B]">
                        {selectedEntry.profile
                          ? `Preferred: ${selectedEntry.profile.preferredChannel}`
                          : 'Found in sales ledger — save contact details below'}
                        {selectedEntry.lastVisitDate && (
                          <span className="font-mono-nums">
                            {' '}
                            &middot; Last visit {formatShortDate(selectedEntry.lastVisitDate)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenNewSaleForClient(selectedEntry.name)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#1A1715] text-white text-xs font-semibold hover:bg-[#2F2A26] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#C4934F]" />
                      <span>Log Sale</span>
                    </button>
                    {selectedEntry.profile ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditCustomerModal(selectedEntry.profile!)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F7] border border-[#D8D1C7] text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === selectedEntry.profile.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomer(selectedEntry.profile!.id)}
                            className="min-h-[40px] px-3 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(selectedEntry.profile!.id)}
                            aria-label="Delete customer profile"
                            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] text-[#7D736B] hover:text-[#B91C1C] hover:border-[#FECACA] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAddCustomerModal(selectedEntry.name)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#9A6B2F] text-white text-xs font-semibold hover:bg-[#825823] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Save Contact Card</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Contact Bar */}
                {selectedEntry.profile && (selectedEntry.profile.phone || selectedEntry.profile.email) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {waDigits && (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#DCFCE7]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {selectedEntry.profile.phone && (
                      <>
                        <a
                          href={`tel:${selectedEntry.profile.phone.replace(/\s+/g, '')}`}
                          className="min-h-[40px] px-3.5 rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] text-[#1A1715] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3EFEA]"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#9A6B2F]" />
                          <span className="font-mono-nums">{selectedEntry.profile.phone}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyPhone(selectedEntry.profile!.phone)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] text-[#5C544E] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#F3EFEA] cursor-pointer"
                        >
                          {copiedPhone ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                              <span className="text-[#15803D]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                    {selectedEntry.profile.email && (
                      <a
                        href={`mailto:${selectedEntry.profile.email}`}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] text-[#1A1715] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3EFEA]"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#9A6B2F]" />
                        <span>{selectedEntry.profile.email}</span>
                      </a>
                    )}
                  </div>
                )}

                {/* Contact & Studio Notes Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C8279] inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      <span>Pickup / Courier Address</span>
                    </p>
                    <p className="text-xs text-[#1A1715]">
                      {selectedEntry.profile?.address || 'Not recorded yet'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C8279] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>Hair, Lace &amp; Preferences</span>
                    </p>
                    <p className="text-xs text-[#1A1715]">
                      {selectedEntry.profile?.hairNotes || 'No care notes recorded yet'}
                    </p>
                  </div>
                </div>

                {/* Client Lifetime Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-[#F0ECE5]">
                  <div className="pt-2">
                    <p className="text-[11px] text-[#6B625B]">Total Visits</p>
                    <p className="font-mono-nums text-lg font-semibold text-[#1A1715]">
                      {selectedEntry.orders.length}
                    </p>
                  </div>
                  <div className="pt-2">
                    <p className="text-[11px] text-[#6B625B]">Units Serviced</p>
                    <p className="font-mono-nums text-lg font-semibold text-[#1A1715]">
                      {selectedEntry.totalUnits} QT
                    </p>
                  </div>
                  <div className="pt-2">
                    <p className="text-[11px] text-[#6B625B]">Lifetime Billed</p>
                    <p className="font-mono-nums text-lg font-semibold text-[#15803D]">
                      {formatZAR(selectedEntry.totalSpent)}
                    </p>
                  </div>
                  <div className="pt-2">
                    <p className="text-[11px] text-[#6B625B]">Balance Due</p>
                    <p
                      className={`font-mono-nums text-lg font-semibold ${
                        selectedEntry.unpaidTotal > 0 ? 'text-[#B45309]' : 'text-[#1A1715]'
                      }`}
                    >
                      {formatZAR(selectedEntry.unpaidTotal)}
                    </p>
                  </div>
                </div>

                {selectedEntry.topServices.length > 0 && (
                  <div className="pt-2 border-t border-[#F0ECE5] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C544E]">
                    <span className="font-semibold text-[#1A1715]">Usual Services:</span>
                    {selectedEntry.topServices.map((srv, idx) => (
                      <span key={srv.name} className="font-mono-nums">
                        {idx > 0 && <span className="text-[#C4934F] mr-3">&middot;</span>}
                        {srv.name} ({srv.count}x)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Personal History of Services Rendered */}
              <div className="bg-white border border-[#E7E3DC] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E7E3DC] flex flex-wrap items-center justify-between gap-2 bg-[#FAF9F7]">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#1A1715]">
                      Personal History of Services Rendered
                    </h3>
                    <p className="text-xs text-[#6B625B] font-mono-nums">
                      {selectedEntry.orders.length} recorded order
                      {selectedEntry.orders.length === 1 ? '' : 's'} &middot; Est. gross profit{' '}
                      {formatZAR(selectedEntry.totalProfit)}
                    </p>
                  </div>

                  {selectedEntry.unpaidCount > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('all')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          historyFilter === 'all'
                            ? 'bg-[#1A1715] text-white'
                            : 'bg-white border border-[#E7E3DC] text-[#5C544E]'
                        }`}
                      >
                        All ({selectedEntry.orders.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('unpaid')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                          historyFilter === 'unpaid'
                            ? 'bg-[#B45309] text-white'
                            : 'bg-white border border-[#FDE68A] text-[#B45309]'
                        }`}
                      >
                        Unpaid ({selectedEntry.unpaidCount})
                      </button>
                    </div>
                  )}
                </div>

                {visibleHistoryOrders.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <Calendar className="w-6 h-6 text-[#9A6B2F] mx-auto" />
                    <p className="text-sm font-medium text-[#1A1715]">
                      No services recorded for {selectedEntry.name} yet
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenNewSaleForClient(selectedEntry.name)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#1A1715] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#C4934F]" />
                      <span>Log First Service</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0ECE5]">
                    {visibleHistoryOrders.map((sale) => {
                      const { grossProfit } = calcSaleProfit(sale);
                      const statusLabel =
                        sale.workStatus === 'completed'
                          ? 'Completed'
                          : sale.workStatus === 'in_progress'
                            ? 'In Progress'
                            : 'To Be Done';
                      return (
                        <div
                          key={sale.id}
                          className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9F7] transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono-nums text-xs font-semibold text-[#9A6B2F]">
                                {formatShortDate(sale.date)}
                              </span>
                              <span className="text-sm font-bold text-[#1A1715]">
                                {sale.serviceSummary}
                              </span>
                              <span className="font-mono-nums text-xs text-[#6B625B]">
                                &middot; QT {sale.quantity}
                              </span>
                            </div>

                            <p className="text-xs text-[#5C544E] font-mono-nums">
                              {statusLabel} &middot; {sale.checkedIn ? 'In ✓' : 'Not In'} &middot;{' '}
                              {sale.checkedOut ? 'Out ✓' : 'In Studio'} &middot; Profit{' '}
                              <span className={grossProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                                {formatZAR(grossProfit)}
                              </span>
                            </p>

                            {sale.notes && (
                              <p className="text-xs text-[#6B625B]">{sale.notes}</p>
                            )}
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <div className="text-left sm:text-right font-mono-nums">
                              <p className="text-sm font-semibold text-[#1A1715]">
                                {formatZAR(sale.price)}
                                {sale.courierFee > 0 && (
                                  <span className="text-xs font-normal text-[#6B625B]">
                                    {' '}
                                    + {formatZAR(sale.courierFee)} CF
                                  </span>
                                )}
                              </p>
                              <p
                                className={`text-[11px] font-semibold ${
                                  sale.paid ? 'text-[#15803D]' : 'text-[#B45309]'
                                }`}
                              >
                                {sale.paid ? `Paid · ${sale.paymentMethod}` : 'Unpaid'}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {!sale.paid && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void toggleSaleQuickField(sale, {
                                      paid: true,
                                      paymentMethod: 'Cash',
                                    })
                                  }
                                  className="min-h-[38px] px-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-semibold cursor-pointer hover:bg-[#FEF3C7]"
                                >
                                  Mark Paid
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditSale(sale)}
                                className="min-h-[38px] px-3 rounded-lg bg-white border border-[#D8D1C7] text-xs font-semibold text-[#1A1715] hover:bg-[#F3EFEA] cursor-pointer"
                              >
                                Edit
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </section>
      </div>

      {/* Add / Edit Customer Modal */}
      <AnimatePresence>
      {modalOpen && (
        <motion.div
          key="customer-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="customer-modal-panel"
            initial={{ opacity: 0, y: 24, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full lg:max-w-lg max-h-[92vh] bg-[#FAF9F7] rounded-t-3xl lg:rounded-3xl border-t lg:border border-[#E7E3DC] flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={editingCustomer ? 'Edit Customer Contact' : 'Add Customer Contact'}
          >
            <div className="lg:hidden pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1.5 rounded-full bg-[#D8D1C7]" />
            </div>

            <div className="px-5 py-3.5 bg-white border-b border-[#E7E3DC] flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#1A1715]">
                  {editingCustomer ? 'Edit Customer Details' : 'New Customer Card'}
                </h3>
                <p className="text-xs text-[#6B625B]">
                  {editingCustomer
                    ? 'Updates sync across linked company devices'
                    : 'Save client contact details & hair preferences'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#5C544E] hover:bg-[#F3EFEA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveCustomer(e)}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">
                  Client Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.CLIENT_NAME_MAX}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Samantha, Bombire, Miss A"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715]"
                />
                {editingCustomer &&
                  form.name.trim() &&
                  normalizeName(form.name) !== normalizeName(editingCustomer.name) && (
                    <p className="text-[11px] text-[#9A6B2F]">
                      Past ledger entries for {editingCustomer.name} will also update to{' '}
                      {form.name.trim()}.
                    </p>
                  )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#4A433D]">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.CUSTOMER_PHONE_MAX}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="e.g. +27 82 555 0140"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] font-mono-nums text-sm text-[#1A1715]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#4A433D]">
                    Preferred Contact
                  </label>
                  <select
                    value={form.preferredChannel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        preferredChannel: e.target.value as PreferredContactChannel,
                      })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715]"
                  >
                    {PREFERRED_CONTACT_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  maxLength={FIELD_LIMITS.CUSTOMER_EMAIL_MAX}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="client@example.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">
                  Pickup / Courier Address
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.CUSTOMER_ADDRESS_MAX}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="e.g. PostNet Sandton, Pudo Locker Midrand, Studio Pickup"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#4A433D]">
                  Hair, Lace &amp; Care Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.CUSTOMER_NOTES_MAX}
                  value={form.hairNotes}
                  onChange={(e) => setForm({ ...form, hairNotes: e.target.value })}
                  placeholder="e.g. 4x4 HD closure, prefers low hairline & EFT payment"
                  className="w-full p-3.5 rounded-xl bg-white border border-[#D8D1C7] text-sm text-[#1A1715] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving || !form.name.trim()}
                className="w-full min-h-[48px] rounded-xl bg-[#1A1715] text-white text-sm font-semibold hover:bg-[#2F2A26] btn-tactile disabled:opacity-50 cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : editingCustomer
                    ? 'Save Customer Changes'
                    : 'Save Customer Contact'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
