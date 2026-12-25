import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Copy, ExternalLink, Eye, FolderOpen, History, PenTool, Plus, Upload, X } from 'lucide-react';
import {
  DRAWING_STATUS_LABELS,
  todayISO,
  type DrawingRevision,
  type DrawingStatus,
  type EngineeringDrawing,
  type LineItem,
  type Quotation,
  type SalesOrder,
} from '../types/erp';
import {
  createDrawing,
  createDrawingRevision,
  fetchDrawingRevisions,
} from '../lib/erpService';
import {
  copyTextToClipboard,
  formatStoredFileLabel,
  getLinkedFolderStatus,
  isLocalFileRef,
  isPdfPathOrUrl,
  openSavedFileInNewTab,
  saveLocalFile,
  subscribeLocalFolderChange,
  type FolderFileEntry,
} from '../lib/localDrawingsFolder';
import { DrawingFilePreviewModal } from './DrawingFilePreviewModal';

interface LineItemDrawingIndicatorProps {
  drawing: EngineeringDrawing | undefined;
  canManageDrawings: boolean;
  onClick: () => void;
}

export function LineItemDrawingIndicator({
  drawing,
  canManageDrawings,
  onClick,
}: LineItemDrawingIndicatorProps) {
  if (!drawing) {
    if (canManageDrawings) {
      return (
        <button
          type="button"
          onClick={onClick}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200/80 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3 h-3" />
          <span>ربط رسم</span>
        </button>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
        <span>بدون رسم</span>
      </span>
    );
  }

  const dotClass =
    drawing.status === 'approved'
      ? 'bg-emerald-600'
      : drawing.status === 'sent'
      ? 'bg-blue-600'
      : drawing.status === 'revision_needed'
      ? 'bg-rose-600'
      : 'bg-slate-400';

  const textClass =
    drawing.status === 'approved'
      ? 'text-emerald-700'
      : drawing.status === 'sent'
      ? 'text-blue-700'
      : drawing.status === 'revision_needed'
      ? 'text-rose-700'
      : 'text-slate-600';

  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-1.5 text-right px-2 py-1 rounded-md border border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
      title="فتح تفاصيل الرسم الهندسي وسجل الإصدارات"
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
      <span className="font-mono text-[11px] font-semibold text-slate-900 group-hover:text-blue-700">
        {drawing.drawingCode}
      </span>
      <span className="text-slate-300">·</span>
      <span className="font-mono text-[11px] font-semibold text-blue-700">{drawing.revision}</span>
      <span className="text-slate-300">·</span>
      <span className={`text-[11px] font-medium ${textClass}`}>
        {DRAWING_STATUS_LABELS[drawing.status]}
      </span>
    </button>
  );
}

interface QuickDrawingModalProps {
  workspaceId: string;
  user: User;
  drawing: EngineeringDrawing | null;
  quotation?: Quotation;
  order?: SalesOrder;
  lineItem: LineItem;
  drawingsCount: number;
  canManageDrawings: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function QuickDrawingModal({
  workspaceId,
  user,
  drawing,
  quotation,
  order,
  lineItem,
  drawingsCount,
  canManageDrawings,
  onClose,
  onNotify,
}: QuickDrawingModalProps) {
  const isEditing = Boolean(drawing);
  const nextLetter = drawing
    ? String.fromCharCode(65 + Math.min(25, drawing.currentVersion || 1))
    : 'A';

  const [drawingCode, setDrawingCode] = useState(
    drawing?.drawingCode || `DWG-${String(drawingsCount + 1).padStart(3, '0')}`
  );
  const [title, setTitle] = useState(drawing?.title || lineItem.description.slice(0, 120));
  const [revision, setRevision] = useState(drawing ? `Rev ${nextLetter}` : 'Rev A');
  const [status, setStatus] = useState<DrawingStatus>(drawing?.status || 'sent');
  const [sentDate, setSentDate] = useState(drawing?.sentDate || todayISO());
  const [approvedDate, setApprovedDate] = useState(drawing?.approvedDate || '');
  const [approvedBy, setApprovedBy] = useState(drawing?.approvedBy || '');
  const [fileUrl, setFileUrl] = useState(drawing?.fileUrl || '');
  const [changeNote, setChangeNote] = useState('');
  const [notes, setNotes] = useState(drawing?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [revisions, setRevisions] = useState<DrawingRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [folderFiles, setFolderFiles] = useState<FolderFileEntry[]>([]);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [showFolderPick, setShowFolderPick] = useState(false);
  const singleFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const syncFolder = () => {
      getLinkedFolderStatus(workspaceId).then(({ state, files }) => {
        if (!active) return;
        setFolderName(state?.folderName || null);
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

  useEffect(() => {
    if (!drawing) return;
    let active = true;
    setLoadingRevisions(true);
    fetchDrawingRevisions(workspaceId, drawing.id)
      .then((list) => {
        if (active) setRevisions(list);
      })
      .finally(() => {
        if (active) setLoadingRevisions(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, drawing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageDrawings) return;
    if (!drawingCode.trim() || !title.trim() || !revision.trim()) {
      setError('يرجى إدخال كود اللوحة وعنوان الرسم ورقم المراجعة.');
      return;
    }
    if (drawing && !changeNote.trim()) {
      setError('يرجى كتابة سبب التعديل أو تحديث الحالة للإصدار الجديد.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (drawing) {
        await createDrawingRevision(workspaceId, user, drawing, {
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
        onNotify(`تم حفظ الإصدار ${revision} للرسم ${drawingCode}`);
      } else {
        await createDrawing(workspaceId, user, {
          quotation,
          order,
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
        onNotify(`تم ربط الرسم ${drawingCode} بالبند بنجاح`);
      }
      onClose();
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

  const parentRefLabel = [
    order?.orderNumber || drawing?.orderNumber,
    quotation?.quoteNumber || drawing?.quoteNumber,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <PenTool className="w-3.5 h-3.5 text-blue-700" />
              <span className="font-mono font-semibold text-blue-700">{parentRefLabel}</span>
              {drawing && (
                <>
                  <span>·</span>
                  <span className="font-mono font-bold text-slate-900">
                    {drawing.drawingCode} ({drawing.revision})
                  </span>
                  <span>·</span>
                  <span>النسخة V{drawing.currentVersion}</span>
                </>
              )}
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {isEditing ? 'معاينة وتحديث الرسم الهندسي المرتبط بالبند' : 'ربط رسم هندسي جديد بالبند'}
            </h3>
            <p className="text-xs text-slate-600">
              البند المرتبط:{' '}
              <strong className="text-slate-900">{lineItem.description}</strong> ({lineItem.quantity}{' '}
              {lineItem.unit})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Form / Details Column */}
          <div className={isEditing ? 'lg:col-span-3 space-y-4' : 'lg:col-span-5 space-y-4'}>
            {drawing && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">الحالة الحالية للرسم:</span>
                  <span className="font-bold text-slate-900">
                    {DRAWING_STATUS_LABELS[drawing.status]}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 font-mono tabular-nums">
                  <span>تاريخ الإرسال: {drawing.sentDate || '—'}</span>
                  <span>تاريخ الاعتماد: {drawing.approvedDate || '—'}</span>
                </div>
                {drawing.fileUrl && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await openSavedFileInNewTab(workspaceId, drawing.fileUrl || '');
                        if (res.status === 'fallback_modal') {
                          setPreviewOpen(true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isPdfPathOrUrl(drawing.fileUrl) ? 'فتح PDF في تاب جديدة' : 'فتح الملف'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>معاينة</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(formatStoredFileLabel(drawing.fileUrl));
                        if (ok) onNotify('تم نسخ اسم/مسار ملف الرسم');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>نسخ المسار</span>
                    </button>
                    <span className="text-[11px] font-mono text-slate-500 truncate max-w-xs" dir="ltr">
                      {formatStoredFileLabel(drawing.fileUrl)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {!canManageDrawings ? (
              <div className="border border-slate-200 rounded-lg p-4 text-xs text-slate-600 space-y-2">
                {drawing ? (
                  <>
                    <p>
                      <strong className="text-slate-900">عنوان الرسم:</strong> {drawing.title}
                    </p>
                    {drawing.approvedBy && (
                      <p>
                        <strong className="text-slate-900">المعتمد:</strong> {drawing.approvedBy}
                      </p>
                    )}
                    {drawing.notes && (
                      <p>
                        <strong className="text-slate-900">ملاحظات هندسية:</strong> {drawing.notes}
                      </p>
                    )}
                    <p className="text-slate-400 pt-1">
                      تحديث الحالة أو إصدار مراجعة جديدة متاح لحسابات المكتب الفني والإدارة فقط.
                    </p>
                  </>
                ) : (
                  <p>
                    إضافة وربط الرسومات الهندسية بالبنود متاح لحسابات المكتب الفني والإدارة فقط.
                  </p>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {error && (
                  <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                    {error}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">كود اللوحة *</label>
                    <input
                      type="text"
                      value={drawingCode}
                      onChange={(e) => setDrawingCode(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {isEditing ? 'المراجعة الجديدة (Rev) *' : 'رقم المراجعة (Rev) *'}
                    </label>
                    <input
                      type="text"
                      value={revision}
                      onChange={(e) => setRevision(e.target.value)}
                      placeholder="Rev A"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الحالة</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as DrawingStatus)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الإرسال</label>
                    <input
                      type="date"
                      value={sentDate}
                      onChange={(e) => setSentDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الاعتماد</label>
                    <input
                      type="date"
                      value={approvedDate}
                      onChange={(e) => setApprovedDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">المعتمد من جهة العميل</label>
                    <input
                      type="text"
                      value={approvedBy}
                      onChange={(e) => setApprovedBy(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-slate-700">
                      مسار أو رابط ملف الرسم (مجلد محلي / شبكة داخلية / رابط PDF أو CAD)
                    </label>
                    <div className="flex items-center gap-2">
                      {folderFiles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowFolderPick((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>اختيار من ({folderName})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => singleFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 hover:underline cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>إرفاق ملف من الجهاز</span>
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
                              ? `تم حفظ الملف (${saved.fileName}) محلياً على هذا الجهاز وسيظل متاحاً للفتح`
                              : `تم إرفاق الملف (${saved.fileName}) لهذه الجلسة فقط`
                          );
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    value={fileUrl}
                    onChange={(e) => setFileUrl(e.target.value)}
                    placeholder="DWG-101.pdf  أو  \\Server\Drawings\...  أو  https://..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                  {isLocalFileRef(fileUrl) && (
                    <p className="text-[11px] text-emerald-700">
                      محفوظ محلياً على هذا الجهاز: <span className="font-mono font-semibold" dir="ltr">{formatStoredFileLabel(fileUrl)}</span>
                    </p>
                  )}
                  {showFolderPick && folderFiles.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setFileUrl(e.target.value);
                        setShowFolderPick(false);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                    >
                      <option value="">اختر ملفاً من المجلد المرتبط ({folderFiles.length})...</option>
                      {folderFiles.map((f) => (
                        <option key={f.relativePath} value={f.relativePath}>
                          {f.relativePath}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {isEditing && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1">
                      سبب التعديل / ملاحظة الإصدار {revision} *
                    </label>
                    <input
                      type="text"
                      required
                      value={changeNote}
                      onChange={(e) => setChangeNote(e.target.value)}
                      placeholder="مثال: اعتماد اللوحة النهائية بعد مراجعة الاستشاري"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات هندسية</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {saving
                      ? 'جاري الحفظ...'
                      : isEditing
                      ? `حفظ الإصدار ${revision}`
                      : 'ربط وحفظ الرسم'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Revision History Column (shown when editing/viewing existing drawing) */}
          {isEditing && (
            <div className="lg:col-span-2 border-t lg:border-t-0 lg:border-r border-slate-200 pt-4 lg:pt-0 lg:pr-5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <History className="w-4 h-4 text-blue-700" />
                <span>سجل إصدارات الرسم ({revisions.length})</span>
              </div>
              {loadingRevisions ? (
                <p className="text-xs text-slate-500 py-4">جاري تحميل الإصدارات...</p>
              ) : revisions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">لا توجد إصدارات مسجلة.</p>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pl-1">
                  {revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs bg-slate-50/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-blue-700">
                            {rev.revisionLabel}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-500">V{rev.versionNumber}</span>
                        </div>
                        <span className="font-semibold text-slate-800">
                          {DRAWING_STATUS_LABELS[rev.status]}
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{rev.changeNote}</p>
                      <div className="text-[11px] text-slate-500 flex flex-wrap justify-between gap-1 pt-0.5">
                        <span>{rev.editedByName}</span>
                        <span className="font-mono tabular-nums">
                          {rev.approvedDate
                            ? `اعتماد ${rev.approvedDate}`
                            : rev.sentDate
                            ? `إرسال ${rev.sentDate}`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {drawing?.fileUrl && (
        <DrawingFilePreviewModal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          workspaceId={workspaceId}
          title={drawing.title}
          code={drawing.drawingCode}
          fileUrl={drawing.fileUrl}
        />
      )}
    </div>
  );
}
