import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  ensureFirestoreOnline,
  handleFirestoreError,
  OperationType,
  provisionSecondaryUser,
} from './firebase';
import {
  ActivityEntityType,
  ActivityLog,
  addDaysISO,
  CatalogItem,
  CurrencyCode,
  Customer,
  CustomerPayment,
  DEFAULT_QUOTATION_TERMS,
  DrawingRevision,
  DrawingStatus,
  EngineeringDrawing,
  formatLoginHandle,
  FULL_ADMIN_PERMISSIONS,
  InspectionReport,
  InspectionResult,
  InspectionRevision,
  INTERNAL_AUTH_DOMAIN,
  isValidUsername,
  ChecklistItem,
  LineItem,
  normalizeUsername,
  PaymentMethod,
  PermissionMatrix,
  PrintBrandingSettings,
  Project,
  ProjectStatus,
  Quotation,
  QuotationRevision,
  QuotationStatus,
  ROLE_PRESETS,
  SalesOrder,
  SalesOrderRevision,
  StageColor,
  TechnicalOffer,
  todayISO,
  usernameToAuthEmail,
  UserRole,
  WorkflowStage,
  Workspace,
  WorkspaceAccess,
  WorkspaceMember,
} from '../types/erp';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function clampStr(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeCode(val: string, fallback: string): string {
  const cleaned = val.trim().replace(/[^A-Za-z0-9_-]/g, '-');
  return (cleaned || fallback).slice(0, 40);
}

function actorInfo(user: User) {
  const email = clampStr(user.email || 'user@company.local', 160) || 'user@company.local';
  const rawName = user.displayName || formatLoginHandle(email) || 'مستخدم';
  const name = clampStr(rawName, 120) || 'مستخدم';
  return { uid: user.uid, name, email };
}

function normalizePermissions(p?: Partial<PermissionMatrix> | null): PermissionMatrix {
  return {
    canManageUsers: Boolean(p?.canManageUsers),
    canManageStages: Boolean(p?.canManageStages),
    canManageCustomers: Boolean(p?.canManageCustomers),
    canCreateEditQuotes: Boolean(p?.canCreateEditQuotes),
    canApproveQuotes: Boolean(p?.canApproveQuotes),
    canCreateEditOrders: Boolean(p?.canCreateEditOrders),
    canManageDrawings: Boolean(p?.canManageDrawings),
    canManageInspections: Boolean(p?.canManageInspections),
    canRecordPayments: Boolean(p?.canRecordPayments),
    canDeleteRecords: Boolean(p?.canDeleteRecords),
  };
}

function arePermissionsEqual(a?: Partial<PermissionMatrix> | null, b?: Partial<PermissionMatrix> | null): boolean {
  const keys: (keyof PermissionMatrix)[] = [
    'canManageUsers',
    'canManageStages',
    'canManageCustomers',
    'canCreateEditQuotes',
    'canApproveQuotes',
    'canCreateEditOrders',
    'canManageDrawings',
    'canManageInspections',
    'canRecordPayments',
    'canDeleteRecords',
  ];
  return keys.every((k) => Boolean(a?.[k]) === Boolean(b?.[k]));
}

export async function recordActivityLog(
  workspaceId: string,
  user: User | null | undefined,
  entry: {
    entityType: ActivityEntityType;
    entityId: string;
    entityLabel: string;
    action: string;
    details?: string;
  }
): Promise<void> {
  if (!user || !workspaceId) return;
  const actor = actorInfo(user);
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activityLogs', id), {
      workspaceId,
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      entityType: entry.entityType,
      entityId: clampStr(entry.entityId || 'workspace', 128) || 'workspace',
      entityLabel: clampStr(entry.entityLabel || entry.action, 180) || entry.action,
      action: clampStr(entry.action, 80) || 'تحديث',
      details: clampStr(entry.details, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log write skipped:', err);
  }
}

export async function fetchActivityLogs(
  workspaceId: string,
  maxRows = 250
): Promise<ActivityLog[]> {
  const path = `workspaces/${workspaceId}/activityLogs`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        limit(maxRows)
      )
    );
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ActivityLog, 'id'>),
    }));
    rows.sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCatalogItems(workspaceId: string): Promise<CatalogItem[]> {
  const path = `workspaces/${workspaceId}/catalogItems`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        limit(300)
      )
    );
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CatalogItem, 'id'>),
    }));
    rows.sort((a, b) => a.description.localeCompare(b.description, 'ar'));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCatalogItem(
  workspaceId: string,
  user: User,
  input: {
    id?: string;
    itemCode?: string;
    description: string;
    unit: string;
    defaultPrice: number;
    currency: CurrencyCode;
    technicalOffer?: TechnicalOffer;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = input.id || makeId('cat');
  const path = `workspaces/${workspaceId}/catalogItems/${id}`;
  const description = clampStr(input.description, 240);
  if (!description) {
    throw new Error('يرجى إدخال وصف البند قبل حفظه في الكتالوج.');
  }
  const tech = sanitizeTechnicalOffer(input.technicalOffer);
  const payload = {
    workspaceId,
    itemCode: clampStr(input.itemCode, 40),
    description,
    unit: clampStr(input.unit || 'عدد', 40) || 'عدد',
    defaultPrice: Math.max(0, Number(input.defaultPrice) || 0),
    currency: input.currency,
    ...(tech ? { technicalOffer: tech } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, path), payload);
      await recordActivityLog(workspaceId, user, {
        entityType: 'catalog',
        entityId: id,
        entityLabel: description,
        action: 'تحديث بند بالكتالوج',
        details: `تم تحديث البند (${input.itemCode || 'بدون كود'}) بسعر ${payload.defaultPrice} ${input.currency}`,
      });
    } else {
      await setDoc(doc(db, path), {
        ...payload,
        createdBy: actor.uid,
        createdByName: actor.name,
        createdAt: serverTimestamp(),
      });
      await recordActivityLog(workspaceId, user, {
        entityType: 'catalog',
        entityId: id,
        entityLabel: description,
        action: 'حفظ بند في الكتالوج',
        details: `حفظ ${description}${tech ? ' (شامل العرض الفني)' : ''} بسعر ${payload.defaultPrice} ${input.currency}`,
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCatalogItem(
  workspaceId: string,
  user: User,
  item: CatalogItem
): Promise<void> {
  const path = `workspaces/${workspaceId}/catalogItems/${item.id}`;
  try {
    await deleteDoc(doc(db, path));
    await recordActivityLog(workspaceId, user, {
      entityType: 'catalog',
      entityId: item.id,
      entityLabel: item.description,
      action: 'حذف بند من الكتالوج',
      details: item.itemCode ? `كود الصنف: ${item.itemCode}` : '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeTechnicalOffer(t?: TechnicalOffer): TechnicalOffer | undefined {
  if (!t) return undefined;
  const leftSpecs = (t.leftSpecs || [])
    .filter((r) => clampStr(r.label, 120).length > 0 || clampStr(r.value, 120).length > 0)
    .slice(0, 40)
    .map((r) => ({ label: clampStr(r.label, 120), value: clampStr(r.value, 120) }));
  const rightSpecs = (t.rightSpecs || [])
    .filter((r) => clampStr(r.label, 120).length > 0 || clampStr(r.value, 120).length > 0)
    .slice(0, 40)
    .map((r) => ({ label: clampStr(r.label, 120), value: clampStr(r.value, 120) }));
  const bomRows = (t.bomRows || [])
    .filter(
      (r) =>
        clampStr(r.description, 180).length > 0 ||
        clampStr(r.qty, 30).length > 0 ||
        clampStr(r.type, 100).length > 0
    )
    .slice(0, 80)
    .map((r) => ({
      qty: clampStr(r.qty, 30),
      description: clampStr(r.description, 180),
      type: clampStr(r.type, 100),
      brand: clampStr(r.brand, 80),
      ...(r.isHeader ? { isHeader: true } : {}),
    }));

  if (leftSpecs.length === 0 && rightSpecs.length === 0 && bomRows.length === 0) {
    return undefined;
  }

  return {
    leftTitle: clampStr(t.leftTitle || 'ELECTRICAL CHARACTERISTICS', 80),
    rightTitle: clampStr(t.rightTitle || 'ENCLOSURE', 80),
    leftSpecs,
    rightSpecs,
    bomTitle: clampStr(t.bomTitle || 'COMPONENTS', 80),
    bomRows,
  };
}

function sanitizeGeneralTerms(terms?: string[]): string[] {
  const src = terms && terms.length > 0 ? terms : DEFAULT_QUOTATION_TERMS;
  return src
    .map((t) => clampStr(t, 600))
    .filter((t) => t.length > 0)
    .slice(0, 25);
}

function sanitizeLineItems(items: LineItem[]): LineItem[] {
  const valid = items
    .filter((it) => clampStr(it.description, 240).length > 0 && Number(it.quantity) > 0)
    .slice(0, 100)
    .map((it, idx) => {
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const price = Math.max(0, Number(it.unitPrice) || 0);
      const tech = sanitizeTechnicalOffer(it.technicalOffer);
      return {
        id: sanitizeCode(it.id || `item_${idx + 1}`, `item_${idx + 1}`),
        itemCode: clampStr(it.itemCode, 40),
        description: clampStr(it.description, 240),
        unit: clampStr(it.unit || 'وحدة', 40) || 'وحدة',
        quantity: qty,
        unitPrice: price,
        total: Number((qty * price).toFixed(2)),
        ...(tech ? { technicalOffer: tech } : {}),
      };
    });
  if (valid.length === 0) {
    throw new Error('يجب إضافة بند واحد على الأقل بوصف صحيح وكمية أكبر من صفر.');
  }
  return valid;
}

function sanitizeChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  const valid = items
    .filter((it) => clampStr(it.itemName, 240).length > 0)
    .slice(0, 100)
    .map((it, idx) => ({
      id: clampStr(it.id || `chk_${idx + 1}`, 60) || `chk_${idx + 1}`,
      itemName: clampStr(it.itemName, 240),
      orderedQty: Math.max(0, Number(it.orderedQty) || 0),
      inspectedQty: Math.max(0, Number(it.inspectedQty) || 0),
      acceptedQty: Math.max(0, Number(it.acceptedQty) || 0),
      rejectedQty: Math.max(0, Number(it.rejectedQty) || 0),
      status: (it.status === 'passed' || it.status === 'failed' ? it.status : 'pending') as
        | 'passed'
        | 'failed'
        | 'pending',
      remarks: clampStr(it.remarks, 240),
    }));
  if (valid.length === 0) {
    throw new Error('يجب إضافة بند فحص واحد على الأقل.');
  }
  return valid;
}

export const DEFAULT_STAGE_DEFINITIONS: {
  id: string;
  name: string;
  order: number;
  color: StageColor;
  description: string;
}[] = [
  {
    id: 'stage_quote_sent',
    name: 'تم ارسال عرض السعر',
    order: 1,
    color: 'blue',
    description: 'تم إرسال عرض السعر للعميل وبانتظار الرد والمراجعة',
  },
  {
    id: 'stage_approved',
    name: 'تم الموافقة',
    order: 2,
    color: 'indigo',
    description: 'تمت موافقة العميل وتأكيد أمر البيع والكميات والأسعار',
  },
  {
    id: 'stage_drawings_sent',
    name: 'تم ارسال الرسومات',
    order: 3,
    color: 'amber',
    description: 'تم إرسال الرسومات التنفيذية واللوحات الهندسية للمراجعة',
  },
  {
    id: 'stage_drawings_approved',
    name: 'تم اعتماد الرسومات',
    order: 4,
    color: 'emerald',
    description: 'تم اعتماد الرسومات نهائياً من العميل أو الاستشاري',
  },
];

// ============================================================================
// Workspace Bootstrap & Access Claiming
// ============================================================================
function isTransientOfflineError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('backend didn\'t respond') ||
    msg.includes('network')
  );
}

async function withNetworkRetry<T>(fn: () => Promise<T>, retries = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientOfflineError(err) || attempt === retries) {
        throw err;
      }
      await ensureFirestoreOnline();
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function bootstrapWorkspaceForUser(user: User): Promise<{
  workspace: Workspace;
  member: WorkspaceMember;
}> {
  const actor = actorInfo(user);
  const emailLower = actor.email.toLowerCase();

  // 1. Check if user has an email-based invite in workspaceAccess
  let matchedAccess: WorkspaceAccess | null = null;
  try {
    const accessQuery = query(
      collection(db, 'workspaceAccess'),
      where('emailLower', '==', emailLower),
      limit(5)
    );
    const accessSnap = await withNetworkRetry(async () => {
      try {
        return await getDocsFromServer(accessQuery);
      } catch (serverErr) {
        if (isTransientOfflineError(serverErr)) {
          throw serverErr;
        }
        const snap = await getDocs(accessQuery);
        if (snap.empty && snap.metadata.fromCache) {
          throw serverErr;
        }
        return snap;
      }
    });
    if (!accessSnap.empty) {
      const firstActive = accessSnap.docs.find((d) => d.data().active === true) || accessSnap.docs[0];
      matchedAccess = { id: firstActive.id, ...(firstActive.data() as Omit<WorkspaceAccess, 'id'>) };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspaceAccess');
  }

  // 2. Guard suspended or removed internal accounts before workspace fallback
  if (matchedAccess && !matchedAccess.active) {
    throw new Error('تم إيقاف صلاحية دخول هذا الحساب من قبل مدير النظام.');
  }

  if (!matchedAccess && emailLower.endsWith(`@${INTERNAL_AUTH_DOMAIN}`)) {
    throw new Error('هذا الحساب غير مرتبط بمساحة عمل نشطة أو تمت إزالته من النظام. يرجى مراجعة المدير.');
  }

  // 3. If invited & active, claim/join that workspace
  if (matchedAccess && matchedAccess.active) {
    const wsId = matchedAccess.workspaceId;
    const memberRef = doc(db, 'workspaces', wsId, 'members', user.uid);
    const derivedUsername = matchedAccess.username || formatLoginHandle(actor.email);
    try {
      const existingMemberSnap = await getDoc(memberRef);
      if (!existingMemberSnap.exists()) {
        await setDoc(memberRef, {
          workspaceId: wsId,
          uid: user.uid,
          email: actor.email,
          emailLower,
          username: clampStr(derivedUsername, 60),
          displayName: matchedAccess.displayName || actor.name,
          role: matchedAccess.role,
          permissions: matchedAccess.permissions,
          active: matchedAccess.active,
          accessId: matchedAccess.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingMemberData = existingMemberSnap.data() as Partial<WorkspaceMember>;
        const targetDisplayName = matchedAccess.displayName || existingMemberData.displayName || actor.name;
        const needsSync =
          existingMemberData.role !== matchedAccess.role ||
          existingMemberData.active !== matchedAccess.active ||
          existingMemberData.accessId !== matchedAccess.id ||
          existingMemberData.displayName !== targetDisplayName ||
          !arePermissionsEqual(existingMemberData.permissions, matchedAccess.permissions);
        if (needsSync) {
          await updateDoc(memberRef, {
            displayName: clampStr(targetDisplayName, 120),
            role: matchedAccess.role,
            permissions: matchedAccess.permissions,
            active: matchedAccess.active,
            accessId: matchedAccess.id,
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (!matchedAccess.claimedUid) {
        await updateDoc(doc(db, 'workspaceAccess', matchedAccess.id), {
          claimedUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      const resolvedDisplayName = matchedAccess.displayName || actor.name;
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: resolvedDisplayName,
          email: actor.email,
          activeWorkspaceId: wsId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: resolvedDisplayName,
          activeWorkspaceId: wsId,
          updatedAt: serverTimestamp(),
        });
      }

      const wsSnap = await getDoc(doc(db, 'workspaces', wsId));
      const finalMemberSnap = await getDoc(memberRef);
      const wsData = wsSnap.data() as Omit<Workspace, 'id'>;
      const mData = finalMemberSnap.data() as Omit<WorkspaceMember, 'id'>;
      return {
        workspace: { id: wsId, ...wsData },
        member: { id: finalMemberSnap.id, ...mData },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `workspaces/${wsId}/members/${user.uid}`);
    }
  }

  // 4. Otherwise check existing user profile or create personal company workspace
  const defaultWsId = `ws_${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let targetWsId = defaultWsId;

  try {
    const userSnap = await withNetworkRetry(() => getDoc(userRef));
    if (userSnap.exists()) {
      targetWsId = (userSnap.data().activeWorkspaceId as string) || defaultWsId;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  const wsRef = doc(db, 'workspaces', targetWsId);
  let wsExists = false;
  try {
    const wsSnap = await getDoc(wsRef);
    wsExists = wsSnap.exists();
    if (!wsExists) {
      targetWsId = defaultWsId;
    }
  } catch {
    targetWsId = defaultWsId;
  }

  const finalWsRef = doc(db, 'workspaces', targetWsId);
  try {
    const checkWs = await getDoc(finalWsRef);
    if (!checkWs.exists()) {
      await setDoc(finalWsRef, {
        ownerId: user.uid,
        name: 'مساحة العمل الرئيسية',
        companyName: 'إدارة المبيعات والهندسة',
        defaultCurrency: 'EGP',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${targetWsId}`);
  }

  const memberRef = doc(db, 'workspaces', targetWsId, 'members', user.uid);
  try {
    const memSnap = await getDoc(memberRef);
    if (!memSnap.exists()) {
      await setDoc(memberRef, {
        workspaceId: targetWsId,
        uid: user.uid,
        email: actor.email,
        emailLower,
        displayName: actor.name,
        role: 'admin',
        permissions: FULL_ADMIN_PERMISSIONS,
        active: true,
        accessId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${targetWsId}/members/${user.uid}`);
  }

  // Ensure user profile exists
  try {
    const uSnap = await getDoc(userRef);
    if (!uSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: actor.name,
        email: actor.email,
        activeWorkspaceId: targetWsId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  // Ensure default 4 workflow stages exist (committed sequentially AFTER workspace creation)
  try {
    const stagesRef = collection(db, 'workspaces', targetWsId, 'workflowStages');
    const stagesSnap = await getDocs(query(stagesRef, where('workspaceId', '==', targetWsId), limit(10)));
    if (stagesSnap.empty) {
      const batch = writeBatch(db);
      for (const st of DEFAULT_STAGE_DEFINITIONS) {
        batch.set(doc(db, 'workspaces', targetWsId, 'workflowStages', st.id), {
          workspaceId: targetWsId,
          name: st.name,
          order: st.order,
          color: st.color,
          isDefault: true,
          description: st.description,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${targetWsId}/workflowStages`);
  }

  try {
    const [wsFinal, memFinal] = await Promise.all([getDoc(finalWsRef), getDoc(memberRef)]);
    return {
      workspace: { id: wsFinal.id, ...(wsFinal.data() as Omit<Workspace, 'id'>) },
      member: { id: memFinal.id, ...(memFinal.data() as Omit<WorkspaceMember, 'id'>) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `workspaces/${targetWsId}`);
  }
}

// ============================================================================
// Workflow Stages CRUD
// ============================================================================
export async function createWorkflowStage(
  workspaceId: string,
  user: User,
  input: { name: string; order: number; color: StageColor; description?: string }
): Promise<string> {
  const id = makeId('stg');
  const path = `workspaces/${workspaceId}/workflowStages/${id}`;
  try {
    await setDoc(doc(db, path), {
      workspaceId,
      name: clampStr(input.name, 80),
      order: Number(input.order) || 10,
      color: input.color,
      isDefault: false,
      description: clampStr(input.description, 240),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, user, {
      entityType: 'stage',
      entityId: id,
      entityLabel: clampStr(input.name, 80),
      action: 'إضافة مرحلة عمل',
      details: `ترتيب المرحلة: ${Number(input.order) || 10}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkflowStage(
  workspaceId: string,
  stageId: string,
  input: { name: string; order: number; color: StageColor; description?: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/workflowStages/${stageId}`;
  try {
    await updateDoc(doc(db, path), {
      name: clampStr(input.name, 80),
      order: Number(input.order) || 1,
      color: input.color,
      description: clampStr(input.description, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkflowStage(workspaceId: string, stageId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/workflowStages/${stageId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Workspace Settings & Print Branding
// ============================================================================
export async function updateWorkspacePrintSettings(
  workspaceId: string,
  printSettings: PrintBrandingSettings
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  const clampNum = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const safeFont = (val?: string) =>
    val === 'cairo' || val === 'tajawal' || val === 'readex_pro' || val === 'amiri'
      ? val
      : 'ibm_plex';
  const safeWeight = (val?: number): 400 | 500 | 600 | 700 | 800 => {
    if (val === 400 || val === 500 || val === 600 || val === 700 || val === 800) return val;
    return 500;
  };
  const sanitizeImage = (raw?: string) => {
    const t = (raw || '').trim();
    if (!t) return '';
    if (t.startsWith('data:image/') || /^https?:\/\//i.test(t) || t.startsWith('/')) {
      return t;
    }
    return '';
  };

  const topMm = clampNum(printSettings.preprintedTopMm, 38, 10, 80);
  const bottomMm = clampNum(printSettings.preprintedBottomMm, 35, 10, 60);
  const typography = {
    fontFamily: safeFont(printSettings.typography?.fontFamily),
    fontWeight: safeWeight(printSettings.typography?.fontWeight),
    baseFontSizePx: clampNum(printSettings.typography?.baseFontSizePx, 12, 9, 18),
    tableFontSizePx: clampNum(printSettings.typography?.tableFontSizePx, 11.5, 8.5, 16),
    headingFontSizePx: clampNum(printSettings.typography?.headingFontSizePx, 20, 14, 30),
    lineHeight: clampNum(printSettings.typography?.lineHeight, 1.5, 1.15, 2.2),
  };

  const validSlotIds = new Set(['disconnector', 'overhead', 'tower', 'poles', 'switchgear']);
  const coverImages = Array.isArray(printSettings.coverImages)
    ? printSettings.coverImages
        .filter((item) => item && validSlotIds.has(item.id))
        .slice(0, 5)
        .map((item) => ({
          id: item.id,
          label: clampStr(item.label, 80) || item.id,
          url: sanitizeImage(item.url),
          visible: item.visible !== false,
        }))
    : [];

  const docTypes = ['quotation', 'technicalOffer', 'salesOrder', 'inspection'] as const;
  const perDocument: Record<string, unknown> = {};
  if (printSettings.perDocument && typeof printSettings.perDocument === 'object') {
    for (const dt of docTypes) {
      const ov = printSettings.perDocument[dt];
      if (!ov || typeof ov !== 'object') continue;
      const ovTypo = ov.typography && typeof ov.typography === 'object'
        ? {
            ...(ov.typography.fontFamily ? { fontFamily: safeFont(ov.typography.fontFamily) } : {}),
            ...(ov.typography.fontWeight ? { fontWeight: safeWeight(ov.typography.fontWeight) } : {}),
            ...(ov.typography.baseFontSizePx !== undefined
              ? { baseFontSizePx: clampNum(ov.typography.baseFontSizePx, typography.baseFontSizePx, 9, 18) }
              : {}),
            ...(ov.typography.tableFontSizePx !== undefined
              ? { tableFontSizePx: clampNum(ov.typography.tableFontSizePx, typography.tableFontSizePx, 8.5, 16) }
              : {}),
            ...(ov.typography.headingFontSizePx !== undefined
              ? { headingFontSizePx: clampNum(ov.typography.headingFontSizePx, typography.headingFontSizePx, 14, 30) }
              : {}),
            ...(ov.typography.lineHeight !== undefined
              ? { lineHeight: clampNum(ov.typography.lineHeight, typography.lineHeight, 1.15, 2.2) }
              : {}),
          }
        : undefined;
      perDocument[dt] = {
        useGlobal: ov.useGlobal !== false,
        ...(ov.paperMode === 'colored' || ov.paperMode === 'preprinted' ? { paperMode: ov.paperMode } : {}),
        ...(ov.preprintedTopMm !== undefined ? { preprintedTopMm: clampNum(ov.preprintedTopMm, topMm, 10, 80) } : {}),
        ...(ov.preprintedBottomMm !== undefined ? { preprintedBottomMm: clampNum(ov.preprintedBottomMm, bottomMm, 10, 60) } : {}),
        ...(typeof ov.showStamp === 'boolean' ? { showStamp: ov.showStamp } : {}),
        ...(ov.stampWidthPx !== undefined ? { stampWidthPx: clampNum(ov.stampWidthPx, 170, 70, 320) } : {}),
        ...(ov.stampOpacity !== undefined ? { stampOpacity: clampNum(ov.stampOpacity, 100, 15, 100) } : {}),
        ...(typeof ov.showCoverPage === 'boolean' ? { showCoverPage: ov.showCoverPage } : {}),
        ...(typeof ov.showCoverShowcase === 'boolean' ? { showCoverShowcase: ov.showCoverShowcase } : {}),
        ...(typeof ov.hidePricesDefault === 'boolean' ? { hidePricesDefault: ov.hidePricesDefault } : {}),
        ...(typeof ov.includeTechOffersDefault === 'boolean' ? { includeTechOffersDefault: ov.includeTechOffersDefault } : {}),
        ...(ov.customTitle !== undefined ? { customTitle: clampStr(ov.customTitle, 100) } : {}),
        ...(ov.formCode !== undefined ? { formCode: clampStr(ov.formCode, 40) } : {}),
        ...(ovTypo && Object.keys(ovTypo).length > 0 ? { typography: ovTypo } : {}),
      };
    }
  }

  const sanitized = {
    companyNameAr: clampStr(printSettings.companyNameAr, 140),
    companySubtitleAr: clampStr(printSettings.companySubtitleAr, 200),
    companyNameEn: clampStr(printSettings.companyNameEn, 140),
    companySubtitleEn: clampStr(printSettings.companySubtitleEn, 200),
    address: clampStr(printSettings.address, 240),
    telFax: clampStr(printSettings.telFax, 60),
    mobiles: clampStr(printSettings.mobiles, 120),
    website: clampStr(printSettings.website, 120),
    email: clampStr(printSettings.email, 120),
    quotationFormCode: clampStr(printSettings.quotationFormCode, 40),
    salesOrderFormCode: clampStr(printSettings.salesOrderFormCode, 40),
    salesOrderIssueNo: clampStr(printSettings.salesOrderIssueNo, 40),
    inspectionFormCode: clampStr(printSettings.inspectionFormCode || 'ME-QC-401', 40),
    stampLabel: clampStr(printSettings.stampLabel, 120),
    showStamp: printSettings.showStamp !== false,
    stampWidthPx: clampNum(printSettings.stampWidthPx, 170, 70, 320),
    stampOpacity: clampNum(printSettings.stampOpacity, 100, 15, 100),
    letterheadImageData: sanitizeImage(printSettings.letterheadImageData),
    stampImageData: sanitizeImage(printSettings.stampImageData),
    defaultPaperMode: printSettings.defaultPaperMode === 'preprinted' ? 'preprinted' : 'colored',
    preprintedTopMm: topMm,
    preprintedBottomMm: bottomMm,
    showCoverShowcase: printSettings.showCoverShowcase !== false,
    typography,
    coverImages,
    perDocument,
  };

  const approxBytes = new Blob([JSON.stringify(sanitized)]).size;
  if (approxBytes > 850_000) {
    throw new Error(
      `حجم الصور والإعدادات (${Math.round(approxBytes / 1024)} KB) يتجاوز الحد الأقصى المسموح (850 KB). يرجى تقليل دقة الصور أو استخدام روابط خارجية.`
    );
  }

  try {
    await updateDoc(doc(db, path), {
      printSettings: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Users & Permissions (RBAC + Pre-Registered Username/Password Provisioning)
// ============================================================================
export async function listWorkspaceAccessInvites(params: {
  workspaceId: string;
  workspaceOwnerId: string;
  uid: string;
  userEmail: string;
}): Promise<WorkspaceAccess[]> {
  const { workspaceId, workspaceOwnerId, uid, userEmail } = params;
  const isWorkspaceOwner = uid === workspaceOwnerId;
  const isBootAdmin = userEmail === 's01279424716@gmail.com';
  const q = isBootAdmin
    ? query(collection(db, 'workspaceAccess'), where('workspaceId', '==', workspaceId), limit(100))
    : isWorkspaceOwner
    ? query(collection(db, 'workspaceAccess'), where('workspaceOwnerId', '==', uid), limit(100))
    : query(collection(db, 'workspaceAccess'), where('invitedBy', '==', uid), limit(100));

  try {
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceAccess, 'id'>) }))
      .filter((r) => r.workspaceId === workspaceId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspaceAccess');
  }
}

export async function createPreRegisteredUser(
  workspace: Workspace,
  adminUser: User,
  input: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
    permissions: PermissionMatrix;
  }
): Promise<{ username: string; uid: string }> {
  const actor = actorInfo(adminUser);
  const username = normalizeUsername(input.username);
  if (!isValidUsername(username)) {
    throw new Error('يجب أن يتكون اسم المستخدم من 3 إلى 40 حرفاً إنجليزياً أو أرقاماً (a-z, 0-9, ., _, -) بدون مسافات.');
  }
  if (!input.password || input.password.length < 6) {
    throw new Error('يجب أن تتكون كلمة المرور من 6 أحرف أو أرقام على الأقل.');
  }

  const emailLower = usernameToAuthEmail(username);
  let uid = '';
  try {
    uid = await provisionSecondaryUser(emailLower, input.password);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'خيار تسجيل الدخول بكلمة المرور غير مفعّل في Firebase Console. يرجى تفعيل Email/Password من Authentication > Sign-in method.'
      );
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error('اسم المستخدم مستخدم مسبقاً. يرجى اختيار اسم مستخدم مختلف.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('كلمة المرور ضعيفة؛ يجب استخدام 6 أحرف أو أرقام على الأقل.');
    }
    throw err;
  }

  const accessId = makeId('acc');
  const displayName = clampStr(input.displayName || username, 120);
  const normalizedPerms = normalizePermissions(input.permissions);
  try {
    await setDoc(doc(db, 'workspaceAccess', accessId), {
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      workspaceName: clampStr(workspace.name, 120),
      emailLower,
      username,
      displayName,
      role: input.role,
      permissions: normalizedPerms,
      active: true,
      invitedBy: adminUser.uid,
      invitedByName: actor.name,
      claimedUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'workspaces', workspace.id, 'members', uid), {
      workspaceId: workspace.id,
      uid,
      email: emailLower,
      emailLower,
      username,
      displayName,
      role: input.role,
      permissions: normalizedPerms,
      active: true,
      accessId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await recordActivityLog(workspace.id, adminUser, {
      entityType: 'user',
      entityId: uid,
      entityLabel: displayName,
      action: 'إنشاء حساب مستخدم',
      details: `اسم المستخدم: ${username} · الدور: ${ROLE_PRESETS[input.role]?.label || input.role}`,
    });

    return { username, uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaceAccess/${accessId}`);
  }
}

export async function inviteWorkspaceMember(
  workspace: Workspace,
  user: User,
  input: {
    email: string;
    displayName: string;
    role: UserRole;
    permissions: PermissionMatrix;
  }
): Promise<void> {
  const actor = actorInfo(user);
  const emailLower = clampStr(input.email, 160).toLowerCase();
  if (!emailLower.includes('@')) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح.');
  }
  const accessId = makeId('acc');
  const path = `workspaceAccess/${accessId}`;
  try {
    await setDoc(doc(db, path), {
      workspaceId: workspace.id,
      workspaceOwnerId: workspace.ownerId,
      workspaceName: clampStr(workspace.name, 120),
      emailLower,
      username: '',
      displayName: clampStr(input.displayName || emailLower.split('@')[0], 120),
      role: input.role,
      permissions: input.permissions,
      active: true,
      invitedBy: user.uid,
      invitedByName: actor.name,
      claimedUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspace.id, user, {
      entityType: 'user',
      entityId: accessId,
      entityLabel: clampStr(input.displayName || emailLower, 120),
      action: 'دعوة مستخدم جديد',
      details: `البريد: ${emailLower} · الدور: ${ROLE_PRESETS[input.role]?.label || input.role}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberAndAccessPermissions(
  workspaceId: string,
  input: {
    accessDoc?: WorkspaceAccess;
    memberDoc?: WorkspaceMember;
    displayName: string;
    role: UserRole;
    permissions: PermissionMatrix;
    active: boolean;
  },
  actorUser?: User
): Promise<void> {
  const cleanName = clampStr(input.displayName, 120);
  const accessIdToSync = input.accessDoc?.id || input.memberDoc?.accessId || '';
  const targetMemberId = input.memberDoc?.id || input.accessDoc?.claimedUid || '';
  const normalizedPerms = normalizePermissions(input.permissions);

  try {
    if (accessIdToSync) {
      await updateDoc(doc(db, 'workspaceAccess', accessIdToSync), {
        displayName: cleanName,
        role: input.role,
        permissions: normalizedPerms,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    }
    if (targetMemberId) {
      const memberRef = doc(db, 'workspaces', workspaceId, 'members', targetMemberId);
      const memSnap = input.memberDoc ? null : await getDoc(memberRef);
      if (input.memberDoc || memSnap?.exists()) {
        await updateDoc(memberRef, {
          displayName: cleanName,
          role: input.role,
          permissions: normalizedPerms,
          active: input.active,
          ...(accessIdToSync ? { accessId: accessIdToSync } : {}),
          updatedAt: serverTimestamp(),
        });
      } else if (input.accessDoc) {
        const emailLower = input.accessDoc.emailLower.toLowerCase();
        await setDoc(memberRef, {
          workspaceId,
          uid: targetMemberId,
          email: emailLower,
          emailLower,
          username: clampStr(input.accessDoc.username || formatLoginHandle(emailLower), 60),
          displayName: cleanName || formatLoginHandle(emailLower),
          role: input.role,
          permissions: normalizedPerms,
          active: input.active,
          accessId: input.accessDoc.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'user',
      entityId: targetMemberId || accessIdToSync || 'member',
      entityLabel: cleanName || 'عضو',
      action: 'تحديث صلاحيات مستخدم',
      details: `الدور: ${ROLE_PRESETS[input.role]?.label || input.role} · الحالة: ${input.active ? 'نشط' : 'موقوف'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/members`);
  }
}

export async function removeWorkspaceAccess(
  workspaceId: string,
  accessId?: string,
  memberId?: string,
  actorUser?: User
): Promise<void> {
  try {
    if (accessId) {
      await deleteDoc(doc(db, 'workspaceAccess', accessId));
    }
    if (memberId) {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberId));
    }
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'user',
      entityId: memberId || accessId || 'member',
      entityLabel: memberId || accessId || 'حساب مستخدم',
      action: 'إزالة وصول مستخدم',
      details: 'تمت إزالة صلاحية الوصول من مساحة العمل',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workspaces/${workspaceId}/members`);
  }
}

// ============================================================================
// Customers, Projects & Balance Synchronization
// ============================================================================
export async function syncCustomerBalance(workspaceId: string, customerId: string): Promise<void> {
  const custPath = `workspaces/${workspaceId}/customers/${customerId}`;
  try {
    const [ordersSnap, paymentsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'salesOrders'),
          where('workspaceId', '==', workspaceId),
          where('customerId', '==', customerId),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'payments'),
          where('workspaceId', '==', workspaceId),
          where('customerId', '==', customerId),
          limit(200)
        )
      ),
    ]);

    const totalOrdersValue = ordersSnap.docs.reduce(
      (sum, d) => sum + (Number(d.data().totalAmount) || 0),
      0
    );
    const totalPaid = paymentsSnap.docs.reduce(
      (sum, d) => sum + (Number(d.data().amount) || 0),
      0
    );
    const remainingBalance = Number((totalOrdersValue - totalPaid).toFixed(2));

    await updateDoc(doc(db, custPath), {
      totalOrdersValue: Number(totalOrdersValue.toFixed(2)),
      totalPaid: Number(totalPaid.toFixed(2)),
      remainingBalance,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, custPath);
  }
}

export async function createCustomer(
  workspaceId: string,
  user: User,
  input: {
    code: string;
    name: string;
    salesRepName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
    currency: CurrencyCode;
  }
): Promise<string> {
  const id = makeId('cust');
  const path = `workspaces/${workspaceId}/customers/${id}`;
  try {
    await setDoc(doc(db, path), {
      workspaceId,
      code: sanitizeCode(input.code, `CUST-${Date.now().toString().slice(-4)}`),
      name: clampStr(input.name, 160),
      salesRepName: clampStr(input.salesRepName, 120),
      contactPerson: clampStr(input.contactPerson, 120),
      phone: clampStr(input.phone, 40),
      email: clampStr(input.email, 160),
      address: clampStr(input.address, 240),
      notes: clampStr(input.notes, 1000),
      currency: input.currency,
      totalOrdersValue: 0,
      totalPaid: 0,
      remainingBalance: 0,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, user, {
      entityType: 'customer',
      entityId: id,
      entityLabel: clampStr(input.name, 160),
      action: 'إضافة عميل جديد',
      details: `كود: ${sanitizeCode(input.code, 'CUST')} · المبيعات: ${clampStr(input.salesRepName, 120)}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomer(
  workspaceId: string,
  customerId: string,
  input: {
    code: string;
    name: string;
    salesRepName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
    currency: CurrencyCode;
  },
  actorUser?: User
): Promise<void> {
  const path = `workspaces/${workspaceId}/customers/${customerId}`;
  try {
    await updateDoc(doc(db, path), {
      code: sanitizeCode(input.code, 'CUST'),
      name: clampStr(input.name, 160),
      salesRepName: clampStr(input.salesRepName, 120),
      contactPerson: clampStr(input.contactPerson, 120),
      phone: clampStr(input.phone, 40),
      email: clampStr(input.email, 160),
      address: clampStr(input.address, 240),
      notes: clampStr(input.notes, 1000),
      currency: input.currency,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'customer',
      entityId: customerId,
      entityLabel: clampStr(input.name, 160),
      action: 'تحديث بيانات عميل',
      details: `كود: ${sanitizeCode(input.code, 'CUST')}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomer(workspaceId: string, customerId: string, actorUser?: User): Promise<void> {
  const path = `workspaces/${workspaceId}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, path));
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'customer',
      entityId: customerId,
      entityLabel: customerId,
      action: 'حذف عميل',
      details: 'تم حذف ملف العميل من النظام',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createProject(
  workspaceId: string,
  user: User,
  input: {
    customer: Customer;
    name: string;
    attentionTo: string;
    salesRepName: string;
    location?: string;
    status: ProjectStatus;
    notes?: string;
  }
): Promise<string> {
  const id = makeId('prj');
  const path = `workspaces/${workspaceId}/projects/${id}`;
  try {
    await setDoc(doc(db, path), {
      workspaceId,
      customerId: input.customer.id,
      customerCode: clampStr(input.customer.code, 40),
      customerName: clampStr(input.customer.name, 160),
      name: clampStr(input.name, 180),
      attentionTo: clampStr(input.attentionTo, 120),
      salesRepName: clampStr(input.salesRepName || input.customer.salesRepName, 120),
      location: clampStr(input.location, 180),
      status: input.status,
      notes: clampStr(input.notes, 1000),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, user, {
      entityType: 'project',
      entityId: id,
      entityLabel: clampStr(input.name, 180),
      action: 'إضافة مشروع',
      details: `للعميل: ${input.customer.name}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProject(
  workspaceId: string,
  projectId: string,
  input: {
    name: string;
    attentionTo: string;
    salesRepName: string;
    location?: string;
    status: ProjectStatus;
    notes?: string;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/projects/${projectId}`;
  try {
    await updateDoc(doc(db, path), {
      name: clampStr(input.name, 180),
      attentionTo: clampStr(input.attentionTo, 120),
      salesRepName: clampStr(input.salesRepName, 120),
      location: clampStr(input.location, 180),
      status: input.status,
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProject(workspaceId: string, projectId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordCustomerPayment(
  workspaceId: string,
  user: User,
  input: {
    customer: Customer;
    salesOrder?: SalesOrder;
    amount: number;
    currency: CurrencyCode;
    paymentDate: string;
    method: PaymentMethod;
    reference?: string;
    notes?: string;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = makeId('pay');
  const path = `workspaces/${workspaceId}/payments/${id}`;
  const amount = Math.max(0.01, Number(input.amount) || 0);
  try {
    await setDoc(doc(db, path), {
      workspaceId,
      customerId: input.customer.id,
      salesOrderId: input.salesOrder?.id || '',
      orderNumber: input.salesOrder?.orderNumber || '',
      amount,
      currency: input.currency,
      paymentDate: input.paymentDate,
      method: input.method,
      reference: clampStr(input.reference, 80),
      notes: clampStr(input.notes, 500),
      createdBy: actor.uid,
      createdByName: actor.name,
      createdAt: serverTimestamp(),
    });

    if (input.salesOrder) {
      const newPaid = Number((input.salesOrder.paidAmount + amount).toFixed(2));
      const newRem = Number((input.salesOrder.totalAmount - newPaid).toFixed(2));
      await updateDoc(doc(db, 'workspaces', workspaceId, 'salesOrders', input.salesOrder.id), {
        paidAmount: newPaid,
        remainingAmount: newRem,
        updatedAt: serverTimestamp(),
      });
    }

    await syncCustomerBalance(workspaceId, input.customer.id);
    await recordActivityLog(workspaceId, user, {
      entityType: 'payment',
      entityId: id,
      entityLabel: `${input.customer.name} (${amount} ${input.currency})`,
      action: 'تسجيل دفعة مالية',
      details: input.salesOrder
        ? `مرتبطة بأمر البيع ${input.salesOrder.orderNumber}${input.reference ? ` · مرجع: ${input.reference}` : ''}`
        : `دفعة حساب عام${input.reference ? ` · مرجع: ${input.reference}` : ''}`,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// Quotations & Revisions
// ============================================================================
async function diagnoseQuotationCreate(
  workspaceId: string,
  user: User,
  payload: Record<string, unknown>,
  rawError: unknown
): Promise<unknown> {
  const errMsg = rawError instanceof Error ? rawError.message : String(rawError);
  if (!errMsg.includes('Missing or insufficient permissions') && !errMsg.includes('permission-denied')) {
    return rawError;
  }

  const parts: string[] = [];
  try {
    const idToken = await user.getIdTokenResult();
    parts.push(`prov=${String(idToken.signInProvider || 'none')}`);
    parts.push(`ver=${String(Boolean(idToken.claims.email_verified))}`);
  } catch {
    parts.push('tok=err');
  }

  try {
    const memSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'members', user.uid));
    if (!memSnap.exists()) {
      parts.push('mem=MISSING');
    } else {
      const m = memSnap.data() as Record<string, unknown>;
      const perms = (m.permissions && typeof m.permissions === 'object'
        ? m.permissions
        : {}) as Record<string, unknown>;
      parts.push(`mem=ok`);
      parts.push(`act=${typeof m.active}:${String(m.active)}`);
      parts.push(`role=${String(m.role)}`);
      parts.push(`qPerm=${typeof perms.canCreateEditQuotes}:${String(perms.canCreateEditQuotes)}`);
      parts.push(`pMap=${String(Boolean(m.permissions && typeof m.permissions === 'object'))}`);
      parts.push(`mWs=${String(m.workspaceId === workspaceId)}`);
    }
  } catch (e) {
    parts.push(`mem=ERR(${e instanceof Error ? e.message.slice(0, 30) : 'fail'})`);
  }

  try {
    const custId = String(payload.customerId || '');
    const custSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'customers', custId));
    parts.push(`cust=${custSnap.exists() ? 'ok' : 'MISSING'}`);
  } catch {
    parts.push('cust=ERR');
  }

  const bad: string[] = [];
  const allowedKeys = [
    'workspaceId', 'quoteNumber', 'currentVersion', 'customerId', 'customerCode', 'customerName',
    'customerPhone', 'customerFax', 'customerEmail', 'projectId', 'projectName', 'attentionTo',
    'salesRepName', 'currency', 'issueDate', 'validityDays', 'expiryDate', 'status', 'items',
    'subtotal', 'taxRate', 'totalAmount', 'generalTerms', 'lastModificationNote', 'notes',
    'convertedOrderId', 'createdBy', 'createdByName', 'createdByEmail', 'createdAt', 'updatedAt',
  ];
  const pKeys = Object.keys(payload);
  const extraKeys = pKeys.filter((k) => !allowedKeys.includes(k));
  if (extraKeys.length > 0) bad.push(`extra:${extraKeys.join('|')}`);
  if (payload.workspaceId !== workspaceId) bad.push('wsMismatch');
  if (payload.createdBy !== user.uid) bad.push('uidMismatch');
  const idRe = /^[a-zA-Z0-9_-]{1,128}$/;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const strBad = (k: string, min: number, max: number) => {
    const v = payload[k];
    if (typeof v !== 'string' || v.length < min || v.length > max) {
      bad.push(`${k}(${typeof v}:${typeof v === 'string' ? v.length : String(v)})`);
    }
  };
  if (!idRe.test(String(payload.workspaceId || ''))) bad.push('workspaceId');
  strBad('quoteNumber', 1, 40);
  if (!Number.isInteger(payload.currentVersion) || Number(payload.currentVersion) < 1 || Number(payload.currentVersion) > 1000) bad.push('currentVersion');
  if (!idRe.test(String(payload.customerId || ''))) bad.push(`customerId(${String(payload.customerId)})`);
  strBad('customerCode', 1, 40);
  strBad('customerName', 1, 160);
  strBad('customerPhone', 0, 40);
  strBad('customerFax', 0, 40);
  strBad('customerEmail', 0, 160);
  strBad('projectId', 0, 128);
  strBad('projectName', 1, 180);
  strBad('attentionTo', 1, 120);
  strBad('salesRepName', 1, 120);
  if (!['EGP', 'SAR', 'USD', 'EUR'].includes(String(payload.currency))) bad.push(`currency(${String(payload.currency)})`);
  if (!dateRe.test(String(payload.issueDate || ''))) bad.push(`issueDate(${String(payload.issueDate)})`);
  if (!Number.isInteger(payload.validityDays) || Number(payload.validityDays) < 1 || Number(payload.validityDays) > 3650) bad.push(`validityDays(${String(payload.validityDays)})`);
  if (!dateRe.test(String(payload.expiryDate || ''))) bad.push(`expiryDate(${String(payload.expiryDate)})`);
  if (!['draft', 'sent', 'approved', 'rejected', 'expired', 'converted'].includes(String(payload.status))) bad.push(`status(${String(payload.status)})`);
  const items = Array.isArray(payload.items) ? (payload.items as Record<string, unknown>[]) : [];
  if (items.length < 1 || items.length > 100) bad.push(`items.len(${items.length})`);
  else {
    const it0 = items[0];
    for (const rk of ['id', 'description', 'unit', 'quantity', 'unitPrice', 'total']) {
      if (!(rk in it0)) bad.push(`items[0].missing:${rk}`);
    }
    if (typeof it0.description !== 'string' || it0.description.length < 1 || it0.description.length > 240) bad.push('items[0].desc');
    if (typeof it0.quantity !== 'number' || !Number.isFinite(it0.quantity) || !(it0.quantity > 0)) bad.push(`items[0].qty(${String(it0.quantity)})`);
    if (typeof it0.unitPrice !== 'number' || !Number.isFinite(it0.unitPrice) || !(it0.unitPrice >= 0)) bad.push(`items[0].price(${String(it0.unitPrice)})`);
    if (typeof it0.total !== 'number' || !Number.isFinite(it0.total) || !(it0.total >= 0)) bad.push(`items[0].total(${String(it0.total)})`);
  }
  if (typeof payload.subtotal !== 'number' || !Number.isFinite(payload.subtotal) || !(payload.subtotal >= 0)) bad.push(`subtotal(${String(payload.subtotal)})`);
  if (typeof payload.taxRate !== 'number' || !Number.isFinite(payload.taxRate) || !(payload.taxRate >= 0 && payload.taxRate <= 100)) bad.push(`taxRate(${String(payload.taxRate)})`);
  if (typeof payload.totalAmount !== 'number' || !Number.isFinite(payload.totalAmount) || !(payload.totalAmount >= 0)) bad.push(`totalAmount(${String(payload.totalAmount)})`);
  if (!Array.isArray(payload.generalTerms) || payload.generalTerms.length > 25) bad.push('generalTerms');
  strBad('lastModificationNote', 0, 500);
  strBad('notes', 0, 1000);
  strBad('convertedOrderId', 0, 128);
  if (!idRe.test(String(payload.createdBy || ''))) bad.push('createdBy');
  strBad('createdByName', 1, 120);
  strBad('createdByEmail', 3, 160);
  if (bad.length > 0) parts.push(`bad=${bad.join(';')}`);
  else parts.push('bad=none');

  return new Error(`${errMsg} ||DIAG:${parts.join(', ')}`);
}

export async function createQuotation(
  workspaceId: string,
  user: User,
  input: {
    quoteNumber: string;
    customer: Customer;
    customerPhone?: string;
    customerFax?: string;
    customerEmail?: string;
    projectId?: string;
    projectName: string;
    attentionTo: string;
    salesRepName: string;
    currency: CurrencyCode;
    issueDate: string;
    validityDays: number;
    status: QuotationStatus;
    items: LineItem[];
    taxRate: number;
    generalTerms?: string[];
    notes?: string;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = makeId('qt');
  const items = sanitizeLineItems(input.items);
  const subtotal = Number(items.reduce((s, it) => s + it.total, 0).toFixed(2));
  const taxRate = Math.min(100, Math.max(0, Number(input.taxRate) || 0));
  const totalAmount = Number((subtotal * (1 + taxRate / 100)).toFixed(2));
  const validityDays = Math.min(3650, Math.max(1, Math.round(Number(input.validityDays) || 15)));
  const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.issueDate) ? input.issueDate : todayISO();
  const expiryDate = addDaysISO(issueDate, validityDays);
  const generalTerms = sanitizeGeneralTerms(input.generalTerms);
  const quotePath = `workspaces/${workspaceId}/quotations/${id}`;
  const revId = makeId('qrev');
  const revPath = `workspaces/${workspaceId}/quotations/${id}/revisions/${revId}`;
  let currentPath = quotePath;

  const quotePayload = {
    workspaceId,
    quoteNumber: clampStr(input.quoteNumber, 40) || id.toUpperCase(),
    currentVersion: 1,
    customerId: input.customer.id,
    customerCode: clampStr(input.customer.code, 40) || sanitizeCode(input.customer.id, 'CUST'),
    customerName: clampStr(input.customer.name, 160) || 'عميل',
    customerPhone: clampStr(input.customerPhone ?? input.customer.phone, 40),
    customerFax: clampStr(input.customerFax, 40),
    customerEmail: clampStr(input.customerEmail ?? input.customer.email, 160),
    projectId: clampStr(input.projectId, 128),
    projectName: clampStr(input.projectName, 180) || 'مشروع',
    attentionTo: clampStr(input.attentionTo, 120) || 'السادة المحترمين',
    salesRepName: clampStr(input.salesRepName || input.customer.salesRepName || actor.name, 120) || actor.name,
    currency: input.currency,
    issueDate,
    validityDays,
    expiryDate,
    status: input.status,
    items,
    subtotal,
    taxRate,
    totalAmount,
    generalTerms,
    lastModificationNote: 'الإصدار الأول للعرض',
    notes: clampStr(input.notes, 1000),
    convertedOrderId: '',
    createdBy: actor.uid,
    createdByName: actor.name,
    createdByEmail: actor.email,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, quotePath), quotePayload);

    currentPath = revPath;
    await setDoc(doc(db, revPath), {
      workspaceId,
      quotationId: id,
      versionNumber: 1,
      changeReason: 'الإصدار الأول لعرض السعر',
      items,
      subtotal,
      taxRate,
      totalAmount,
      validityDays,
      expiryDate,
      editedBy: actor.uid,
      editedByName: actor.name,
      editedByEmail: actor.email,
      createdAt: serverTimestamp(),
    });

    await recordActivityLog(workspaceId, user, {
      entityType: 'quotation',
      entityId: id,
      entityLabel: clampStr(input.quoteNumber, 40) || id,
      action: 'إنشاء عرض سعر',
      details: `للعميل ${input.customer.name} · المشروع: ${clampStr(input.projectName, 120)} · الإجمالي ${totalAmount} ${input.currency}`,
    });

    return id;
  } catch (error) {
    const enriched =
      currentPath === quotePath
        ? await diagnoseQuotationCreate(workspaceId, user, quotePayload, error)
        : error;
    handleFirestoreError(enriched, OperationType.CREATE, currentPath);
  }
}

export async function createQuotationRevision(
  workspaceId: string,
  user: User,
  quotation: Quotation,
  input: {
    customerPhone?: string;
    customerFax?: string;
    customerEmail?: string;
    projectId?: string;
    projectName: string;
    attentionTo: string;
    salesRepName: string;
    currency: CurrencyCode;
    issueDate: string;
    validityDays: number;
    status: QuotationStatus;
    items: LineItem[];
    taxRate: number;
    generalTerms?: string[];
    changeReason: string;
    notes?: string;
  }
): Promise<void> {
  const actor = actorInfo(user);
  const currentVersionSafe = Math.min(1000, Math.max(1, Math.round(Number(quotation.currentVersion) || 1)));
  const nextVersion = Math.min(1000, currentVersionSafe + 1);
  const items = sanitizeLineItems(input.items);
  const subtotal = Number(items.reduce((s, it) => s + it.total, 0).toFixed(2));
  const taxRate = Math.min(100, Math.max(0, Number(input.taxRate) || 0));
  const totalAmount = Number((subtotal * (1 + taxRate / 100)).toFixed(2));
  const validityDays = Math.min(3650, Math.max(1, Math.round(Number(input.validityDays) || 15)));
  const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(input.issueDate)
    ? input.issueDate
    : /^\d{4}-\d{2}-\d{2}$/.test(quotation.issueDate)
    ? quotation.issueDate
    : todayISO();
  const expiryDate = addDaysISO(issueDate, validityDays);
  const generalTerms = sanitizeGeneralTerms(input.generalTerms ?? quotation.generalTerms);
  const path = `workspaces/${workspaceId}/quotations/${quotation.id}`;
  const revId = makeId('qrev');
  const revPath = `workspaces/${workspaceId}/quotations/${quotation.id}/revisions/${revId}`;
  let currentPath = path;
  let currentOp: OperationType = OperationType.UPDATE;

  try {
    await updateDoc(doc(db, path), {
      currentVersion: nextVersion,
      customerPhone: clampStr(input.customerPhone, 40),
      customerFax: clampStr(input.customerFax, 40),
      customerEmail: clampStr(input.customerEmail, 160),
      projectId: clampStr(input.projectId, 128),
      projectName: clampStr(input.projectName || quotation.projectName, 180) || 'مشروع',
      attentionTo: clampStr(input.attentionTo || quotation.attentionTo, 120) || 'السادة المحترمين',
      salesRepName: clampStr(input.salesRepName || quotation.salesRepName || actor.name, 120) || actor.name,
      currency: input.currency,
      issueDate,
      validityDays,
      expiryDate,
      status: input.status,
      items,
      subtotal,
      taxRate,
      totalAmount,
      generalTerms,
      lastModificationNote: clampStr(input.changeReason, 500),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });

    currentPath = revPath;
    currentOp = OperationType.CREATE;
    await setDoc(doc(db, revPath), {
      workspaceId,
      quotationId: quotation.id,
      versionNumber: nextVersion,
      changeReason: clampStr(input.changeReason || `تعديل الإصدار رقم ${nextVersion}`, 500) || `تعديل الإصدار رقم ${nextVersion}`,
      items,
      subtotal,
      taxRate,
      totalAmount,
      validityDays,
      expiryDate,
      editedBy: actor.uid,
      editedByName: actor.name,
      editedByEmail: actor.email,
      createdAt: serverTimestamp(),
    });

    await recordActivityLog(workspaceId, user, {
      entityType: 'quotation',
      entityId: quotation.id,
      entityLabel: `${quotation.quoteNumber} (V${nextVersion})`,
      action: 'تعديل وإصدار نسخة عرض سعر',
      details: `${clampStr(input.changeReason, 220)} · الإجمالي ${totalAmount} ${input.currency}`,
    });
  } catch (error) {
    handleFirestoreError(error, currentOp, currentPath);
  }
}

export async function updateQuotationStatus(
  workspaceId: string,
  quotationId: string,
  status: QuotationStatus,
  actorUser?: User,
  quoteNumber?: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/quotations/${quotationId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'quotation',
      entityId: quotationId,
      entityLabel: quoteNumber || quotationId,
      action: 'تحديث حالة عرض السعر',
      details: `الحالة الجديدة: ${status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuotation(
  workspaceId: string,
  quotationId: string,
  actorUser?: User,
  quoteNumber?: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/quotations/${quotationId}`;
  try {
    await deleteDoc(doc(db, path));
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'quotation',
      entityId: quotationId,
      entityLabel: quoteNumber || quotationId,
      action: 'حذف عرض سعر',
      details: 'تم حذف عرض السعر من مساحة العمل',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchQuotationRevisions(
  workspaceId: string,
  quotationId: string
): Promise<QuotationRevision[]> {
  const path = `workspaces/${workspaceId}/quotations/${quotationId}/revisions`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        orderBy('versionNumber', 'desc'),
        limit(50)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuotationRevision, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Sales Orders & Revisions
// ============================================================================
async function diagnoseSalesOrderCreate(
  workspaceId: string,
  user: User,
  payload: Record<string, unknown>,
  rawError: unknown
): Promise<unknown> {
  const errMsg = rawError instanceof Error ? rawError.message : String(rawError);
  if (!errMsg.includes('Missing or insufficient permissions') && !errMsg.includes('permission-denied')) {
    return rawError;
  }

  const parts: string[] = [];
  try {
    const idToken = await user.getIdTokenResult();
    parts.push(`prov=${String(idToken.signInProvider || 'none')}`);
    parts.push(`ver=${String(Boolean(idToken.claims.email_verified))}`);
  } catch {
    parts.push('tok=err');
  }

  try {
    const memSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'members', user.uid));
    if (!memSnap.exists()) {
      parts.push('mem=MISSING');
    } else {
      const m = memSnap.data() as Record<string, unknown>;
      const perms = (m.permissions && typeof m.permissions === 'object'
        ? m.permissions
        : {}) as Record<string, unknown>;
      parts.push('mem=ok');
      parts.push(`act=${typeof m.active}:${String(m.active)}`);
      parts.push(`role=${String(m.role)}`);
      parts.push(`oPerm=${typeof perms.canCreateEditOrders}:${String(perms.canCreateEditOrders)}`);
    }
  } catch (e) {
    parts.push(`mem=ERR(${e instanceof Error ? e.message.slice(0, 30) : 'fail'})`);
  }

  try {
    const custId = String(payload.customerId || '');
    const custSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'customers', custId));
    parts.push(`cust=${custSnap.exists() ? 'ok' : 'MISSING'}`);
  } catch {
    parts.push('cust=ERR');
  }

  try {
    const stageId = String(payload.stageId || '');
    const stageSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'workflowStages', stageId));
    parts.push(`stage=${stageSnap.exists() ? 'ok' : 'MISSING'}`);
  } catch {
    parts.push('stage=ERR');
  }

  const bad: string[] = [];
  const allowedKeys = [
    'workspaceId', 'orderNumber', 'currentVersion', 'quotationId', 'quotationNumber',
    'customerId', 'customerCode', 'customerName', 'projectId', 'projectName',
    'attentionTo', 'salesRepName', 'stageId', 'stageName', 'currency', 'orderDate',
    'deliveryDate', 'deliveryLocation', 'deliveryNote', 'items', 'subtotal',
    'taxRate', 'totalAmount', 'paidAmount', 'remainingAmount', 'lastModificationNote',
    'notes', 'createdBy', 'createdByName', 'createdByEmail', 'createdAt', 'updatedAt',
  ];
  const extraKeys = Object.keys(payload).filter((k) => !allowedKeys.includes(k));
  if (extraKeys.length > 0) bad.push(`extra:${extraKeys.join('|')}`);
  if (payload.workspaceId !== workspaceId) bad.push('wsMismatch');
  if (payload.createdBy !== user.uid) bad.push('uidMismatch');

  const idRe = /^[a-zA-Z0-9_-]{1,128}$/;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const strBad = (k: string, min: number, max: number) => {
    const v = payload[k];
    if (typeof v !== 'string' || v.length < min || v.length > max) {
      bad.push(`${k}(${typeof v}:${typeof v === 'string' ? v.length : String(v)})`);
    }
  };

  if (!idRe.test(String(payload.workspaceId || ''))) bad.push('workspaceId');
  strBad('orderNumber', 1, 40);
  if (!Number.isInteger(payload.currentVersion) || Number(payload.currentVersion) < 1 || Number(payload.currentVersion) > 1000) {
    bad.push(`currentVersion(${String(payload.currentVersion)})`);
  }
  strBad('quotationId', 0, 128);
  strBad('quotationNumber', 0, 40);
  if (!idRe.test(String(payload.customerId || ''))) bad.push(`customerId(${String(payload.customerId)})`);
  strBad('customerCode', 1, 40);
  strBad('customerName', 1, 160);
  strBad('projectId', 0, 128);
  strBad('projectName', 1, 180);
  strBad('attentionTo', 1, 120);
  strBad('salesRepName', 1, 120);
  if (!idRe.test(String(payload.stageId || ''))) bad.push(`stageId(${String(payload.stageId)})`);
  strBad('stageName', 1, 80);
  if (!['EGP', 'SAR', 'USD', 'EUR'].includes(String(payload.currency))) bad.push(`currency(${String(payload.currency)})`);
  if (!dateRe.test(String(payload.orderDate || ''))) bad.push(`orderDate(${String(payload.orderDate)})`);
  const deliv = String(payload.deliveryDate || '');
  if (deliv.length > 0 && !dateRe.test(deliv)) bad.push(`deliveryDate(${deliv})`);
  strBad('deliveryLocation', 0, 180);
  strBad('deliveryNote', 0, 240);
  const items = Array.isArray(payload.items) ? (payload.items as Record<string, unknown>[]) : [];
  if (items.length < 1 || items.length > 100) bad.push(`items.len(${items.length})`);
  else {
    const it0 = items[0];
    for (const rk of ['id', 'description', 'unit', 'quantity', 'unitPrice', 'total']) {
      if (!(rk in it0)) bad.push(`items[0].missing:${rk}`);
    }
    if (typeof it0.description !== 'string' || it0.description.length < 1 || it0.description.length > 240) bad.push('items[0].desc');
    if (typeof it0.quantity !== 'number' || !Number.isFinite(it0.quantity) || !(it0.quantity > 0)) bad.push(`items[0].qty(${String(it0.quantity)})`);
    if (typeof it0.unitPrice !== 'number' || !Number.isFinite(it0.unitPrice) || !(it0.unitPrice >= 0)) bad.push(`items[0].price(${String(it0.unitPrice)})`);
    if (typeof it0.total !== 'number' || !Number.isFinite(it0.total) || !(it0.total >= 0)) bad.push(`items[0].total(${String(it0.total)})`);
  }
  if (typeof payload.subtotal !== 'number' || !Number.isFinite(payload.subtotal) || !(payload.subtotal >= 0)) bad.push(`subtotal(${String(payload.subtotal)})`);
  if (typeof payload.taxRate !== 'number' || !Number.isFinite(payload.taxRate) || !(payload.taxRate >= 0 && payload.taxRate <= 100)) bad.push(`taxRate(${String(payload.taxRate)})`);
  if (typeof payload.totalAmount !== 'number' || !Number.isFinite(payload.totalAmount) || !(payload.totalAmount >= 0)) bad.push(`totalAmount(${String(payload.totalAmount)})`);
  if (typeof payload.paidAmount !== 'number' || !Number.isFinite(payload.paidAmount) || !(payload.paidAmount >= 0)) bad.push(`paidAmount(${String(payload.paidAmount)})`);
  if (typeof payload.remainingAmount !== 'number' || !Number.isFinite(payload.remainingAmount)) bad.push(`remainingAmount(${String(payload.remainingAmount)})`);
  strBad('lastModificationNote', 0, 500);
  strBad('notes', 0, 1000);
  if (!idRe.test(String(payload.createdBy || ''))) bad.push('createdBy');
  strBad('createdByName', 1, 120);
  strBad('createdByEmail', 3, 160);
  parts.push(bad.length > 0 ? `bad=${bad.join(';')}` : 'bad=none');

  return new Error(`${errMsg} ||DIAG:${parts.join(', ')}`);
}

async function diagnoseQuotationUpdate(
  workspaceId: string,
  quotationId: string,
  rawError: unknown
): Promise<unknown> {
  const errMsg = rawError instanceof Error ? rawError.message : String(rawError);
  if (!errMsg.includes('Missing or insufficient permissions') && !errMsg.includes('permission-denied')) {
    return rawError;
  }
  const parts: string[] = [];
  try {
    const qSnap = await getDocFromServer(doc(db, 'workspaces', workspaceId, 'quotations', quotationId));
    if (!qSnap.exists()) {
      parts.push('quote=MISSING');
    } else {
      const q = qSnap.data() as Record<string, unknown>;
      const allowedKeys = [
        'workspaceId', 'quoteNumber', 'currentVersion', 'customerId', 'customerCode', 'customerName',
        'customerPhone', 'customerFax', 'customerEmail', 'projectId', 'projectName', 'attentionTo',
        'salesRepName', 'currency', 'issueDate', 'validityDays', 'expiryDate', 'status', 'items',
        'subtotal', 'taxRate', 'totalAmount', 'generalTerms', 'lastModificationNote', 'notes',
        'convertedOrderId', 'createdBy', 'createdByName', 'createdByEmail', 'createdAt', 'updatedAt',
      ];
      const extraKeys = Object.keys(q).filter((k) => !allowedKeys.includes(k));
      if (extraKeys.length > 0) parts.push(`extra=${extraKeys.join('|')}`);
      parts.push(`status=${String(q.status)}`);
      parts.push(`custCode=${typeof q.customerCode}:${String(q.customerCode ?? '').length}`);
      parts.push(`proj=${typeof q.projectName}:${String(q.projectName ?? '').length}`);
      parts.push(`attn=${typeof q.attentionTo}:${String(q.attentionTo ?? '').length}`);
      parts.push(`rep=${typeof q.salesRepName}:${String(q.salesRepName ?? '').length}`);
      parts.push(`ver=${typeof q.currentVersion}:${String(q.currentVersion)}`);
      parts.push(`valDays=${typeof q.validityDays}:${String(q.validityDays)}`);
      if (Array.isArray(q.generalTerms) && q.generalTerms.length > 25) {
        parts.push(`terms=${q.generalTerms.length}`);
      }
    }
  } catch (e) {
    parts.push(`qRead=ERR(${e instanceof Error ? e.message.slice(0, 30) : 'fail'})`);
  }
  return new Error(`${errMsg} ||DIAG:${parts.join(', ')}`);
}

export async function createSalesOrder(
  workspaceId: string,
  user: User,
  input: {
    orderNumber: string;
    quotation?: Quotation;
    customer: Customer;
    projectId?: string;
    projectName: string;
    attentionTo: string;
    salesRepName: string;
    stage: WorkflowStage;
    currency: CurrencyCode;
    orderDate: string;
    deliveryDate?: string;
    deliveryLocation?: string;
    deliveryNote?: string;
    items: LineItem[];
    taxRate: number;
    notes?: string;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = makeId('so');
  const revId = makeId('orev');
  const items = sanitizeLineItems(input.items);
  const subtotal = Number(items.reduce((s, it) => s + it.total, 0).toFixed(2));
  const taxRate = Math.min(100, Math.max(0, Number(input.taxRate) || 0));
  const totalAmount = Number((subtotal * (1 + taxRate / 100)).toFixed(2));
  const safeOrderNumber = clampStr(input.orderNumber, 40) || id.toUpperCase();
  const safeOrderDate = /^\d{4}-\d{2}-\d{2}$/.test(input.orderDate) ? input.orderDate : todayISO();
  const rawDeliveryDate = clampStr(input.deliveryDate, 10);
  const safeDeliveryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDeliveryDate) ? rawDeliveryDate : '';
  const path = `workspaces/${workspaceId}/salesOrders/${id}`;
  const revPath = `workspaces/${workspaceId}/salesOrders/${id}/revisions/${revId}`;
  const quotePath = input.quotation ? `workspaces/${workspaceId}/quotations/${input.quotation.id}` : '';
  let currentPath = path;
  let currentOp: OperationType = OperationType.CREATE;

  const orderPayload = {
    workspaceId,
    orderNumber: safeOrderNumber,
    currentVersion: 1,
    quotationId: clampStr(input.quotation?.id, 128),
    quotationNumber: clampStr(input.quotation?.quoteNumber, 40),
    customerId: input.customer.id,
    customerCode: clampStr(input.customer.code, 40) || sanitizeCode(input.customer.id, 'CUST'),
    customerName: clampStr(input.customer.name, 160) || 'عميل',
    projectId: clampStr(input.projectId, 128),
    projectName: clampStr(input.projectName, 180) || 'مشروع',
    attentionTo: clampStr(input.attentionTo, 120) || 'السادة المحترمين',
    salesRepName: clampStr(input.salesRepName || input.customer.salesRepName || actor.name, 120) || actor.name,
    stageId: input.stage.id,
    stageName: clampStr(input.stage.name, 80) || 'قيد التنفيذ',
    currency: input.currency,
    orderDate: safeOrderDate,
    deliveryDate: safeDeliveryDate,
    deliveryLocation: clampStr(input.deliveryLocation, 180),
    deliveryNote: clampStr(input.deliveryNote, 240),
    items,
    subtotal,
    taxRate,
    totalAmount,
    paidAmount: 0,
    remainingAmount: totalAmount,
    lastModificationNote: clampStr(
      input.quotation
        ? `تم الإنشاء من عرض السعر ${input.quotation.quoteNumber}`
        : 'الإصدار الأول لأمر البيع',
      500
    ),
    notes: clampStr(input.notes, 1000),
    createdBy: actor.uid,
    createdByName: actor.name,
    createdByEmail: actor.email,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path), orderPayload);

    currentPath = revPath;
    currentOp = OperationType.CREATE;
    await setDoc(doc(db, revPath), {
      workspaceId,
      orderId: id,
      versionNumber: 1,
      changeNote:
        clampStr(
          input.quotation
            ? `تم التحويل من عرض السعر ${input.quotation.quoteNumber}`
            : 'الإصدار الأول لأمر البيع',
          500
        ) || 'الإصدار الأول لأمر البيع',
      items,
      subtotal,
      taxRate,
      totalAmount,
      editedBy: actor.uid,
      editedByName: actor.name,
      editedByEmail: actor.email,
      createdAt: serverTimestamp(),
    });

    if (input.quotation && input.quotation.status !== 'converted') {
      currentPath = quotePath;
      currentOp = OperationType.UPDATE;
      await updateDoc(doc(db, quotePath), {
        status: 'converted',
        convertedOrderId: id,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    let enriched: unknown = error;
    if (currentPath === path) {
      enriched = await diagnoseSalesOrderCreate(workspaceId, user, orderPayload, error);
    } else if (input.quotation && currentPath === quotePath) {
      enriched = await diagnoseQuotationUpdate(workspaceId, input.quotation.id, error);
    }
    handleFirestoreError(enriched, currentOp, currentPath);
  }

  // Carry over linked drawings after order creation and quotation conversion succeed.
  if (input.quotation) {
    try {
      const drawingsSnap = await getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'drawings'),
          where('workspaceId', '==', workspaceId),
          limit(200)
        )
      );
      const matchingDrawings = drawingsSnap.docs.filter(
        (d) => d.data().quotationId === input.quotation!.id && !d.data().salesOrderId
      );
      if (matchingDrawings.length > 0) {
        for (const dDoc of matchingDrawings) {
          try {
            await updateDoc(dDoc.ref, {
              salesOrderId: id,
              orderNumber: safeOrderNumber,
              updatedAt: serverTimestamp(),
            });
          } catch (carryErr) {
            console.warn(`Drawing carry skipped for ${dDoc.id}:`, carryErr);
          }
        }
      }
    } catch (drawErr) {
      console.warn('Drawing carry query skipped:', drawErr);
    }
  }

  try {
    await syncCustomerBalance(workspaceId, input.customer.id);
  } catch (balErr) {
    console.warn('Customer balance sync skipped after order creation:', balErr);
  }

  await recordActivityLog(workspaceId, user, {
    entityType: 'sales_order',
    entityId: id,
    entityLabel: safeOrderNumber,
    action: input.quotation ? 'تحويل عرض إلى أمر بيع' : 'إنشاء أمر بيع جديد',
    details: `العميل: ${input.customer.name} · المرحلة: ${input.stage.name} · الإجمالي ${totalAmount} ${input.currency}`,
  });
  return id;
}

export async function createOrderRevision(
  workspaceId: string,
  user: User,
  order: SalesOrder,
  input: {
    projectId?: string;
    projectName: string;
    attentionTo: string;
    salesRepName: string;
    currency: CurrencyCode;
    deliveryDate?: string;
    deliveryLocation?: string;
    deliveryNote?: string;
    items: LineItem[];
    taxRate: number;
    changeNote: string;
    notes?: string;
  }
): Promise<void> {
  const actor = actorInfo(user);
  const nextVersion = Math.min(1000, Math.max(1, Math.round(Number(order.currentVersion) || 1)) + 1);
  const items = sanitizeLineItems(input.items);
  const subtotal = Number(items.reduce((s, it) => s + it.total, 0).toFixed(2));
  const taxRate = Math.min(100, Math.max(0, Number(input.taxRate) || 0));
  const totalAmount = Number((subtotal * (1 + taxRate / 100)).toFixed(2));
  const paidAmount = Math.max(0, Number(order.paidAmount) || 0);
  const remainingAmount = Number((totalAmount - paidAmount).toFixed(2));
  const rawDeliveryDate = clampStr(input.deliveryDate, 10);
  const deliveryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDeliveryDate) ? rawDeliveryDate : '';
  const path = `workspaces/${workspaceId}/salesOrders/${order.id}`;
  const revId = makeId('orev');
  const revPath = `workspaces/${workspaceId}/salesOrders/${order.id}/revisions/${revId}`;
  let currentPath = path;
  let currentOp: OperationType = OperationType.UPDATE;

  try {
    await updateDoc(doc(db, path), {
      currentVersion: nextVersion,
      projectId: clampStr(input.projectId, 128),
      projectName: clampStr(input.projectName, 180) || clampStr(order.projectName, 180) || 'مشروع',
      attentionTo: clampStr(input.attentionTo, 120) || clampStr(order.attentionTo, 120) || '—',
      salesRepName: clampStr(input.salesRepName, 120) || clampStr(order.salesRepName, 120) || actor.name,
      currency: input.currency,
      deliveryDate,
      deliveryLocation: clampStr(input.deliveryLocation, 180),
      deliveryNote: clampStr(input.deliveryNote, 240),
      items,
      subtotal,
      taxRate,
      totalAmount,
      remainingAmount,
      lastModificationNote: clampStr(input.changeNote, 500),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });

    currentPath = revPath;
    currentOp = OperationType.CREATE;
    await setDoc(doc(db, revPath), {
      workspaceId,
      orderId: order.id,
      versionNumber: nextVersion,
      changeNote: clampStr(input.changeNote || `تعديل الإصدار رقم ${nextVersion}`, 500),
      items,
      subtotal,
      taxRate,
      totalAmount,
      editedBy: actor.uid,
      editedByName: actor.name,
      editedByEmail: actor.email,
      createdAt: serverTimestamp(),
    });

    await syncCustomerBalance(workspaceId, order.customerId);
    await recordActivityLog(workspaceId, user, {
      entityType: 'sales_order',
      entityId: order.id,
      entityLabel: `${order.orderNumber} (V${nextVersion})`,
      action: 'تعديل أمر بيع وإصدار نسخة',
      details: `${clampStr(input.changeNote, 220)} · الإجمالي ${totalAmount} ${input.currency}`,
    });
  } catch (error) {
    handleFirestoreError(error, currentOp, currentPath);
  }
}

export async function moveOrderStage(
  workspaceId: string,
  orderId: string,
  stage: WorkflowStage,
  actorUser?: User,
  orderNumber?: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/salesOrders/${orderId}`;
  const stageName = clampStr(stage.name, 80) || stage.id;
  try {
    await updateDoc(doc(db, path), {
      stageId: stage.id,
      stageName,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'sales_order',
      entityId: orderId,
      entityLabel: orderNumber || orderId,
      action: 'نقل مرحلة أمر البيع',
      details: `المرحلة الجديدة: ${stageName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSalesOrder(
  workspaceId: string,
  order: SalesOrder,
  actorUser?: User
): Promise<void> {
  const path = `workspaces/${workspaceId}/salesOrders/${order.id}`;
  try {
    await deleteDoc(doc(db, path));
    await syncCustomerBalance(workspaceId, order.customerId);
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'sales_order',
      entityId: order.id,
      entityLabel: order.orderNumber,
      action: 'حذف أمر بيع',
      details: `العميل: ${order.customerName}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchOrderRevisions(
  workspaceId: string,
  orderId: string
): Promise<SalesOrderRevision[]> {
  const path = `workspaces/${workspaceId}/salesOrders/${orderId}/revisions`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        orderBy('versionNumber', 'desc'),
        limit(50)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SalesOrderRevision, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Engineering Drawings & Revisions
// ============================================================================
export async function createDrawing(
  workspaceId: string,
  user: User,
  input: {
    order?: SalesOrder;
    quotation?: Quotation;
    lineItem: LineItem;
    drawingCode: string;
    title: string;
    revision: string;
    status: DrawingStatus;
    sentDate?: string;
    approvedDate?: string;
    approvedBy?: string;
    fileUrl?: string;
    notes?: string;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = makeId('drw');
  const drawingPath = `workspaces/${workspaceId}/drawings/${id}`;
  const revId = makeId('drev');
  const revPath = `workspaces/${workspaceId}/drawings/${id}/revisions/${revId}`;
  const parentCustomerId = input.order?.customerId || input.quotation?.customerId;
  const parentCustomerName = clampStr(input.order?.customerName || input.quotation?.customerName, 160) || 'عميل';
  const parentProjectName = clampStr(input.order?.projectName || input.quotation?.projectName, 180) || 'مشروع';
  const drawingCode = clampStr(input.drawingCode, 60);
  const title = clampStr(input.title, 180);
  const revision = clampStr(input.revision || 'Rev A', 20) || 'Rev A';
  const lineItemDescription = clampStr(input.lineItem.description, 240) || title || 'بند';
  const normOptDate = (val?: string) => {
    const trimmed = clampStr(val, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
  };
  const sentDate = normOptDate(input.sentDate);
  const approvedDate = normOptDate(input.approvedDate);

  if (!parentCustomerId || (!input.order?.id && !input.quotation?.id)) {
    throw new Error('يجب ربط الرسم الهندسي بعرض سعر أو أمر بيع صالح.');
  }
  if (!drawingCode || !title) {
    throw new Error('يرجى إدخال كود اللوحة وعنوان الرسم الهندسي.');
  }

  let currentPath = drawingPath;
  try {
    await setDoc(doc(db, drawingPath), {
      workspaceId,
      quotationId: input.quotation?.id || input.order?.quotationId || '',
      quoteNumber: clampStr(input.quotation?.quoteNumber || input.order?.quotationNumber, 40),
      salesOrderId: input.order?.id || '',
      orderNumber: clampStr(input.order?.orderNumber, 40),
      lineItemId: sanitizeCode(input.lineItem.id, 'item_1'),
      lineItemDescription,
      customerId: parentCustomerId,
      customerName: parentCustomerName,
      projectName: parentProjectName,
      drawingCode,
      title,
      currentVersion: 1,
      revision,
      status: input.status,
      sentDate,
      approvedDate,
      approvedBy: clampStr(input.approvedBy, 120),
      fileUrl: clampStr(input.fileUrl, 500),
      lastModificationNote: 'الإصدار الأول للرسم الهندسي',
      notes: clampStr(input.notes, 1000),
      createdBy: actor.uid,
      createdByName: actor.name,
      createdByEmail: actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    currentPath = revPath;
    await setDoc(doc(db, revPath), {
      workspaceId,
      drawingId: id,
      versionNumber: 1,
      revisionLabel: revision,
      status: input.status,
      sentDate,
      approvedDate,
      fileUrl: clampStr(input.fileUrl, 500),
      changeNote: 'تسجيل الرسم الهندسي وإصداره الأول',
      editedBy: actor.uid,
      editedByName: actor.name,
      editedByEmail: actor.email,
      createdAt: serverTimestamp(),
    });

    await recordActivityLog(workspaceId, user, {
      entityType: 'drawing',
      entityId: id,
      entityLabel: `${drawingCode} (${revision})`,
      action: 'ربط رسم هندسي جديد',
      details: `${clampStr(title, 140)} · البند: ${clampStr(lineItemDescription, 100)}`,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, currentPath);
  }
}

export async function createDrawingRevision(
  workspaceId: string,
  user: User,
  drawing: EngineeringDrawing,
  input: {
    drawingCode: string;
    title: string;
    revision: string;
    status: DrawingStatus;
    sentDate?: string;
    approvedDate?: string;
    approvedBy?: string;
    fileUrl?: string;
    changeNote: string;
    notes?: string;
  }
): Promise<void> {
  const actor = actorInfo(user);
  const nextVersion = (drawing.currentVersion || 1) + 1;
  const path = `workspaces/${workspaceId}/drawings/${drawing.id}`;
  const drawingCode = clampStr(input.drawingCode, 60) || drawing.drawingCode;
  const title = clampStr(input.title, 180) || drawing.title;
  const revision = clampStr(input.revision, 20) || drawing.revision || 'Rev A';
  const normOptDate = (val?: string) => {
    const trimmed = clampStr(val, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
  };
  const sentDate = normOptDate(input.sentDate);
  const approvedDate = normOptDate(input.approvedDate);

  try {
    await updateDoc(doc(db, path), {
      drawingCode,
      title,
      currentVersion: nextVersion,
      revision,
      status: input.status,
      sentDate,
      approvedDate,
      approvedBy: clampStr(input.approvedBy, 120),
      fileUrl: clampStr(input.fileUrl, 500),
      lastModificationNote: clampStr(input.changeNote, 500),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'workspaces', workspaceId, 'drawings', drawing.id, 'revisions', makeId('drev')),
      {
        workspaceId,
        drawingId: drawing.id,
        versionNumber: nextVersion,
        revisionLabel: revision,
        status: input.status,
        sentDate,
        approvedDate,
        fileUrl: clampStr(input.fileUrl, 500),
        changeNote: clampStr(input.changeNote || `إصدار ${revision}`, 500),
        editedBy: actor.uid,
        editedByName: actor.name,
        editedByEmail: actor.email,
        createdAt: serverTimestamp(),
      }
    );

    await recordActivityLog(workspaceId, user, {
      entityType: 'drawing',
      entityId: drawing.id,
      entityLabel: `${drawingCode} (${revision})`,
      action: 'تحديث / إصدار مراجعة رسم هندسي',
      details: `${clampStr(input.changeNote, 240)} · الحالة: ${input.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDrawing(
  workspaceId: string,
  drawingId: string,
  actorUser?: User,
  drawingCode?: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/drawings/${drawingId}`;
  try {
    await deleteDoc(doc(db, path));
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'drawing',
      entityId: drawingId,
      entityLabel: drawingCode || drawingId,
      action: 'حذف سجل رسم هندسي',
      details: 'تم حذف الرسم الهندسي من السجل',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchDrawingRevisions(
  workspaceId: string,
  drawingId: string
): Promise<DrawingRevision[]> {
  const path = `workspaces/${workspaceId}/drawings/${drawingId}/revisions`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        orderBy('versionNumber', 'desc'),
        limit(50)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DrawingRevision, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Inspection Reports & Revisions
// ============================================================================
export async function createInspectionReport(
  workspaceId: string,
  user: User,
  input: {
    order: SalesOrder;
    reportNumber: string;
    inspectorName: string;
    inspectionDate: string;
    result: InspectionResult;
    checklistItems: ChecklistItem[];
    attachmentUrl?: string;
    notes?: string;
  }
): Promise<string> {
  const actor = actorInfo(user);
  const id = makeId('ins');
  const checklistItems = sanitizeChecklistItems(input.checklistItems);
  const path = `workspaces/${workspaceId}/inspectionReports/${id}`;

  try {
    await setDoc(doc(db, path), {
      workspaceId,
      salesOrderId: input.order.id,
      orderNumber: clampStr(input.order.orderNumber, 40),
      customerId: input.order.customerId,
      customerName: clampStr(input.order.customerName, 160),
      projectName: clampStr(input.order.projectName, 180),
      reportNumber: clampStr(input.reportNumber, 40),
      currentVersion: 1,
      inspectorName: clampStr(input.inspectorName, 120),
      inspectionDate: input.inspectionDate,
      result: input.result,
      checklistItems,
      attachmentUrl: clampStr(input.attachmentUrl, 500),
      notes: clampStr(input.notes, 1000),
      createdBy: actor.uid,
      createdByName: actor.name,
      createdByEmail: actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'workspaces', workspaceId, 'inspectionReports', id, 'revisions', makeId('irev')),
      {
        workspaceId,
        reportId: id,
        versionNumber: 1,
        changeNote: 'الإصدار الأول لمحضر الفحص',
        result: input.result,
        checklistItems,
        inspectorName: clampStr(input.inspectorName, 120),
        editedBy: actor.uid,
        editedByName: actor.name,
        editedByEmail: actor.email,
        createdAt: serverTimestamp(),
      }
    );

    await recordActivityLog(workspaceId, user, {
      entityType: 'inspection',
      entityId: id,
      entityLabel: clampStr(input.reportNumber, 40),
      action: 'إنشاء محضر فحص',
      details: `أمر البيع ${input.order.orderNumber} · النتيجة: ${input.result}`,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createInspectionRevision(
  workspaceId: string,
  user: User,
  report: InspectionReport,
  input: {
    inspectorName: string;
    inspectionDate: string;
    result: InspectionResult;
    checklistItems: ChecklistItem[];
    attachmentUrl?: string;
    notes?: string;
    changeNote: string;
  }
): Promise<void> {
  const actor = actorInfo(user);
  const nextVersion = report.currentVersion + 1;
  const checklistItems = sanitizeChecklistItems(input.checklistItems);
  const path = `workspaces/${workspaceId}/inspectionReports/${report.id}`;

  try {
    await updateDoc(doc(db, path), {
      currentVersion: nextVersion,
      inspectorName: clampStr(input.inspectorName, 120),
      inspectionDate: input.inspectionDate,
      result: input.result,
      checklistItems,
      attachmentUrl: clampStr(input.attachmentUrl, 500),
      notes: clampStr(input.notes, 1000),
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(
        db,
        'workspaces',
        workspaceId,
        'inspectionReports',
        report.id,
        'revisions',
        makeId('irev')
      ),
      {
        workspaceId,
        reportId: report.id,
        versionNumber: nextVersion,
        changeNote: clampStr(input.changeNote || `إصدار الفحص رقم ${nextVersion}`, 500),
        result: input.result,
        checklistItems,
        inspectorName: clampStr(input.inspectorName, 120),
        editedBy: actor.uid,
        editedByName: actor.name,
        editedByEmail: actor.email,
        createdAt: serverTimestamp(),
      }
    );

    await recordActivityLog(workspaceId, user, {
      entityType: 'inspection',
      entityId: report.id,
      entityLabel: `${report.reportNumber} (V${nextVersion})`,
      action: 'تعديل وإصدار نسخة محضر فحص',
      details: `${clampStr(input.changeNote, 220)} · النتيجة: ${input.result}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInspectionReport(
  workspaceId: string,
  reportId: string,
  actorUser?: User,
  reportNumber?: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/inspectionReports/${reportId}`;
  try {
    await deleteDoc(doc(db, path));
    await recordActivityLog(workspaceId, actorUser, {
      entityType: 'inspection',
      entityId: reportId,
      entityLabel: reportNumber || reportId,
      action: 'حذف محضر فحص',
      details: 'تم حذف محضر الفحص من السجل',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchInspectionRevisions(
  workspaceId: string,
  reportId: string
): Promise<InspectionRevision[]> {
  const path = `workspaces/${workspaceId}/inspectionReports/${reportId}/revisions`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('workspaceId', '==', workspaceId),
        orderBy('versionNumber', 'desc'),
        limit(50)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InspectionRevision, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Explicit Demo Seed (User-Triggered Only)
// ============================================================================
export async function seedSampleOperationalData(
  workspaceId: string,
  user: User,
  stages: WorkflowStage[]
): Promise<void> {
  const actor = actorInfo(user);
  const s1 = stages[0] || { id: 'stage_quote_sent', name: 'تم ارسال عرض السعر' };
  const s2 = stages[1] || s1;
  const s3 = stages[2] || s1;
  const s4 = stages[3] || s1;

  // Customer 1
  const c1Id = await createCustomer(workspaceId, user, {
    code: 'CL-1042',
    name: 'شركة النيل للمقاولات والإنشاءات المعدنية',
    salesRepName: 'أحمد منصور',
    contactPerson: 'م. طارق الشناوي',
    phone: '01024589631',
    email: 'procurement@nile-steel.eg',
    address: 'العاشر من رمضان - المنطقة الصناعية الثالثة',
    currency: 'EGP',
    notes: 'عميل استراتيجي - تعامل آجل 30 يوم بعد اعتماد محضر الفحص.',
  });

  // Customer 2
  const c2Id = await createCustomer(workspaceId, user, {
    code: 'CL-1088',
    name: 'المجموعة الهندسية للتطوير العقاري',
    salesRepName: 'سارة عبد الرحمن',
    contactPerson: 'م. كريم الفقي',
    phone: '01148752310',
    email: 'projects@enggroup.com',
    address: 'القاهرة الجديدة - التجمع الخامس',
    currency: 'EGP',
    notes: 'توريد وتركيب لوحات توزيع وهياكل معدنية.',
  });

  const c1Snap = await getDoc(doc(db, 'workspaces', workspaceId, 'customers', c1Id));
  const c2Snap = await getDoc(doc(db, 'workspaces', workspaceId, 'customers', c2Id));
  const c1 = { id: c1Id, ...(c1Snap.data() as Omit<Customer, 'id'>) };
  const c2 = { id: c2Id, ...(c2Snap.data() as Omit<Customer, 'id'>) };

  const p1Id = await createProject(workspaceId, user, {
    customer: c1,
    name: 'توسعات مصنع الحديد والصلب - المرحلة الثانية',
    attentionTo: 'م. طارق الشناوي - مدير المشتريات الفنية',
    salesRepName: 'أحمد منصور',
    location: 'السويس - المنطقة الاقتصادية',
    status: 'active',
  });

  const p2Id = await createProject(workspaceId, user, {
    customer: c2,
    name: 'مول الأعمال الإداري - محور التسعين',
    attentionTo: 'م. كريم الفقي - مدير المشروع',
    salesRepName: 'سارة عبد الرحمن',
    location: 'القاهرة الجديدة',
    status: 'active',
  });

  const today = todayISO();

  // Quotation 1 (Approved & converted)
  const q1Id = await createQuotation(workspaceId, user, {
    quoteNumber: 'QT-2026-011',
    customer: c1,
    projectId: p1Id,
    projectName: 'توسعات مصنع الحديد والصلب - المرحلة الثانية',
    attentionTo: 'م. طارق الشناوي',
    salesRepName: 'أحمد منصور',
    currency: 'EGP',
    issueDate: today,
    validityDays: 14,
    status: 'approved',
    taxRate: 14,
    items: [
      {
        id: 'i1',
        description: 'جمالونات حديد مجلفن ساخن حسب الرسومات المعتمدة',
        unit: 'طن',
        quantity: 12,
        unitPrice: 48500,
        total: 582000,
      },
      {
        id: 'i2',
        description: 'ألواح تغطية ساندوتش بانل سمك 5 سم',
        unit: 'م2',
        quantity: 450,
        unitPrice: 920,
        total: 414000,
      },
    ],
    notes: 'شامل التوريد والاختبار المبدئي بالموقع.',
  });

  // Quotation 2 (Expiring soon)
  const q2Id = await createQuotation(workspaceId, user, {
    quoteNumber: 'QT-2026-014',
    customer: c2,
    projectId: p2Id,
    projectName: 'مول الأعمال الإداري - محور التسعين',
    attentionTo: 'م. كريم الفقي',
    salesRepName: 'سارة عبد الرحمن',
    currency: 'EGP',
    issueDate: addDaysISO(today, -12),
    validityDays: 15,
    status: 'sent',
    taxRate: 14,
    items: [
      {
        id: 'i1',
        description: 'واجهات ألمنيوم وزجاج مزدوج عازل للحرارة',
        unit: 'م2',
        quantity: 280,
        unitPrice: 3650,
        total: 1022000,
      },
    ],
    notes: 'صلاحية العرض 15 يوماً من تاريخ الإصدار.',
  });

  const [q1Snap, q2Snap] = await Promise.all([
    getDoc(doc(db, 'workspaces', workspaceId, 'quotations', q1Id)),
    getDoc(doc(db, 'workspaces', workspaceId, 'quotations', q2Id)),
  ]);
  const q1 = { id: q1Id, ...(q1Snap.data() as Omit<Quotation, 'id'>) };
  const q2 = { id: q2Id, ...(q2Snap.data() as Omit<Quotation, 'id'>) };

  // Sales Order 1 (from q1)
  const so1Id = await createSalesOrder(workspaceId, user, {
    orderNumber: 'SO-2026-005',
    quotation: q1,
    customer: c1,
    projectId: p1Id,
    projectName: q1.projectName,
    attentionTo: q1.attentionTo,
    salesRepName: q1.salesRepName,
    stage: s3 as WorkflowStage,
    currency: 'EGP',
    orderDate: today,
    deliveryDate: addDaysISO(today, 30),
    items: q1.items,
    taxRate: 14,
    notes: 'تم استلام الدفعة المقدمة وجاري اعتماد الرسومات التنفيذية.',
  });

  // Sales Order 2
  const so2Id = await createSalesOrder(workspaceId, user, {
    orderNumber: 'SO-2026-006',
    customer: c2,
    projectId: p2Id,
    projectName: 'مول الأعمال الإداري - محور التسعين',
    attentionTo: 'م. كريم الفقي',
    salesRepName: 'سارة عبد الرحمن',
    stage: s4 as WorkflowStage,
    currency: 'EGP',
    orderDate: today,
    deliveryDate: addDaysISO(today, 21),
    items: [
      {
        id: 'i1',
        description: 'درابزين ستانلس ستيل 304 مع زجاج سيكوريت',
        unit: 'متر طولي',
        quantity: 140,
        unitPrice: 2800,
        total: 392000,
      },
    ],
    taxRate: 14,
    notes: 'الرسومات معتمدة وموجه للتصنيع والفحص.',
  });

  const [so1Snap, so2Snap] = await Promise.all([
    getDoc(doc(db, 'workspaces', workspaceId, 'salesOrders', so1Id)),
    getDoc(doc(db, 'workspaces', workspaceId, 'salesOrders', so2Id)),
  ]);
  const so1 = { id: so1Id, ...(so1Snap.data() as Omit<SalesOrder, 'id'>) };
  const so2 = { id: so2Id, ...(so2Snap.data() as Omit<SalesOrder, 'id'>) };

  // Drawings (each linked directly to one line item)
  await createDrawing(workspaceId, user, {
    order: so1,
    lineItem: so1.items[0],
    drawingCode: 'DWG-STR-101',
    title: 'المسقط الأفقي وتفاصيل الجمالونات الرئيسية',
    revision: 'Rev B',
    status: 'sent',
    sentDate: today,
    notes: 'تم تعديل نقاط التثبيت بناءً على ملاحظات الاستشاري.',
  });

  await createDrawing(workspaceId, user, {
    quotation: q2,
    lineItem: q2.items[0],
    drawingCode: 'DWG-FAC-112',
    title: 'تفاصيل قطاعات الألمنيوم للواجهات المزدوجة',
    revision: 'Rev A',
    status: 'sent',
    sentDate: today,
    notes: 'مرفق مع عرض السعر للمراجعة الفنية قبل الترسية.',
  });

  await createDrawing(workspaceId, user, {
    order: so2,
    lineItem: so2.items[0],
    drawingCode: 'DWG-ARC-204',
    title: 'قطاعات تثبيت الدرابزين والزجاج السيكوريت',
    revision: 'Rev C',
    status: 'approved',
    sentDate: addDaysISO(today, -4),
    approvedDate: today,
    approvedBy: 'م. كريم الفقي',
    notes: 'معتمد للتنفيذ النهائي.',
  });

  // Inspection Report
  await createInspectionReport(workspaceId, user, {
    order: so2,
    reportNumber: 'INS-2026-009',
    inspectorName: actor.name,
    inspectionDate: today,
    result: 'passed',
    checklistItems: [
      {
        id: 'chk_1',
        itemName: 'درابزين ستانلس ستيل 304 (سمك 2 مم)',
        orderedQty: 140,
        inspectedQty: 140,
        acceptedQty: 140,
        rejectedQty: 0,
        status: 'passed',
        remarks: 'مطابق للمواصفات واللحامات سليمة',
      },
    ],
    notes: 'تم الفحص المبدئي قبل الشحن والنتيجة مطابقة.',
  });

  // Customer Payment
  await recordCustomerPayment(workspaceId, user, {
    customer: c1,
    salesOrder: so1,
    amount: 400000,
    currency: 'EGP',
    paymentDate: today,
    method: 'bank_transfer',
    reference: 'TRX-88412',
    notes: 'دفعة مقدمة 35% من قيمة أمر البيع',
  });
}

// Re-export ROLE_PRESETS for convenience
export { ROLE_PRESETS };
