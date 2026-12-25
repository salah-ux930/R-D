import { useState } from 'react';
import { Printer, Settings2, X } from 'lucide-react';
import {
  INSPECTION_RESULT_LABELS,
  type InspectionReport,
  type PrintPaperMode,
  type Workspace,
} from '../types/erp';
import {
  PrintFooter,
  PrintHeader,
  PrintPaperModeToolbarControls,
  PrintSettingsModal,
  PrintStamp,
  PrintWatermark,
  resolveDocPrintSettings,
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
  const insCfg = resolveDocPrintSettings(workspace?.printSettings, 'inspection');
  const brand = insCfg.brand;
  const [paperMode, setPaperMode] = useState<PrintPaperMode>(insCfg.paperMode);
  const [topMm, setTopMm] = useState<number>(insCfg.topMm);
  const [bottomMm, setBottomMm] = useState<number>(insCfg.bottomMm);
  const [includeStamp, setIncludeStamp] = useState(insCfg.showStamp);
  const [showBrandSettings, setShowBrandSettings] = useState(false);

  const isColored = paperMode === 'colored';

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
        <div className="no-print bg-white px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-900">
              معاينة طباعة محضر الفحص ({report.reportNumber})
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-[#2d3194] font-semibold">V{report.currentVersion}</span>
            <PrintPaperModeToolbarControls
              paperMode={paperMode}
              onPaperModeChange={setPaperMode}
              topMm={topMm}
              bottomMm={bottomMm}
              onTopMmChange={setTopMm}
              onBottomMmChange={setBottomMm}
            />
          </div>

          <div className="flex items-center gap-2">
            {canManagePrintSettings && workspace && (
              <button
                type="button"
                onClick={() => setShowBrandSettings(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>تخصيص الترويسة والهوامش</span>
              </button>
            )}
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={includeStamp}
                onChange={(e) => setIncludeStamp(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>إظهار الختم</span>
            </label>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2d3194] rounded-lg hover:bg-[#23277a] cursor-pointer whitespace-nowrap shrink-0"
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
          <section
            style={insCfg.pageStyle}
            className="print-page relative w-full max-w-[210mm] min-h-[296mm] bg-white border border-slate-300 flex flex-col justify-between shadow-sm overflow-hidden"
          >
            <PrintWatermark paperMode={paperMode} settings={brand} />
            <PrintHeader settings={brand} paperMode={paperMode} topMm={topMm} />

            <div className="relative z-10 flex-1 px-7 py-3 space-y-4">
              {/* Title + Form Code Strip */}
              <div
                className={`flex items-center justify-between border-2 px-4 py-2.5 ${
                  isColored
                    ? 'border-[#2d3194] bg-[#f3f0ea]/90'
                    : 'border-slate-900 bg-slate-50'
                }`}
              >
                <div>
                  <h1
                    style={insCfg.headingStyle}
                    className={`font-extrabold ${
                      isColored ? 'text-[#2d3194]' : 'text-slate-900'
                    }`}
                  >
                    {insCfg.title}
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
                    <strong>Revision:</strong> V{report.currentVersion} · <strong>Form:</strong>{' '}
                    {insCfg.formCode}
                  </div>
                </div>
              </div>

              {/* Reference Metadata Grid */}
              <table
                style={insCfg.tableStyle}
                className="w-full border-collapse border border-slate-800"
              >
                <tbody>
                  <tr>
                    <td
                      className={`w-32 border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      العميل / الجهة
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900">
                      {report.customerName}
                    </td>
                    <td
                      className={`w-32 border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      رقم أمر البيع
                    </td>
                    <td className="w-40 border border-slate-800 px-3 py-1.5 font-mono font-bold text-[#2d3194]">
                      {report.orderNumber}
                    </td>
                  </tr>
                  <tr>
                    <td
                      className={`border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      المشروع
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-semibold text-slate-900">
                      {report.projectName}
                    </td>
                    <td
                      className={`border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      تاريخ الفحص
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-mono tabular-nums">
                      {formatSlashDate(report.inspectionDate)}
                    </td>
                  </tr>
                  <tr>
                    <td
                      className={`border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      مهندس الفحص
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 font-semibold text-slate-900">
                      {report.inspectorName}
                    </td>
                    <td
                      className={`border border-slate-800 px-3 py-1.5 font-bold text-slate-800 ${
                        isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                      }`}
                    >
                      النتيجة الإجمالية
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5">
                      <span
                        className={`inline-block px-2 py-0.5 border text-[11px] font-extrabold ${
                          isColored ? resultBadgeTextColor : 'text-slate-900 bg-slate-100 border-slate-400'
                        }`}
                      >
                        {INSPECTION_RESULT_LABELS[report.result]}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Checklist Table */}
              <table
                style={insCfg.tableStyle}
                className="w-full border-collapse border-2 border-slate-900"
              >
                <thead>
                  <tr
                    className={`font-bold ${
                      isColored ? 'bg-[#2d3194] text-white' : 'bg-slate-100 text-slate-900'
                    }`}
                  >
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
                  <tr className={`font-extrabold text-slate-900 ${isColored ? 'bg-[#f3f0ea]' : 'bg-slate-100'}`}>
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
              <div className="grid grid-cols-3 gap-4 pt-4 text-[11.5px]">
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
                <div className="border border-slate-400 p-2 min-h-[88px] flex flex-col items-center justify-center text-center">
                  {includeStamp ? (
                    <PrintStamp
                      settings={brand}
                      paperMode={paperMode}
                      widthPx={insCfg.stampWidthPx}
                      opacity={insCfg.stampOpacity}
                      compact
                    />
                  ) : (
                    <span className="text-[11px] font-bold text-slate-500">ختم الشركة والتوقيع</span>
                  )}
                </div>
              </div>
            </div>

            <PrintFooter settings={brand} paperMode={paperMode} bottomMm={bottomMm} />
          </section>
        </div>
      </div>

      {showBrandSettings && workspace && (
        <PrintSettingsModal
          workspaceId={workspace.id}
          currentSettings={workspace.printSettings}
          onSaved={(saved) => {
            const nextIns = resolveDocPrintSettings(saved, 'inspection');
            setPaperMode(nextIns.paperMode);
            setTopMm(nextIns.topMm);
            setBottomMm(nextIns.bottomMm);
            setIncludeStamp(nextIns.showStamp);
            onNotify('تم تحديث بيانات الترويسة وإعدادات الورق');
          }}
          onClose={() => setShowBrandSettings(false)}
        />
      )}
    </div>
  );
}
