import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, updatePassword, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CheckCircle2, KeyRound, RefreshCw, X } from 'lucide-react';
import {
  auth,
  db,
  ensureFirestoreOnline,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  bootstrapWorkspaceForUser,
  deleteCatalogItem,
  fetchActivityLogs,
  fetchCatalogItems,
  listWorkspaceAccessInvites,
  saveCatalogItem,
  seedSampleOperationalData,
} from './lib/erpService';
import {
  formatLoginHandle,
  hasPerm,
  type ActivityLog,
  type CatalogItem,
  type CurrencyCode,
  type Customer,
  type CustomerPayment,
  type EngineeringDrawing,
  type InspectionReport,
  type Project,
  type Quotation,
  type SalesOrder,
  type TechnicalOffer,
  type WorkflowStage,
  type Workspace,
  type WorkspaceAccess,
  type WorkspaceMember,
} from './types/erp';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar, type NavSection } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { CustomersView } from './components/CustomersView';
import { QuotationsView } from './components/QuotationsView';
import { SalesOrdersView } from './components/SalesOrdersView';
import { DrawingsView } from './components/DrawingsView';
import { InspectionsView } from './components/InspectionsView';
import { ActivityLogView } from './components/ActivityLogView';
import { UsersPermissionsView } from './components/UsersPermissionsView';
import { SettingsView } from './components/SettingsView';
import { StagesManagerModal } from './components/StagesManagerModal';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [member, setMember] = useState<WorkspaceMember | null>(null);
  const [bootLoading, setBootLoading] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showStagesModal, setShowStagesModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Domain Collections State
  const [stages, setStages] = useState<WorkflowStage[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [drawings, setDrawings] = useState<EngineeringDrawing[]>([]);
  const [inspections, setInspections] = useState<InspectionReport[]>([]);
  const [payments, setPayments] = useState<CustomerPayment[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersSynced, setMembersSynced] = useState(false);
  const [invites, setInvites] = useState<WorkspaceAccess[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const formatBootError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    if (
      lower.includes('client is offline') ||
      lower.includes('unavailable') ||
      lower.includes("backend didn't respond") ||
      lower.includes('network')
    ) {
      return 'تعذر الاتصال بخادم قاعدة البيانات حالياً. يرجى التحقق من اتصال الإنترنت ثم الضغط على إعادة المحاولة.';
    }
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return 'تعذر الوصول إلى بيانات مساحة العمل بسبب صلاحيات الحساب. يرجى مراجعة مدير النظام.';
    }
    return raw || 'تعذر تهيئة مساحة العمل. يرجى المحاولة مرة أخرى.';
  };

  const runBootstrap = useCallback(async (u: User, forceOnline = false) => {
    setBootLoading(true);
    setBootError(null);
    try {
      if (forceOnline) {
        await ensureFirestoreOnline();
      }
      const res = await bootstrapWorkspaceForUser(u);
      setWorkspace(res.workspace);
      setMember(res.member);
    } catch (err) {
      setBootError(formatBootError(err));
    } finally {
      setBootLoading(false);
    }
  }, []);

  // Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setWorkspace(null);
        setMember(null);
        setMembers([]);
        setMembersSynced(false);
        setBootError(null);
        return;
      }
      setMembersSynced(false);
      await runBootstrap(u);
    });
    return unsub;
  }, [runBootstrap]);

  // Live Firestore Subscriptions (Gated on authReady, user, workspace, and active member)
  const wsId = workspace?.id;
  const wsOwnerId = workspace?.ownerId;
  const uid = user?.uid;
  const userEmail = user?.email || '';
  const liveMemberDoc = uid ? members.find((m) => m.id === uid || m.uid === uid) : undefined;
  const effectiveMember: WorkspaceMember | null =
    membersSynced && uid && wsOwnerId && uid !== wsOwnerId && !liveMemberDoc
      ? member
        ? { ...member, active: false }
        : null
      : liveMemberDoc || member;
  const isMemberActive = Boolean(effectiveMember?.active);
  const canManageUsers = hasPerm(effectiveMember, wsOwnerId, uid, 'canManageUsers');

  useEffect(() => {
    if (!authReady || !uid || !wsId || !isMemberActive) return;

    const subscribeCol = <T extends { id: string }>(
      colName: string,
      setter: (rows: T[]) => void,
      sortFn?: (a: T, b: T) => number
    ) => {
      const path = `workspaces/${wsId}/${colName}`;
      const q = query(collection(db, path), where('workspaceId', '==', wsId), limit(150));
      return onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
          if (sortFn) rows.sort(sortFn);
          setter(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, path)
      );
    };

    const unsubWs = onSnapshot(
      doc(db, 'workspaces', wsId),
      (snap) => {
        if (snap.exists()) {
          setWorkspace({ id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `workspaces/${wsId}`)
    );

    const unsubs = [
      unsubWs,
      subscribeCol<WorkflowStage>('workflowStages', setStages, (a, b) => a.order - b.order),
      subscribeCol<Customer>('customers', setCustomers, (a, b) => a.name.localeCompare(b.name, 'ar')),
      subscribeCol<Project>('projects', setProjects),
      subscribeCol<Quotation>('quotations', setQuotations, (a, b) =>
        b.issueDate.localeCompare(a.issueDate)
      ),
      subscribeCol<SalesOrder>('salesOrders', setOrders, (a, b) =>
        b.orderDate.localeCompare(a.orderDate)
      ),
      subscribeCol<EngineeringDrawing>('drawings', setDrawings),
      subscribeCol<InspectionReport>('inspectionReports', setInspections, (a, b) =>
        b.inspectionDate.localeCompare(a.inspectionDate)
      ),
      subscribeCol<CustomerPayment>('payments', setPayments, (a, b) =>
        b.paymentDate.localeCompare(a.paymentDate)
      ),
      subscribeCol<WorkspaceMember>('members', (rows) => {
        setMembers(rows);
        setMembersSynced(true);
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, wsId, isMemberActive]);

  const refreshInvites = useCallback(async () => {
    if (!authReady || !uid || !wsId || !wsOwnerId || !isMemberActive || !canManageUsers) {
      setInvites([]);
      return;
    }
    const rows = await listWorkspaceAccessInvites({
      workspaceId: wsId,
      workspaceOwnerId: wsOwnerId,
      uid,
      userEmail,
    });
    setInvites(rows);
  }, [authReady, uid, wsId, wsOwnerId, isMemberActive, canManageUsers, userEmail]);

  // One-time / on-demand fetch for workspaceAccess invites (avoids Watch Target ID collisions)
  useEffect(() => {
    let cancelled = false;
    if (!authReady || !uid || !wsId || !wsOwnerId || !isMemberActive || !canManageUsers) {
      setInvites([]);
      return;
    }
    listWorkspaceAccessInvites({
      workspaceId: wsId,
      workspaceOwnerId: wsOwnerId,
      uid,
      userEmail,
    })
      .then((rows) => {
        if (!cancelled) setInvites(rows);
      })
      .catch(() => {
        // Error is surfaced by handleFirestoreError inside listWorkspaceAccessInvites
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, wsId, wsOwnerId, isMemberActive, canManageUsers, userEmail]);

  const refreshCatalog = useCallback(async () => {
    if (!authReady || !uid || !wsId || !isMemberActive) return;
    setLoadingCatalog(true);
    try {
      const items = await fetchCatalogItems(wsId);
      setCatalogItems(items);
    } catch {
      // ignore initial catalog load errors gracefully
    } finally {
      setLoadingCatalog(false);
    }
  }, [authReady, uid, wsId, isMemberActive]);

  const refreshActivityLogs = useCallback(async () => {
    if (!authReady || !uid || !wsId || !isMemberActive) return;
    setLoadingActivity(true);
    try {
      const logs = await fetchActivityLogs(wsId, 250);
      setActivityLogs(logs);
    } finally {
      setLoadingActivity(false);
    }
  }, [authReady, uid, wsId, isMemberActive]);

  useEffect(() => {
    if (!authReady || !uid || !wsId || !isMemberActive) {
      setCatalogItems([]);
      setActivityLogs([]);
      return;
    }
    void refreshCatalog();
  }, [authReady, uid, wsId, isMemberActive, refreshCatalog]);

  useEffect(() => {
    if (activeSection === 'activity') {
      void refreshActivityLogs();
    }
  }, [activeSection, refreshActivityLogs]);

  if (!authReady || bootLoading) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-8 py-6 text-center space-y-2">
          <div className="w-6 h-6 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-700">جاري تجهيز مساحة العمل...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate errorMsg={bootError} />;
  }

  if (!workspace || !effectiveMember) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">تعذر تحميل مساحة العمل</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {bootError || 'تعذر الاتصال بقاعدة البيانات أو تحميل بيانات الحساب.'}
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void runBootstrap(user, true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!effectiveMember.active) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-slate-900">الحساب موقوف مؤقتاً</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            تم إيقاف صلاحية دخول هذا الحساب ({formatLoginHandle(user.email, effectiveMember.username)}) من قبل مدير النظام في مساحة العمل.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            تسجيل الخروج
          </button>
        </div>
      </div>
    );
  }

  // Granular Permission Flags
  const canManageStages = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canManageStages');
  const canManageCustomers = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canManageCustomers');
  const canCreateEditQuotes = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canCreateEditQuotes');
  const canApproveQuotes = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canApproveQuotes');
  const canCreateEditOrders = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canCreateEditOrders');
  const canManageDrawings = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canManageDrawings');
  const canManageInspections = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canManageInspections');
  const canRecordPayments = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canRecordPayments');
  const canDelete = hasPerm(effectiveMember, workspace.ownerId, user.uid, 'canDeleteRecords');
  const canChangeStage = canCreateEditOrders || canManageDrawings || canManageInspections;
  const canChangePassword = user.providerData.some((p) => p.providerId === 'password');

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 6) {
      setPwdError('يجب أن تتكون كلمة المرور الجديدة من 6 أحرف أو أرقام على الأقل.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('تأكيد كلمة المرور غير متطابق.');
      return;
    }
    setPwdSaving(true);
    try {
      await updatePassword(user, newPwd);
      setShowPasswordModal(false);
      setNewPwd('');
      setConfirmPwd('');
      notify('تم تحديث كلمة المرور بنجاح');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        setPwdError('لأسباب أمنية، يرجى تسجيل الخروج والدخول مجدداً قبل تغيير كلمة المرور.');
      } else {
        setPwdError(err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور.');
      }
    } finally {
      setPwdSaving(false);
    }
  };

  const openCustomer = (cid: string) => {
    setSelectedCustomerId(cid);
    setActiveSection('customers');
  };

  const openOrder = (oid: string) => {
    setSelectedOrderId(oid);
    setActiveSection('orders');
  };

  const selectedCustomerName =
    activeSection === 'customers' && selectedCustomerId
      ? customers.find((c) => c.id === selectedCustomerId)?.name || null
      : null;

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec !== 'customers') setSelectedCustomerId(null);
        }}
        onOpenStagesManager={() => setShowStagesModal(true)}
        canManageStages={canManageStages}
        canManageUsers={canManageUsers}
        workspace={workspace}
        member={effectiveMember}
        userEmail={user.email || ''}
        canChangePassword={canChangePassword}
        onOpenPasswordChange={() => {
          setNewPwd('');
          setConfirmPwd('');
          setPwdError(null);
          setShowPasswordModal(true);
        }}
        onSignOut={() => signOut(auth)}
        counts={{
          customers: customers.length,
          quotations: quotations.length,
          orders: orders.length,
          drawings: drawings.length,
          inspections: inspections.length,
        }}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          breadcrumbSub={selectedCustomerName}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          primaryAction={
            activeSection === 'dashboard' && canCreateEditQuotes
              ? { label: 'عرض سعر جديد', onClick: () => setActiveSection('quotations') }
              : null
          }
        />

        <main className="flex-1 p-5 lg:p-6 max-w-7xl w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              userId={user.uid}
              defaultCurrency={workspace.defaultCurrency}
              customers={customers}
              quotations={quotations}
              orders={orders}
              drawings={drawings}
              inspections={inspections}
              stages={stages}
              canSeedDemo={
                canManageCustomers &&
                canCreateEditQuotes &&
                canCreateEditOrders &&
                canManageDrawings &&
                canManageInspections &&
                canRecordPayments
              }
              onSeedDemo={async () => {
                await seedSampleOperationalData(workspace.id, user, stages);
                notify('تم تحميل البيانات التجريبية بنجاح');
              }}
              onNavigate={setActiveSection}
              onOpenCustomer={openCustomer}
              onOpenOrder={openOrder}
            />
          )}

          {activeSection === 'customers' && (
            <CustomersView
              workspaceId={workspace.id}
              user={user}
              customers={customers}
              projects={projects}
              quotations={quotations}
              orders={orders}
              payments={payments}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={setSelectedCustomerId}
              searchQuery={searchQuery}
              canManageCustomers={canManageCustomers}
              canRecordPayments={canRecordPayments}
              canDelete={canDelete}
              onOpenOrder={openOrder}
              onNotify={notify}
            />
          )}

          {activeSection === 'quotations' && (
            <QuotationsView
              workspaceId={workspace.id}
              workspace={workspace}
              user={user}
              quotations={quotations}
              customers={customers}
              projects={projects}
              stages={stages}
              drawings={drawings}
              catalogItems={catalogItems}
              loadingCatalog={loadingCatalog}
              searchQuery={searchQuery}
              canCreateEditQuotes={canCreateEditQuotes}
              canApproveQuotes={canApproveQuotes}
              canCreateEditOrders={canCreateEditOrders}
              canManageDrawings={canManageDrawings}
              canManagePrintSettings={canManageUsers}
              canDelete={canDelete}
              onSaveCatalogItem={async (input: {
                itemCode?: string;
                description: string;
                unit: string;
                defaultPrice: number;
                currency: CurrencyCode;
                technicalOffer?: TechnicalOffer;
              }) => {
                await saveCatalogItem(workspace.id, user, input);
                await refreshCatalog();
                notify('تم حفظ البند وعرضه الفني في الكتالوج المشترك');
              }}
              onDeleteCatalogItem={async (item) => {
                await deleteCatalogItem(workspace.id, user, item);
                await refreshCatalog();
                notify('تم حذف البند من الكتالوج');
              }}
              onOpenCustomer={openCustomer}
              onOpenOrder={openOrder}
              onNotify={notify}
            />
          )}

          {activeSection === 'orders' && (
            <SalesOrdersView
              workspaceId={workspace.id}
              workspace={workspace}
              user={user}
              orders={orders}
              stages={stages}
              customers={customers}
              projects={projects}
              drawings={drawings}
              inspections={inspections}
              catalogItems={catalogItems}
              loadingCatalog={loadingCatalog}
              selectedOrderId={selectedOrderId}
              onSelectOrder={setSelectedOrderId}
              searchQuery={searchQuery}
              canCreateEditOrders={canCreateEditOrders}
              canChangeStage={canChangeStage}
              canManageStages={canManageStages}
              canManageDrawings={canManageDrawings}
              canManagePrintSettings={canManageUsers}
              canDelete={canDelete}
              onSaveCatalogItem={async (input: {
                itemCode?: string;
                description: string;
                unit: string;
                defaultPrice: number;
                currency: CurrencyCode;
                technicalOffer?: TechnicalOffer;
              }) => {
                await saveCatalogItem(workspace.id, user, input);
                await refreshCatalog();
                notify('تم حفظ البند وعرضه الفني في الكتالوج المشترك');
              }}
              onDeleteCatalogItem={async (item) => {
                await deleteCatalogItem(workspace.id, user, item);
                await refreshCatalog();
                notify('تم حذف البند من الكتالوج');
              }}
              onOpenStagesManager={() => setShowStagesModal(true)}
              onOpenCustomer={openCustomer}
              onNavigateSection={setActiveSection}
              onNotify={notify}
            />
          )}

          {activeSection === 'drawings' && (
            <DrawingsView
              workspaceId={workspace.id}
              user={user}
              drawings={drawings}
              orders={orders}
              quotations={quotations}
              searchQuery={searchQuery}
              canManageDrawings={canManageDrawings}
              canDelete={canDelete}
              onOpenOrder={openOrder}
              onOpenCustomer={openCustomer}
              onNotify={notify}
            />
          )}

          {activeSection === 'inspections' && (
            <InspectionsView
              workspaceId={workspace.id}
              workspace={workspace}
              user={user}
              inspections={inspections}
              orders={orders}
              searchQuery={searchQuery}
              canManageInspections={canManageInspections}
              canManagePrintSettings={canManageUsers}
              canDelete={canDelete}
              onOpenOrder={openOrder}
              onNotify={notify}
            />
          )}

          {activeSection === 'activity' && (
            <ActivityLogView
              logs={activityLogs}
              loading={loadingActivity}
              searchQuery={searchQuery}
              onRefresh={() => void refreshActivityLogs()}
              onNotify={notify}
            />
          )}

          {activeSection === 'users' && canManageUsers && (
            <UsersPermissionsView
              workspace={workspace}
              user={user}
              members={members}
              invites={invites}
              onRefreshInvites={refreshInvites}
              onNotify={notify}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              workspace={workspace}
              canManageSettings={canManageUsers}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {showStagesModal && canManageStages && (
        <StagesManagerModal
          workspaceId={workspace.id}
          user={user}
          stages={stages}
          onClose={() => setShowStagesModal(false)}
          onNotify={notify}
        />
      )}

      {showPasswordModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-700" />
                <h3 className="text-sm font-bold text-slate-900">تغيير كلمة المرور</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePasswordChangeSubmit} className="p-6 space-y-4 text-xs">
              {pwdError && (
                <p className="text-rose-700 bg-rose-50 p-3 rounded-lg border border-rose-200">
                  {pwdError}
                </p>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">كلمة المرور الجديدة *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">تأكيد كلمة المرور الجديدة *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-4 py-2 font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="px-4 py-2 font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {pwdSaving ? 'جاري التحديث...' : 'حفظ كلمة المرور'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="no-print fixed bottom-5 left-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
