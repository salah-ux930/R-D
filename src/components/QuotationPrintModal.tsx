import { useState } from 'react';
import { Printer, Settings2, X } from 'lucide-react';
import {
  DEFAULT_QUOTATION_TERMS,
  type CurrencyCode,
  type PrintPaperMode,
  type Quotation,
  type Workspace,
} from '../types/erp';
import {
  PrintCoverProductShowcase,
  PrintFooter,
  PrintHeader,
  PrintPaperModeToolbarControls,
  PrintSettingsModal,
  PrintStamp,
  PrintWatermark,
  resolveDocPrintSettings,
} from './PrintBrandChrome';

interface QuotationPrintModalProps {
  quotation: Quotation;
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

function formatNum(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(Number(value) || 0);
}

const CURRENCY_AR_NAMES: Record<CurrencyCode, string> = {
  EGP: 'بالجنيه المصري',
  SAR: 'بالريال السعودي',
  USD: 'بالدولار الأمريكي',
  EUR: 'باليورو',
};

export function QuotationPrintModal({
  quotation,
  workspace,
  canManagePrintSettings,
  onClose,
  onNotify,
}: QuotationPrintModalProps) {
  const qCfg = resolveDocPrintSettings(workspace?.printSettings, 'quotation');
  const techCfg = resolveDocPrintSettings(workspace?.printSettings, 'technicalOffer');
  const brand = qCfg.brand;
  const techItems = quotation.items
    .map((it, idx) => ({ item: it, index: idx + 1 }))
    .filter(({ item }) => Boolean(item.technicalOffer));

  const [paperMode, setPaperMode] = useState<PrintPaperMode>(qCfg.paperMode);
  const [topMm, setTopMm] = useState<number>(qCfg.topMm);
  const [bottomMm, setBottomMm] = useState<number>(qCfg.bottomMm);
  const [includeCover, setIncludeCover] = useState(qCfg.showCoverPage);
  const [includeShowcase, setIncludeShowcase] = useState(qCfg.showCoverShowcase);
  const [includeFinancial, setIncludeFinancial] = useState(true);
  const [includeTechOffers, setIncludeTechOffers] = useState(
    techItems.length > 0 && qCfg.includeTechOffersDefault
  );
  const [includeStamp, setIncludeStamp] = useState(qCfg.showStamp);
  const [showBrandSettings, setShowBrandSettings] = useState(false);

  const isColored = paperMode === 'colored';

  const terms =
    quotation.generalTerms && quotation.generalTerms.length > 0
      ? quotation.generalTerms
      : DEFAULT_QUOTATION_TERMS;

  const currencyLabel = CURRENCY_AR_NAMES[quotation.currency] || quotation.currency;
  const contactMobile =
    brand.mobiles.split('-').map((s) => s.trim()).filter(Boolean)[1] ||
    brand.mobiles.split('-')[0]?.trim() ||
    brand.telFax;

  return (
    <div
      dir="rtl"
      className="print-modal-root fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto"
    >
      <div className="print-modal-card bg-slate-100 border border-slate-300 rounded-xl max-w-[230mm] w-full overflow-hidden shadow-2xl my-2">
        {/* Interactive Print Toolbar */}
        <div className="no-print bg-white px-5 py-3 border-b border-slate-200 space-y-2.5 sticky top-0 z-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold text-slate-900">
                معاينة طباعة عرض السعر ({quotation.quoteNumber})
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
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>صفحة الغلاف</span>
            </label>
            {includeCover && (
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeShowcase}
                  onChange={(e) => setIncludeShowcase(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>صور المنتجات التعريفية</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeFinancial}
                onChange={(e) => setIncludeFinancial(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>العرض المالي والشروط</span>
            </label>
            {techItems.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTechOffers}
                  onChange={(e) => setIncludeTechOffers(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>العروض الفنية ({techItems.length})</span>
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

        {/* Pages Container */}
        <div className="print-pages-stack p-5 flex flex-col items-center gap-6 bg-slate-200/70">
          {/* PAGE 1: COVER SHEET */}
          {includeCover && (
            <section
              style={qCfg.pageStyle}
              className="print-page relative w-full max-w-[210mm] min-h-[296mm] bg-white border border-slate-300 flex flex-col justify-between shadow-sm overflow-hidden"
            >
              <PrintWatermark paperMode={paperMode} settings={brand} />
              <PrintHeader settings={brand} paperMode={paperMode} topMm={topMm} />

              <div className="relative z-10 flex-1 px-7 py-2">
                {/* Form Code + Main Title */}
                <div className="flex items-center justify-between mt-1.5 mb-2.5">
                  <div className="w-40" />
                  <h1
                    style={qCfg.headingStyle}
                    className={`font-extrabold underline underline-offset-4 ${
                      isColored
                        ? 'text-[#2d3194] decoration-[#e67819]'
                        : 'text-slate-900 decoration-slate-900'
                    }`}
                  >
                    {qCfg.title}
                  </h1>
                  <div
                    className={`w-40 border px-3 py-0.5 text-center font-mono text-[11px] font-bold ${
                      isColored
                        ? 'border-[#2d3194] bg-[#f3f0ea]/90 text-[#2d3194]'
                        : 'border-slate-900 bg-white text-slate-900'
                    }`}
                  >
                    {qCfg.formCode}
                  </div>
                </div>

                {/* Metadata Grid matching Page 1 of ME-TS-301 */}
                <table
                  style={qCfg.tableStyle}
                  className="w-full border-collapse border-2 border-slate-900 font-bold"
                >
                  <tbody>
                    {/* Row 1: Date & Quote Number */}
                    <tr>
                      <td
                        className={`w-[20%] border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5] text-slate-900' : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        التاريخ
                      </td>
                      <td className="w-[30%] border border-slate-900 px-2.5 py-1.5 text-center font-mono tabular-nums">
                        {formatSlashDate(quotation.issueDate)}
                      </td>
                      <td
                        className={`w-[22%] border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5] text-slate-900' : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        رقم عرض السعر
                      </td>
                      <td
                        dir="ltr"
                        className={`w-[28%] border border-slate-900 px-2.5 py-1.5 text-center font-mono font-extrabold ${
                          isColored
                            ? 'bg-[#c81e1e] text-white'
                            : 'bg-slate-100 text-slate-900'
                        }`}
                      >
                        {quotation.quoteNumber}
                        {quotation.currentVersion > 1 ? ` REV ${quotation.currentVersion}` : ''}
                      </td>
                    </tr>

                    {/* Row 2: Project Name & Contact Phone */}
                    <tr>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        اسم المشروع / العملية
                      </td>
                      <td className="border border-slate-900 px-2.5 py-1.5 text-center">
                        {quotation.projectName}
                      </td>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        رقم هاتف للتواصل
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {contactMobile}
                      </td>
                    </tr>

                    {/* Row 3: Customer Name */}
                    <tr>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        إلى السادة
                      </td>
                      <td colSpan={3} className="border border-slate-900 px-3 py-1.5 text-center">
                        {quotation.customerName}
                      </td>
                    </tr>

                    {/* Row 4: Attention To */}
                    <tr>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        عناية
                      </td>
                      <td colSpan={3} className="border border-slate-900 px-3 py-1.5 text-center">
                        {quotation.attentionTo}
                      </td>
                    </tr>

                    {/* Row 5: Customer Phone & Fax */}
                    <tr>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        رقم التليفون
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {quotation.customerPhone || '—'}
                      </td>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        رقم الفاكس
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {quotation.customerFax || '—'}
                      </td>
                    </tr>

                    {/* Row 6: Email */}
                    <tr>
                      <td
                        className={`border border-slate-900 px-2.5 py-1.5 text-center ${
                          isColored ? 'bg-[#e6e1d5]' : 'bg-slate-100'
                        }`}
                      >
                        الإيميل
                      </td>
                      <td colSpan={3} dir="ltr" className="border border-slate-900 px-3 py-1.5 text-center font-mono">
                        {quotation.customerEmail || brand.email}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {includeShowcase && <PrintCoverProductShowcase coverImages={brand.coverImages} />}
              </div>

              <PrintFooter settings={brand} paperMode={paperMode} bottomMm={bottomMm} />
            </section>
          )}

          {/* PAGE 2: FINANCIAL OFFER & GENERAL TERMS */}
          {includeFinancial && (
            <section
              style={qCfg.pageStyle}
              className="print-page relative w-full max-w-[210mm] min-h-[296mm] bg-white border border-slate-300 flex flex-col justify-between shadow-sm overflow-hidden"
            >
              <PrintWatermark paperMode={paperMode} settings={brand} />
              <PrintHeader settings={brand} paperMode={paperMode} topMm={topMm} />

              <div className="relative z-10 flex-1 px-7 py-2">
                <div className="flex items-center justify-between mt-1 mb-2.5">
                  <div className="w-40" />
                  <h2
                    style={qCfg.headingStyle}
                    className={`font-extrabold underline underline-offset-4 ${
                      isColored
                        ? 'text-[#2d3194] decoration-[#e67819]'
                        : 'text-slate-900 decoration-slate-900'
                    }`}
                  >
                    العرض المالي
                  </h2>
                  <div
                    className={`w-40 border px-3 py-0.5 text-center font-mono text-[11px] font-bold ${
                      isColored
                        ? 'border-[#2d3194] bg-[#f3f0ea]/90 text-[#2d3194]'
                        : 'border-slate-900 bg-white text-slate-900'
                    }`}
                  >
                    {qCfg.formCode}
                  </div>
                </div>

                {/* Line Items Table */}
                <table
                  style={qCfg.tableStyle}
                  className="w-full border-collapse border-2 border-slate-900"
                >
                  <thead>
                    <tr
                      className={`font-bold ${
                        isColored
                          ? 'bg-[#2d3194] text-white'
                          : 'bg-slate-100 text-slate-900'
                      }`}
                    >
                      <th className="border border-slate-900 py-1.5 px-2 w-10 text-center">م</th>
                      <th className="border border-slate-900 py-1.5 px-3 text-center">التوصيف</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-16 text-center">الوحدة</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-16 text-center">الكمية</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-28 text-center">سعر الوحدة</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-28 text-center">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotation.items.map((it, idx) => (
                      <tr
                        key={it.id}
                        className={isColored && idx % 2 === 1 ? 'bg-[#faf8f5]' : 'bg-white'}
                      >
                        <td className="border border-slate-900 py-1.5 px-2 text-center font-mono font-semibold">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-900 py-1.5 px-3 text-center font-medium leading-relaxed">
                          {it.description}
                        </td>
                        <td className="border border-slate-900 py-1.5 px-2 text-center">{it.unit}</td>
                        <td className="border border-slate-900 py-1.5 px-2 text-center font-mono tabular-nums">
                          {formatNum(it.quantity)}
                        </td>
                        <td className="border border-slate-900 py-1.5 px-2 text-center font-mono tabular-nums">
                          {formatNum(it.unitPrice, 2)}
                        </td>
                        <td className="border border-slate-900 py-1.5 px-2 text-center font-mono font-semibold tabular-nums">
                          {formatNum(it.total, 0)}
                        </td>
                      </tr>
                    ))}

                    {/* Subtotal Row */}
                    <tr className={`font-extrabold ${isColored ? 'bg-[#f3f0ea]' : 'bg-slate-50'}`}>
                      <td colSpan={5} className="border border-slate-900 py-1.5 px-3 text-center">
                        الإجمالي ({currencyLabel})
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-mono tabular-nums">
                        {formatNum(quotation.subtotal, 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* VAT Note */}
                <p
                  className={`text-center font-extrabold text-[12.5px] my-1.5 ${
                    isColored ? 'text-[#c81e1e]' : 'text-slate-900'
                  }`}
                >
                  بإضافة {quotation.taxRate}% قيمة الضريبة المضافة
                </p>

                {/* Grand Total Bar */}
                <table className="w-full border-collapse border-2 border-slate-900 text-[12.5px] font-extrabold mb-3.5">
                  <tbody>
                    <tr className={isColored ? 'bg-[#e6e1d5] text-[#2d3194]' : 'bg-slate-100 text-slate-900'}>
                      <td className="border border-slate-900 py-1.5 px-3 text-center">
                        الإجمالي شامل ضريبة القيمة المضافة ({currencyLabel})
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 w-28 text-center font-mono tabular-nums">
                        {formatNum(quotation.totalAmount, 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* General Terms */}
                <div className="text-[11px] text-slate-900 space-y-1 leading-relaxed mt-3">
                  <p
                    className={`font-extrabold underline underline-offset-4 text-[12px] mb-1.5 ${
                      isColored ? 'text-[#2d3194]' : 'text-slate-900'
                    }`}
                  >
                    الشروط العامة:
                  </p>
                  {terms.map((clause, idx) => (
                    <div key={idx} className="flex items-start gap-2.5">
                      <span
                        className={`font-mono font-bold w-4 shrink-0 text-center ${
                          isColored ? 'text-[#2d3194]' : 'text-slate-900'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <p className="flex-1 font-medium">{clause}</p>
                    </div>
                  ))}
                  {quotation.notes && (
                    <div className="pt-1.5 text-[11px] text-slate-700">
                      <strong>ملاحظات إضافية:</strong> {quotation.notes}
                    </div>
                  )}
                </div>

                {/* Closing & Official Company Stamp */}
                <div className="mt-4 flex items-center justify-between px-4">
                  <p className="text-[12.5px] font-bold text-slate-900 mx-auto">
                    وتفضلوا بقبول وافر الاحترام والتحية ,,,
                  </p>
                </div>
                {includeStamp && (
                  <div className="mt-2.5 flex justify-end pl-6">
                    <PrintStamp
                      settings={brand}
                      paperMode={paperMode}
                      widthPx={qCfg.stampWidthPx}
                      opacity={qCfg.stampOpacity}
                    />
                  </div>
                )}
              </div>

              <PrintFooter settings={brand} paperMode={paperMode} bottomMm={bottomMm} />
            </section>
          )}

          {/* PAGE 3+: PER-ITEM TECHNICAL OFFER SHEETS */}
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
                          ? techCfg.title
                          : 'Technical offer'}
                      </h2>
                      <div className="w-28 text-left font-mono text-[10px] text-slate-600">
                        {techCfg.formCode}
                      </div>
                    </div>

                    {/* Item Title & QTY Bar */}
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
                            {item.description}
                          </th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center">QTY</th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center font-mono tabular-nums">
                            {formatNum(item.quantity)}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Item index + 2-column Spec headers */}
                        <tr className={`font-bold ${isColored ? 'bg-[#f3f0ea]' : 'bg-white'}`}>
                          <td className="border border-slate-900 py-1 px-2 text-center font-mono">
                            {index}
                          </td>
                          <td className="border border-slate-900 py-1 px-2 text-center">
                            {offer.leftTitle}
                          </td>
                          <td colSpan={2} className="border border-slate-900 py-1 px-2 text-center">
                            {offer.rightTitle}
                          </td>
                        </tr>

                        {/* Specs Rows with rotated vertical item name column on left (LTR col 1) */}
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

                        {/* BOM Header */}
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

                        {/* BOM Rows */}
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
            const nextQ = resolveDocPrintSettings(saved, 'quotation');
            setPaperMode(nextQ.paperMode);
            setTopMm(nextQ.topMm);
            setBottomMm(nextQ.bottomMm);
            setIncludeShowcase(nextQ.showCoverShowcase);
            setIncludeStamp(nextQ.showStamp);
            onNotify('تم تحديث بيانات الترويسة وإعدادات الورق');
          }}
          onClose={() => setShowBrandSettings(false)}
        />
      )}
    </div>
  );
}
