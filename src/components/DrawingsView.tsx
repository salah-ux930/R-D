import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Copy,
  ExternalLink,
  Eye,
  FolderOpen,
  History,
  Link2,
  Pencil,
  PenTool,
  Plus,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import {
  DRAWING_STATUS_LABELS,
  todayISO,
  type DrawingRevision,
  type DrawingStatus,
  type EngineeringDrawing,
  type Quotation,
  type SalesOrder,
} from '../types/erp';
import {
  createDrawing,
  createDrawingRevision,
  deleteDrawing,
  fetchDrawingRevisions,
} from '../lib/erpService';
import {
  copyTextToClipboard,
  formatStoredFileLabel,
  getLinkedFolderStatus,
  isLocalFileRef,
  isPdfPathOrUrl,
  linkDirectoryViaPicker,
  openSavedFileInNewTab,
  reauthorizeStoredFolder,
  registerSessionFiles,
  saveLocalFile,
  subscribeLocalFolderChange,
  unlinkLocalFolder,
  type FolderFileEntry,
  type LinkedFolderState,
} from '../lib/localDrawingsFolder';
import { DrawingFilePreviewModal } from './DrawingFilePreviewModal';

interface DrawingsViewProps {
  workspaceId: string;
  user: User;
  drawings: EngineeringDrawing[];
  orders: SalesOrder[];
  quotations: Quotation[];
  searchQuery: string;
  canManageDrawings: boolean;
  canDelete: boolean;
  onOpenOrder: (orderId: string) => void;
  onOpenCustomer: (customerId: string) => void;
  onNotify: (msg: string) => void;
}

export function DrawingsView({
  workspaceId,
  user,
  drawings,
  orders,
  quotations,
  searchQuery,
  canManageDrawings,
  canDelete,
  onOpenOrder,
  onOpenCustomer,
  onNotify,
}: DrawingsViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [revisingDrawing, setRevisingDrawing] = useState<EngineeringDrawing | null>(null);
  const [historyDrawing, setHistoryDrawing] = useState<EngineeringDrawing | null>(null);
  const [revisions, setRevisions] = useState<DrawingRevision[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [sourceType, setSourceType] = useState<'quotation' | 'order'>('order');
  const [salesOrderId, setSalesOrderId] = useState('');
  const [quotationId, setQuotationId] = useState('');
  const [lineItemId, setLineItemId] = useState('');
  const [drawingCode, setDrawingCode] = useState('');
  const [title, setTitle] = useState('');
  const [revision, setRevision] = useState('Rev A');
  const [status, setStatus] = useState<DrawingStatus>('sent');
  const [sentDate, setSentDate] = useState(todayISO());
  const [approvedDate, setApprovedDate] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [folderState, setFolderState] = useState<LinkedFolderState | null>(null);
  const [folderFiles, setFolderFiles] = useState<FolderFileEntry[]>([]);
  const [previewDrawing, setPreviewDrawing] = useState<EngineeringDrawing | null>(null);
  const dirFallbackInputRef = useRef<HTMLInputElement>(null);
  const singleFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (dirFallbackInputRef.current) {
      dirFallbackInputRef.current.setAttribute('webkitdirectory', '');
      dirFallbackInputRef.current.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const syncFolder = () => {
      getLinkedFolderStatus(workspaceId).then(({ state, files }) => {
        if (!active) return;
        setFolderState(state);
        setFolderFiles(files);
      });
    };
    syncFolder();
    const unsub = subscribeLocalFolderChange(syncFolder);
    return () => {
      active = false;
      unsub();
    };
  }, [workspaceId]);

  const handleLinkFolder = async () => {
    const res = await linkDirectoryViaPicker(workspaceId);
    if (res.status === 'linked') {
      onNotify(`تم ربط مجلد الرسومات (${res.state.folderName}) بنجاح`);
    } else if (res.status === 'fallback_required') {
      dirFallbackInputRef.current?.click();
    }
  };

  const handleFallbackDirectoryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const state = registerSessionFiles(workspaceId, files);
    onNotify(`تم ربط ${state.fileCount} ملف رسم من المجلد (${state.folderName})`);
    e.target.value = '';
  };

  const activeQuotations = quotations.filter((q) => q.status !== 'rejected');

  const selectedOrder = orders.find((o) => o.id === salesOrderId);
  const selectedQuotation = activeQuotations.find((q) => q.id === quotationId);
  const availableItems =
    sourceType === 'order' ? selectedOrder?.items || [] : selectedQuotation?.items || [];

  const findExistingDrawingForItem = (
    src: 'quotation' | 'order',
    parentId: string,
    itemId: string
  ): EngineeringDrawing | undefined => {
    if (!parentId || !itemId) return undefined;
    if (src === 'order') {
      const ord = orders.find((o) => o.id === parentId);
      return drawings.find(
        (d) =>
          d.lineItemId === itemId &&
          (d.salesOrderId === parentId || (ord?.quotationId && d.quotationId === ord.quotationId))
      );
    }
    const qt = quotations.find((q) => q.id === parentId);
    return drawings.find(
      (d) =>
        d.lineItemId === itemId &&
        (d.quotationId === parentId || (qt?.convertedOrderId && d.salesOrderId === qt.convertedOrderId))
    );
  };

  const existingForSelectedLineItem =
    !revisingDrawing && lineItemId
      ? findExistingDrawingForItem(
          sourceType,
          sourceType === 'order' ? salesOrderId : quotationId,
          lineItemId
        )
      : undefined;

  const filtered = drawings.filter((d) => {
    if (statusFilter !== 'all' && d.status !== statusFilter) return false;
    const sq = searchQuery.trim().toLowerCase();
    if (!sq) return true;
    return (
      d.drawingCode.toLowerCase().includes(sq) ||
      d.title.toLowerCase().includes(sq) ||
      (d.lineItemDescription || '').toLowerCase().includes(sq) ||
      (d.orderNumber || '').toLowerCase().includes(sq) ||
      (d.quoteNumber || '').toLowerCase().includes(sq) ||
      d.customerName.toLowerCase().includes(sq) ||
      d.projectName.toLowerCase().includes(sq)
    );
  });

  const handleSelectOrder = (oid: string) => {
    setSalesOrderId(oid);
    const ord = orders.find((o) => o.id === oid);
    const firstItem = ord?.items[0];
    setLineItemId(firstItem?.id || '');
    if (firstItem && !title.trim()) {
      setTitle(firstItem.description.slice(0, 120));
    }
  };

  const handleSelectQuotation = (qid: string) => {
    setQuotationId(qid);
    const qt = activeQuotations.find((q) => q.id === qid);
    const firstItem = qt?.items[0];
    setLineItemId(firstItem?.id || '');
    if (firstItem && !title.trim()) {
      setTitle(firstItem.description.slice(0, 120));
    }
  };

  const openCreate = () => {
    setRevisingDrawing(null);
    const defaultSource: 'quotation' | 'order' = orders.length > 0 ? 'order' : 'quotation';
    setSourceType(defaultSource);
    const firstOrder = orders[0];
    const firstQuote = activeQuotations[0];
    setSalesOrderId(firstOrder?.id || '');
    setQuotationId(firstQuote?.id || '');
    const initialItem =
      defaultSource === 'order' ? firstOrder?.items[0] : firstQuote?.items[0];
    setLineItemId(initialItem?.id || '');
    setDrawingCode(`DWG-${String(drawings.length + 1).padStart(3, '0')}`);
    setTitle(initialItem ? initialItem.description.slice(0, 120) : '');
    setRevision('Rev A');
    setStatus('sent');
    setSentDate(todayISO());
    setApprovedDate('');
    setApprovedBy('');
    setFileUrl('');
    setChangeNote('');
    setNotes('');
    setError(null);
    setShowModal(true);
  };

  const openRevise = (d: EngineeringDrawing) => {
    setRevisingDrawing(d);
    setSalesOrderId(d.salesOrderId || '');
    setQuotationId(d.quotationId || '');
    setLineItemId(d.lineItemId || '');
    setDrawingCode(d.drawingCode);
    setTitle(d.title);
    const nextLetter = String.fromCharCode(65 + Math.min(25, d.currentVersion || 1));
    setRevision(`Rev ${nextLetter}`);
    setStatus(d.status);
    setSentDate(d.sentDate || todayISO());
    setApprovedDate(d.approvedDate || '');
    setApprovedBy(d.approvedBy || '');
    setFileUrl(d.fileUrl || '');
    setChangeNote('');
    setNotes(d.notes || '');
    setError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawingCode.trim() || !title.trim() || !revision.trim()) {
      setError('يرجى إدخال كود اللوحة وعنوان الرسم ورقم الإصدار.');
      return;
    }
    if (revisingDrawing && !changeNote.trim()) {
      setError('يرجى توضيح سبب التعديل للإصدار الجديد.');
      return;
    }
    if (!revisingDrawing && existingForSelectedLineItem) {
      setError(
        `هذا البند مرتبط بالفعل بالرسم ${existingForSelectedLineItem.drawingCode}. يمكنك فتحه وتحديث إصداره بدلاً من تكرار الرسم.`
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (revisingDrawing) {
        await createDrawingRevision(workspaceId, user, revisingDrawing, {
          drawingCode,
          title,
          revision,
          status,
          sentDate,
          approvedDate: status === 'approved' ? approvedDate || todayISO() : approvedDate,
          approvedBy,
          fileUrl,
          changeNote,
          notes,
        });
        onNotify(`تم حفظ الإصدار ${revision} للرسم الهندسي`);
      } else {
        const lineItem = availableItems.find((it) => it.id === lineItemId);
        if (!lineItem) {
          setError('يرجى اختيار البند المحدد المرتبط بالرسم الهندسي.');
          setSaving(false);
          return;
        }
        if (sourceType === 'order') {
          if (!selectedOrder) {
            setError('يرجى اختيار أمر البيع المرتبط.');
            setSaving(false);
            return;
          }
          await createDrawing(workspaceId, user, {
            order: selectedOrder,
            lineItem,
            drawingCode,
            title,
            revision,
            status,
            sentDate,
            approvedDate: status === 'approved' ? approvedDate || todayISO() : approvedDate,
            approvedBy,
            fileUrl,
            notes,
          });
        } else {
          if (!selectedQuotation) {
            setError('يرجى اختيار عرض السعر المرتبط.');
            setSaving(false);
            return;
          }
          const convertedOrder = selectedQuotation.convertedOrderId
            ? orders.find((o) => o.id === selectedQuotation.convertedOrderId)
            : undefined;
          await createDrawing(workspaceId, user, {
            quotation: selectedQuotation,
            order: convertedOrder,
            lineItem,
            drawingCode,
            title,
            revision,
            status,
            sentDate,
            approvedDate: status === 'approved' ? approvedDate || todayISO() : approvedDate,
            approvedBy,
            fileUrl,
            notes,
          });
        }
        onNotify('تمت إضافة الرسم الهندسي وربطه بالبند بنجاح');
      }
      setShowModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ الرسم الهندسي';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setError(
          'تعذر حفظ الرسم الهندسي بسبب عدم توفر صلاحية «إدارة الرسومات المرسلة والمعتمدة» لحسابك في قاعدة البيانات أو عدم تطابق بيانات المستند المرتبط. يرجى مراجعة مدير النظام للتأكد من تفعيل الصلاحية ثم إعادة المحاولة.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleOpenHistory = async (d: EngineeringDrawing) => {
    setHistoryDrawing(d);
    setLoadingHistory(true);
    try {
      const list = await fetchDrawingRevisions(workspaceId, d.id);
      setRevisions(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDelete = async (d: EngineeringDrawing) => {
    await deleteDrawing(workspaceId, d.id, user, d.drawingCode);
    onNotify('تم حذف سجل الرسم الهندسي');
  };

  return (
    <div className="space-y-4">
      <input
        ref={dirFallbackInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFallbackDirectoryChange}
      />

      {/* Local / Network Folder Link Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
            <FolderOpen className="w-4 h-4 text-blue-700" />
          </div>
          <div className="min-w-0 text-xs">
            {folderState ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">مجلد الرسومات المرتبط: {folderState.folderName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                    {folderState.needsPermission
                      ? 'بانتظار تأكيد صلاحية القراءة'
                      : `${folderState.fileCount} ملف جاهز للمعاينة`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  اضغط «فتح / معاينة» على أي رسم لفتح ملف PDF أو الصورة أو تحميل ملفات CAD مباشرة.
                </p>
              </>
            ) : (
              <>
                <p className="font-bold text-slate-900">ربط مجلد الرسومات المحلي أو الشبكة المشتركة</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  اربط مجلد الرسومات الهندسية على جهازك أو الشبكة الداخلية لفتح ومعاينة الملفات بنقرة واحدة.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {folderState?.needsPermission && (
            <button
              type="button"
              onClick={async () => {
                const ok = await reauthorizeStoredFolder(workspaceId);
                if (ok) onNotify('تم تأكيد صلاحية الوصول لمجلد الرسومات');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 cursor-pointer whitespace-nowrap"
            >
              <span>تأكيد الوصول للمجلد</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLinkFolder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-blue-700" />
            <span>{folderState ? 'تغيير المجلد' : 'ربط مجلد الرسومات'}</span>
          </button>
          {folderState && (
            <button
              type="button"
              onClick={async () => {
                await unlinkLocalFolder(workspaceId);
                onNotify('تم فصل مجلد الرسومات المحلي');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 border border-slate-200 rounded-lg hover:bg-rose-50 cursor-pointer whitespace-nowrap"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>فصل</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'sent', label: 'مرسلة' },
            { id: 'revision_needed', label: 'مطلوب تعديل' },
            { id: 'approved', label: 'معتمدة' },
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

        {canManageDrawings && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة رسم هندسي</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <PenTool className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">لا توجد رسومات هندسية مطابقة</p>
            <p className="text-xs text-slate-500 mt-1">
              سجّل اللوحات المرسلة والمعتمدة واربط كل رسم ببنده داخل عرض السعر أو أمر البيع.
            </p>
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">كود اللوحة والإصدار</th>
                <th className="py-3 px-4 font-semibold">عنوان الرسم والبند المرتبط</th>
                <th className="py-3 px-4 font-semibold">المستند المرجعي والعميل</th>
                <th className="py-3 px-4 font-semibold">تاريخ الإرسال / الاعتماد</th>
                <th className="py-3 px-4 font-semibold">الحالة</th>
                <th className="py-3 px-4 font-semibold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((d) => {
                const statusColor =
                  d.status === 'approved'
                    ? 'text-emerald-700'
                    : d.status === 'revision_needed'
                    ? 'text-rose-700'
                    : d.status === 'sent'
                    ? 'text-amber-700'
                    : 'text-slate-600';
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span className="font-mono font-semibold text-slate-900">{d.drawingCode}</span>
                      <span className="font-mono text-[11px] text-blue-700 mr-2">{d.revision}</span>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        النسخة V{d.currentVersion} · {d.createdByName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{d.title}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1">
                        <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate max-w-xs">{d.lineItemDescription}</span>
                      </p>
                      {d.fileUrl && (
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await openSavedFileInNewTab(workspaceId, d.fileUrl || '');
                              if (res.status === 'fallback_modal') {
                                setPreviewDrawing(d);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{isPdfPathOrUrl(d.fileUrl) ? 'فتح PDF' : 'فتح الملف'}</span>
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={() => setPreviewDrawing(d)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>معاينة</span>
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextToClipboard(formatStoredFileLabel(d.fileUrl));
                              if (ok) onNotify('تم نسخ اسم/مسار ملف الرسم');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>نسخ المسار</span>
                          </button>
                          <span className="text-[11px] font-mono text-slate-400 truncate max-w-[180px]" dir="ltr">
                            {formatStoredFileLabel(d.fileUrl)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {d.salesOrderId && d.orderNumber ? (
                          <button
                            type="button"
                            onClick={() => onOpenOrder(d.salesOrderId!)}
                            className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            {d.orderNumber}
                          </button>
                        ) : null}
                        {d.quoteNumber ? (
                          <span className="font-mono text-[11px] text-slate-600">
                            {d.orderNumber ? `(${d.quoteNumber})` : `عرض: ${d.quoteNumber}`}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(d.customerId)}
                          className="hover:underline cursor-pointer"
                        >
                          {d.customerName}
                        </button>
                        {' · '}
                        {d.projectName}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      <div>إرسال: {d.sentDate || '—'}</div>
                      <div>اعتماد: {d.approvedDate || '—'}</div>
                    </td>
                    <td className={`py-3 px-4 font-semibold ${statusColor}`}>
                      {DRAWING_STATUS_LABELS[d.status]}
                      {d.approvedBy && (
                        <p className="text-[11px] font-normal text-slate-500 mt-0.5">
                          بواسطة: {d.approvedBy}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenHistory(d)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="سجل إصدارات الرسم"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canManageDrawings && (
                          <button
                            type="button"
                            onClick={() => openRevise(d)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            title="تحديث الحالة أو إصدار تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="حذف الرسم"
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {revisingDrawing
                  ? `إصدار تحديث للرسم ${revisingDrawing.drawingCode}`
                  : 'إضافة رسم هندسي وربطه ببند'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                  {error}
                </p>
              )}

              {revisingDrawing ? (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                  <div className="text-slate-500">
                    المستند المرجعي:{' '}
                    <strong className="font-mono text-slate-800">
                      {[revisingDrawing.orderNumber, revisingDrawing.quoteNumber]
                        .filter(Boolean)
                        .join(' · ')}
                    </strong>
                  </div>
                  <div className="text-slate-600">
                    البند المرتبط:{' '}
                    <strong className="text-slate-900">
                      {revisingDrawing.lineItemDescription}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      نوع المستند المرجعي
                    </label>
                    <div className="inline-flex p-1 bg-slate-200/70 rounded-lg gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSourceType('order');
                          const firstOrd = orders.find((o) => o.id === salesOrderId) || orders[0];
                          if (firstOrd) handleSelectOrder(firstOrd.id);
                          else setLineItemId('');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                          sourceType === 'order'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        أمر بيع
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSourceType('quotation');
                          const firstQt =
                            activeQuotations.find((q) => q.id === quotationId) ||
                            activeQuotations[0];
                          if (firstQt) handleSelectQuotation(firstQt.id);
                          else setLineItemId('');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                          sourceType === 'quotation'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        عرض سعر
                      </button>
                    </div>
                  </div>

                  {sourceType === 'order' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        أمر البيع المرتبط *
                      </label>
                      <select
                        value={salesOrderId}
                        onChange={(e) => handleSelectOrder(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        <option value="">اختر أمر البيع...</option>
                        {orders.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.orderNumber} — {o.customerName} ({o.projectName})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        عرض السعر المرتبط *
                      </label>
                      <select
                        value={quotationId}
                        onChange={(e) => handleSelectQuotation(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        <option value="">اختر عرض السعر...</option>
                        {activeQuotations.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.quoteNumber} — {q.customerName} ({q.projectName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      البند المرتبط (بند واحد فقط) *
                    </label>
                    <select
                      value={lineItemId}
                      onChange={(e) => {
                        setLineItemId(e.target.value);
                        const chosen = availableItems.find((it) => it.id === e.target.value);
                        if (chosen) setTitle(chosen.description.slice(0, 120));
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="">اختر البند...</option>
                      {availableItems.map((it) => {
                        const linked = findExistingDrawingForItem(
                          sourceType,
                          sourceType === 'order' ? salesOrderId : quotationId,
                          it.id
                        );
                        return (
                          <option key={it.id} value={it.id}>
                            {it.description} ({it.quantity} {it.unit})
                            {linked ? ` — [مرتبط: ${linked.drawingCode}]` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {existingForSelectedLineItem && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-amber-900">
                        هذا البند مرتبط بالفعل بالرسم{' '}
                        <strong className="font-mono">{existingForSelectedLineItem.drawingCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => openRevise(existingForSelectedLineItem)}
                        className="px-2.5 py-1 bg-white border border-amber-300 rounded font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer shrink-0"
                      >
                        تحديث الرسم الحالي
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">كود اللوحة *</label>
                  <input
                    type="text"
                    value={drawingCode}
                    onChange={(e) => setDrawingCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم الإصدار (Rev) *</label>
                  <input
                    type="text"
                    value={revision}
                    onChange={(e) => setRevision(e.target.value)}
                    placeholder="Rev A"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">حالة الرسم</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DrawingStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="pending">قيد التجهيز</option>
                    <option value="sent">تم إرسال الرسومات</option>
                    <option value="revision_needed">مطلوب تعديل</option>
                    <option value="approved">تم اعتماد الرسومات</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">عنوان / وصف اللوحة *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الإرسال</label>
                  <input
                    type="date"
                    value={sentDate}
                    onChange={(e) => setSentDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الاعتماد</label>
                  <input
                    type="date"
                    value={approvedDate}
                    onChange={(e) => setApprovedDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">المعتمد من جهة العميل</label>
                  <input
                    type="text"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    مسار أو رابط ملف الرسم (محلي / شبكة داخلية / Drive)
                  </label>
                  <button
                    type="button"
                    onClick={() => singleFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>اختيار ملف من الجهاز</span>
                  </button>
                  <input
                    ref={singleFileInputRef}
                    type="file"
                    className="hidden"
                    onChange={async (e) => {
                      const picked = e.target.files?.[0];
                      if (!picked) return;
                      const saved = await saveLocalFile(workspaceId, picked);
                      setFileUrl(saved.ref);
                      onNotify(
                        saved.persisted
                          ? `تم حفظ الملف (${saved.fileName}) محلياً على هذا الجهاز`
                          : `تم إرفاق الملف (${saved.fileName}) لهذه الجلسة فقط`
                      );
                      e.target.value = '';
                    }}
                  />
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="DWG-101.pdf  أو  \\Server\Drawings\...  أو  https://..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
                {isLocalFileRef(fileUrl) && (
                  <p className="text-[11px] text-emerald-700">
                    محفوظ محلياً على هذا الجهاز: <span className="font-mono font-semibold" dir="ltr">{formatStoredFileLabel(fileUrl)}</span>
                  </p>
                )}
                {folderFiles.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) setFileUrl(e.target.value);
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  >
                    <option value="">أو اختر من المجلد المرتبط ({folderFiles.length} ملف)...</option>
                    {folderFiles.map((f) => (
                      <option key={f.relativePath} value={f.relativePath}>
                        {f.relativePath}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {revisingDrawing && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">ملخص التعديل في الإصدار الجديد *</label>
                  <input
                    type="text"
                    required
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="مثال: اعتماد اللوحة بعد تعديل أبعاد التثبيت"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات هندسية</label>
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
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving || Boolean(existingForSelectedLineItem)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ الرسم'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyDrawing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  سجل إصدارات الرسم {historyDrawing.drawingCode}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  البند المرتبط: {historyDrawing.lineItemDescription}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDrawing(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-3">
              {loadingHistory ? (
                <p className="text-xs text-slate-500 text-center py-6">جاري التحميل...</p>
              ) : revisions.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">لا توجد إصدارات سابقة.</p>
              ) : (
                revisions.map((rev) => (
                  <div key={rev.id} className="border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-blue-700">{rev.revisionLabel}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-500">V{rev.versionNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800">
                          {DRAWING_STATUS_LABELS[rev.status]}
                        </span>
                      </div>
                      <span className="text-slate-500">بواسطة {rev.editedByName}</span>
                    </div>
                    <p className="text-slate-700">{rev.changeNote}</p>
                    <div className="text-[11px] text-slate-500 font-mono flex gap-4">
                      <span>إرسال: {rev.sentDate || '—'}</span>
                      <span>اعتماد: {rev.approvedDate || '—'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {previewDrawing && (
        <DrawingFilePreviewModal
          isOpen={true}
          onClose={() => setPreviewDrawing(null)}
          workspaceId={workspaceId}
          title={previewDrawing.title}
          code={previewDrawing.drawingCode}
          fileUrl={previewDrawing.fileUrl || ''}
          onRequestLinkFolder={handleLinkFolder}
        />
      )}
    </div>
  );
}
