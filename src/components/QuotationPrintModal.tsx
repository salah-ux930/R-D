import { useState } from 'react';
import { Printer, Settings2, X } from 'lucide-react';
import {
  DEFAULT_QUOTATION_TERMS,
  type CurrencyCode,
  type Quotation,
  type Workspace,
} from '../types/erp';
import {
  PrintCoverProductShowcase,
  PrintFooter,
  PrintHeader,
  PrintSettingsModal,
  resolvePrintSettings,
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
  const brand = resolvePrintSettings(workspace?.printSettings);
  const techItems = quotation.items
    .map((it, idx) => ({ item: it, index: idx + 1 }))
    .filter(({ item }) => Boolean(item.technicalOffer));

  const [includeCover, setIncludeCover] = useState(true);
  const [includeFinancial, setIncludeFinancial] = useState(true);
  const [includeTechOffers, setIncludeTechOffers] = useState(techItems.length > 0);
  const [showBrandSettings, setShowBrandSettings] = useState(false);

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
        <div className="no-print bg-white px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold text-slate-900">
              معاينة طباعة عرض السعر ({quotation.quoteNumber})
            </span>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCover}
                onChange={(e) => setIncludeCover(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>صفحة الغلاف</span>
            </label>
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

        {/* Pages Container */}
        <div className="print-pages-stack p-5 flex flex-col items-center gap-6 bg-slate-200/70">
          {/* PAGE 1: COVER SHEET */}
          {includeCover && (
            <section className="print-page w-full max-w-[210mm] min-h-[282mm] bg-white border border-slate-300 p-7 flex flex-col justify-between shadow-sm">
              <div>
                <PrintHeader settings={brand} />

                {/* Form Code + Main Title */}
                <div className="flex items-center justify-between mt-3 mb-2">
                  <div className="w-40" />
                  <h1 className="text-[20px] font-extrabold text-slate-900 underline underline-offset-4">
                    عرض أسعار
                  </h1>
                  <div className="w-40 border border-slate-900 px-3 py-0.5 text-center font-mono text-[11px] font-semibold">
                    {brand.quotationFormCode}
                  </div>
                </div>

                {/* Metadata Grid matching Page 1 of ME-TS-301 */}
                <table className="w-full border-collapse border-2 border-slate-900 text-[12.5px] font-bold">
                  <tbody>
                    {/* Row 1: Date & Quote Number */}
                    <tr>
                      <td className="w-[20%] bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        التاريخ
                      </td>
                      <td className="w-[30%] border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {formatSlashDate(quotation.issueDate)}
                      </td>
                      <td className="w-[22%] bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        رقم عرض السعر
                      </td>
                      <td
                        dir="ltr"
                        className="w-[28%] bg-[#e11d24] text-black border border-slate-900 px-2.5 py-1.5 text-center font-mono font-extrabold"
                      >
                        {quotation.quoteNumber}
                        {quotation.currentVersion > 1 ? ` REV ${quotation.currentVersion}` : ''}
                      </td>
                    </tr>

                    {/* Row 2: Project Name & Contact Phone */}
                    <tr>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        اسم المشروع / العملية
                      </td>
                      <td className="border border-slate-900 px-2.5 py-1.5 text-center">
                        {quotation.projectName}
                      </td>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        رقم هاتف للتواصل
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {contactMobile}
                      </td>
                    </tr>

                    {/* Row 3: Customer Name */}
                    <tr>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        إلى السادة
                      </td>
                      <td colSpan={3} className="border border-slate-900 px-3 py-1.5 text-center">
                        {quotation.customerName}
                      </td>
                    </tr>

                    {/* Row 4: Attention To */}
                    <tr>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        عناية
                      </td>
                      <td colSpan={3} className="border border-slate-900 px-3 py-1.5 text-center">
                        {quotation.attentionTo}
                      </td>
                    </tr>

                    {/* Row 5: Customer Phone & Fax */}
                    <tr>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        رقم التليفون
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {quotation.customerPhone || '—'}
                      </td>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        رقم الفاكس
                      </td>
                      <td dir="ltr" className="border border-slate-900 px-2.5 py-1.5 text-center font-mono">
                        {quotation.customerFax || '—'}
                      </td>
                    </tr>

                    {/* Row 6: Email */}
                    <tr>
                      <td className="bg-[#e6e1d5] border border-slate-900 px-2.5 py-1.5 text-center">
                        الإيميل
                      </td>
                      <td colSpan={3} dir="ltr" className="border border-slate-900 px-3 py-1.5 text-center font-mono">
                        {quotation.customerEmail || brand.email}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <PrintCoverProductShowcase />
              </div>

              <PrintFooter settings={brand} />
            </section>
          )}

          {/* PAGE 2: FINANCIAL OFFER & GENERAL TERMS */}
          {includeFinancial && (
            <section className="print-page w-full max-w-[210mm] min-h-[282mm] bg-white border border-slate-300 p-7 flex flex-col justify-between shadow-sm">
              <div>
                <PrintHeader settings={brand} />

                <div className="flex items-center justify-between mt-2 mb-3">
                  <div className="w-40" />
                  <h2 className="text-[19px] font-extrabold text-slate-900 underline underline-offset-4">
                    العرض المالي
                  </h2>
                  <div className="w-40 border border-slate-900 px-3 py-0.5 text-center font-mono text-[11px] font-semibold">
                    {brand.quotationFormCode}
                  </div>
                </div>

                {/* Line Items Table */}
                <table className="w-full border-collapse border-2 border-slate-900 text-[12px]">
                  <thead>
                    <tr className="bg-[#f3f0ea] font-bold text-slate-900">
                      <th className="border border-slate-900 py-2 px-2 w-10 text-center">م</th>
                      <th className="border border-slate-900 py-2 px-3 text-center">التوصيف</th>
                      <th className="border border-slate-900 py-2 px-2 w-16 text-center">الوحدة</th>
                      <th className="border border-slate-900 py-2 px-2 w-16 text-center">الكمية</th>
                      <th className="border border-slate-900 py-2 px-2 w-28 text-center">سعر الوحدة</th>
                      <th className="border border-slate-900 py-2 px-2 w-28 text-center">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotation.items.map((it, idx) => (
                      <tr key={it.id}>
                        <td className="border border-slate-900 py-2 px-2 text-center font-mono font-semibold">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-900 py-2 px-3 text-center font-medium leading-relaxed">
                          {it.description}
                        </td>
                        <td className="border border-slate-900 py-2 px-2 text-center">{it.unit}</td>
                        <td className="border border-slate-900 py-2 px-2 text-center font-mono tabular-nums">
                          {formatNum(it.quantity)}
                        </td>
                        <td className="border border-slate-900 py-2 px-2 text-center font-mono tabular-nums">
                          {formatNum(it.unitPrice, 2)}
                        </td>
                        <td className="border border-slate-900 py-2 px-2 text-center font-mono font-semibold tabular-nums">
                          {formatNum(it.total, 0)}
                        </td>
                      </tr>
                    ))}

                    {/* Subtotal Row */}
                    <tr className="font-extrabold">
                      <td colSpan={5} className="border border-slate-900 py-2 px-3 text-center">
                        الإجمالي ({currencyLabel})
                      </td>
                      <td className="border border-slate-900 py-2 px-2 text-center font-mono tabular-nums">
                        {formatNum(quotation.subtotal, 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* VAT Note */}
                <p className="text-center font-extrabold text-[13px] my-2 text-slate-900">
                  بإضافة {quotation.taxRate}% قيمة الضريبة المضافة
                </p>

                {/* Grand Total Bar */}
                <table className="w-full border-collapse border-2 border-slate-900 text-[12.5px] font-extrabold mb-5">
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 py-2 px-3 text-center">
                        الإجمالي شامل ضريبة القيمة المضافة ({currencyLabel})
                      </td>
                      <td className="border border-slate-900 py-2 px-2 w-28 text-center font-mono tabular-nums">
                        {formatNum(quotation.totalAmount, 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* General Terms */}
                <div className="text-[11.5px] text-slate-900 space-y-1.5 leading-relaxed mt-4">
                  <p className="font-extrabold underline underline-offset-4 text-[12.5px] mb-2">
                    الشروط العامة:
                  </p>
                  {terms.map((clause, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <span className="font-mono font-bold w-4 shrink-0 text-center">{idx + 1}</span>
                      <p className="flex-1 font-medium">{clause}</p>
                    </div>
                  ))}
                  {quotation.notes && (
                    <div className="pt-2 text-[11px] text-slate-700">
                      <strong>ملاحظات إضافية:</strong> {quotation.notes}
                    </div>
                  )}
                </div>

                {/* Closing & Company Stamp */}
                <div className="mt-6 flex items-end justify-between px-4">
                  <p className="text-[12.5px] font-bold text-slate-900 mx-auto">
                    وتفضلوا بقبول وافر الاحترام والتحية ,,,
                  </p>
                </div>
                <div className="mt-4 flex justify-end pl-6">
                  <div className="text-center space-y-1.5">
                    <p className="text-[12px] font-bold text-slate-900">{brand.stampLabel}</p>
                    <div className="border-2 border-blue-700/70 rounded px-3 py-1 inline-flex items-center gap-1.5 text-[9.5px] font-mono font-bold text-blue-800/80">
                      <span>{brand.companyNameEn.split(' ').slice(0, 2).join(' ').toUpperCase()}</span>
                    </div>
                  </div>
                </div>
              </div>

              <PrintFooter settings={brand} />
            </section>
          )}

          {/* PAGE 3+: PER-ITEM TECHNICAL OFFER SHEETS */}
          {includeTechOffers &&
            techItems.map(({ item, index }) => {
              const offer = item.technicalOffer!;
              const maxSpecs = Math.max(offer.leftSpecs.length, offer.rightSpecs.length, 1);
              return (
                <section
                  key={item.id}
                  className="print-page w-full max-w-[210mm] min-h-[282mm] bg-white border border-slate-300 p-7 flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <PrintHeader settings={brand} />

                    <h2
                      dir="ltr"
                      className="text-center text-[18px] font-extrabold text-slate-900 underline underline-offset-4 mt-2 mb-4"
                    >
                      Technical offer
                    </h2>

                    {/* Item Title & QTY Bar */}
                    <table dir="ltr" className="w-full border-collapse border-2 border-slate-900 text-[12px]">
                      <thead>
                        <tr className="bg-[#f3f0ea] font-bold">
                          <th className="border border-slate-900 py-1.5 px-2 w-14 text-center">Item</th>
                          <th dir="rtl" className="border border-slate-900 py-1.5 px-3 text-center">
                            {item.description}
                          </th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center">QTY</th>
                          <th className="border border-slate-900 py-1.5 px-2 w-24 text-center font-mono">
                            {formatNum(item.quantity)}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Item index + 2-column Spec headers */}
                        <tr className="font-bold bg-white">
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
                                  className="border border-slate-900 p-1 text-center align-middle font-bold"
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
                        <tr className="bg-[#e6e1d5] font-bold text-[11.5px]">
                          <th className="border border-slate-900 py-1.5 px-2 text-center">QTY</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">DESCRIPTION</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">TYPE</th>
                          <th className="border border-slate-900 py-1.5 px-2 text-center">BRAND</th>
                        </tr>

                        {/* BOM Rows */}
                        {offer.bomRows.map((bRow, bIdx) => (
                          <tr
                            key={bIdx}
                            className={`text-[11px] ${bRow.isHeader ? 'bg-[#efeae4] font-extrabold' : 'bg-white'}`}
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
                  </div>

                  <PrintFooter settings={brand} />
                </section>
              );
            })}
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
