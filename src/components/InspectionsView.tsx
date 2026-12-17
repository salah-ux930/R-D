import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ClipboardCheck,
  History,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  INSPECTION_RESULT_LABELS,
  todayISO,
  type ChecklistItem,
  type InspectionReport,
  type InspectionResult,
  type InspectionRevision,
  type SalesOrder,
} from '../types/erp';
import {
  createInspectionReport,
  createInspectionRevision,
  deleteInspectionReport,
  fetchInspectionRevisions,
} from '../lib/erpService';

interface InspectionsViewProps {
  workspaceId: string;
  user: User;
  inspections: InspectionReport[];
  orders: SalesOrder[];
  searchQuery: string;
  canManageInspections: boolean;
  canDelete: boolean;
  onOpenOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

export function InspectionsView({
  workspaceId,
  user,
  inspections,
  orders,
  searchQuery,
  canManageInspections,
  canDelete,
  onOpenOrder,
  onNotify,
}: InspectionsViewProps) {
  const [resultFilter, setResultFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [revisingReport, setRevisingReport] = useState<InspectionReport | null>(null);
  const [historyReport, setHistoryReport] = useState<InspectionReport | null>(null);
  const [printReport, setPrintReport] = useState<InspectionReport | null>(null);
  const [revisions, setRevisions] = useState<InspectionRevision[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [salesOrderId, setSalesOrderId] = useState('');
  const [reportNumber, setReportNumber] = useState('');
  const [inspectorName, setInspectorName] = useState('');
  const [inspectionDate, setInspectionDate] = useState(todayISO());
  const [result, setResult] = useState<InspectionResult>('passed');
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = inspections.filter((r) => {
    if (resultFilter !== 'all' && r.result !== resultFilter) return false;
    const sq = searchQuery.trim().toLowerCase();
    if (!sq) return true;
    return (
      r.reportNumber.toLowerCase().includes(sq) ||
      r.orderNumber.toLowerCase().includes(sq) ||
      r.customerName.toLowerCase().includes(sq) ||
      r.inspectorName.toLowerCase().includes(sq)
    );
  });

  const handleOrderSelect = (oid: string) => {
    setSalesOrderId(oid);
    const ord = orders.find((o) => o.id === oid);
    if (ord) {
      setChecklistItems(
        ord.items.map((it, idx) => ({
          id: `chk_${idx + 1}`,
          itemName: it.description,
          orderedQty: it.quantity,
          inspectedQty: it.quantity,
          acceptedQty: it.quantity,
          rejectedQty: 0,
          status: 'passed',
          remarks: '',
        }))
      );
    }
  };

  const openCreate = () => {
    setRevisingReport(null);
    setReportNumber(`INS-${new Date().getFullYear()}-${String(inspections.length + 1).padStart(3, '0')}`);
    setInspectorName(user.displayName || '');
    setInspectionDate(todayISO());
    setResult('passed');
    setAttachmentUrl('');
    setChangeNote('');
    setNotes('');
    setError(null);
    if (orders[0]) {
      handleOrderSelect(orders[0].id);
    } else {
      setSalesOrderId('');
      setChecklistItems([
        {
          id: 'chk_1',
          itemName: '',
          orderedQty: 1,
          inspectedQty: 1,
          acceptedQty: 1,
          rejectedQty: 0,
          status: 'pending',
          remarks: '',
        },
      ]);
    }
    setShowModal(true);
  };

  const openRevise = (rep: InspectionReport) => {
    setRevisingReport(rep);
    setSalesOrderId(rep.salesOrderId);
    setReportNumber(rep.reportNumber);
    setInspectorName(rep.inspectorName);
    setInspectionDate(rep.inspectionDate);
    setResult(rep.result);
    setChecklistItems(rep.checklistItems.map((c) => ({ ...c })));
    setAttachmentUrl(rep.attachmentUrl || '');
    setChangeNote('');
    setNotes(rep.notes || '');
    setError(null);
    setShowModal(true);
  };

  const updateChecklistRow = (idx: number, patch: Partial<ChecklistItem>) => {
    setChecklistItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const addChecklistRow = () => {
    setChecklistItems((prev) => [
      ...prev,
      {
        id: `chk_${Date.now()}_${prev.length + 1}`,
        itemName: '',
        orderedQty: 1,
        inspectedQty: 1,
        acceptedQty: 1,
        rejectedQty: 0,
        status: 'pending',
        remarks: '',
      },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportNumber.trim() || !inspectorName.trim()) {
      setError('يرجى إدخال رقم محضر الفحص واسم الفاحص.');
      return;
    }
    if (revisingReport && !changeNote.trim()) {
      setError('يرجى كتابة سبب التعديل للإصدار الجديد.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (revisingReport) {
        await createInspectionRevision(workspaceId, user, revisingReport, {
          inspectorName,
          inspectionDate,
          result,
          checklistItems,
          attachmentUrl,
          notes,
          changeNote,
        });
        onNotify(`تم حفظ الإصدار V${revisingReport.currentVersion + 1} من محضر الفحص`);
      } else {
        const ord = orders.find((o) => o.id === salesOrderId);
        if (!ord) {
          setError('يرجى اختيار أمر البيع المرتبط.');
          setSaving(false);
          return;
        }
        await createInspectionReport(workspaceId, user, {
          order: ord,
          reportNumber,
          inspectorName,
          inspectionDate,
          result,
          checklistItems,
          attachmentUrl,
          notes,
        });
        onNotify('تم إنشاء محضر الفحص بنجاح');
      }
      setShowModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ محضر الفحص');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenHistory = async (rep: InspectionReport) => {
    setHistoryReport(rep);
    setLoadingHistory(true);
    try {
      const list = await fetchInspectionRevisions(workspaceId, rep.id);
      setRevisions(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteInspectionReport(workspaceId, id);
    onNotify('تم حذف محضر الفحص');
  };

  return (
    <div className="space-y-4">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'passed', label: 'مقبول' },
            { id: 'conditional', label: 'بشروط' },
            { id: 'pending', label: 'قيد الفحص' },
            { id: 'failed', label: 'مرفوض' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setResultFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                resultFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canManageInspections && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>محضر فحص جديد</span>
          </button>
        )}
      </div>

      <div className="no-print bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">لا توجد محاضر فحص مطابقة</p>
            <p className="text-xs text-slate-500 mt-1">
              أنشئ محضر فحص لأمر بيع لتوثيق الكميات المقبولة والمرفوضة وإصداراتها.
            </p>
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">رقم المحضر والإصدار</th>
                <th className="py-3 px-4 font-semibold">أمر البيع والعميل</th>
                <th className="py-3 px-4 font-semibold">الفاحص والتاريخ</th>
                <th className="py-3 px-4 font-semibold">ملخص البنود</th>
                <th className="py-3 px-4 font-semibold">النتيجة</th>
                <th className="py-3 px-4 font-semibold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((rep) => {
                const totalAcc = rep.checklistItems.reduce((s, c) => s + c.acceptedQty, 0);
                const totalRej = rep.checklistItems.reduce((s, c) => s + c.rejectedQty, 0);
                const resColor =
                  rep.result === 'passed'
                    ? 'text-emerald-700'
                    : rep.result === 'failed'
                    ? 'text-rose-700'
                    : rep.result === 'conditional'
                    ? 'text-amber-700'
                    : 'text-slate-600';

                return (
                  <tr key={rep.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span className="font-mono font-semibold text-slate-900">{rep.reportNumber}</span>
                      <span className="font-mono text-[11px] text-blue-700 mr-2">
                        V{rep.currentVersion}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(rep.salesOrderId)}
                        className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        {rep.orderNumber}
                      </button>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {rep.customerName} · {rep.projectName}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{rep.inspectorName}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {rep.inspectionDate}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                      مقبول: <span className="text-emerald-700 font-semibold">{totalAcc}</span> · مرفوض:{' '}
                      <span className="text-rose-700 font-semibold">{totalRej}</span>
                    </td>
                    <td className={`py-3 px-4 font-semibold ${resColor}`}>
                      {INSPECTION_RESULT_LABELS[rep.result]}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPrintReport(rep)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                          title="معاينة وطباعة المحضر"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenHistory(rep)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="سجل إصدارات المحضر"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canManageInspections && (
                          <button
                            type="button"
                            onClick={() => openRevise(rep)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            title="تعديل وإصدار نسخة جديدة"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(rep.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="حذف المحضر"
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

      {/* Create / Revise Inspection Modal */}
      {showModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {revisingReport
                  ? `تعديل محضر الفحص ${revisingReport.reportNumber} — الإصدار V${revisingReport.currentVersion + 1}`
                  : 'إنشاء محضر فحص جديد'}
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

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رقم المحضر *</label>
                  <input
                    type="text"
                    disabled={Boolean(revisingReport)}
                    value={reportNumber}
                    onChange={(e) => setReportNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono disabled:bg-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>
                {!revisingReport && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">أمر البيع *</label>
                    <select
                      value={salesOrderId}
                      onChange={(e) => handleOrderSelect(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="">اختر أمر البيع...</option>
                      {orders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber} — {o.customerName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">اسم الفاحص *</label>
                  <input
                    type="text"
                    value={inspectorName}
                    onChange={(e) => setInspectorName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ الفحص</label>
                  <input
                    type="date"
                    value={inspectionDate}
                    onChange={(e) => setInspectionDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">نتيجة الفحص الإجمالية</label>
                  <select
                    value={result}
                    onChange={(e) => setResult(e.target.value as InspectionResult)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="pending">قيد الفحص</option>
                    <option value="passed">مقبول بالكامل</option>
                    <option value="conditional">مقبول بشروط</option>
                    <option value="failed">مرفوض</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">رابط مرفق الفحص (اختياري)</label>
                  <input
                    type="url"
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">بنود وكميات الفحص</label>
                  <button
                    type="button"
                    onClick={addChecklistRow}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة بند فحص</span>
                  </button>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-2">اسم الصنف / البند</th>
                        <th className="py-2 px-2 w-20">المطلوب</th>
                        <th className="py-2 px-2 w-20">المفحوص</th>
                        <th className="py-2 px-2 w-20">المقبول</th>
                        <th className="py-2 px-2 w-20">المرفوض</th>
                        <th className="py-2 px-2 w-28">حالة البند</th>
                        <th className="py-2 px-2">ملاحظة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {checklistItems.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.itemName}
                              onChange={(e) => updateChecklistRow(idx, { itemName: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              value={row.orderedQty}
                              onChange={(e) => updateChecklistRow(idx, { orderedQty: Number(e.target.value) })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              value={row.inspectedQty}
                              onChange={(e) => updateChecklistRow(idx, { inspectedQty: Number(e.target.value) })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              value={row.acceptedQty}
                              onChange={(e) => updateChecklistRow(idx, { acceptedQty: Number(e.target.value) })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono tabular-nums text-emerald-700"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min="0"
                              value={row.rejectedQty}
                              onChange={(e) => updateChecklistRow(idx, { rejectedQty: Number(e.target.value) })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono tabular-nums text-rose-700"
                            />
                          </td>
                          <td className="p-1.5">
                            <select
                              value={row.status}
                              onChange={(e) =>
                                updateChecklistRow(idx, {
                                  status: e.target.value as 'passed' | 'failed' | 'pending',
                                })
                              }
                              className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded"
                            >
                              <option value="passed">مقبول</option>
                              <option value="pending">قيد الفحص</option>
                              <option value="failed">مرفوض</option>
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.remarks || ''}
                              onChange={(e) => updateChecklistRow(idx, { remarks: e.target.value })}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {revisingReport && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    سبب التعديل في الإصدار V{revisingReport.currentVersion + 1} *
                  </label>
                  <input
                    type="text"
                    required
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="مثال: إعادة الفحص بعد معالجة ملاحظات اللحام"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات عامة</label>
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
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ محضر الفحص'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspection Revisions History Modal */}
      {historyReport && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                سجل إصدارات محضر الفحص {historyReport.reportNumber}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryReport(null)}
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
                        <span className="font-mono font-bold text-blue-700">الإصدار V{rev.versionNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800">
                          {INSPECTION_RESULT_LABELS[rev.result]}
                        </span>
                      </div>
                      <span className="text-slate-500">
                        الفاحص: {rev.inspectorName} · المعدّل: {rev.editedByName}
                      </span>
                    </div>
                    <p className="text-slate-700">{rev.changeNote}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Report Preview Modal */}
      {printReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-8 space-y-6">
            <div className="no-print flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">معاينة طباعة محضر الفحص</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة المحضر</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintReport(null)}
                  className="px-3 py-2 text-xs text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>

            <div className="space-y-6 text-right">
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">محضر فحص واستلام فني</h2>
                  <p className="text-xs text-slate-600 mt-1">
                    رقم المحضر: <span className="font-mono font-bold">{printReport.reportNumber}</span> · الإصدار:{' '}
                    <span className="font-mono font-bold">V{printReport.currentVersion}</span>
                  </p>
                </div>
                <div className="text-left text-xs text-slate-600">
                  <p>تاريخ الفحص: <span className="font-mono">{printReport.inspectionDate}</span></p>
                  <p className="mt-1">النتيجة: <strong className="text-slate-900">{INSPECTION_RESULT_LABELS[printReport.result]}</strong></p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div><span className="text-slate-500">العميل:</span> <strong>{printReport.customerName}</strong></div>
                <div><span className="text-slate-500">رقم أمر البيع:</span> <strong className="font-mono">{printReport.orderNumber}</strong></div>
                <div><span className="text-slate-500">المشروع:</span> <strong>{printReport.projectName}</strong></div>
                <div><span className="text-slate-500">مهندس الفحص:</span> <strong>{printReport.inspectorName}</strong></div>
              </div>

              <table className="w-full text-right text-xs border border-slate-300">
                <thead className="bg-slate-100 border-b border-slate-300">
                  <tr>
                    <th className="py-2 px-3 border-l border-slate-300">البند / الصنف</th>
                    <th className="py-2 px-3 border-l border-slate-300">المطلوب</th>
                    <th className="py-2 px-3 border-l border-slate-300">المفحوص</th>
                    <th className="py-2 px-3 border-l border-slate-300">المقبول</th>
                    <th className="py-2 px-3 border-l border-slate-300">المرفوض</th>
                    <th className="py-2 px-3">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {printReport.checklistItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3 border-l border-slate-200 font-medium">{it.itemName}</td>
                      <td className="py-2 px-3 border-l border-slate-200 font-mono tabular-nums">{it.orderedQty}</td>
                      <td className="py-2 px-3 border-l border-slate-200 font-mono tabular-nums">{it.inspectedQty}</td>
                      <td className="py-2 px-3 border-l border-slate-200 font-mono tabular-nums">{it.acceptedQty}</td>
                      <td className="py-2 px-3 border-l border-slate-200 font-mono tabular-nums">{it.rejectedQty}</td>
                      <td className="py-2 px-3">{it.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {printReport.notes && (
                <div className="text-xs text-slate-700 border border-slate-200 rounded-lg p-3">
                  <strong>ملاحظات الفحص:</strong> {printReport.notes}
                </div>
              )}

              <div className="grid grid-cols-2 gap-8 pt-8 text-xs text-slate-700">
                <div className="border-t border-slate-300 pt-2">توقيع مهندس الفحص والجودة: {printReport.inspectorName}</div>
                <div className="border-t border-slate-300 pt-2">اعتماد ممثل العميل / الاستشاري:</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
