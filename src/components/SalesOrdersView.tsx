import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  BookmarkPlus,
  ClipboardCheck,
  Copy,
  FileDown,
  FileText,
  GitBranch,
  History,
  Kanban,
  Pencil,
  PenTool,
  Plus,
  Printer,
  ShoppingBag,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  CURRENCY_LABELS,
  DRAWING_STATUS_LABELS,
  formatMoney,
  INSPECTION_RESULT_LABELS,
  STAGE_COLOR_CLASSES,
  todayISO,
  type CatalogItem,
  type CurrencyCode,
  type Customer,
  type EngineeringDrawing,
  type InspectionReport,
  type LineItem,
  type Project,
  type SalesOrder,
  type SalesOrderRevision,
  type TechnicalOffer,
  type WorkflowStage,
  type Workspace,
} from '../types/erp';
import {
  createOrderRevision,
  createSalesOrder,
  deleteSalesOrder,
  fetchOrderRevisions,
  moveOrderStage,
} from '../lib/erpService';
import { exportSalesOrdersToExcel } from '../lib/erpExcelExport';
import type { NavSection } from './Sidebar';
import { LineItemDrawingIndicator, QuickDrawingModal } from './QuickDrawingModal';
import { TechnicalOfferModal } from './TechnicalOfferModal';
import { SalesOrderPrintModal } from './SalesOrderPrintModal';
import { CatalogPickerModal } from './CatalogPickerModal';

interface SalesOrdersViewProps {
  workspaceId: string;
  workspace: Workspace;
  user: User;
  orders: SalesOrder[];
  stages: WorkflowStage[];
  customers: Customer[];
  projects: Project[];
  drawings: EngineeringDrawing[];
  inspections: InspectionReport[];
  catalogItems: CatalogItem[];
  loadingCatalog?: boolean;
  selectedOrderId: string | null;
  onSelectOrder: (id: string | null) => void;
  searchQuery: string;
  canCreateEditOrders: boolean;
  canChangeStage: boolean;
  canManageStages: boolean;
  canManageDrawings: boolean;
  canManagePrintSettings: boolean;
  canDelete: boolean;
  onSaveCatalogItem: (input: {
    itemCode?: string;
    description: string;
    unit: string;
    defaultPrice: number;
    currency: CurrencyCode;
    technicalOffer?: TechnicalOffer;
  }) => Promise<void>;
  onDeleteCatalogItem: (item: CatalogItem) => Promise<void>;
  onOpenStagesManager: () => void;
  onOpenCustomer: (customerId: string) => void;
  onNavigateSection: (section: NavSection) => void;
  onNotify: (msg: string) => void;
}

export function SalesOrdersView({
  workspaceId,
  workspace,
  user,
  orders,
  stages,
  customers,
  projects,
  drawings,
  inspections,
  catalogItems,
  loadingCatalog,
  selectedOrderId,
  onSelectOrder,
  searchQuery,
  canCreateEditOrders,
  canChangeStage,
  canManageStages,
  canManageDrawings,
  canManagePrintSettings,
  canDelete,
  onSaveCatalogItem,
  onDeleteCatalogItem,
  onOpenStagesManager,
  onOpenCustomer,
  onNavigateSection,
  onNotify,
}: SalesOrdersViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [detailTab, setDetailTab] = useState<'items' | 'drawings' | 'inspections' | 'revisions'>('items');
  const [quickDrawingTarget, setQuickDrawingTarget] = useState<{
    order: SalesOrder;
    lineItem: LineItem;
    drawingId: string | null;
  } | null>(null);
  const [printOrder, setPrintOrder] = useState<SalesOrder | null>(null);
  const [showCatalogPicker, setShowCatalogPicker] = useState(false);
  const [savingCatalogIdx, setSavingCatalogIdx] = useState<number | null>(null);

  const [showEditor, setShowEditor] = useState(false);
  const [revisingOrder, setRevisingOrder] = useState<SalesOrder | null>(null);
  const [orderRevisions, setOrderRevisions] = useState<SalesOrderRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);

  // Editor form state
  const [orderNumber, setOrderNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [attentionTo, setAttentionTo] = useState('');
  const [salesRepName, setSalesRepName] = useState('');
  const [stageId, setStageId] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EGP');
  const [orderDate, setOrderDate] = useState(todayISO());
  const [deliveryDate, setDeliveryDate] = useState(addDaysISO(todayISO(), 21));
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [taxRate, setTaxRate] = useState(14);
  const [items, setItems] = useState<LineItem[]>([
    { id: 'item_1', itemCode: '', description: '', unit: 'عدد', quantity: 1, unitPrice: 0, total: 0 },
  ]);
  const [techOfferTargetIdx, setTechOfferTargetIdx] = useState<number | null>(null);
  const [changeNote, setChangeNote] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedStages = [...stages].sort((a, b) => a.order - b.order);
  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || null;
  const getOrderDrawings = (order: SalesOrder) =>
    drawings.filter(
      (d) =>
        d.salesOrderId === order.id ||
        (Boolean(order.quotationId) && d.quotationId === order.quotationId)
    );

  const filteredOrders = orders.filter((o) => {
    if (stageFilter !== 'all' && o.stageId !== stageFilter) return false;
    const sq = searchQuery.trim().toLowerCase();
    if (!sq) return true;
    return (
      o.orderNumber.toLowerCase().includes(sq) ||
      o.customerName.toLowerCase().includes(sq) ||
      o.customerCode.toLowerCase().includes(sq) ||
      o.projectName.toLowerCase().includes(sq) ||
      o.salesRepName.toLowerCase().includes(sq) ||
      o.attentionTo.toLowerCase().includes(sq)
    );
  });

  const handleCustomerChange = (cid: string) => {
    setCustomerId(cid);
    const cust = customers.find((c) => c.id === cid);
    if (cust) {
      setSalesRepName(cust.salesRepName);
      setCurrency(cust.currency);
      setAttentionTo(cust.contactPerson || '');
      const custPrjs = projects.filter((p) => p.customerId === cid);
      if (custPrjs[0]) {
        setProjectId(custPrjs[0].id);
        setProjectName(custPrjs[0].name);
        setAttentionTo(custPrjs[0].attentionTo);
      } else {
        setProjectId('');
        setProjectName('');
      }
    }
  };

  const openCreateModal = () => {
    setRevisingOrder(null);
    setOrderNumber(`SO-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, '0')}`);
    if (customers[0]) {
      handleCustomerChange(customers[0].id);
    } else {
      setCustomerId('');
      setProjectId('');
      setProjectName('');
      setAttentionTo('');
      setSalesRepName(user.displayName || '');
      setCurrency('EGP');
    }
    setStageId(sortedStages[0]?.id || '');
    setOrderDate(todayISO());
    setDeliveryDate(addDaysISO(todayISO(), 21));
    setDeliveryLocation('مصنع ميريكو');
    setDeliveryNote('');
    setTaxRate(14);
    setItems([{ id: 'item_1', itemCode: '', description: '', unit: 'عدد', quantity: 1, unitPrice: 0, total: 0 }]);
    setChangeNote('');
    setNotes('');
    setError(null);
    setShowEditor(true);
  };

  const cloneTechOffer = (t?: TechnicalOffer): TechnicalOffer | undefined =>
    t
      ? {
          ...t,
          leftSpecs: t.leftSpecs.map((r) => ({ ...r })),
          rightSpecs: t.rightSpecs.map((r) => ({ ...r })),
          bomRows: t.bomRows.map((r) => ({ ...r })),
        }
      : undefined;

  const openDuplicateModal = (o: SalesOrder) => {
    setRevisingOrder(null);
    setOrderNumber(`SO-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, '0')}`);
    setCustomerId(o.customerId);
    setProjectId(o.projectId || '');
    setProjectName(o.projectName);
    setAttentionTo(o.attentionTo);
    setSalesRepName(o.salesRepName);
    setStageId(sortedStages[0]?.id || o.stageId);
    setCurrency(o.currency);
    setOrderDate(todayISO());
    setDeliveryDate(addDaysISO(todayISO(), 21));
    setDeliveryLocation(o.deliveryLocation || '');
    setDeliveryNote(o.deliveryNote || '');
    setTaxRate(o.taxRate);
    setItems(
      o.items.map((it, idx) => ({
        ...it,
        id: `item_${Date.now()}_${idx + 1}`,
        technicalOffer: cloneTechOffer(it.technicalOffer),
      }))
    );
    setChangeNote('');
    setNotes(o.notes || '');
    setError(null);
    setShowEditor(true);
  };

  const openReviseModal = (o: SalesOrder) => {
    setRevisingOrder(o);
    setOrderNumber(o.orderNumber);
    setCustomerId(o.customerId);
    setProjectId(o.projectId || '');
    setProjectName(o.projectName);
    setAttentionTo(o.attentionTo);
    setSalesRepName(o.salesRepName);
    setStageId(o.stageId);
    setCurrency(o.currency);
    setOrderDate(o.orderDate);
    setDeliveryDate(o.deliveryDate || '');
    setDeliveryLocation(o.deliveryLocation || '');
    setDeliveryNote(o.deliveryNote || '');
    setTaxRate(o.taxRate);
    setItems(o.items.map((it) => ({ ...it, technicalOffer: cloneTechOffer(it.technicalOffer) })));
    setChangeNote('');
    setNotes(o.notes || '');
    setError(null);
    setShowEditor(true);
  };

  const handleInsertCatalogItem = (cat: CatalogItem) => {
    const newRow: LineItem = {
      id: `item_${Date.now()}_${items.length + 1}`,
      itemCode: cat.itemCode || '',
      description: cat.description,
      unit: cat.unit || 'عدد',
      quantity: 1,
      unitPrice: cat.defaultPrice || 0,
      total: Number((cat.defaultPrice || 0).toFixed(2)),
      technicalOffer: cloneTechOffer(cat.technicalOffer),
    };
    setItems((prev) => {
      if (prev.length === 1 && !prev[0].description.trim()) {
        return [newRow];
      }
      return [...prev, newRow];
    });
    onNotify(`تم إدراج «${cat.description}» من الكتالوج`);
  };

  const handleSaveRowToCatalog = async (idx: number) => {
    const row = items[idx];
    if (!row || !row.description.trim()) {
      onNotify('يرجى إدخال وصف البند أولاً قبل الحفظ في الكتالوج');
      return;
    }
    setSavingCatalogIdx(idx);
    try {
      await onSaveCatalogItem({
        itemCode: row.itemCode,
        description: row.description,
        unit: row.unit,
        defaultPrice: Number(row.unitPrice) || 0,
        currency,
        technicalOffer: row.technicalOffer,
      });
    } finally {
      setSavingCatalogIdx(null);
    }
  };

  const updateItemRow = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const merged = { ...row, ...patch };
        merged.total = Number(((Number(merged.quantity) || 0) * (Number(merged.unitPrice) || 0)).toFixed(2));
        return merged;
      })
    );
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item_${Date.now()}_${prev.length + 1}`,
        itemCode: '',
        description: '',
        unit: 'عدد',
        quantity: 1,
        unitPrice: 0,
        total: 0,
      },
    ]);
  };

  const removeItemRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === customerId);
    const stage = sortedStages.find((s) => s.id === stageId) || sortedStages[0];
    if (!cust || !stage) {
      setError('يرجى التأكد من اختيار العميل والمرحلة.');
      return;
    }
    if (!projectName.trim() || !attentionTo.trim() || !salesRepName.trim()) {
      setError('يرجى إدخال اسم المشروع وعناية من وموظف المبيعات.');
      return;
    }
    if (revisingOrder && !changeNote.trim()) {
      setError('يرجى كتابة سبب التعديل لتوثيق الإصدار الجديد لأمر البيع.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (revisingOrder) {
        await createOrderRevision(workspaceId, user, revisingOrder, {
          projectId,
          projectName,
          attentionTo,
          salesRepName,
          currency,
          deliveryDate,
          deliveryLocation,
          deliveryNote,
          items,
          taxRate,
          changeNote,
          notes,
        });
        onNotify(`تم حفظ الإصدار V${revisingOrder.currentVersion + 1} لأمر البيع`);
      } else {
        const id = await createSalesOrder(workspaceId, user, {
          orderNumber,
          customer: cust,
          projectId,
          projectName,
          attentionTo,
          salesRepName,
          stage,
          currency,
          orderDate,
          deliveryDate,
          deliveryLocation,
          deliveryNote,
          items,
          taxRate,
          notes,
        });
        onNotify('تم إنشاء أمر البيع وتحديث رصيد العميل');
        onSelectOrder(id);
      }
      setShowEditor(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ أمر البيع';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setError(
          'تعذر حفظ أمر البيع بسبب عدم توفر صلاحية «إنشاء وتعديل أوامر البيع» لحسابك في قاعدة البيانات أو عدم تطابق بيانات الحقول. يرجى مراجعة مدير النظام للتأكد من تفعيل الصلاحية ثم إعادة المحاولة.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStageChange = async (orderId: string, targetStageId: string) => {
    const st = sortedStages.find((s) => s.id === targetStageId);
    const ord = orders.find((o) => o.id === orderId);
    if (!st) return;
    try {
      await moveOrderStage(workspaceId, orderId, st, user, ord?.orderNumber);
      onNotify(`تم نقل أمر البيع إلى مرحلة: ${st.name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        onNotify('ليست لديك صلاحية نقل مرحلة أمر البيع في قاعدة البيانات. يرجى مراجعة مدير النظام.');
      } else {
        onNotify('تعذر تحديث مرحلة أمر البيع. يرجى المحاولة مرة أخرى.');
      }
    }
  };

  const handleOpenOrderDetail = async (o: SalesOrder) => {
    onSelectOrder(o.id);
    setDetailTab('items');
    setLoadingRevisions(true);
    try {
      const revs = await fetchOrderRevisions(workspaceId, o.id);
      setOrderRevisions(revs);
    } finally {
      setLoadingRevisions(false);
    }
  };

  const handleDelete = async (o: SalesOrder) => {
    await deleteSalesOrder(workspaceId, o, user);
    if (selectedOrderId === o.id) onSelectOrder(null);
    onNotify('تم حذف أمر البيع وتحديث رصيد العميل');
  };

  const customerProjects = projects.filter((p) => p.customerId === customerId);
  const subtotalPreview = items.reduce((s, it) => s + (Number(it.total) || 0), 0);
  const totalPreview = subtotalPreview * (1 + (Number(taxRate) || 0) / 100);

  return (
    <>
      <div className={printOrder ? 'no-print space-y-4' : 'space-y-4'}>
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>جدول تفصيلي</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'kanban'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>لوحة المراحل</span>
            </button>
          </div>

          {viewMode === 'table' && (
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-600"
            >
              <option value="all">جميع المراحل ({orders.length})</option>
              {sortedStages.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportSalesOrdersToExcel(filteredOrders);
              onNotify('تم تصدير أوامر البيع إلى ملف إكسيل');
            }}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>تصدير إكسيل</span>
          </button>
          {canManageStages && (
            <button
              type="button"
              onClick={onOpenStagesManager}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>إضافة / تعديل حالات</span>
            </button>
          )}
          {canCreateEditOrders && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>أمر بيع جديد</span>
            </button>
          )}
        </div>
      </div>

      {/* Table View */}
      {viewMode === 'table' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center">
              <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">لا توجد أوامر بيع مطابقة</p>
              <p className="text-xs text-slate-500 mt-1">
                أنشئ أمر بيع جديداً أو حوّل عرض سعر معتمد لبدء تتبع الرسومات ومحاضر الفحص.
              </p>
            </div>
          ) : (
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">أمر البيع</th>
                  <th className="py-3 px-4 font-semibold">العميل والمشروع</th>
                  <th className="py-3 px-4 font-semibold">الرسومات والفحص</th>
                  <th className="py-3 px-4 font-semibold">المرحلة الحالية</th>
                  <th className="py-3 px-4 font-semibold text-left">الإجمالي</th>
                  <th className="py-3 px-4 font-semibold text-left">المتبقي</th>
                  <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredOrders.map((o) => {
                  const oDrawings = getOrderDrawings(o);
                  const approvedDrawings = oDrawings.filter((d) => d.status === 'approved').length;
                  const oInspections = inspections.filter((r) => r.salesOrderId === o.id);

                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleOpenOrderDetail(o)}
                          className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          {o.orderNumber}
                        </button>
                        <span className="font-mono text-[11px] text-slate-500 mr-2">V{o.currentVersion}</span>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          {o.orderDate} {o.quotationNumber ? `· من ${o.quotationNumber}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(o.customerId)}
                          className="font-semibold text-slate-900 hover:text-blue-700 hover:underline text-right cursor-pointer"
                        >
                          {o.customerName}
                        </button>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {o.projectName} · عناية: {o.attentionTo} · المبيعات: {o.salesRepName}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-mono tabular-nums">
                        <div>
                          رسومات: {approvedDrawings}/{oDrawings.length} معتمد
                        </div>
                        <div className="mt-0.5">محاضر فحص: {oInspections.length}</div>
                      </td>
                      <td className="py-3 px-4">
                        {canChangeStage ? (
                          <select
                            value={o.stageId}
                            onChange={(e) => handleStageChange(o.id, e.target.value)}
                            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
                          >
                            {sortedStages.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-medium text-slate-800">{o.stageName}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 text-left tabular-nums">
                        {formatMoney(o.totalAmount, o.currency)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-amber-700 text-left tabular-nums">
                        {formatMoney(o.remainingAmount, o.currency)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenOrderDetail(o)}
                            className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded cursor-pointer whitespace-nowrap"
                          >
                            التفاصيل
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintOrder(o)}
                            className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                            title="معاينة وطباعة أمر البيع"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canCreateEditOrders && (
                            <>
                              <button
                                type="button"
                                onClick={() => openDuplicateModal(o)}
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                title="تكرار أمر البيع بكافة بنوده وعروضه الفنية"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openReviseModal(o)}
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                title="تعديل وإصدار نسخة جديدة"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(o)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              title="حذف أمر البيع"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Kanban Stage Board View */}
      {viewMode === 'kanban' && (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {sortedStages.map((stage) => {
            const stageOrders = filteredOrders.filter((o) => o.stageId === stage.id);
            const palette = STAGE_COLOR_CLASSES[stage.color] || STAGE_COLOR_CLASSES.slate;
            return (
              <div
                key={stage.id}
                className="w-76 shrink-0 bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`text-xs font-bold ${palette.text}`}>{stage.name}</span>
                  <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                    {stageOrders.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {stageOrders.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400 bg-white/60 border border-dashed border-slate-200 rounded-lg">
                      لا توجد أوامر في هذه المرحلة
                    </div>
                  ) : (
                    stageOrders.map((o) => {
                      const oDrawings = getOrderDrawings(o);
                      const oInspections = inspections.filter((r) => r.salesOrderId === o.id);
                      return (
                        <div
                          key={o.id}
                          className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => handleOpenOrderDetail(o)}
                              className="font-mono text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                            >
                              {o.orderNumber} · V{o.currentVersion}
                            </button>
                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {formatMoney(o.totalAmount, o.currency)}
                            </span>
                          </div>

                          <div>
                            <p className="text-xs font-semibold text-slate-900 truncate">{o.customerName}</p>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">{o.projectName}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              عناية: {o.attentionTo} · {o.salesRepName}
                            </p>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                            <span>رسومات: {oDrawings.length}</span>
                            <span>فحص: {oInspections.length}</span>
                          </div>

                          {canChangeStage && (
                            <select
                              value={o.stageId}
                              onChange={(e) => handleStageChange(o.id, e.target.value)}
                              className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 focus:outline-none focus:border-blue-600"
                            >
                              {sortedStages.map((st) => (
                                <option key={st.id} value={st.id}>
                                  نقل إلى: {st.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Order 360° Workspace Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-bold text-blue-700">{selectedOrder.orderNumber}</span>
                  <span>·</span>
                  <span className="font-mono">الإصدار V{selectedOrder.currentVersion}</span>
                  <span>·</span>
                  <span>المنشئ: {selectedOrder.createdByName}</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {selectedOrder.customerName} — {selectedOrder.projectName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  عناية: {selectedOrder.attentionTo} · موظف المبيعات: {selectedOrder.salesRepName} · تاريخ الأمر:{' '}
                  <span className="font-mono">{selectedOrder.orderDate}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectOrder(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <span className="text-slate-600 font-medium">المرحلة الحالية:</span>
                {canChangeStage ? (
                  <select
                    value={selectedOrder.stageId}
                    onChange={(e) => handleStageChange(selectedOrder.id, e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {sortedStages.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <strong className="text-slate-900">{selectedOrder.stageName}</strong>
                )}
              </div>

              <div className="flex items-center gap-5 font-mono tabular-nums">
                <span>
                  الإجمالي: <strong className="text-slate-900">{formatMoney(selectedOrder.totalAmount, selectedOrder.currency)}</strong>
                </span>
                <span>
                  المدفوع: <strong className="text-emerald-700">{formatMoney(selectedOrder.paidAmount, selectedOrder.currency)}</strong>
                </span>
                <span>
                  المتبقي: <strong className="text-amber-700">{formatMoney(selectedOrder.remainingAmount, selectedOrder.currency)}</strong>
                </span>
              </div>
            </div>

            <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'items', label: `البنود (${selectedOrder.items.length})` },
                    {
                      id: 'drawings',
                      label: `الرسومات (${getOrderDrawings(selectedOrder).length})`,
                    },
                    {
                      id: 'inspections',
                      label: `محاضر الفحص (${inspections.filter((r) => r.salesOrderId === selectedOrder.id).length})`,
                    },
                    { id: 'revisions', label: 'سجل الإصدارات' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={async () => {
                      setDetailTab(t.id);
                      if (t.id === 'revisions') {
                        setLoadingRevisions(true);
                        try {
                          const revs = await fetchOrderRevisions(workspaceId, selectedOrder.id);
                          setOrderRevisions(revs);
                        } finally {
                          setLoadingRevisions(false);
                        }
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      detailTab === t.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {canCreateEditOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectOrder(null);
                      openDuplicateModal(selectedOrder);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>تكرار الأمر</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة أمر البيع</span>
                </button>
                {canCreateEditOrders && (
                  <button
                    type="button"
                    onClick={() => openReviseModal(selectedOrder)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل وإصدار V{selectedOrder.currentVersion + 1}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {detailTab === 'items' && (
                <div className="space-y-4">
                  {(selectedOrder.deliveryLocation || selectedOrder.deliveryNote || selectedOrder.deliveryDate) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
                      <div>
                        <span className="text-slate-500">مكان التسليم: </span>
                        <strong className="text-slate-900">{selectedOrder.deliveryLocation || '—'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">ميعاد / ملاحظة التسليم: </span>
                        <strong className="text-rose-700">
                          {selectedOrder.deliveryNote || selectedOrder.deliveryDate || '—'}
                        </strong>
                      </div>
                    </div>
                  )}

                  <div className="border border-slate-200 rounded-lg overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3">البند / الوصف</th>
                          <th className="py-2.5 px-3">الوحدة</th>
                          <th className="py-2.5 px-3">الكمية</th>
                          <th className="py-2.5 px-3">سعر الوحدة</th>
                          <th className="py-2.5 px-3 text-left">الإجمالي</th>
                          <th className="py-2.5 px-3">الرسم الهندسي المرتبط</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedOrder.items.map((it) => {
                          const itemDrawing = getOrderDrawings(selectedOrder).find(
                            (d) => d.lineItemId === it.id
                          );
                          return (
                            <tr key={it.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-medium text-slate-900">
                                <div>{it.description}</div>
                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                  {it.itemCode && (
                                    <span className="font-mono text-[10.5px] bg-slate-900 text-white px-1.5 py-0.5 rounded">
                                      {it.itemCode}
                                    </span>
                                  )}
                                  {it.technicalOffer && (
                                    <span className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                      ✓ عرض فني مرفق
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">{it.unit}</td>
                              <td className="py-2.5 px-3 font-mono tabular-nums">{it.quantity}</td>
                              <td className="py-2.5 px-3 font-mono tabular-nums">
                                {formatMoney(it.unitPrice, selectedOrder.currency)}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-left tabular-nums">
                                {formatMoney(it.total, selectedOrder.currency)}
                              </td>
                              <td className="py-2.5 px-3">
                                <LineItemDrawingIndicator
                                  drawing={itemDrawing}
                                  canManageDrawings={canManageDrawings}
                                  onClick={() =>
                                    setQuickDrawingTarget({
                                      order: selectedOrder,
                                      lineItem: it,
                                      drawingId: itemDrawing?.id || null,
                                    })
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {selectedOrder.notes && (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <strong>ملاحظات:</strong> {selectedOrder.notes}
                    </p>
                  )}
                </div>
              )}

              {detailTab === 'drawings' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500">الرسومات الهندسية المرتبطة ببنود أمر البيع</p>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectOrder(null);
                        onNavigateSection('drawings');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>فتح سجل الرسومات الكامل</span>
                    </button>
                  </div>
                  {getOrderDrawings(selectedOrder).length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      لا توجد رسومات هندسية مرتبطة ببنود هذا الأمر بعد. يمكنك ربط رسم مباشرة من تبويب «البنود».
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {getOrderDrawings(selectedOrder).map((d) => {
                        const matchedItem =
                          selectedOrder.items.find((it) => it.id === d.lineItemId) || {
                            id: d.lineItemId,
                            description: d.lineItemDescription,
                            unit: 'وحدة',
                            quantity: 1,
                            unitPrice: 0,
                            total: 0,
                          };
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              setQuickDrawingTarget({
                                order: selectedOrder,
                                lineItem: matchedItem,
                                drawingId: d.id,
                              })
                            }
                            className="w-full text-right p-3.5 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <div>
                              <span className="font-mono font-semibold text-slate-900">{d.drawingCode}</span>
                              <span className="font-mono text-blue-700 mr-2">{d.revision}</span>
                              <p className="text-slate-700 font-medium mt-0.5">{d.title}</p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                البند: {d.lineItemDescription}
                              </p>
                            </div>
                            <div className="text-left shrink-0">
                              <span className="font-semibold text-slate-800">
                                {DRAWING_STATUS_LABELS[d.status]}
                              </span>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {d.approvedDate ? `اعتماد: ${d.approvedDate}` : `إرسال: ${d.sentDate || '—'}`}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'inspections' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500">محاضر الفحص والجودة المرتبطة بأمر البيع</p>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectOrder(null);
                        onNavigateSection('inspections');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>إدارة وطباعة المحاضر في قسم الفحص</span>
                    </button>
                  </div>
                  {inspections.filter((r) => r.salesOrderId === selectedOrder.id).length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      لا توجد محاضر فحص مسجلة لهذا الأمر بعد.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {inspections
                        .filter((r) => r.salesOrderId === selectedOrder.id)
                        .map((r) => (
                          <div key={r.id} className="p-3.5 flex items-center justify-between text-xs">
                            <div>
                              <span className="font-mono font-semibold text-slate-900">{r.reportNumber}</span>
                              <span className="font-mono text-blue-700 mr-2">V{r.currentVersion}</span>
                              <p className="text-slate-600 mt-0.5">
                                الفاحص: {r.inspectorName} · التاريخ: <span className="font-mono">{r.inspectionDate}</span>
                              </p>
                            </div>
                            <span className="font-semibold text-slate-900">
                              {INSPECTION_RESULT_LABELS[r.result]}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'revisions' && (
                <div className="space-y-3">
                  {loadingRevisions ? (
                    <p className="text-xs text-slate-500 text-center py-6">جاري تحميل سجل الإصدارات...</p>
                  ) : orderRevisions.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">لا توجد إصدارات سابقة.</p>
                  ) : (
                    orderRevisions.map((rev) => (
                      <div key={rev.id} className="border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <History className="w-3.5 h-3.5 text-blue-700" />
                            <span className="font-mono font-bold text-blue-700">الإصدار V{rev.versionNumber}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-medium text-slate-800">{rev.changeNote}</span>
                          </div>
                          <span className="text-slate-500">بواسطة {rev.editedByName}</span>
                        </div>
                        <p className="font-mono font-bold text-slate-900 tabular-nums">
                          إجمالي الإصدار: {formatMoney(rev.totalAmount, selectedOrder.currency)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Revise Sales Order Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {revisingOrder
                  ? `تعديل أمر البيع ${revisingOrder.orderNumber} — الإصدار V${revisingOrder.currentVersion + 1}`
                  : 'إنشاء أمر بيع جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOrder} className="p-6 overflow-y-auto space-y-4">
              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم أمر البيع *</label>
                  <input
                    type="text"
                    disabled={Boolean(revisingOrder)}
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">العميل *</label>
                  <select
                    disabled={Boolean(revisingOrder)}
                    value={customerId}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                  >
                    <option value="">اختر العميل...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">المرحلة الابتدائية</label>
                  <select
                    disabled={Boolean(revisingOrder)}
                    value={stageId}
                    onChange={(e) => setStageId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                  >
                    {sortedStages.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">المشروع المسجل (اختياري)</label>
                  <select
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      const prj = projects.find((p) => p.id === e.target.value);
                      if (prj) {
                        setProjectName(prj.name);
                        setAttentionTo(prj.attentionTo);
                        setSalesRepName(prj.salesRepName);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    <option value="">إدخال اسم مشروع يدوياً</option>
                    {customerProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">اسم المشروع *</label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">عناية من *</label>
                  <input
                    type="text"
                    value={attentionTo}
                    onChange={(e) => setAttentionTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">موظف المبيعات *</label>
                  <input
                    type="text"
                    value={salesRepName}
                    onChange={(e) => setSalesRepName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">العملة</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  >
                    {(Object.keys(CURRENCY_LABELS) as CurrencyCode[]).map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الأمر</label>
                  <input
                    type="date"
                    disabled={Boolean(revisingOrder)}
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">الضريبة (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ التسليم المستهدف</label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">مكان التسليم</label>
                  <input
                    type="text"
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    placeholder="مثال: مصنع ميريكو"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظة / جدول ميعاد التسليم</label>
                  <input
                    type="text"
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="مثال: تسلم عينة من الأعمدة الأحد (21/12/2026)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Line items */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-slate-800">البنود والأكواد والأسعار</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowCatalogPicker(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>إضافة من الكتالوج ({catalogItems.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={addItemRow}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة بند</span>
                    </button>
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-2 w-28">كود الصنف</th>
                        <th className="py-2 px-3">البند</th>
                        <th className="py-2 px-2 w-20">الوحدة</th>
                        <th className="py-2 px-2 w-20">الكمية</th>
                        <th className="py-2 px-2 w-28">السعر</th>
                        <th className="py-2 px-2 w-28 text-left">الإجمالي</th>
                        <th className="py-2 px-2 w-32 text-center">العرض الفني</th>
                        <th className="py-2 px-2 w-16 text-center">كتالوج</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {items.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="p-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={row.itemCode || ''}
                              onChange={(e) => updateItemRow(idx, { itemCode: e.target.value })}
                              placeholder="01-10002"
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) => updateItemRow(idx, { description: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) => updateItemRow(idx, { unit: e.target.value })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={row.quantity}
                              onChange={(e) => updateItemRow(idx, { quantity: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unitPrice}
                              onChange={(e) => updateItemRow(idx, { unitPrice: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="p-2 font-mono font-semibold text-left tabular-nums">
                            {formatMoney(row.total, currency)}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => setTechOfferTargetIdx(idx)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded border cursor-pointer whitespace-nowrap ${
                                row.technicalOffer
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <FileText className="w-3 h-3" />
                              <span>{row.technicalOffer ? 'عرض فني ✓' : '+ عرض فني'}</span>
                            </button>
                          </td>
                          <td className="p-2 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingCatalogIdx === idx}
                                onClick={() => handleSaveRowToCatalog(idx)}
                                className="p-1 text-slate-500 hover:text-indigo-700 rounded cursor-pointer disabled:opacity-40"
                                title="حفظ البند وعرضه الفني في الكتالوج"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                              </button>
                              {items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeItemRow(idx)}
                                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-2 text-left text-xs font-bold text-slate-900 font-mono tabular-nums">
                  الإجمالي النهائي: {formatMoney(totalPreview, currency)}
                </div>
              </div>

              {revisingOrder && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    سبب تعديل أمر البيع في الإصدار V{revisingOrder.currentVersion + 1} *
                  </label>
                  <input
                    type="text"
                    required
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="مثال: زيادة كمية التوريد بناءً على ملحق التعاقد"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ أمر البيع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {quickDrawingTarget && (
        <QuickDrawingModal
          workspaceId={workspaceId}
          user={user}
          drawing={
            quickDrawingTarget.drawingId
              ? drawings.find((d) => d.id === quickDrawingTarget.drawingId) || null
              : null
          }
          order={quickDrawingTarget.order}
          lineItem={quickDrawingTarget.lineItem}
          drawingsCount={drawings.length}
          canManageDrawings={canManageDrawings}
          onClose={() => setQuickDrawingTarget(null)}
          onNotify={onNotify}
        />
      )}

      {techOfferTargetIdx !== null && items[techOfferTargetIdx] && (
        <TechnicalOfferModal
          lineItem={items[techOfferTargetIdx]}
          onSave={(offer: TechnicalOffer | undefined) => {
            updateItemRow(techOfferTargetIdx, { technicalOffer: offer });
            setTechOfferTargetIdx(null);
          }}
          onClose={() => setTechOfferTargetIdx(null)}
        />
      )}

      <CatalogPickerModal
        isOpen={showCatalogPicker}
        onClose={() => setShowCatalogPicker(false)}
        items={catalogItems}
        loading={loadingCatalog}
        canDelete={canDelete}
        currentUid={user.uid}
        onSelect={handleInsertCatalogItem}
        onDelete={onDeleteCatalogItem}
      />
      </div>

      {printOrder && (
        <SalesOrderPrintModal
          order={printOrder}
          drawings={drawings}
          workspace={workspace}
          canManagePrintSettings={canManagePrintSettings}
          onClose={() => setPrintOrder(null)}
          onNotify={onNotify}
        />
      )}
    </>
  );
}
