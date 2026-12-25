import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  BookOpen,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  FileDown,
  FilePlus,
  FileText,
  History,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  CURRENCY_LABELS,
  DEFAULT_QUOTATION_TERMS,
  formatLoginHandle,
  formatMoney,
  getValidityInfo,
  QUOTATION_STATUS_LABELS,
  todayISO,
  type CatalogItem,
  type CurrencyCode,
  type Customer,
  type EngineeringDrawing,
  type LineItem,
  type Project,
  type Quotation,
  type QuotationRevision,
  type QuotationStatus,
  type TechnicalOffer,
  type WorkflowStage,
  type Workspace,
} from '../types/erp';
import {
  createQuotation,
  createQuotationRevision,
  createSalesOrder,
  deleteQuotation,
  fetchQuotationRevisions,
  updateQuotationStatus,
} from '../lib/erpService';
import { exportQuotationsToExcel } from '../lib/erpExcelExport';
import { LineItemDrawingIndicator, QuickDrawingModal } from './QuickDrawingModal';
import { TechnicalOfferModal } from './TechnicalOfferModal';
import { QuotationPrintModal } from './QuotationPrintModal';
import { CatalogPickerModal } from './CatalogPickerModal';

interface QuotationsViewProps {
  workspaceId: string;
  workspace: Workspace;
  user: User;
  quotations: Quotation[];
  customers: Customer[];
  projects: Project[];
  stages: WorkflowStage[];
  drawings: EngineeringDrawing[];
  catalogItems: CatalogItem[];
  loadingCatalog?: boolean;
  searchQuery: string;
  canCreateEditQuotes: boolean;
  canApproveQuotes: boolean;
  canCreateEditOrders: boolean;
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
  onOpenCustomer: (customerId: string) => void;
  onOpenOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

export function QuotationsView({
  workspaceId,
  workspace,
  user,
  quotations,
  customers,
  projects,
  stages,
  drawings,
  catalogItems,
  loadingCatalog,
  searchQuery,
  canCreateEditQuotes,
  canApproveQuotes,
  canCreateEditOrders,
  canManageDrawings,
  canManagePrintSettings,
  canDelete,
  onSaveCatalogItem,
  onDeleteCatalogItem,
  onOpenCustomer,
  onOpenOrder,
  onNotify,
}: QuotationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [creatorFilter, setCreatorFilter] = useState<string>('all');
  const [onlyMine, setOnlyMine] = useState(false);

  const [detailQuotationId, setDetailQuotationId] = useState<string | null>(null);
  const [quickDrawingTarget, setQuickDrawingTarget] = useState<{
    quotation: Quotation;
    lineItem: LineItem;
    drawingId: string | null;
  } | null>(null);
  const [printQuotation, setPrintQuotation] = useState<Quotation | null>(null);
  const [showCatalogPicker, setShowCatalogPicker] = useState(false);
  const [savingCatalogIdx, setSavingCatalogIdx] = useState<number | null>(null);

  const [showEditorModal, setShowEditorModal] = useState(false);
  const [revisingQuote, setRevisingQuote] = useState<Quotation | null>(null);
  const [historyQuote, setHistoryQuote] = useState<Quotation | null>(null);
  const [revisions, setRevisions] = useState<QuotationRevision[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Form state
  const [quoteNumber, setQuoteNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerFax, setCustomerFax] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [attentionTo, setAttentionTo] = useState('');
  const [salesRepName, setSalesRepName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EGP');
  const [issueDate, setIssueDate] = useState(todayISO());
  const [validityDays, setValidityDays] = useState(15);
  const [status, setStatus] = useState<QuotationStatus>('sent');
  const [taxRate, setTaxRate] = useState(14);
  const [items, setItems] = useState<LineItem[]>([
    { id: 'item_1', itemCode: '', description: '', unit: 'عدد', quantity: 1, unitPrice: 0, total: 0 },
  ]);
  const [generalTerms, setGeneralTerms] = useState<string[]>([...DEFAULT_QUOTATION_TERMS]);
  const [showTermsEditor, setShowTermsEditor] = useState(false);
  const [techOfferTargetIdx, setTechOfferTargetIdx] = useState<number | null>(null);
  const [changeReason, setChangeReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversionError, setConversionError] = useState<string | null>(null);

  // Unique creators for filter dropdown
  const creatorsMap = new Map<string, { uid: string; name: string; email: string }>();
  quotations.forEach((q) => {
    if (!creatorsMap.has(q.createdBy)) {
      creatorsMap.set(q.createdBy, {
        uid: q.createdBy,
        name: q.createdByName,
        email: q.createdByEmail,
      });
    }
  });
  const creators = Array.from(creatorsMap.values());

  const filteredQuotations = quotations.filter((q) => {
    if (onlyMine && q.createdBy !== user.uid) return false;
    if (creatorFilter !== 'all' && q.createdBy !== creatorFilter) return false;
    if (statusFilter !== 'all') {
      if (statusFilter === 'expiring') {
        const v = getValidityInfo(q.expiryDate, q.status);
        if (q.status === 'converted' || q.status === 'rejected' || v.daysLeft > 5) return false;
      } else if (q.status !== statusFilter) {
        return false;
      }
    }
    const sq = searchQuery.trim().toLowerCase();
    if (!sq) return true;
    return (
      q.quoteNumber.toLowerCase().includes(sq) ||
      q.customerName.toLowerCase().includes(sq) ||
      q.customerCode.toLowerCase().includes(sq) ||
      q.projectName.toLowerCase().includes(sq) ||
      q.createdByName.toLowerCase().includes(sq) ||
      q.salesRepName.toLowerCase().includes(sq)
    );
  });

  const handleCustomerChange = (cid: string) => {
    setCustomerId(cid);
    const cust = customers.find((c) => c.id === cid);
    if (cust) {
      setSalesRepName(cust.salesRepName);
      setCurrency(cust.currency);
      setAttentionTo(cust.contactPerson || '');
      setCustomerPhone(cust.phone || '');
      setCustomerEmail(cust.email || '');
      setCustomerFax('');
      const custProjects = projects.filter((p) => p.customerId === cid);
      if (custProjects.length > 0) {
        setProjectId(custProjects[0].id);
        setProjectName(custProjects[0].name);
        setAttentionTo(custProjects[0].attentionTo);
      } else {
        setProjectId('');
        setProjectName('');
      }
    }
  };

  const handleProjectSelect = (pid: string) => {
    setProjectId(pid);
    const prj = projects.find((p) => p.id === pid);
    if (prj) {
      setProjectName(prj.name);
      setAttentionTo(prj.attentionTo);
      setSalesRepName(prj.salesRepName);
    }
  };

  const openCreateModal = () => {
    setRevisingQuote(null);
    setQuoteNumber(`QT-${new Date().getFullYear()}-${String(quotations.length + 1).padStart(3, '0')}`);
    const firstCust = customers[0];
    if (firstCust) {
      handleCustomerChange(firstCust.id);
    } else {
      setCustomerId('');
      setCustomerPhone('');
      setCustomerFax('');
      setCustomerEmail('');
      setProjectId('');
      setProjectName('');
      setAttentionTo('');
      setSalesRepName(user.displayName || '');
      setCurrency('EGP');
    }
    setIssueDate(todayISO());
    setValidityDays(15);
    setStatus('sent');
    setTaxRate(14);
    setItems([{ id: 'item_1', itemCode: '', description: '', unit: 'عدد', quantity: 1, unitPrice: 0, total: 0 }]);
    setGeneralTerms([...DEFAULT_QUOTATION_TERMS]);
    setShowTermsEditor(false);
    setChangeReason('');
    setNotes('');
    setError(null);
    setShowEditorModal(true);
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

  const openDuplicateModal = (q: Quotation) => {
    setRevisingQuote(null);
    setQuoteNumber(`QT-${new Date().getFullYear()}-${String(quotations.length + 1).padStart(3, '0')}`);
    setCustomerId(q.customerId);
    setCustomerPhone(q.customerPhone || '');
    setCustomerFax(q.customerFax || '');
    setCustomerEmail(q.customerEmail || '');
    setProjectId(q.projectId || '');
    setProjectName(q.projectName);
    setAttentionTo(q.attentionTo);
    setSalesRepName(q.salesRepName);
    setCurrency(q.currency);
    setIssueDate(todayISO());
    setValidityDays(q.validityDays);
    setStatus('sent');
    setTaxRate(q.taxRate);
    setItems(
      q.items.map((it, idx) => ({
        ...it,
        id: `item_${Date.now()}_${idx + 1}`,
        technicalOffer: cloneTechOffer(it.technicalOffer),
      }))
    );
    setGeneralTerms(
      q.generalTerms && q.generalTerms.length > 0
        ? [...q.generalTerms]
        : [...DEFAULT_QUOTATION_TERMS]
    );
    setShowTermsEditor(false);
    setChangeReason('');
    setNotes(q.notes || '');
    setError(null);
    setShowEditorModal(true);
  };

  const openReviseModal = (q: Quotation) => {
    setRevisingQuote(q);
    setQuoteNumber(q.quoteNumber);
    setCustomerId(q.customerId);
    setCustomerPhone(q.customerPhone || '');
    setCustomerFax(q.customerFax || '');
    setCustomerEmail(q.customerEmail || '');
    setProjectId(q.projectId || '');
    setProjectName(q.projectName);
    setAttentionTo(q.attentionTo);
    setSalesRepName(q.salesRepName);
    setCurrency(q.currency);
    setIssueDate(q.issueDate);
    setValidityDays(q.validityDays);
    setStatus(
      canApproveQuotes
        ? q.status
        : q.status === 'approved' || q.status === 'rejected' || q.status === 'converted'
        ? 'sent'
        : q.status
    );
    setTaxRate(q.taxRate);
    setItems(q.items.map((it) => ({ ...it, technicalOffer: cloneTechOffer(it.technicalOffer) })));
    setGeneralTerms(
      q.generalTerms && q.generalTerms.length > 0
        ? [...q.generalTerms]
        : [...DEFAULT_QUOTATION_TERMS]
    );
    setShowTermsEditor(false);
    setChangeReason('');
    setNotes(q.notes || '');
    setError(null);
    setShowEditorModal(true);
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

  const subtotalPreview = items.reduce((s, it) => s + (Number(it.total) || 0), 0);
  const totalPreview = subtotalPreview * (1 + (Number(taxRate) || 0) / 100);

  const handleSaveQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteNumber.trim()) {
      setError('يرجى إدخال رقم عرض السعر.');
      return;
    }
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) {
      setError('يرجى اختيار العميل أولاً (أو إضافة عميل من قسم العملاء).');
      return;
    }
    if (!projectName.trim() || !attentionTo.trim() || !salesRepName.trim()) {
      setError('يرجى استيفاء اسم المشروع وعناية من وموظف المبيعات.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) {
      setError('يرجى تحديد تاريخ إصدار صحيح.');
      return;
    }
    if (!items.some((it) => it.description.trim().length > 0 && Number(it.quantity) > 0)) {
      setError('يجب إضافة بند واحد على الأقل بوصف صحيح وكمية أكبر من صفر.');
      return;
    }
    if (revisingQuote && !changeReason.trim()) {
      setError('يرجى كتابة سبب التعديل لتوثيق الإصدار الجديد.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (revisingQuote) {
        const safeStatus: QuotationStatus =
          canApproveQuotes && (status === 'approved' || status === 'rejected')
            ? status
            : status === 'draft' || status === 'sent' || status === 'expired'
            ? status
            : 'sent';
        await createQuotationRevision(workspaceId, user, revisingQuote, {
          customerPhone,
          customerFax,
          customerEmail,
          projectId,
          projectName,
          attentionTo,
          salesRepName,
          currency,
          issueDate,
          validityDays,
          status: safeStatus,
          items,
          taxRate,
          generalTerms,
          changeReason,
          notes,
        });
        onNotify(`تم إصدار النسخة V${revisingQuote.currentVersion + 1} من عرض السعر`);
      } else {
        await createQuotation(workspaceId, user, {
          quoteNumber,
          customer: cust,
          customerPhone,
          customerFax,
          customerEmail,
          projectId,
          projectName,
          attentionTo,
          salesRepName,
          currency,
          issueDate,
          validityDays,
          status,
          items,
          taxRate,
          generalTerms,
          notes,
        });
        onNotify('تم إنشاء عرض السعر بنجاح وربطه بحسابك');
      }
      setShowEditorModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ عرض السعر';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        let diag = '';
        try {
          const parsed = JSON.parse(msg) as {
            error?: string;
            operationType?: string;
            path?: string | null;
            authInfo?: { email?: string | null; userId?: string | null };
          };
          const op = parsed.operationType || 'write';
          const p = parsed.path || '';
          const who = parsed.authInfo?.email || parsed.authInfo?.userId || '';
          const diagIdx = parsed.error ? parsed.error.indexOf('||DIAG:') : -1;
          const extra = diagIdx >= 0 && parsed.error ? ` | فحص: ${parsed.error.slice(diagIdx + 7)}` : '';
          diag = p ? ` [العملية: ${op} | المسار: ${p}${who ? ` | الحساب: ${who}` : ''}${extra}]` : '';
        } catch {
          // Ignore non-JSON errors
        }
        setError(
          `تعذر حفظ عرض السعر بسبب عدم توفر صلاحية «إنشاء وتعديل عروض الأسعار» لحسابك في قاعدة البيانات أو عدم تطابق بيانات الحقول. يرجى مراجعة مدير النظام للتأكد من تفعيل الصلاحية ثم إعادة المحاولة.${diag}`
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleOpenHistory = async (q: Quotation) => {
    setHistoryQuote(q);
    setLoadingHistory(true);
    try {
      const list = await fetchQuotationRevisions(workspaceId, q.id);
      setRevisions(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleStatusChange = async (q: Quotation, newStatus: QuotationStatus) => {
    await updateQuotationStatus(workspaceId, q.id, newStatus, user, q.quoteNumber);
    onNotify(`تم تحديث حالة العرض إلى: ${QUOTATION_STATUS_LABELS[newStatus]}`);
  };

  const handleConvertToOrder = async (q: Quotation) => {
    setConversionError(null);
    if (q.convertedOrderId) {
      onOpenOrder(q.convertedOrderId);
      return;
    }
    const cust = customers.find((c) => c.id === q.customerId);
    const sortedStages = [...stages].sort((a, b) => a.order - b.order);
    const approvedStage =
      sortedStages.find((s) => s.id === 'stage_approved') || sortedStages[0];
    if (!cust) {
      setConversionError('تعذر تحويل العرض: بيانات العميل المرتبط غير موجودة حالياً.');
      return;
    }
    if (!approvedStage) {
      setConversionError('تعذر تحويل العرض: لا توجد مراحل سير عمل مفعّلة في النظام.');
      return;
    }

    const carriedDrawingsCount = drawings.filter(
      (d) => d.quotationId === q.id && !d.salesOrderId
    ).length;

    setSaving(true);
    try {
      const orderId = await createSalesOrder(workspaceId, user, {
        orderNumber: `SO-${q.quoteNumber.replace(/^QT-?/i, '')}`,
        quotation: q,
        customer: cust,
        projectId: q.projectId,
        projectName: q.projectName,
        attentionTo: q.attentionTo,
        salesRepName: q.salesRepName,
        stage: approvedStage,
        currency: q.currency,
        orderDate: todayISO(),
        deliveryDate: addDaysISO(todayISO(), 21),
        items: q.items,
        taxRate: q.taxRate,
        notes: q.notes,
      });
      onNotify(
        carriedDrawingsCount > 0
          ? `تم تحويل عرض السعر إلى أمر بيع ونقل ${carriedDrawingsCount} رسم هندسي تلقائياً`
          : 'تم تحويل عرض السعر إلى أمر بيع بنجاح'
      );
      setDetailQuotationId(null);
      onOpenOrder(orderId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحويل عرض السعر إلى أمر بيع';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        let diag = '';
        let stepLabel = 'إنشاء أمر البيع';
        try {
          const parsed = JSON.parse(msg) as {
            error?: string;
            operationType?: string;
            path?: string | null;
            authInfo?: { email?: string | null; userId?: string | null };
          };
          const op = parsed.operationType || 'write';
          const p = parsed.path || '';
          if (p.includes('/quotations/')) {
            stepLabel = 'تحديث حالة عرض السعر إلى محوّل';
          } else if (p.includes('/revisions/')) {
            stepLabel = 'إنشاء سجل الإصدار الأول لأمر البيع';
          } else if (p.includes('/drawings/')) {
            stepLabel = 'نقل الرسومات الهندسية';
          } else if (p.includes('/customers/')) {
            stepLabel = 'تحديث رصيد العميل';
          }
          const who = parsed.authInfo?.email || parsed.authInfo?.userId || '';
          const diagIdx = parsed.error ? parsed.error.indexOf('||DIAG:') : -1;
          const extra =
            diagIdx >= 0 && parsed.error ? ` | فحص: ${parsed.error.slice(diagIdx + 7)}` : '';
          diag = p
            ? ` [العملية: ${op} | المسار: ${p}${who ? ` | الحساب: ${who}` : ''}${extra}]`
            : '';
        } catch {
          // Ignore non-JSON errors
        }
        setConversionError(
          `تعذر إتمام التحويل عند خطوة «${stepLabel}» بسبب رفض الصلاحيات أو عدم تطابق بيانات أحد الحقول في قاعدة البيانات.${diag}`
        );
      } else {
        setConversionError(`تعذر تحويل عرض السعر: ${msg}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (q: Quotation) => {
    setSaving(true);
    try {
      await deleteQuotation(workspaceId, q.id, user, q.quoteNumber);
      onNotify('تم حذف عرض السعر');
    } finally {
      setSaving(false);
    }
  };

  const customerProjects = projects.filter((p) => p.customerId === customerId);

  return (
    <>
      <div className={printQuotation ? 'no-print space-y-4' : 'space-y-4'}>
      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'sent', label: 'مرسل' },
              { id: 'approved', label: 'معتمد' },
              { id: 'expiring', label: 'قريب الانتهاء / منتهي' },
              { id: 'converted', label: 'محوّل لأمر بيع' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              onlyMine
                ? 'bg-blue-50 border-blue-200 text-blue-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            عروضي فقط
          </button>

          <select
            value={creatorFilter}
            onChange={(e) => setCreatorFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="all">كل منشئي العروض</option>
            {creators.map((cr) => (
              <option key={cr.uid} value={cr.uid}>
                المنشئ: {cr.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportQuotationsToExcel(filteredQuotations);
              onNotify('تم تصدير عروض الأسعار إلى ملف إكسيل');
            }}
            disabled={filteredQuotations.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>تصدير إكسيل</span>
          </button>
          {canCreateEditQuotes && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>عرض سعر جديد</span>
            </button>
          )}
        </div>
      </div>

      {conversionError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-xs text-rose-800">
          <p className="leading-relaxed break-all">{conversionError}</p>
          <button
            type="button"
            onClick={() => setConversionError(null)}
            className="text-rose-600 hover:text-rose-800 cursor-pointer shrink-0"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quotations Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filteredQuotations.length === 0 ? (
          <div className="p-10 text-center">
            <FilePlus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">لا توجد عروض أسعار مطابقة</p>
            <p className="text-xs text-slate-500 mt-1">
              أنشئ عرض سعر جديداً لمتابعة إصداراته وتاريخ صلاحيته وربطه بالقائم بإنشائه.
            </p>
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">رقم العرض</th>
                <th className="py-3 px-4 font-semibold">العميل والمشروع</th>
                <th className="py-3 px-4 font-semibold">القائم بالإنشاء</th>
                <th className="py-3 px-4 font-semibold">رسومات البنود</th>
                <th className="py-3 px-4 font-semibold">الصلاحية والانتهاء</th>
                <th className="py-3 px-4 font-semibold">الحالة</th>
                <th className="py-3 px-4 font-semibold text-left">الإجمالي</th>
                <th className="py-3 px-4 font-semibold text-center">الإجراءات والإصدارات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredQuotations.map((q) => {
                const validity = getValidityInfo(q.expiryDate, q.status);
                const toneColor =
                  validity.tone === 'emerald'
                    ? 'text-emerald-700'
                    : validity.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-rose-700';

                const qDrawings = drawings.filter(
                  (d) =>
                    d.quotationId === q.id ||
                    (q.convertedOrderId && d.salesOrderId === q.convertedOrderId)
                );
                const linkedItemIds = new Set(qDrawings.map((d) => d.lineItemId));
                const approvedDrawingsCount = qDrawings.filter((d) => d.status === 'approved').length;

                return (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailQuotationId(q.id)}
                          className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          {q.quoteNumber}
                        </button>
                        <span className="font-mono text-[11px] text-slate-500">V{q.currentVersion}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {q.issueDate}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenCustomer(q.customerId)}
                        className="font-semibold text-blue-700 hover:underline text-right cursor-pointer"
                      >
                        {q.customerName}
                      </button>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {q.projectName} · عناية: {q.attentionTo} · المبيعات: {q.salesRepName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{q.createdByName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{formatLoginHandle(q.createdByEmail)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setDetailQuotationId(q.id)}
                        className="text-right hover:underline cursor-pointer"
                      >
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          {linkedItemIds.size}/{q.items.length} بند مرتبط
                        </span>
                        {qDrawings.length > 0 && (
                          <p className="text-[11px] text-emerald-700 font-mono tabular-nums mt-0.5">
                            {approvedDrawingsCount} معتمد
                          </p>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <p className={`font-medium ${toneColor}`}>{validity.label}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        ينتهي {q.expiryDate} ({q.validityDays} يوم)
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      {canApproveQuotes && q.status !== 'converted' ? (
                        <select
                          value={q.status}
                          onChange={(e) => handleStatusChange(q, e.target.value as QuotationStatus)}
                          className="px-2 py-1 text-xs bg-white border border-slate-200 rounded text-slate-800 focus:outline-none focus:border-blue-600"
                        >
                          <option value="draft">مسودة</option>
                          <option value="sent">تم إرسال عرض السعر</option>
                          <option value="approved">تمت الموافقة</option>
                          <option value="rejected">مرفوض</option>
                          <option value="expired">منتهي الصلاحية</option>
                        </select>
                      ) : (
                        <span className="text-slate-800 font-medium">
                          {QUOTATION_STATUS_LABELS[q.status]}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 text-left tabular-nums">
                      {formatMoney(q.totalAmount, q.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailQuotationId(q.id)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="تفاصيل البنود والرسومات المرتبطة"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintQuotation(q)}
                          className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                          title="معاينة وطباعة عرض السعر"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenHistory(q)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="سجل الإصدارات والتعديلات"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canCreateEditQuotes && (
                          <button
                            type="button"
                            onClick={() => openDuplicateModal(q)}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            title="تكرار عرض السعر بكافة بنوده وعروضه الفنية"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        )}
                        {canCreateEditQuotes && q.status !== 'converted' && (
                          <button
                            type="button"
                            onClick={() => openReviseModal(q)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            title="تعديل وإصدار نسخة جديدة"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canCreateEditOrders && q.status !== 'converted' && q.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleConvertToOrder(q)}
                            disabled={saving}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
                            title="تحويل إلى أمر بيع"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>تحويل لأمر بيع</span>
                          </button>
                        )}
                        {q.convertedOrderId && (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(q.convertedOrderId!)}
                            className="px-2 py-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                          >
                            عرض الأمر
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(q)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="حذف العرض"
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

      {/* Create / Revise Quotation Modal */}
      {showEditorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {revisingQuote
                    ? `تعديل عرض السعر ${revisingQuote.quoteNumber} — إنشاء الإصدار V${revisingQuote.currentVersion + 1}`
                    : 'إنشاء عرض سعر جديد'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  المنشئ / المعدّل المسجل تلقائياً: {user.displayName || formatLoginHandle(user.email)} ({formatLoginHandle(user.email)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditorModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuotation} className="p-6 overflow-y-auto space-y-5">
              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-lg border border-rose-200">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم عرض السعر *</label>
                  <input
                    type="text"
                    disabled={Boolean(revisingQuote)}
                    value={quoteNumber}
                    onChange={(e) => setQuoteNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">العميل *</label>
                  <select
                    disabled={Boolean(revisingQuote)}
                    value={customerId}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100 focus:outline-none focus:border-blue-600"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">العملة</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    {(Object.keys(CURRENCY_LABELS) as CurrencyCode[]).map((cur) => (
                      <option key={cur} value={cur}>
                        {cur} ({CURRENCY_LABELS[cur]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">اختيار مشروع مسجل (اختياري)</label>
                  <select
                    value={projectId}
                    onChange={(e) => handleProjectSelect(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">عناية من *</label>
                  <input
                    type="text"
                    value={attentionTo}
                    onChange={(e) => setAttentionTo(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">موظف المبيعات المسؤول *</label>
                  <input
                    type="text"
                    value={salesRepName}
                    onChange={(e) => setSalesRepName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الإصدار</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">مدة الصلاحية (بالأيام)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={validityDays}
                    onChange={(e) => setValidityDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">نسبة الضريبة (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم تليفون العميل</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="064/3486490"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم الفاكس</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={customerFax}
                    onChange={(e) => setCustomerFax(e.target.value)}
                    placeholder="064/3486490"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني للعميل</label>
                  <input
                    type="email"
                    dir="ltr"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-slate-800">بنود وأسعار عرض السعر والعروض الفنية</label>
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
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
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
                        <th className="py-2 px-3">الوصف / البند</th>
                        <th className="py-2 px-2 w-20">الوحدة</th>
                        <th className="py-2 px-2 w-20">الكمية</th>
                        <th className="py-2 px-2 w-28">سعر الوحدة</th>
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
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono focus:outline-none focus:border-blue-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) => updateItemRow(idx, { description: e.target.value })}
                              placeholder="وصف البند أو المواصفة الفنية..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) => updateItemRow(idx, { unit: e.target.value })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={row.quantity}
                              onChange={(e) => updateItemRow(idx, { quantity: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums focus:outline-none focus:border-blue-600"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unitPrice}
                              onChange={(e) => updateItemRow(idx, { unitPrice: Number(e.target.value) })}
                              className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums focus:outline-none focus:border-blue-600"
                            />
                          </td>
                          <td className="p-2 font-mono font-semibold text-slate-900 text-left tabular-nums">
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

                <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <div className="flex items-center gap-2 text-slate-600">
                    <Clock className="w-4 h-4 text-blue-700" />
                    <span>
                      تاريخ انتهاء الصلاحية المحسوب:{' '}
                      <strong className="font-mono text-slate-900">
                        {addDaysISO(issueDate, validityDays)}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-6">
                    <span className="text-slate-600">
                      قبل الضريبة:{' '}
                      <strong className="font-mono text-slate-900 tabular-nums">
                        {formatMoney(subtotalPreview, currency)}
                      </strong>
                    </span>
                    <span className="text-slate-900 font-bold text-sm">
                      الإجمالي النهائي:{' '}
                      <span className="font-mono text-blue-800 tabular-nums">
                        {formatMoney(totalPreview, currency)}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Editable General Terms */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTermsEditor((v) => !v)}
                  className="w-full px-4 py-3 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <span>الشروط العامة للعرض ({generalTerms.length} بند) — تُطبع في صفحة العرض المالي</span>
                  {showTermsEditor ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showTermsEditor && (
                  <div className="p-4 space-y-2.5 bg-white border-t border-slate-200 text-xs">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setGeneralTerms([...DEFAULT_QUOTATION_TERMS])}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة الشروط القياسية</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGeneralTerms((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-blue-700 font-medium hover:text-blue-800 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة شرط</span>
                      </button>
                    </div>
                    {generalTerms.map((clause, cIdx) => (
                      <div key={cIdx} className="flex items-start gap-2">
                        <span className="font-mono font-bold text-slate-500 pt-2 w-5 text-center">
                          {cIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={clause}
                          onChange={(e) =>
                            setGeneralTerms((prev) =>
                              prev.map((c, i) => (i === cIdx ? e.target.value : c))
                            )
                          }
                          className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setGeneralTerms((prev) => prev.filter((_, i) => i !== cIdx))
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {revisingQuote && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    سبب التعديل في الإصدار V{revisingQuote.currentVersion + 1} *
                  </label>
                  <input
                    type="text"
                    required
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    placeholder="مثال: تعديل الأسعار بناءً على طلب العميل وتمديد الصلاحية"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditorModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? 'جاري الحفظ...'
                    : revisingQuote
                    ? `اعتماد وحفظ الإصدار V${revisingQuote.currentVersion + 1}`
                    : 'حفظ عرض السعر'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quotation Revision History Modal */}
      {historyQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  سجل إصدارات وتعديلات العرض {historyQuote.quoteNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  المنشئ الأساسي: {historyQuote.createdByName} ({historyQuote.createdByEmail})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryQuote(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {loadingHistory ? (
                <p className="text-xs text-slate-500 text-center py-6">جاري تحميل سجل الإصدارات...</p>
              ) : revisions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">لا توجد إصدارات مسجلة.</p>
              ) : (
                revisions.map((rev) => (
                  <div key={rev.id} className="border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-blue-700">الإصدار V{rev.versionNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700 font-medium">{rev.changeReason}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        بواسطة {rev.editedByName} · صلاحية حتى{' '}
                        <span className="font-mono">{rev.expiryDate}</span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="py-1">البند</th>
                            <th className="py-1">الكمية</th>
                            <th className="py-1">السعر</th>
                            <th className="py-1 text-left">الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rev.items.map((it) => (
                            <tr key={it.id}>
                              <td className="py-1.5 text-slate-800">{it.description}</td>
                              <td className="py-1.5 font-mono tabular-nums">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="py-1.5 font-mono tabular-nums">
                                {formatMoney(it.unitPrice, historyQuote.currency)}
                              </td>
                              <td className="py-1.5 font-mono text-left tabular-nums">
                                {formatMoney(it.total, historyQuote.currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="text-left text-xs font-bold text-slate-900 font-mono tabular-nums pt-1">
                      إجمالي الإصدار: {formatMoney(rev.totalAmount, historyQuote.currency)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quotation Details & Line-Item Drawings Modal */}
      {(() => {
        const detailQuotation = detailQuotationId
          ? quotations.find((q) => q.id === detailQuotationId) || null
          : null;
        if (!detailQuotation) return null;
        const validity = getValidityInfo(detailQuotation.expiryDate, detailQuotation.status);
        return (
          <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-blue-700">
                      {detailQuotation.quoteNumber}
                    </span>
                    <span>·</span>
                    <span className="font-mono">الإصدار V{detailQuotation.currentVersion}</span>
                    <span>·</span>
                    <span className="font-semibold text-slate-800">
                      {QUOTATION_STATUS_LABELS[detailQuotation.status]}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-1">
                    {detailQuotation.customerName} — {detailQuotation.projectName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    عناية: {detailQuotation.attentionTo} · المبيعات: {detailQuotation.salesRepName} · المنشئ:{' '}
                    {detailQuotation.createdByName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailQuotationId(null)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-4 text-slate-600">
                  <span>
                    الإصدار: <strong className="font-mono text-slate-900">{detailQuotation.issueDate}</strong>
                  </span>
                  <span>
                    الصلاحية: <strong className="text-slate-900">{validity.label}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {canCreateEditQuotes && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailQuotationId(null);
                        openDuplicateModal(detailQuotation);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>تكرار العرض</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPrintQuotation(detailQuotation)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة عرض السعر</span>
                  </button>
                  {canCreateEditOrders &&
                    detailQuotation.status !== 'converted' &&
                    detailQuotation.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleConvertToOrder(detailQuotation)}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>تحويل لأمر بيع (مع نقل الرسومات)</span>
                      </button>
                    )}
                  {detailQuotation.convertedOrderId && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailQuotationId(null);
                        onOpenOrder(detailQuotation.convertedOrderId!);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                    >
                      فتح أمر البيع المرتبط
                    </button>
                  )}
                </div>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                {conversionError && (
                  <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 flex items-start justify-between gap-3 text-xs text-rose-800">
                    <p className="leading-relaxed break-all">{conversionError}</p>
                    <button
                      type="button"
                      onClick={() => setConversionError(null)}
                      className="text-rose-600 hover:text-rose-800 cursor-pointer shrink-0"
                      title="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">البند / الوصف</th>
                        <th className="py-2.5 px-3 font-semibold">الكمية</th>
                        <th className="py-2.5 px-3 font-semibold">سعر الوحدة</th>
                        <th className="py-2.5 px-3 font-semibold text-left">الإجمالي</th>
                        <th className="py-2.5 px-3 font-semibold">الرسم الهندسي المرتبط</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {detailQuotation.items.map((it) => {
                        const itemDrawing = drawings.find(
                          (d) =>
                            d.lineItemId === it.id &&
                            (d.quotationId === detailQuotation.id ||
                              (detailQuotation.convertedOrderId &&
                                d.salesOrderId === detailQuotation.convertedOrderId))
                        );
                        return (
                          <tr key={it.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              <div>{it.description}</div>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                {it.itemCode && (
                                  <span className="font-mono text-[10.5px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                                    {it.itemCode}
                                  </span>
                                )}
                                {it.technicalOffer && (
                                  <span className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    ✓ مرفق عرض فني
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {it.quantity} {it.unit}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {formatMoney(it.unitPrice, detailQuotation.currency)}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-left tabular-nums text-slate-900">
                              {formatMoney(it.total, detailQuotation.currency)}
                            </td>
                            <td className="py-2.5 px-3">
                              <LineItemDrawingIndicator
                                drawing={itemDrawing}
                                canManageDrawings={canManageDrawings}
                                onClick={() =>
                                  setQuickDrawingTarget({
                                    quotation: detailQuotation,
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

                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs">
                  <div className="text-slate-600">
                    {detailQuotation.notes ? (
                      <span>
                        <strong>ملاحظات:</strong> {detailQuotation.notes}
                      </span>
                    ) : (
                      <span>اضغط على مؤشر أي بند لربط رسم هندسي أو متابعة إصداراته قبل التحويل لأمر بيع.</span>
                    )}
                  </div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                    الإجمالي شامل الضريبة ({detailQuotation.taxRate}%):{' '}
                    <span className="text-blue-800">
                      {formatMoney(detailQuotation.totalAmount, detailQuotation.currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {quickDrawingTarget && (
        <QuickDrawingModal
          workspaceId={workspaceId}
          user={user}
          drawing={
            quickDrawingTarget.drawingId
              ? drawings.find((d) => d.id === quickDrawingTarget.drawingId) || null
              : null
          }
          quotation={quickDrawingTarget.quotation}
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

      {printQuotation && (
        <QuotationPrintModal
          quotation={printQuotation}
          workspace={workspace}
          canManagePrintSettings={canManagePrintSettings}
          onClose={() => setPrintQuotation(null)}
          onNotify={onNotify}
        />
      )}
    </>
  );
}
