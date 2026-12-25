import { useState } from 'react';
import { Printer, Settings2, X } from 'lucide-react';
import {
  DRAWING_STATUS_LABELS,
  formatMoney,
  type EngineeringDrawing,
  type PrintPaperMode,
  type SalesOrder,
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

interface SalesOrderPrintModalProps {
  order: SalesOrder;
  drawings: EngineeringDrawing[];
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

function formatNum(value: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

export function SalesOrderPrintModal({
  order,
  drawings,
  workspace,
  canManagePrintSettings,
  onClose,
  onNotify,
}: SalesOrderPrintModalProps) {
  const soCfg = resolveDocPrintSettings(workspace?.printSettings, 'salesOrder');
  const techCfg = resolveDocPrintSettings(workspace?.printSettings, 'technicalOffer');
  const brand = soCfg.brand;
  const techItems = order.items
    .map((it, idx) => ({ item: it, index: idx + 1 }))
    .filter(({ item }) => Boolean(item.technicalOffer));

  const [paperMode, setPaperMode] = useState<PrintPaperMode>(soCfg.paperMode);
  const [topMm, setTopMm] = useState<number>(soCfg.topMm);
  const [bottomMm, setBottomMm] = useState<number>(soCfg.bottomMm);
  const [hidePrices, setHidePrices] = useState(soCfg.hidePricesDefault);
  const [includeTechOffers, setIncludeTechOffers] = useState(
    techItems.length > 0 && soCfg.includeTechOffersDefault
  );
  const [includeStamp, setIncludeStamp] = useState(soCfg.showStamp);
  const [showBrandSettings, setShowBrandSettings] = useState(false);

  const isColored = paperMode === 'colored';

  const orderDrawings = drawings.filter(
    (d) => d.salesOrderId === order.id || (Boolean(order.quotationId) && d.quotationId === order.quotationId)
  );

  return (
    <div
      dir="rtl"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto"
    >
      <div className="print-modal-card bg-slate-100 border border-slate-300 rounded-xl max-w-[230mm] w-full overflow-hidden shadow-2xl my-2">
        {/* Print Toolbar */}
        <div className="no-print bg-white px-5 py-3 border-b border-slate-200 space-y-2.5 sticky top-0 z-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">
                معاينة طباعة أمر البيع ({order.orderNumber})
              </span>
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

          <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-slate-100 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hidePrices}
                onChange={(e) => setHidePrices(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>إخفاء الأسعار (نموذج المصنع والتشغيل)</span>
            </label>
            {techItems.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTechOffers}
                  onChange={(e) => setIncludeTechOffers(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>إرفاق العروض الفنية ({techItems.length})</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeStamp}
                onChange={(e) => setIncludeStamp(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>إظهار ختم الشركة</span>
            </label>
          </div>
        </div>

        {/* Pages Stack */}
        <div className="print-pages-stack p-5 flex flex-col items-center gap-6 bg-slate-200/70">
          {/* MAIN SALES ORDER SHEET (ME-TS-306.1) */}
          <section
            style={soCfg.pageStyle}
            className="print-page relative w-full max-w-[210mm] min-h-[296mm] bg-white border border-slate-300 flex flex-col justify-between shadow-sm overflow-hidden"
          >
            <PrintWatermark paperMode={paperMode} settings={brand} />
            <PrintHeader settings={brand} paperMode={paperMode} topMm={topMm} />

            <div className="relative z-10 flex-1 px-7 py-2">
              <div className="relative">
                {/* Decorative Top-Left Package & Checklist Emblem (matching Sales Order sheet) */}
                <div className="w-28 h-20 absolute top-0 left-0 pointer-events-none select-none z-10">
                  <svg viewBox="0 0 140 110" className="w-full h-full">
                    <polygon points="8,36 42,20 74,36 40,52" fill="#f5d08a" stroke="#d97706" strokeWidth="1" />
                    <polygon points="8,36 40,52 40,94 8,78" fill="#eab364" />
                    <polygon points="40,52 74,36 74,78 40,94" fill="#d99b43" />
                    <polygon points="22,29 56,45 64,41 30,25" fill="#f43f5e" opacity="0.85" />
                    <polygon points="52,28 96,10 104,88 60,104" fill="#475569" rx="3" />
                    <polygon points="58,33 93,18 100,82 65,97" fill="#ffffff" />
                    <rect x="64" y="38" width="9" height="9" fill="#22c55e" transform="skewY(-18)" />
                    <line x1="77" y1="39" x2="92" y2="33" stroke="#94a3b8" strokeWidth="2.5" />
                    <rect x="65" y="53" width="9" height="9" fill="#ef4444" transform="skewY(-18)" />
                    <line x1="78" y1="53" x2="93" y2="47" stroke="#94a3b8" strokeWidth="2.5" />
                    <rect x="66" y="68" width="9" height="9" fill="#3b82f6" transform="skewY(-18)" />
                    <line x1="79" y1="68" x2="94" y2="62" stroke="#94a3b8" strokeWidth="2.5" />
                    <rect x="92" y="10" width="28" height="24" rx="2" fill="none" stroke="#0f172a" strokeWidth="2.5" />
                    <line x1="104" y1="24" x2="117" y2="11" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </div>

                {/* Top Grid matching Sales Order sheet */}
                <table className="w-full border-collapse border-2 border-slate-900 text-[12px]">
                  <tbody>
                    {/* Top Revision & Date Row */}
                    <tr>
                      <td className="w-12 border-0" />
                      <td className="w-44 border border-slate-900 px-2.5 py-1 text-center font-medium">
                        {order.lastModificationNote || `أمر بيع (${order.projectName})`}
                      </td>
                      <td className="w-28 border border-slate-900 px-2 py-1 text-center font-mono font-semibold tabular-nums">
                        {formatSlashDate(order.orderDate)}
                      </td>
                      <td className="border-0" />
                    </tr>
                    <tr>
                      <td className="border-0" />
                      <td className="border border-slate-900 px-2.5 py-1 text-center font-bold">
                        التاريخ
                      </td>
                      <td className="border border-slate-900 px-2 py-1 text-center font-mono font-semibold tabular-nums">
                        {formatSlashDate(order.orderDate)}
                      </td>
                      <td className="border-0" />
                    </tr>

                    {/* Title Row: أمر بيع */}
                    <tr>
                      <td className="border-0" />
                      <td
                        style={soCfg.headingStyle}
                        className={`border border-slate-900 px-3 py-1.5 text-center font-extrabold ${
                          isColored ? 'bg-[#e6e1d5] text-[#2d3194]' : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        {soCfg.title}
                      </td>
                      <td colSpan={2} className="border-0" />
                    </tr>

                    {/* Vertical 'البنود' + Main Headers */}
                    <tr>
                      <td
                        rowSpan={order.items.length + 5}
                        className="border border-slate-900 bg-white w-12 text-center align-middle font-extrabold text-[14px]"
                      >
                        البنود
                      </td>
                      <td className="border border-slate-900 px-2 py-1.5 text-center font-mono font-bold text-[13px]">
                        (Rev.{order.currentVersion})
                      </td>
                      <td
                        colSpan={2}
                        className={`border border-slate-900 px-3 py-1.5 text-center font-bold text-[14px] ${
                          isColored ? 'bg-[#f3f0ea]' : 'bg-slate-100'
                        }`}
                      >
                        {order.lastModificationNote || order.projectName}
                      </td>
                    </tr>

                    {/* Blue Banner: أمر البيع (حسب التسمية الجديدة) */}
                    <tr className={isColored ? 'bg-[#2d3194] text-white' : 'bg-slate-100 text-slate-900'}>
                      <td className="border border-slate-900 px-2.5 py-2 text-center font-extrabold leading-snug text-[13px]">
                        <div>أمر البيع</div>
                        <div className="text-[11.5px]">(حسب التسمية الجديدة)</div>
                      </td>
                      <td
                        colSpan={2}
                        dir="ltr"
                        className="border border-slate-900 px-4 py-2 text-center font-mono font-extrabold text-[22px] tracking-wide"
                      >
                        {order.orderNumber}
                      </td>
                    </tr>

                    {/* Delivery Location */}
                    <tr>
                      <td className="border border-slate-900 px-2.5 py-1.5 text-center font-bold">
                        مكان التسليم
                      </td>
                      <td colSpan={2} className="border border-slate-900 px-3 py-1.5 text-center font-bold">
                        {order.deliveryLocation || `${order.customerName} — ${order.projectName}`}
                      </td>
                    </tr>

                    {/* Red Delivery Date / Note Banner */}
                    <tr>
                      <td className="border border-slate-900 px-2.5 py-1.5 text-center font-bold">
                        ميعاد التسليم
                      </td>
                      <td
                        colSpan={2}
                        className={`border border-slate-900 px-3 py-1.5 text-center font-extrabold text-[13px] ${
                          isColored ? 'bg-[#c81e1e] text-white' : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        {order.deliveryNote ||
                          (order.deliveryDate
                            ? `موعد التسليم المستهدف (${formatSlashDate(order.deliveryDate)})`
                            : 'حسب جدول التوريد المعتمد')}
                      </td>
                    </tr>

                    {/* Items Sub-header */}
                    <tr className="font-extrabold text-[13px]">
                      <td className="border border-slate-900 py-1.5 px-2 text-center bg-slate-50">
                        توصيف البند / الكود
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center w-24 bg-slate-50">
                        عدد
                      </td>
                      <td className="border border-slate-900 py-1.5 px-3 text-center bg-slate-50">
                        {hidePrices
                          ? 'الرسومات الهندسية وملاحظات التشغيل'
                          : 'الأسعار والرسومات الهندسية'}
                      </td>
                    </tr>

                    {/* Line Item Rows */}
                    {order.items.map((it, idx) => {
                      const itemDrawing = orderDrawings.find((d) => d.lineItemId === it.id);
                      return (
                        <tr key={it.id}>
                          <td className="border border-slate-900 text-center font-mono font-extrabold text-[13px] py-2">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-900 p-0 align-middle">
                            <div
                              className={`px-2.5 py-2 text-center font-extrabold text-[12px] leading-snug text-slate-900 ${
                                isColored ? 'bg-[#f8d7da]' : 'bg-slate-50'
                              }`}
                            >
                              {it.description}
                            </div>
                            <div
                              className={`px-2 py-1 text-center font-mono font-extrabold text-[12px] tracking-wider ${
                                isColored ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-900 border-t border-slate-900'
                              }`}
                            >
                              {it.itemCode || it.id}
                            </div>
                          </td>
                          <td className="border border-slate-900 px-2 py-2 text-center font-mono font-extrabold text-[15px] tabular-nums">
                            <div>{formatNum(it.quantity)}</div>
                            {it.unit && it.unit !== 'عدد' && it.unit !== 'وحدة' && (
                              <div className="text-[10px] font-sans font-normal text-slate-600 mt-0.5">
                                {it.unit}
                              </div>
                            )}
                          </td>
                          <td className="border border-slate-900 px-3 py-2 text-right align-top text-[11px] space-y-1">
                            {!hidePrices && (
                              <div className="flex items-center justify-between border-b border-slate-200 pb-1 font-mono font-bold text-slate-900 tabular-nums">
                                <span>سعر: {formatMoney(it.unitPrice, order.currency)}</span>
                                <span>إجمالي: {formatMoney(it.total, order.currency)}</span>
                              </div>
                            )}
                            {itemDrawing ? (
                              <div className="space-y-0.5">
                                <p className="font-bold text-slate-900">
                                  رسم:{' '}
                                  <span className="font-mono text-blue-800">{itemDrawing.drawingCode}</span>{' '}
                                  ({itemDrawing.revision}) — {DRAWING_STATUS_LABELS[itemDrawing.status]}
                                </p>
                                <p className="text-slate-600">{itemDrawing.title}</p>
                              </div>
                            ) : (
                              <p className="text-slate-400 text-[10.5px]">لا يوجد رسم هندسي مرتبط بعد</p>
                            )}
                            {it.technicalOffer && (
                              <p className="text-[10.5px] font-semibold text-indigo-800">
                                ✓ مرفق مواصفة وعرض فني تفصيلي
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {!hidePrices && (
                  <div className="mt-3 border border-slate-900 bg-slate-50 px-4 py-2 flex items-center justify-between text-[12px] font-bold font-mono tabular-nums">
                    <span>الإجمالي قبل الضريبة: {formatMoney(order.subtotal, order.currency)}</span>
                    <span>الضريبة ({order.taxRate}%)</span>
                    <span className="text-[#2d3194]">
                      الإجمالي النهائي: {formatMoney(order.totalAmount, order.currency)}
                    </span>
                  </div>
                )}

                {/* Bottom Form Box matching ME-TS-306.1 Issue No.1 */}
                <table className="w-full border-collapse border-2 border-slate-900 mt-4 text-[11.5px]">
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 px-3 py-2 text-right space-y-1">
                        <p>
                          <strong>العميل:</strong> {order.customerName} ({order.customerCode}) ·{' '}
                          <strong>المشروع:</strong> {order.projectName}
                        </p>
                        <p>
                          <strong>عناية:</strong> {order.attentionTo} · <strong>المبيعات:</strong>{' '}
                          {order.salesRepName}
                          {order.notes ? ` · ملاحظات: ${order.notes}` : ''}
                        </p>
                      </td>
                      <td
                        dir="ltr"
                        className="w-36 border border-slate-900 px-3 py-2 text-center font-mono font-extrabold leading-tight"
                      >
                        <div>{soCfg.formCode}</div>
                        <div>{brand.salesOrderIssueNo}</div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {includeStamp && (
                  <div className="mt-4 flex justify-end pl-4">
                    <PrintStamp
                      settings={brand}
                      paperMode={paperMode}
                      widthPx={soCfg.stampWidthPx}
                      opacity={soCfg.stampOpacity}
                    />
                  </div>
                )}
              </div>
            </div>

            <PrintFooter settings={brand} paperMode={paperMode} bottomMm={bottomMm} />
          </section>

          {/* OPTIONAL ATTACHED TECHNICAL OFFER PAGES */}
          {includeTechOffers &&
            techItems.map(({ item, index }) => {
              const offer = item.technicalOffer!;
              const maxSpecs = Math.max(offer.leftSpecs.length, offer.rightSpecs.length, 1);
              const tColored = (techCfg.usingCustom ? techCfg.paperMode : paperMode) === 'colored';
              const tPaperMode = techCfg.usingCustom ? techCfg.paperMode : paperMode;
              const tTopMm = techCfg.usingCustom ? techCfg.topMm : topMm;
              const tBottomMm = techCfg.usingCustom ? techCfg.bottomMm : bottomMm;
              return (
                <section
                  key={item.id}
                  style={techCfg.pageStyle}
                  className="print-page relative w-full max-w-[210mm] min-h-[296mm] bg-white border border-slate-300 flex flex-col justify-between shadow-sm overflow-hidden"
                >
                  <PrintWatermark paperMode={tPaperMode} settings={brand} />
                  <PrintHeader settings={brand} paperMode={tPaperMode} topMm={tTopMm} />
                  <div className="relative z-10 flex-1 px-7 py-2">
                    <div className="flex items-center justify-between mt-1 mb-3">
                      <div className="w-28" />
                      <h2
                        dir="ltr"
                        style={techCfg.headingStyle}
                        className={`text-center font-extrabold underline underline-offset-4 ${
                          tColored
                            ? 'text-[#2d3194] decoration-[#e67819]'
                            : 'text-slate-900 decoration-slate-900'
                        }`}
                      >
                        {techCfg.usingCustom && techCfg.title !== 'العرض الفني'
                          ? `${techCfg.title} — ${order.orderNumber}`
                          : `Technical offer — ${order.orderNumber}`}
                      </h2>
                      <div className="w-28 text-left font-mono text-[10px] text-slate-600">
                        {techCfg.formCode}
                      </div>
                    </div>

                    <table
                      dir="ltr"
                      style={techCfg.tableStyle}
                      className="w-full border-collapse border-2 border-slate-900"
                    >
                      <thead>
                        <tr
                          className={`font-bold ${
                            isColored ? 'bg-[#2d3194] text-white' : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          <th className="border border-slate-900 py-1.5 px-2 w-14 text-center">Item</th>
                          <th dir="rtl" className="border border-slate-900 py-1.5 px-3 text-center">
                            {item.description} {item.itemCode ? `(${item.itemCode})` : ''}
                          </th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center">QTY</th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center font-mono tabular-nums">
                            {formatNum(item.quantity)}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className={`font-bold ${isColored ? 'bg-[#f3f0ea]' : 'bg-white'}`}>
                          <td className="border border-slate-900 py-1 px-2 text-center font-mono">{index}</td>
                          <td className="border border-slate-900 py-1 px-2 text-center">{offer.leftTitle}</td>
                          <td colSpan={2} className="border border-slate-900 py-1 px-2 text-center">
                            {offer.rightTitle}
                          </td>
                        </tr>
                        {Array.from({ length: maxSpecs }).map((_, rIdx) => {
                          const leftSpec = offer.leftSpecs[rIdx];
                          const rightSpec = offer.rightSpecs[rIdx];
                          return (
                            <tr key={rIdx} className="text-[11px]">
                              {rIdx === 0 && (
                                <td
                                  rowSpan={maxSpecs}
                                  className={`border border-slate-900 p-1 text-center align-middle font-bold ${
                                    isColored ? 'bg-[#faf8f5]' : 'bg-white'
                                  }`}
                                >
                                  <div
                                    dir="rtl"
                                    className="mx-auto text-[11px] font-bold leading-tight whitespace-nowrap"
                                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                                  >
                                    {item.description}
                                  </div>
                                </td>
                              )}
                              <td className="border border-slate-900 py-1 px-2.5 text-left font-medium">
                                {leftSpec
                                  ? `${leftSpec.label}${leftSpec.label && leftSpec.value ? ' : ' : ''}${leftSpec.value}`
                                  : ''}
                              </td>
                              <td colSpan={2} className="border border-slate-900 py-1 px-2.5 text-left font-medium">
                                {rightSpec
                                  ? `${rightSpec.label}${rightSpec.label && rightSpec.value ? ' : ' : ''}${rightSpec.value}`
                                  : ''}
                              </td>
                            </tr>
                          );
                        })}
                        <tr
                          className={`font-bold text-[11.5px] ${
                            isColored ? 'bg-[#e6e1d5] text-slate-900' : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          <th className="border border-slate-900 py-1.5 px-2 text-center">QTY</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">DESCRIPTION</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">TYPE</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">BRAND</th>
                        </tr>
                        {offer.bomRows.map((bRow, bIdx) => (
                          <tr
                            key={bIdx}
                            className={`text-[11px] ${
                              bRow.isHeader
                                ? isColored
                                  ? 'bg-[#efeae4] font-extrabold text-[#2d3194]'
                                  : 'bg-slate-100 font-extrabold text-slate-900'
                                : 'bg-white'
                            }`}
                          >
                            <td className="border border-slate-900 py-1 px-2 text-center font-mono">
                              {bRow.isHeader ? '' : bRow.qty}
                            </td>
                            <td className="border border-slate-900 py-1 px-2.5 text-left">
                              {bRow.description}
                            </td>
                            <td className="border border-slate-900 py-1 px-2 text-center font-mono">
                              {bRow.isHeader ? '' : bRow.type}
                            </td>
                            <td className="border border-slate-900 py-1 px-2 text-center">
                              {bRow.isHeader ? '' : bRow.brand}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {includeStamp && techCfg.showStamp && (
                      <div className="mt-4 flex justify-end pl-4">
                        <PrintStamp
                          settings={brand}
                          paperMode={tPaperMode}
                          widthPx={techCfg.stampWidthPx}
                          opacity={techCfg.stampOpacity}
                          compact
                        />
                      </div>
                    )}
                  </div>
                  <PrintFooter settings={brand} paperMode={tPaperMode} bottomMm={tBottomMm} />
                </section>
              );
            })}
        </div>
      </div>

      {showBrandSettings && workspace && (
        <PrintSettingsModal
          workspaceId={workspace.id}
          currentSettings={workspace.printSettings}
          onSaved={(saved) => {
            const nextSo = resolveDocPrintSettings(saved, 'salesOrder');
            setPaperMode(nextSo.paperMode);
            setTopMm(nextSo.topMm);
            setBottomMm(nextSo.bottomMm);
            setHidePrices(nextSo.hidePricesDefault);
            setIncludeStamp(nextSo.showStamp);
            onNotify('تم تحديث بيانات الترويسة وإعدادات الورق');
          }}
          onClose={() => setShowBrandSettings(false)}
        />
      )}
    </div>
  );
}
