import { useState } from 'react';
import { Printer, Settings2, X } from 'lucide-react';
import {
  INSPECTION_RESULT_LABELS,
  type InspectionReport,
  type Workspace,
} from '../types/erp';
import {
  PrintFooter,
  PrintHeader,
  PrintSettingsModal,
  resolvePrintSettings,
} from './PrintBrandChrome';

interface InspectionPrintModalProps {
  report: InspectionReport;
  workspace?: Workspace;
  canManagePrintSettings: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function formatSlashDate(iso?: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function InspectionPrintModal({
  report,
  workspace,
  canManagePrintSettings,
  onClose,
  onNotify,
}: InspectionPrintModalProps) {
  const brand = resolvePrintSettings(workspace?.printSettings);
  const [showBrandSettings, setShowBrandSettings] = useState(false);

  const totalOrdered = report.checklistItems.reduce((s, c) => s + (Number(c.orderedQty) || 0), 0);
  const totalInspected = report.checklistItems.reduce((s, c) => s + (Number(c.inspectedQty) || 0), 0);
  const totalAccepted = report.checklistItems.reduce((s, c) => s + (Number(c.acceptedQty) || 0), 0);
  const totalRejected = report.checklistItems.reduce((s, c) => s + (Number(c.rejectedQty) || 0), 0);

  const resultBadgeTextColor =
    report.result === 'passed'
      ? 'text-emerald-800 bg-emerald-50 border-emerald-300'
      : report.result === 'failed'
        ? 'text-rose-800 bg-rose-50 border-rose-300'
        : report.result === 'conditional'
          ? 'text-amber-800 bg-amber-50 border-amber-300'
          : 'text-slate-800 bg-slate-50 border-slate-300';

  return (
    <div
      dir="rtl"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto"
    >
      <div className="print-modal-card bg-slate-100 border border-slate-300 rounded-xl max-w-[230mm] w-full overflow-hidden shadow-2xl my-2">
        <div className="no-print bg-white px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-slate-900">
              معاينة طباعة محضر الفحص ({report.reportNumber})
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-blue-700 font-semibold">V{report.currentVersion}</span>
          </div>

          <div className="flex items-center gap-2">
            {canManagePrintSettings && workspace && (
              <button
                type="button"
                onClick={() => setShowBrandSettings(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>تخصيص الترويسة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة / حفظ PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="print-pages-stack p-5 flex flex-col items-center gap-6 bg-slate-200/70">
          <section className="print-page w-full max-w-[210mm] min-h-[282mm] bg-white border border-slate-300 p-7 flex flex-col justify-between shadow-sm">
            <div className="space-y-4">
              <PrintHeader settings={brand} />

              {/* Title + Form Code Strip */}
              <div className="flex items-center justify-between border-2 border-[#26317a] bg-slate-50 px-4 py-2.5">
                <div>
                  <h1 className="text-[18px] font-extrabold text-[#26317a]">
                    محضر فحص واختبار واستلام فني
                  </h1>
                  <p className="text-[10.5px] font-mono text-slate-600 uppercase tracking-wide mt-0.5">
                    QUALITY INSPECTION &amp; ACCEPTANCE REPORT
                  </p>
                </div>
                <div dir="ltr" className="text-left font-mono text-[11px] leading-snug text-slate-800">
                  <div>
                    <strong>Report No:</strong> {report.reportNumber}
                  </div>
                  <div>
                    <strong>Revision:</strong> V{report.currentVersion} · <strong>Form:</strong> ME-QC-401
                  </div>
                </div>
              </div>

              {/* Reference Metadata Grid */}
              <table className="w-full border-collapse border border-slate-800 text-[12px]">
                <tbody>
                  <tr>
                    <td className="w-32 bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      العميل / الجهة
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900">
                      {report.customerName}
                    </td>
                    <td className="w-32 bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      رقم أمر البيع
                    </td>
                    <td className="w-40 border border-slate-800 px-3 py-1.5 font-mono font-bold text-blue-900">
                      {report.orderNumber}
                    </td>
                  </tr>
                  <tr>
                    <td className="bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      المشروع
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-semibold text-slate-900">
                      {report.projectName}
                    </td>
                    <td className="bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      تاريخ الفحص
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-mono tabular-nums">
                      {formatSlashDate(report.inspectionDate)}
                    </td>
                  </tr>
                  <tr>
                    <td className="bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      مهندس الفحص
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-semibold text-slate-900">
                      {report.inspectorName}
                    </td>
                    <td className="bg-slate-100 border border-slate-800 px-3 py-1.5 font-bold text-slate-800">
                      النتيجة الإجمالية
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5">
                      <span className={`inline-block px-2 py-0.5 border text-[11px] font-extrabold ${resultBadgeTextColor}`}>
                        {INSPECTION_RESULT_LABELS[report.result]}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Checklist Table */}
              <table className="w-full border-collapse border-2 border-slate-900 text-[11.5px]">
                <thead>
                  <tr className="bg-[#26317a] text-white font-bold">
                    <th className="border border-slate-800 py-2 px-2 w-10 text-center">م</th>
                    <th className="border border-slate-800 py-2 px-3 text-right">بيان الصنف / البند المفحوص</th>
                    <th className="border border-slate-800 py-2 px-2 w-20 text-center">المطلوب</th>
                    <th className="border border-slate-800 py-2 px-2 w-20 text-center">المفحوص</th>
                    <th className="border border-slate-800 py-2 px-2 w-20 text-center">المقبول</th>
                    <th className="border border-slate-800 py-2 px-2 w-20 text-center">المرفوض</th>
                    <th className="border border-slate-800 py-2 px-2 w-24 text-center">حالة البند</th>
                    <th className="border border-slate-800 py-2 px-2 text-right">ملاحظات الفحص</th>
                  </tr>
                </thead>
                <tbody>
                  {report.checklistItems.map((it, idx) => {
                    const rowStatusLabel =
                      it.status === 'passed' ? 'مقبول' : it.status === 'failed' ? 'مرفوض' : 'قيد الفحص';
                    return (
                      <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-mono font-bold">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-3 font-semibold text-slate-900">
                          {it.itemName}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-mono tabular-nums">
                          {it.orderedQty}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-mono tabular-nums">
                          {it.inspectedQty}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-mono font-bold text-emerald-800 tabular-nums">
                          {it.acceptedQty}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-mono font-bold text-rose-800 tabular-nums">
                          {it.rejectedQty}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-center font-bold">
                          {rowStatusLabel}
                        </td>
                        <td className="border border-slate-800 py-1.5 px-2 text-slate-700">
                          {it.remarks || '—'}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-100 font-extrabold text-slate-900">
                    <td colSpan={2} className="border border-slate-800 py-2 px-3 text-center">
                      الإجمالي ({report.checklistItems.length} بنود)
                    </td>
                    <td className="border border-slate-800 py-2 px-2 text-center font-mono tabular-nums">
                      {totalOrdered}
                    </td>
                    <td className="border border-slate-800 py-2 px-2 text-center font-mono tabular-nums">
                      {totalInspected}
                    </td>
                    <td className="border border-slate-800 py-2 px-2 text-center font-mono text-emerald-800 tabular-nums">
                      {totalAccepted}
                    </td>
                    <td className="border border-slate-800 py-2 px-2 text-center font-mono text-rose-800 tabular-nums">
                      {totalRejected}
                    </td>
                    <td colSpan={2} className="border border-slate-800 py-2 px-3 text-center font-mono">
                      النتيجة: {INSPECTION_RESULT_LABELS[report.result]}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Notes Box */}
              <div className="border border-slate-800 p-3 text-[11.5px] bg-slate-50/50 min-h-[56px]">
                <p className="font-bold text-slate-900 mb-1">التوصيات وملاحظات الفحص والاختبار:</p>
                <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {report.notes || 'لا توجد ملاحظات إضافية — تمت المراجعة وفقاً للمواصفات الفنية والرسومات المعتمدة.'}
                </p>
              </div>

              {/* Signatures + Company Stamp */}
              <div className="grid grid-cols-3 gap-4 pt-6 text-[11.5px]">
                <div className="border border-slate-400 p-3 min-h-[88px] flex flex-col justify-between">
                  <p className="font-bold text-slate-800 text-center">مهندس الجودة والفحص</p>
                  <div className="border-t border-dashed border-slate-400 pt-1.5 text-center text-slate-700">
                    {report.inspectorName}
                  </div>
                </div>
                <div className="border border-slate-400 p-3 min-h-[88px] flex flex-col justify-between">
                  <p className="font-bold text-slate-800 text-center">ممثل العميل / الاستشاري</p>
                  <div className="border-t border-dashed border-slate-400 pt-1.5 text-center text-slate-500">
                    الاسم والتوقيع: ......................
                  </div>
                </div>
                <div className="border border-slate-400 p-3 min-h-[88px] flex flex-col items-center justify-center text-center">
                  <div className="w-24 h-12 border-2 border-dashed border-[#26317a]/60 rounded flex items-center justify-center text-[10px] font-bold text-[#26317a]">
                    {brand.stampLabel}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">اعتماد وختم الشركة</p>
                </div>
              </div>
            </div>

            <PrintFooter settings={brand} />
          </section>
        </div>
      </div>

      {showBrandSettings && workspace && (
        <PrintSettingsModal
          workspaceId={workspace.id}
          currentSettings={workspace.printSettings}
          onSaved={() => onNotify('تم تحديث بيانات الترويسة ونماذج الطباعة')}
          onClose={() => setShowBrandSettings(false)}
        />
      )}
    </div>
  );
}
