import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  SEED_CUSTOMERS,
  SEED_EXPENSES,
  SEED_INVENTORY,
  SEED_SALES,
  SEED_SERVICES,
} from '../data/hvaSeedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  FIELD_LIMITS,
  type CustomerProfile,
  type ExpenseCategory,
  type ExpenseEntry,
  type ExpensePaymentMethod,
  type InventoryCategory,
  type InventoryItem,
  type PaymentMethod,
  type PreferredContactChannel,
  type SaleOrder,
  type ServiceCatalogItem,
  type UserProfile,
  type WorkStatus,
  type Workspace,
  type WorkspaceInvite,
  type WorkspaceMember,
} from '../types/hva';
import { clampNonNeg, clampString } from '../utils/format';

export interface NewSaleInput {
  clientName: string;
  date: string;
  quantity: number;
  serviceTags: string[];
  serviceSummary: string;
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
}

export interface NewInventoryInput {
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  sellingPrice: number;
  supplier: string;
}

export interface NewExpenseInput {
  title: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: ExpensePaymentMethod;
  notes: string;
  linkedInventoryId: string;
  restockQty: number;
}

export interface NewServiceInput {
  name: string;
  shortCode: string;
  defaultPrice: number;
  defaultMaterialCost: number;
  defaultStockItemId: string;
  defaultStockQtyUsed: number;
}

export interface NewCustomerInput {
  name: string;
  phone: string;
  email: string;
  preferredChannel: PreferredContactChannel;
  address: string;
  hairNotes: string;
}

interface StudioContextValue {
  user: User | null;
  authReady: boolean;
  workspaceLoading: boolean;
  workspace: Workspace | null;
  userProfile: UserProfile | null;
  members: WorkspaceMember[];
  sentInvites: WorkspaceInvite[];
  incomingInvites: WorkspaceInvite[];
  availableWorkspaces: Workspace[];
  services: ServiceCatalogItem[];
  inventory: InventoryItem[];
  sales: SaleOrder[];
  expenses: ExpenseEntry[];
  customers: CustomerProfile[];
  pendingWriteCount: number;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  addSale: (input: NewSaleInput) => Promise<void>;
  updateSale: (saleId: string, input: NewSaleInput) => Promise<void>;
  toggleSaleQuickField: (
    sale: SaleOrder,
    patch: Partial<Pick<SaleOrder, 'paid' | 'paymentMethod' | 'checkedIn' | 'checkedOut' | 'workStatus'>>
  ) => Promise<void>;
  deleteSale: (saleId: string) => Promise<void>;
  addInventoryItem: (input: NewInventoryInput) => Promise<void>;
  updateInventoryItem: (itemId: string, input: NewInventoryInput) => Promise<void>;
  adjustInventoryQty: (item: InventoryItem, delta: number) => Promise<void>;
  applyReorderLevelToAll: (level: number) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;
  addExpense: (input: NewExpenseInput) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  addServicePreset: (input: NewServiceInput) => Promise<void>;
  addCustomer: (input: NewCustomerInput) => Promise<string>;
  updateCustomer: (
    customerId: string,
    input: NewCustomerInput,
    previousName?: string
  ) => Promise<void>;
  deleteCustomer: (customerId: string) => Promise<void>;
  inviteCompanyDevice: (email: string, role: 'staff' | 'accountant') => Promise<void>;
  acceptWorkspaceInvite: (invite: WorkspaceInvite) => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  syncLinkedDevicesToRecords: () => Promise<number>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [availableWorkspaces, setAvailableWorkspaces] = useState<Workspace[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [sentInvites, setSentInvites] = useState<WorkspaceInvite[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<WorkspaceInvite[]>([]);
  const [services, setServices] = useState<ServiceCatalogItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [sales, setSales] = useState<SaleOrder[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);

  const bootstrapUserWorkspace = useCallback(async (currentUser: User) => {
    setWorkspaceLoading(true);
    const uid = currentUser.uid;
    const email = (currentUser.email || '').trim().toLowerCase();
    const displayName = clampString(currentUser.displayName || email.split('@')[0] || 'Vuyo', 100);

    try {
      const profileRef = doc(db, 'users', uid);
      const profileSnap = await getDoc(profileRef);
      let activeWsId = profileSnap.exists()
        ? (profileSnap.data().activeWorkspaceId as string)
        : '';

      // Check existing workspaces the user can access
      const wsQuery = query(
        collection(db, 'workspaces'),
        where('authorizedUids', 'array-contains', uid)
      );
      const wsSnaps = await getDocs(wsQuery);
      const userWorkspaces: Workspace[] = wsSnaps.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Workspace, 'id'>),
      }));

      if (userWorkspaces.length === 0) {
        // First time setup for HVA Studio
        const newWsId = `hva_${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}`;
        const wsRef = doc(db, 'workspaces', newWsId);
        const wsPayload = {
          name: 'HVA — House of Vuyo April',
          currency: 'ZAR' as const,
          ownerUid: uid,
          ownerEmail: email,
          authorizedUids: [uid],
          authorizedEmails: [email],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(wsRef, wsPayload);

        // Seed studio catalog, inventory, starter ledger, and profile after parent workspace exists
        const batch = writeBatch(db);
        batch.set(doc(db, 'workspaces', newWsId, 'members', uid), {
          uid,
          email,
          displayName,
          role: 'owner',
          ownerUid: uid,
          joinedAt: serverTimestamp(),
        });

        for (const item of SEED_INVENTORY) {
          batch.set(doc(db, 'workspaces', newWsId, 'inventory', item.id), {
            name: item.name,
            category: item.category,
            unit: item.unit,
            quantity: item.quantity,
            reorderLevel: item.reorderLevel,
            unitCost: item.unitCost,
            sellingPrice: item.sellingPrice,
            supplier: item.supplier,
            ownerUid: uid,
            authorizedUids: [uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const srv of SEED_SERVICES) {
          batch.set(doc(db, 'workspaces', newWsId, 'services', srv.id), {
            name: srv.name,
            shortCode: srv.shortCode,
            defaultPrice: srv.defaultPrice,
            defaultMaterialCost: srv.defaultMaterialCost,
            defaultStockItemId: srv.defaultStockItemId,
            defaultStockQtyUsed: srv.defaultStockQtyUsed,
            ownerUid: uid,
            authorizedUids: [uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const sale of SEED_SALES) {
          batch.set(doc(db, 'workspaces', newWsId, 'sales', sale.id), {
            clientName: sale.clientName,
            date: sale.date,
            monthKey: sale.monthKey,
            quantity: sale.quantity,
            serviceSummary: sale.serviceSummary,
            serviceTags: sale.serviceTags,
            price: sale.price,
            courierFee: sale.courierFee,
            materialCost: sale.materialCost,
            paid: sale.paid,
            paymentMethod: sale.paymentMethod,
            checkedIn: sale.checkedIn,
            checkedOut: sale.checkedOut,
            workStatus: sale.workStatus,
            stockItemId: sale.stockItemId,
            stockQtyDeducted: sale.stockQtyDeducted,
            notes: sale.notes,
            recordedByEmail: email,
            ownerUid: uid,
            authorizedUids: [uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const exp of SEED_EXPENSES) {
          batch.set(doc(db, 'workspaces', newWsId, 'expenses', exp.id), {
            title: exp.title,
            date: exp.date,
            monthKey: exp.monthKey,
            category: exp.category,
            amount: exp.amount,
            paymentMethod: exp.paymentMethod,
            notes: exp.notes,
            linkedInventoryId: exp.linkedInventoryId,
            restockQty: exp.restockQty,
            ownerUid: uid,
            authorizedUids: [uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        for (const cust of SEED_CUSTOMERS) {
          batch.set(doc(db, 'workspaces', newWsId, 'customers', cust.id), {
            name: cust.name,
            phone: cust.phone,
            email: cust.email,
            preferredChannel: cust.preferredChannel,
            address: cust.address,
            hairNotes: cust.hairNotes,
            ownerUid: uid,
            authorizedUids: [uid],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(profileRef, {
          uid,
          email,
          displayName,
          activeWorkspaceId: newWsId,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        try {
          localStorage.setItem(`hva_customers_seeded_${newWsId}`, '1');
        } catch {
          // Ignore storage restrictions
        }
        activeWsId = newWsId;
      } else {
        const matched = userWorkspaces.find((w) => w.id === activeWsId) || userWorkspaces[0];
        activeWsId = matched.id;
        if (!profileSnap.exists() || profileSnap.data().activeWorkspaceId !== activeWsId) {
          await setDoc(profileRef, {
            uid,
            email,
            displayName,
            activeWorkspaceId: activeWsId,
            updatedAt: serverTimestamp(),
          });
        }

        // One-time backfill of starter customer directory for pre-existing workspaces
        const seedFlagKey = `hva_customers_seeded_${activeWsId}`;
        let alreadyChecked = false;
        try {
          alreadyChecked = localStorage.getItem(seedFlagKey) === '1';
        } catch {
          alreadyChecked = false;
        }
        if (!alreadyChecked) {
          const existingCustSnaps = await getDocs(
            query(
              collection(db, 'workspaces', activeWsId, 'customers'),
              where('authorizedUids', 'array-contains', uid)
            )
          );
          if (existingCustSnaps.empty) {
            const seedBatch = writeBatch(db);
            const authUids = matched.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX);
            for (const cust of SEED_CUSTOMERS) {
              seedBatch.set(doc(db, 'workspaces', activeWsId, 'customers', cust.id), {
                name: cust.name,
                phone: cust.phone,
                email: cust.email,
                preferredChannel: cust.preferredChannel,
                address: cust.address,
                hairNotes: cust.hairNotes,
                ownerUid: matched.ownerUid,
                authorizedUids: authUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await seedBatch.commit();
          }
          try {
            localStorage.setItem(seedFlagKey, '1');
          } catch {
            // Ignore storage restrictions
          }
        }
      }

      setUserProfile({
        uid,
        email,
        displayName,
        activeWorkspaceId: activeWsId,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void bootstrapUserWorkspace(nextUser);
      } else {
        setWorkspace(null);
        setUserProfile(null);
        setAvailableWorkspaces([]);
        setMembers([]);
        setSentInvites([]);
        setIncomingInvites([]);
        setServices([]);
        setInventory([]);
        setSales([]);
        setExpenses([]);
        setCustomers([]);
        setWorkspaceLoading(false);
      }
    });
    return () => unsub();
  }, [bootstrapUserWorkspace]);

  // Listen to user's workspaces & invites
  useEffect(() => {
    if (!authReady || !user) return;
    const email = (user.email || '').trim().toLowerCase();

    const wsListQ = query(
      collection(db, 'workspaces'),
      where('authorizedUids', 'array-contains', user.uid)
    );
    const unsubWsList = onSnapshot(
      wsListQ,
      (snap) => {
        const list: Workspace[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Workspace, 'id'>),
        }));
        setAvailableWorkspaces(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workspaces')
    );

    const sentQ = query(
      collection(db, 'workspaceInvites'),
      where('ownerUid', '==', user.uid)
    );
    const unsubSent = onSnapshot(
      sentQ,
      (snap) => {
        setSentInvites(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceInvite, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workspaceInvites')
    );

    const incomingQ = query(
      collection(db, 'workspaceInvites'),
      where('invitedEmail', '==', email)
    );
    const unsubIncoming = onSnapshot(
      incomingQ,
      (snap) => {
        setIncomingInvites(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceInvite, 'id'>) }))
            .filter((inv) => inv.status === 'pending')
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workspaceInvites')
    );

    return () => {
      unsubWsList();
      unsubSent();
      unsubIncoming();
    };
  }, [authReady, user]);

  // Listen to active workspace collections
  const activeWsId = userProfile?.activeWorkspaceId;

  useEffect(() => {
    if (!authReady || !user || !activeWsId) return;

    const wsPath = `workspaces/${activeWsId}`;
    const unsubWs = onSnapshot(
      doc(db, 'workspaces', activeWsId),
      (snap) => {
        if (snap.exists()) {
          setWorkspace({ id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, wsPath)
    );

    const servicesPath = `${wsPath}/services`;
    const unsubServices = onSnapshot(
      query(collection(db, servicesPath), where('authorizedUids', 'array-contains', user.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ServiceCatalogItem, 'id'>),
        }));
        rows.sort((a, b) => a.name.localeCompare(b.name));
        setServices(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, servicesPath)
    );

    const invPath = `${wsPath}/inventory`;
    const unsubInv = onSnapshot(
      query(collection(db, invPath), where('authorizedUids', 'array-contains', user.uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InventoryItem, 'id'>),
        }));
        rows.sort((a, b) => a.name.localeCompare(b.name));
        setInventory(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, invPath)
    );

    const salesPath = `${wsPath}/sales`;
    const unsubSales = onSnapshot(
      query(collection(db, salesPath), where('authorizedUids', 'array-contains', user.uid)),
      { includeMetadataChanges: true },
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SaleOrder, 'id'>),
          hasPendingWrites: d.metadata.hasPendingWrites,
        }));
        rows.sort((a, b) => b.date.localeCompare(a.date));
        setSales(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, salesPath)
    );

    const expPath = `${wsPath}/expenses`;
    const unsubExp = onSnapshot(
      query(collection(db, expPath), where('authorizedUids', 'array-contains', user.uid)),
      { includeMetadataChanges: true },
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExpenseEntry, 'id'>),
          hasPendingWrites: d.metadata.hasPendingWrites,
        }));
        rows.sort((a, b) => b.date.localeCompare(a.date));
        setExpenses(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, expPath)
    );

    const custPath = `${wsPath}/customers`;
    const unsubCust = onSnapshot(
      query(collection(db, custPath), where('authorizedUids', 'array-contains', user.uid)),
      { includeMetadataChanges: true },
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CustomerProfile, 'id'>),
          hasPendingWrites: d.metadata.hasPendingWrites,
        }));
        rows.sort((a, b) => a.name.localeCompare(b.name));
        setCustomers(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, custPath)
    );

    return () => {
      unsubWs();
      unsubServices();
      unsubInv();
      unsubSales();
      unsubExp();
      unsubCust();
    };
  }, [authReady, user, activeWsId]);

  // Listen to workspace members once workspace ownerUid is known
  useEffect(() => {
    if (!authReady || !user || !workspace) return;
    const membersPath = `workspaces/${workspace.id}/members`;
    const q =
      workspace.ownerUid === user.uid
        ? query(collection(db, membersPath), where('ownerUid', '==', user.uid))
        : query(collection(db, membersPath), where('uid', '==', user.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as WorkspaceMember));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, membersPath)
    );

    return () => unsub();
  }, [authReady, user, workspace]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const addSale = async (input: NewSaleInput) => {
    if (!user || !workspace) return;
    const saleId = makeId('sale');
    const path = `workspaces/${workspace.id}/sales/${saleId}`;
    const safeTags = input.serviceTags
      .map((t) => clampString(t, FIELD_LIMITS.SERVICE_TAG_MAX))
      .filter(Boolean)
      .slice(0, FIELD_LIMITS.SERVICE_TAGS_COUNT_MAX);
    const finalTags = safeTags.length > 0 ? safeTags : ['Closure vent'];

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'workspaces', workspace.id, 'sales', saleId), {
        clientName: clampString(input.clientName, FIELD_LIMITS.CLIENT_NAME_MAX) || 'Walk-in Client',
        date: input.date,
        monthKey: input.date.slice(0, 7),
        quantity: Math.max(1, Math.round(input.quantity)),
        serviceSummary:
          clampString(input.serviceSummary, FIELD_LIMITS.SERVICE_SUMMARY_MAX) ||
          finalTags.join(' + '),
        serviceTags: finalTags,
        price: clampNonNeg(input.price),
        courierFee: clampNonNeg(input.courierFee),
        materialCost: clampNonNeg(input.materialCost),
        paid: Boolean(input.paid),
        paymentMethod: input.paid ? (input.paymentMethod === 'Pending' ? 'Cash' : input.paymentMethod) : 'Pending',
        checkedIn: Boolean(input.checkedIn),
        checkedOut: Boolean(input.checkedOut),
        workStatus: input.workStatus,
        stockItemId: clampString(input.stockItemId, 128),
        stockQtyDeducted: clampNonNeg(input.stockQtyDeducted),
        notes: clampString(input.notes, FIELD_LIMITS.NOTES_MAX),
        recordedByEmail: clampString(user.email || '', 254),
        ownerUid: workspace.ownerUid,
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.stockItemId && input.stockQtyDeducted > 0) {
        const stockItem = inventory.find((i) => i.id === input.stockItemId);
        if (stockItem) {
          const nextQty = clampNonNeg(stockItem.quantity - input.stockQtyDeducted);
          batch.update(doc(db, 'workspaces', workspace.id, 'inventory', stockItem.id), {
            quantity: nextQty,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const updateSale = async (saleId: string, input: NewSaleInput) => {
    if (!user || !workspace) return;
    const path = `workspaces/${workspace.id}/sales/${saleId}`;
    const safeTags = input.serviceTags
      .map((t) => clampString(t, FIELD_LIMITS.SERVICE_TAG_MAX))
      .filter(Boolean)
      .slice(0, FIELD_LIMITS.SERVICE_TAGS_COUNT_MAX);
    const finalTags = safeTags.length > 0 ? safeTags : ['Closure vent'];

    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'sales', saleId), {
        clientName: clampString(input.clientName, FIELD_LIMITS.CLIENT_NAME_MAX) || 'Walk-in Client',
        date: input.date,
        monthKey: input.date.slice(0, 7),
        quantity: Math.max(1, Math.round(input.quantity)),
        serviceSummary:
          clampString(input.serviceSummary, FIELD_LIMITS.SERVICE_SUMMARY_MAX) ||
          finalTags.join(' + '),
        serviceTags: finalTags,
        price: clampNonNeg(input.price),
        courierFee: clampNonNeg(input.courierFee),
        materialCost: clampNonNeg(input.materialCost),
        paid: Boolean(input.paid),
        paymentMethod: input.paid ? (input.paymentMethod === 'Pending' ? 'Cash' : input.paymentMethod) : 'Pending',
        checkedIn: Boolean(input.checkedIn),
        checkedOut: Boolean(input.checkedOut),
        workStatus: input.workStatus,
        stockItemId: clampString(input.stockItemId, 128),
        stockQtyDeducted: clampNonNeg(input.stockQtyDeducted),
        notes: clampString(input.notes, FIELD_LIMITS.NOTES_MAX),
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const toggleSaleQuickField = async (
    sale: SaleOrder,
    patch: Partial<Pick<SaleOrder, 'paid' | 'paymentMethod' | 'checkedIn' | 'checkedOut' | 'workStatus'>>
  ) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/sales/${sale.id}`;
    try {
      const nextPaid = patch.paid ?? sale.paid;
      const nextMethod =
        patch.paymentMethod ??
        (nextPaid ? (sale.paymentMethod === 'Pending' ? 'Cash' : sale.paymentMethod) : 'Pending');

      await updateDoc(doc(db, 'workspaces', workspace.id, 'sales', sale.id), {
        paid: nextPaid,
        paymentMethod: nextMethod,
        checkedIn: patch.checkedIn ?? sale.checkedIn,
        checkedOut: patch.checkedOut ?? sale.checkedOut,
        workStatus: patch.workStatus ?? sale.workStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteSale = async (saleId: string) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/sales/${saleId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'sales', saleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addInventoryItem = async (input: NewInventoryInput) => {
    if (!workspace) return;
    const itemId = makeId('inv');
    const path = `workspaces/${workspace.id}/inventory/${itemId}`;
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'inventory', itemId), {
        name: clampString(input.name, FIELD_LIMITS.ITEM_NAME_MAX) || 'Stock Item',
        category: input.category,
        unit: clampString(input.unit, FIELD_LIMITS.UNIT_MAX) || 'pcs',
        quantity: clampNonNeg(input.quantity),
        reorderLevel: clampNonNeg(input.reorderLevel),
        unitCost: clampNonNeg(input.unitCost),
        sellingPrice: clampNonNeg(input.sellingPrice),
        supplier: clampString(input.supplier, FIELD_LIMITS.SUPPLIER_MAX),
        ownerUid: workspace.ownerUid,
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateInventoryItem = async (itemId: string, input: NewInventoryInput) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/inventory/${itemId}`;
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'inventory', itemId), {
        name: clampString(input.name, FIELD_LIMITS.ITEM_NAME_MAX) || 'Stock Item',
        category: input.category,
        unit: clampString(input.unit, FIELD_LIMITS.UNIT_MAX) || 'pcs',
        quantity: clampNonNeg(input.quantity),
        reorderLevel: clampNonNeg(input.reorderLevel),
        unitCost: clampNonNeg(input.unitCost),
        sellingPrice: clampNonNeg(input.sellingPrice),
        supplier: clampString(input.supplier, FIELD_LIMITS.SUPPLIER_MAX),
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const adjustInventoryQty = async (item: InventoryItem, delta: number) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/inventory/${item.id}`;
    try {
      const nextQty = clampNonNeg(item.quantity + delta);
      await updateDoc(doc(db, 'workspaces', workspace.id, 'inventory', item.id), {
        quantity: nextQty,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const applyReorderLevelToAll = async (level: number) => {
    if (!workspace || inventory.length === 0) return;
    const safeLevel = clampNonNeg(Math.round(level));
    const path = `workspaces/${workspace.id}/inventory`;
    try {
      const batch = writeBatch(db);
      for (const item of inventory) {
        batch.update(doc(db, 'workspaces', workspace.id, 'inventory', item.id), {
          reorderLevel: safeLevel,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteInventoryItem = async (itemId: string) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/inventory/${itemId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'inventory', itemId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addExpense = async (input: NewExpenseInput) => {
    if (!workspace) return;
    const expId = makeId('exp');
    const path = `workspaces/${workspace.id}/expenses/${expId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'workspaces', workspace.id, 'expenses', expId), {
        title: clampString(input.title, FIELD_LIMITS.EXPENSE_TITLE_MAX) || 'Studio Expense',
        date: input.date,
        monthKey: input.date.slice(0, 7),
        category: input.category,
        amount: clampNonNeg(input.amount),
        paymentMethod: input.paymentMethod,
        notes: clampString(input.notes, FIELD_LIMITS.NOTES_MAX),
        linkedInventoryId: clampString(input.linkedInventoryId, 128),
        restockQty: clampNonNeg(input.restockQty),
        ownerUid: workspace.ownerUid,
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.linkedInventoryId && input.restockQty > 0) {
        const stockItem = inventory.find((i) => i.id === input.linkedInventoryId);
        if (stockItem) {
          batch.update(doc(db, 'workspaces', workspace.id, 'inventory', stockItem.id), {
            quantity: clampNonNeg(stockItem.quantity + input.restockQty),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const deleteExpense = async (expenseId: string) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/expenses/${expenseId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'expenses', expenseId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const addServicePreset = async (input: NewServiceInput) => {
    if (!workspace) return;
    const srvId = makeId('srv');
    const path = `workspaces/${workspace.id}/services/${srvId}`;
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'services', srvId), {
        name: clampString(input.name, 80) || 'Custom Service',
        shortCode: clampString(input.shortCode, 24) || 'Custom',
        defaultPrice: clampNonNeg(input.defaultPrice),
        defaultMaterialCost: clampNonNeg(input.defaultMaterialCost),
        defaultStockItemId: clampString(input.defaultStockItemId, 128),
        defaultStockQtyUsed: clampNonNeg(input.defaultStockQtyUsed),
        ownerUid: workspace.ownerUid,
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const addCustomer = async (input: NewCustomerInput): Promise<string> => {
    if (!workspace) return '';
    const custId = makeId('cust');
    const path = `workspaces/${workspace.id}/customers/${custId}`;
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'customers', custId), {
        name: clampString(input.name, FIELD_LIMITS.CLIENT_NAME_MAX) || 'Studio Client',
        phone: clampString(input.phone, FIELD_LIMITS.CUSTOMER_PHONE_MAX),
        email: clampString(input.email, FIELD_LIMITS.CUSTOMER_EMAIL_MAX),
        preferredChannel: input.preferredChannel,
        address: clampString(input.address, FIELD_LIMITS.CUSTOMER_ADDRESS_MAX),
        hairNotes: clampString(input.hairNotes, FIELD_LIMITS.CUSTOMER_NOTES_MAX),
        ownerUid: workspace.ownerUid,
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return custId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
      return '';
    }
  };

  const updateCustomer = async (
    customerId: string,
    input: NewCustomerInput,
    previousName?: string
  ) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/customers/${customerId}`;
    const nextName = clampString(input.name, FIELD_LIMITS.CLIENT_NAME_MAX) || 'Studio Client';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'workspaces', workspace.id, 'customers', customerId), {
        name: nextName,
        phone: clampString(input.phone, FIELD_LIMITS.CUSTOMER_PHONE_MAX),
        email: clampString(input.email, FIELD_LIMITS.CUSTOMER_EMAIL_MAX),
        preferredChannel: input.preferredChannel,
        address: clampString(input.address, FIELD_LIMITS.CUSTOMER_ADDRESS_MAX),
        hairNotes: clampString(input.hairNotes, FIELD_LIMITS.CUSTOMER_NOTES_MAX),
        authorizedUids: workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX),
        updatedAt: serverTimestamp(),
      });

      if (
        previousName &&
        previousName.trim().toLowerCase() !== nextName.trim().toLowerCase()
      ) {
        const prevNorm = previousName.trim().toLowerCase();
        for (const sale of sales) {
          if (sale.clientName.trim().toLowerCase() === prevNorm) {
            batch.update(doc(db, 'workspaces', workspace.id, 'sales', sale.id), {
              clientName: nextName,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteCustomer = async (customerId: string) => {
    if (!workspace) return;
    const path = `workspaces/${workspace.id}/customers/${customerId}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'customers', customerId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const inviteCompanyDevice = async (rawEmail: string, role: 'staff' | 'accountant') => {
    if (!user || !workspace) return;
    const invitedEmail = clampString(rawEmail.toLowerCase(), 254);
    if (!invitedEmail || !invitedEmail.includes('@')) return;
    if (workspace.authorizedEmails.length >= FIELD_LIMITS.AUTHORIZED_UIDS_MAX) {
      throw new Error('Maximum of 10 linked company accounts reached.');
    }

    const inviteId = makeId('invlink');
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'workspaces', workspace.id), {
        authorizedEmails: arrayUnion(invitedEmail),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'workspaceInvites', inviteId), {
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        invitedEmail,
        ownerUid: workspace.ownerUid,
        role,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workspaceInvites/${inviteId}`);
    }
  };

  const acceptWorkspaceInvite = async (invite: WorkspaceInvite) => {
    if (!user) return;
    const email = (user.email || '').trim().toLowerCase();
    const displayName = clampString(user.displayName || email.split('@')[0] || 'Team Device', 100);
    try {
      await updateDoc(doc(db, 'workspaces', invite.workspaceId), {
        authorizedUids: arrayUnion(user.uid),
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      batch.set(doc(db, 'workspaces', invite.workspaceId, 'members', user.uid), {
        uid: user.uid,
        email,
        displayName,
        role: invite.role,
        ownerUid: invite.ownerUid,
        joinedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'workspaceInvites', invite.id), {
        status: 'accepted',
        acceptedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid), {
        uid: user.uid,
        email,
        displayName,
        activeWorkspaceId: invite.workspaceId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setUserProfile({
        uid: user.uid,
        email,
        displayName,
        activeWorkspaceId: invite.workspaceId,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workspaces/${invite.workspaceId}`);
    }
  };

  const switchWorkspace = async (workspaceId: string) => {
    if (!user || !userProfile) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        activeWorkspaceId: workspaceId,
        updatedAt: serverTimestamp(),
      });
      setUserProfile({ ...userProfile, activeWorkspaceId: workspaceId });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const syncLinkedDevicesToRecords = async (): Promise<number> => {
    if (!workspace || !user || workspace.ownerUid !== user.uid) return 0;
    const uids = workspace.authorizedUids.slice(0, FIELD_LIMITS.AUTHORIZED_UIDS_MAX);
    const batch = writeBatch(db);
    let updatedCount = 0;

    const addTarget = (colName: string, id: string, currentUids: string[]) => {
      const missing = uids.some((u) => !currentUids.includes(u));
      if (missing) {
        batch.update(doc(db, 'workspaces', workspace.id, colName, id), {
          authorizedUids: uids,
          updatedAt: serverTimestamp(),
        });
        updatedCount += 1;
      }
    };

    services.forEach((s) => addTarget('services', s.id, s.authorizedUids));
    inventory.forEach((i) => addTarget('inventory', i.id, i.authorizedUids));
    sales.forEach((s) => addTarget('sales', s.id, s.authorizedUids));
    expenses.forEach((e) => addTarget('expenses', e.id, e.authorizedUids));
    customers.forEach((c) => addTarget('customers', c.id, c.authorizedUids));

    if (updatedCount > 0) {
      await batch.commit();
    }
    return updatedCount;
  };

  const pendingWriteCount =
    sales.filter((s) => s.hasPendingWrites).length +
    expenses.filter((e) => e.hasPendingWrites).length +
    customers.filter((c) => c.hasPendingWrites).length;

  return (
    <StudioContext.Provider
      value={{
        user,
        authReady,
        workspaceLoading,
        workspace,
        userProfile,
        members,
        sentInvites,
        incomingInvites,
        availableWorkspaces,
        services,
        inventory,
        sales,
        expenses,
        customers,
        pendingWriteCount,
        signInWithGoogle,
        logout,
        addSale,
        updateSale,
        toggleSaleQuickField,
        deleteSale,
        addInventoryItem,
        updateInventoryItem,
        adjustInventoryQty,
        applyReorderLevelToAll,
        deleteInventoryItem,
        addExpense,
        deleteExpense,
        addServicePreset,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        inviteCompanyDevice,
        acceptWorkspaceInvite,
        switchWorkspace,
        syncLinkedDevicesToRecords,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
