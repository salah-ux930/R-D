import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type * as XLSX from 'xlsx';
import type { LineItem, TechBomRow, TechSpecRow, TechnicalOffer } from '../types/erp';
import {
  downloadTechnicalOfferTemplate,
  parseTechnicalOfferSheet,
  pickDefaultSheetName,
  readExcelWorkbook,
  type TechnicalOfferParseStats,
} from '../lib/technicalOfferExcel';

interface TechnicalOfferModalProps {
  lineItem: LineItem;
  onSave: (offer: TechnicalOffer | undefined) => void;
  onClose: () => void;
}

const DEFAULT_EMPTY_OFFER: TechnicalOffer = {
  leftTitle: 'ELECTRICAL CHARACTERISTICS',
  rightTitle: 'ENCLOSURE',
  leftSpecs: [
    { label: 'MAIN B.B', value: '' },
    { label: 'VOLTAGE SYSTEM', value: '' },
  ],
  rightSpecs: [
    { label: 'TYPE', value: '' },
    { label: 'PROTECTION', value: 'IP42' },
  ],
  bomTitle: 'COMPONENTS LIST',
  bomRows: [{ qty: '1', description: '', type: '', brand: '', isHeader: false }],
};

const SWITCHGEAR_PRESET_OFFER = (desc: string): TechnicalOffer => ({
  leftTitle: 'ELECTRICAL CHARACTERISTICS',
  rightTitle: 'ENCLOSURE',
  leftSpecs: [
    { label: 'MAIN B.B', value: '630A, 50HZ' },
    { label: 'NEUTRAL BAR', value: '60% OF MAIN BUSBAR' },
    { label: 'P.E BAR', value: '25% OF MAIN BUSBAR' },
    { label: 'VOLTAGE SYSTEM', value: '400VAC - 3.PH' },
    { label: 'INCOMING', value: 'BOTTOM' },
    { label: 'OUTGOING', value: 'BOTTOM' },
    { label: 'Current density', value: '1.5 A/mm2' },
  ],
  rightSpecs: [
    { label: 'MAKER', value: 'local-mereco' },
    { label: 'MOUNTING', value: 'Floor Standing' },
    { label: 'DEGREE', value: 'IP42' },
    { label: 'LOCATION', value: 'INDOOR' },
    { label: 'Thickness', value: '2mm' },
    { label: 'COLOR', value: 'RAL 7035' },
  ],
  bomTitle: desc ? `مكونات ${desc}` : 'COMPONENTS LIST',
  bomRows: [
    { qty: '', description: 'INCOMING :', type: '', brand: '', isHeader: true },
    { qty: '1', description: 'MCCB 3pole, In:630A, Icu: 50KA', type: 'HDM3S630M63033XXT', brand: 'Himel', isHeader: false },
    { qty: '3', description: 'Digital Ameter ( A )', type: '', brand: 'ETAL or equivalent', isHeader: false },
    { qty: '3', description: 'CT 600/5 A , CLASS 0.5', type: '', brand: 'ETAL or equivalent', isHeader: false },
    { qty: '1', description: 'Digital Voltmeter ( V )', type: '', brand: 'ETAL or equivalent', isHeader: false },
    { qty: '1', description: 'Selector Switch 7 Position', type: '', brand: 'ETAL or equivalent', isHeader: false },
    { qty: '3', description: 'Indication lamp 230-240 VAC.', type: '', brand: 'ETAL or equivalent', isHeader: false },
  ],
});

interface OfferSnapshot {
  leftTitle: string;
  rightTitle: string;
  leftSpecs: TechSpecRow[];
  rightSpecs: TechSpecRow[];
  bomTitle: string;
  bomRows: TechBomRow[];
}

export function TechnicalOfferModal({ lineItem, onSave, onClose }: TechnicalOfferModalProps) {
  const initial = lineItem.technicalOffer;
  const [leftTitle, setLeftTitle] = useState(initial?.leftTitle || DEFAULT_EMPTY_OFFER.leftTitle);
  const [rightTitle, setRightTitle] = useState(initial?.rightTitle || DEFAULT_EMPTY_OFFER.rightTitle);
  const [leftSpecs, setLeftSpecs] = useState<TechSpecRow[]>(
    initial?.leftSpecs?.length
      ? initial.leftSpecs.map((r) => ({ ...r }))
      : DEFAULT_EMPTY_OFFER.leftSpecs.map((r) => ({ ...r }))
  );
  const [rightSpecs, setRightSpecs] = useState<TechSpecRow[]>(
    initial?.rightSpecs?.length
      ? initial.rightSpecs.map((r) => ({ ...r }))
      : DEFAULT_EMPTY_OFFER.rightSpecs.map((r) => ({ ...r }))
  );
  const [bomTitle, setBomTitle] = useState(initial?.bomTitle || '');
  const [bomRows, setBomRows] = useState<TechBomRow[]>(
    initial?.bomRows?.length
      ? initial.bomRows.map((r) => ({ ...r }))
      : DEFAULT_EMPTY_OFFER.bomRows.map((r) => ({ ...r }))
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [importStats, setImportStats] = useState<TechnicalOfferParseStats | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<OfferSnapshot | null>(null);

  const currentSnapshot = (): OfferSnapshot => ({
    leftTitle,
    rightTitle,
    leftSpecs: leftSpecs.map((r) => ({ ...r })),
    rightSpecs: rightSpecs.map((r) => ({ ...r })),
    bomTitle,
    bomRows: bomRows.map((r) => ({ ...r })),
  });

  const applyParsedOffer = (offer: TechnicalOffer, stats: TechnicalOfferParseStats) => {
    setLeftTitle(offer.leftTitle);
    setRightTitle(offer.rightTitle);
    setLeftSpecs(
      offer.leftSpecs.length > 0
        ? offer.leftSpecs.map((r) => ({ ...r }))
        : [{ label: '', value: '' }]
    );
    setRightSpecs(
      offer.rightSpecs.length > 0
        ? offer.rightSpecs.map((r) => ({ ...r }))
        : [{ label: '', value: '' }]
    );
    setBomTitle(offer.bomTitle || '');
    setBomRows(
      offer.bomRows.length > 0
        ? offer.bomRows.map((r) => ({ ...r }))
        : [{ qty: '1', description: '', type: '', brand: '', isHeader: false }]
    );
    setImportStats(stats);
    setImportError(null);
  };

  const processExcelFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv', 'xlsm'].includes(ext)) {
      setImportError('صيغة الملف غير مدعومة. يرجى اختيار ملف إكسيل (.xlsx أو .xls أو .csv).');
      return;
    }

    setIsImporting(true);
    setImportError(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = readExcelWorkbook(buffer);
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        throw new Error('ملف الإكسيل لا يحتوي على أي أوراق عمل.');
      }
      const targetSheet = pickDefaultSheetName(wb.SheetNames, lineItem.description);
      const parsed = parseTechnicalOfferSheet(wb, targetSheet, lineItem.description);

      if (!undoSnapshot) {
        setUndoSnapshot(currentSnapshot());
      }
      setLoadedWorkbook(wb);
      setLoadedFileName(file.name);
      setSelectedSheet(targetSheet);
      applyParsedOffer(parsed.offer, parsed.stats);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف الإكسيل. تأكد من سلامة الملف وتنسيقه.'
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!loadedWorkbook) return;
    setSelectedSheet(sheetName);
    try {
      const parsed = parseTechnicalOfferSheet(loadedWorkbook, sheetName, lineItem.description);
      applyParsedOffer(parsed.offer, parsed.stats);
    } catch (err) {
      setImportStats(null);
      setImportError(
        err instanceof Error ? err.message : 'تعذر تحليل الورقة المختارة من الملف.'
      );
    }
  };

  const handleUndoImport = () => {
    if (!undoSnapshot) return;
    setLeftTitle(undoSnapshot.leftTitle);
    setRightTitle(undoSnapshot.rightTitle);
    setLeftSpecs(undoSnapshot.leftSpecs);
    setRightSpecs(undoSnapshot.rightSpecs);
    setBomTitle(undoSnapshot.bomTitle);
    setBomRows(undoSnapshot.bomRows);
    setUndoSnapshot(null);
    setLoadedWorkbook(null);
    setLoadedFileName(null);
    setSelectedSheet('');
    setImportStats(null);
    setImportError(null);
  };

  const applyPreset = () => {
    const preset = SWITCHGEAR_PRESET_OFFER(lineItem.description);
    setLeftTitle(preset.leftTitle);
    setRightTitle(preset.rightTitle);
    setLeftSpecs(preset.leftSpecs.map((r) => ({ ...r })));
    setRightSpecs(preset.rightSpecs.map((r) => ({ ...r })));
    setBomTitle(preset.bomTitle || '');
    setBomRows(preset.bomRows.map((r) => ({ ...r })));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLeft = leftSpecs.filter((r) => r.label.trim() || r.value.trim());
    const cleanRight = rightSpecs.filter((r) => r.label.trim() || r.value.trim());
    const cleanBom = bomRows.filter(
      (r) => r.description.trim() || r.qty.trim() || r.type.trim() || r.brand.trim()
    );
    if (cleanLeft.length === 0 && cleanRight.length === 0 && cleanBom.length === 0) {
      onSave(undefined);
      return;
    }
    onSave({
      leftTitle: leftTitle.trim() || 'ELECTRICAL CHARACTERISTICS',
      rightTitle: rightTitle.trim() || 'ENCLOSURE',
      leftSpecs: cleanLeft,
      rightSpecs: cleanRight,
      bomTitle: bomTitle.trim(),
      bomRows: cleanBom,
    });
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-700 shrink-0" />
              <span>العرض الفني للبند (Technical Offer)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              البند: <strong className="text-slate-800">{lineItem.description || 'بند بدون وصف'}</strong> · الكمية:{' '}
              <span className="font-mono tabular-nums">{lineItem.quantity}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={applyPreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>تعبئة نموذج لوحة جهد منخفض</span>
            </button>
            {lineItem.technicalOffer && (
              <button
                type="button"
                onClick={() => onSave(undefined)}
                className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                إزالة العرض الفني
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-6">
          {/* Excel Import & Template Strip */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void processExcelFile(file);
            }}
            className={`border rounded-xl p-4 transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/50 border-dashed'
                : 'border-slate-200 bg-slate-50/70'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-white border border-slate-200 text-emerald-700 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    استيراد العرض الفني من شيت إكسيل
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ارفع ملف إكسيل مطابق لنموذج العرض الفني (.xlsx أو .xls أو .csv) أو اسحبه وأفلته هنا لتعبئة الجداول تلقائياً.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.xlsm"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processExcelFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const hasRealData =
                      Boolean(lineItem.technicalOffer) ||
                      Boolean(importStats) ||
                      leftSpecs.some((r) => r.value.trim().length > 0) ||
                      bomRows.some((r) => r.description.trim().length > 0);
                    downloadTechnicalOfferTemplate(
                      lineItem,
                      hasRealData ? currentSnapshot() : undefined
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل قالب إكسيل</span>
                </button>
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isImporting ? 'جاري قراءة الملف...' : 'رفع شيت إكسيل'}</span>
                </button>
              </div>
            </div>

            {loadedWorkbook && (
              <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-slate-600">
                  {importStats ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : null}
                  <span className="font-medium text-slate-900 truncate max-w-[220px]">
                    {loadedFileName}
                  </span>
                  {importStats && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        العمود الأول:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {importStats.leftCount}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        العمود الثاني:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {importStats.rightCount}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        المكونات:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {importStats.bomCount}
                        </strong>
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {loadedWorkbook.SheetNames.length > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-slate-600">
                      <span>الورقة:</span>
                      <select
                        value={selectedSheet}
                        onChange={(e) => handleSheetChange(e.target.value)}
                        className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                      >
                        {loadedWorkbook.SheetNames.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {undoSnapshot && (
                    <button
                      type="button"
                      onClick={handleUndoImport}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>تراجع عن الاستيراد</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {importStats?.truncated && (
              <p className="mt-2 text-[11px] text-amber-700 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  تم اقتصاص بعض الصفوف الزائدة عن الحد المعتمد (بحد أقصى 40 مواصفة لكل عمود و80 مكوناً).
                </span>
              </p>
            )}

            {importError && (
              <p className="mt-3 pt-2.5 border-t border-rose-200 text-xs text-rose-700 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{importError}</span>
              </p>
            )}
          </div>

          {/* Two-column Technical Specifications */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left / First Spec Column */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/40">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={leftTitle}
                  onChange={(e) => setLeftTitle(e.target.value)}
                  placeholder="عنوان العمود الأول (مثال: ELECTRICAL CHARACTERISTICS)"
                  className="flex-1 px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setLeftSpecs((prev) => [...prev, { label: '', value: '' }])}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>صف</span>
                </button>
              </div>
              <div className="space-y-2">
                {leftSpecs.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) =>
                        setLeftSpecs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                        )
                      }
                      placeholder="المواصفة (مثال: MAIN B.B)"
                      className="w-2/5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded font-medium focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) =>
                        setLeftSpecs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                        )
                      }
                      placeholder="القيمة (مثال: 630A, 50HZ)"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setLeftSpecs((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Right / Second Spec Column */}
            <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/40">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={rightTitle}
                  onChange={(e) => setRightTitle(e.target.value)}
                  placeholder="عنوان العمود الثاني (مثال: ENCLOSURE)"
                  className="flex-1 px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setRightSpecs((prev) => [...prev, { label: '', value: '' }])}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>صف</span>
                </button>
              </div>
              <div className="space-y-2">
                {rightSpecs.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) =>
                        setRightSpecs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                        )
                      }
                      placeholder="المواصفة (مثال: IP / COLOR)"
                      className="w-2/5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded font-medium focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) =>
                        setRightSpecs((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                        )
                      }
                      placeholder="القيمة (مثال: IP42 / RAL 7035)"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setRightSpecs((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* BOM / Components Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-900">جدول المكونات والتوصيف الفني (BOM)</span>
                <input
                  type="text"
                  value={bomTitle}
                  onChange={(e) => setBomTitle(e.target.value)}
                  placeholder="عنوان اختياري لقائمة المكونات..."
                  className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 w-56"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBomRows((prev) => [
                      ...prev,
                      { qty: '', description: 'OUTGOING :', type: '', brand: '', isHeader: true },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>عنوان قسم فرعي (مثل INCOMING)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBomRows((prev) => [
                      ...prev,
                      { qty: '1', description: '', type: '', brand: '', isHeader: false },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة مكون</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-2 w-20 text-center">عنوان؟</th>
                    <th className="py-2 px-2 w-20">QTY</th>
                    <th className="py-2 px-2">DESCRIPTION</th>
                    <th className="py-2 px-2 w-44">TYPE / MODEL</th>
                    <th className="py-2 px-2 w-40">BRAND</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {bomRows.map((row, idx) => (
                    <tr key={idx} className={row.isHeader ? 'bg-amber-50/50' : 'bg-white'}>
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(row.isHeader)}
                          onChange={(e) =>
                            setBomRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, isHeader: e.target.checked } : r
                              )
                            )
                          }
                          className="rounded border-slate-300 text-blue-700 cursor-pointer"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          disabled={Boolean(row.isHeader)}
                          value={row.qty}
                          onChange={(e) =>
                            setBomRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r))
                            )
                          }
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono disabled:bg-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            setBomRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, description: e.target.value } : r
                              )
                            )
                          }
                          placeholder={row.isHeader ? 'INCOMING : / OUTGOING :' : 'وصف المكون الفني...'}
                          className={`w-full px-2 py-1 text-xs border border-slate-200 rounded ${
                            row.isHeader ? 'font-bold' : ''
                          }`}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          disabled={Boolean(row.isHeader)}
                          value={row.type}
                          onChange={(e) =>
                            setBomRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, type: e.target.value } : r))
                            )
                          }
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono disabled:bg-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          disabled={Boolean(row.isHeader)}
                          value={row.brand}
                          onChange={(e) =>
                            setBomRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, brand: e.target.value } : r))
                            )
                          }
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded disabled:bg-slate-100"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => setBomRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              حفظ العرض الفني للبند
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
