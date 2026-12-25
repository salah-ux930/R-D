import { useState, type CSSProperties } from 'react';
import { Layers, Palette, RotateCcw, X, Zap } from 'lucide-react';
import {
  DEFAULT_COVER_IMAGES,
  DEFAULT_PRINT_SETTINGS,
  DEFAULT_PRINT_TYPOGRAPHY,
  PRINT_DOC_META,
  PRINT_FONT_OPTIONS,
  type CoverImageSlotId,
  type PrintBrandingSettings,
  type PrintCoverImageItem,
  type PrintDocType,
  type PrintDocumentOverride,
  type PrintFontFamily,
  type PrintPaperMode,
  type PrintTypographySettings,
} from '../types/erp';
import { updateWorkspacePrintSettings } from '../lib/erpService';
import disconnectorImg from '../assets/images/mereco_disconnector_switch_1797618938008.jpg';
import overheadLineImg from '../assets/images/mereco_overhead_line_1797618935783.jpg';
import transmissionTowerImg from '../assets/images/mereco_transmission_tower_1797618936366.jpg';
import lightingPolesImg from '../assets/images/mereco_lighting_poles_1797618949071.jpg';
import switchgearImg from '../assets/images/mereco_switchgear_cabinets_1797618949101.jpg';

export const COMPANY_LETTERHEAD_IMAGE = '/assets/aistudio/image_4688962a.png';
export const COMPANY_STAMP_IMAGE = '/assets/aistudio/image_a6d4b613.png';

export const DEFAULT_COVER_ASSET_MAP: Record<CoverImageSlotId, string> = {
  disconnector: disconnectorImg,
  overhead: overheadLineImg,
  tower: transmissionTowerImg,
  poles: lightingPolesImg,
  switchgear: switchgearImg,
};

const VALID_WEIGHTS = new Set<number>([400, 500, 600, 700, 800]);
const VALID_FONT_IDS = new Set<string>(PRINT_FONT_OPTIONS.map((f) => f.id));

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampWeight(val: unknown, fallback: 400 | 500 | 600 | 700 | 800): 400 | 500 | 600 | 700 | 800 {
  const n = Number(val);
  return VALID_WEIGHTS.has(n) ? (n as 400 | 500 | 600 | 700 | 800) : fallback;
}

export function getPrintFontCss(fontFamily?: PrintFontFamily): string {
  const found = PRINT_FONT_OPTIONS.find((f) => f.id === fontFamily);
  return (found || PRINT_FONT_OPTIONS[0]).cssFamily;
}

export function resolveTypography(
  base?: Partial<PrintTypographySettings>,
  override?: Partial<PrintTypographySettings>
): PrintTypographySettings {
  const rawFamily = override?.fontFamily ?? base?.fontFamily ?? DEFAULT_PRINT_TYPOGRAPHY.fontFamily;
  const fontFamily: PrintFontFamily = VALID_FONT_IDS.has(rawFamily)
    ? (rawFamily as PrintFontFamily)
    : DEFAULT_PRINT_TYPOGRAPHY.fontFamily;

  return {
    fontFamily,
    fontWeight: clampWeight(
      override?.fontWeight ?? base?.fontWeight,
      DEFAULT_PRINT_TYPOGRAPHY.fontWeight
    ),
    baseFontSizePx: clampNum(
      override?.baseFontSizePx ?? base?.baseFontSizePx,
      9,
      18,
      DEFAULT_PRINT_TYPOGRAPHY.baseFontSizePx
    ),
    tableFontSizePx: clampNum(
      override?.tableFontSizePx ?? base?.tableFontSizePx,
      8.5,
      16,
      DEFAULT_PRINT_TYPOGRAPHY.tableFontSizePx
    ),
    headingFontSizePx: clampNum(
      override?.headingFontSizePx ?? base?.headingFontSizePx,
      14,
      30,
      DEFAULT_PRINT_TYPOGRAPHY.headingFontSizePx
    ),
    lineHeight: clampNum(
      override?.lineHeight ?? base?.lineHeight,
      1.15,
      2.2,
      DEFAULT_PRINT_TYPOGRAPHY.lineHeight
    ),
  };
}

export function resolveCoverImages(items?: PrintCoverImageItem[]): PrintCoverImageItem[] {
  const byId = new Map<CoverImageSlotId, PrintCoverImageItem>();
  if (Array.isArray(items)) {
    for (const item of items) {
      if (item && item.id) byId.set(item.id, item);
    }
  }
  return DEFAULT_COVER_IMAGES.map((def) => {
    const custom = byId.get(def.id);
    return {
      id: def.id,
      label: (custom?.label ?? def.label).trim() || def.label,
      url: custom?.url?.trim() || '',
      visible: custom ? custom.visible !== false : def.visible,
    };
  });
}

export function resolvePrintSettings(settings?: PrintBrandingSettings | null): PrintBrandingSettings {
  const rawPerDoc = settings?.perDocument || {};
  const perDocument: Partial<Record<PrintDocType, PrintDocumentOverride>> = {};
  (['quotation', 'technicalOffer', 'salesOrder', 'inspection'] as PrintDocType[]).forEach((doc) => {
    const item = rawPerDoc[doc];
    if (item && typeof item === 'object') {
      perDocument[doc] = {
        ...item,
        useGlobal: item.useGlobal !== false,
      };
    }
  });

  return {
    ...DEFAULT_PRINT_SETTINGS,
    ...(settings || {}),
    inspectionFormCode:
      settings?.inspectionFormCode?.trim() || DEFAULT_PRINT_SETTINGS.inspectionFormCode || 'ME-QC-401',
    defaultPaperMode: settings?.defaultPaperMode === 'preprinted' ? 'preprinted' : 'colored',
    preprintedTopMm: clampNum(settings?.preprintedTopMm, 10, 80, 38),
    preprintedBottomMm: clampNum(settings?.preprintedBottomMm, 10, 60, 35),
    showCoverShowcase: settings?.showCoverShowcase !== false,
    showStamp: settings?.showStamp !== false,
    stampWidthPx: clampNum(settings?.stampWidthPx, 70, 320, 176),
    stampOpacity: clampNum(settings?.stampOpacity, 15, 100, 100),
    letterheadImageData: settings?.letterheadImageData?.trim() || '',
    stampImageData: settings?.stampImageData?.trim() || '',
    typography: resolveTypography(settings?.typography),
    coverImages: resolveCoverImages(settings?.coverImages),
    perDocument,
  };
}

export interface ResolvedDocPrintSettings {
  brand: PrintBrandingSettings;
  docType: PrintDocType;
  usingCustom: boolean;
  paperMode: PrintPaperMode;
  topMm: number;
  bottomMm: number;
  showStamp: boolean;
  stampWidthPx: number;
  stampOpacity: number;
  showCoverPage: boolean;
  showCoverShowcase: boolean;
  hidePricesDefault: boolean;
  includeTechOffersDefault: boolean;
  title: string;
  formCode: string;
  typography: PrintTypographySettings;
  fontCss: string;
  pageStyle: CSSProperties;
  tableStyle: CSSProperties;
  headingStyle: CSSProperties;
}

export function resolveDocPrintSettings(
  settings: PrintBrandingSettings | null | undefined,
  docType: PrintDocType
): ResolvedDocPrintSettings {
  const brand = resolvePrintSettings(settings);
  const override = brand.perDocument?.[docType];
  const usingCustom = override?.useGlobal === false;
  const meta = PRINT_DOC_META[docType];

  const defaultFormCode =
    docType === 'quotation'
      ? brand.quotationFormCode || meta.defaultFormCode
      : docType === 'salesOrder'
        ? brand.salesOrderFormCode || meta.defaultFormCode
        : docType === 'inspection'
          ? brand.inspectionFormCode || meta.defaultFormCode
          : meta.defaultFormCode;

  const typography = usingCustom
    ? resolveTypography(brand.typography, override?.typography)
    : resolveTypography(brand.typography);

  const fontCss = getPrintFontCss(typography.fontFamily);

  const paperMode: PrintPaperMode =
    usingCustom && override?.paperMode
      ? override.paperMode === 'preprinted'
        ? 'preprinted'
        : 'colored'
      : brand.defaultPaperMode ?? 'colored';

  const topMm =
    usingCustom && override?.preprintedTopMm !== undefined
      ? clampNum(override.preprintedTopMm, 10, 80, brand.preprintedTopMm ?? 38)
      : brand.preprintedTopMm ?? 38;

  const bottomMm =
    usingCustom && override?.preprintedBottomMm !== undefined
      ? clampNum(override.preprintedBottomMm, 10, 60, brand.preprintedBottomMm ?? 35)
      : brand.preprintedBottomMm ?? 35;

  const showStamp =
    usingCustom && override?.showStamp !== undefined ? override.showStamp : brand.showStamp !== false;

  const stampWidthPx =
    usingCustom && override?.stampWidthPx !== undefined
      ? clampNum(override.stampWidthPx, 70, 320, brand.stampWidthPx ?? 176)
      : brand.stampWidthPx ?? 176;

  const stampOpacity =
    usingCustom && override?.stampOpacity !== undefined
      ? clampNum(override.stampOpacity, 15, 100, brand.stampOpacity ?? 100)
      : brand.stampOpacity ?? 100;

  const showCoverPage =
    usingCustom && override?.showCoverPage !== undefined ? override.showCoverPage : true;

  const showCoverShowcase =
    usingCustom && override?.showCoverShowcase !== undefined
      ? override.showCoverShowcase
      : brand.showCoverShowcase !== false;

  const hidePricesDefault =
    usingCustom && override?.hidePricesDefault !== undefined ? override.hidePricesDefault : true;

  const includeTechOffersDefault =
    usingCustom && override?.includeTechOffersDefault !== undefined
      ? override.includeTechOffersDefault
      : docType === 'quotation';

  const title =
    (usingCustom && override?.customTitle?.trim()) || meta.defaultTitle;

  const formCode =
    (usingCustom && override?.formCode?.trim()) || defaultFormCode;

  const pageStyle: CSSProperties = {
    fontFamily: fontCss,
    fontWeight: typography.fontWeight,
    fontSize: `${typography.baseFontSizePx}px`,
    lineHeight: typography.lineHeight,
  };

  const tableStyle: CSSProperties = {
    fontSize: `${typography.tableFontSizePx}px`,
    lineHeight: Math.max(1.2, typography.lineHeight - 0.1),
  };

  const headingStyle: CSSProperties = {
    fontSize: `${typography.headingFontSizePx}px`,
    fontWeight: Math.max(typography.fontWeight, 700),
  };

  return {
    brand,
    docType,
    usingCustom,
    paperMode,
    topMm,
    bottomMm,
    showStamp,
    stampWidthPx,
    stampOpacity,
    showCoverPage,
    showCoverShowcase,
    hidePricesDefault,
    includeTechOffersDefault,
    title,
    formCode,
    typography,
    fontCss,
    pageStyle,
    tableStyle,
    headingStyle,
  };
}

interface PrintHeaderProps {
  settings: PrintBrandingSettings;
  paperMode?: PrintPaperMode;
  topMm?: number;
}

export function PrintHeader({ settings, paperMode = 'colored', topMm }: PrintHeaderProps) {
  const reservedHeight = clampNum(topMm ?? settings.preprintedTopMm, 10, 80, 38);

  if (paperMode === 'preprinted') {
    return (
      <div
        dir="rtl"
        style={{ height: `${reservedHeight}mm` }}
        className="w-full shrink-0 flex items-center justify-center border-b border-dashed border-amber-300/90 bg-amber-50/30 print:border-0 print:bg-transparent select-none"
      >
        <span className="no-print text-[10.5px] font-medium text-amber-800 px-3 py-1 rounded bg-white/80 border border-amber-200">
          منطقة الترويسة المطبوعة مسبقاً ({reservedHeight} مم) — تُترك فارغة عند الطباعة
        </span>
      </div>
    );
  }

  if (settings.letterheadImageData) {
    return (
      <div className="relative z-10 w-full shrink-0 bg-white border-b border-slate-200 select-none overflow-hidden">
        <img
          src={settings.letterheadImageData}
          alt={settings.companyNameAr || 'ترويسة الشركة'}
          className="w-full h-auto max-h-[44mm] object-contain block mx-auto pointer-events-none"
        />
      </div>
    );
  }

  return (
    <div
      className="relative z-10 w-full shrink-0 overflow-hidden bg-white select-none"
      style={{ aspectRatio: '1280 / 212' }}
    >
      <img
        src={COMPANY_LETTERHEAD_IMAGE}
        alt={settings.companyNameAr || 'ترويسة الشركة'}
        className="absolute left-0 top-0 w-full max-w-none h-auto pointer-events-none"
        style={{ transform: 'translateY(-1.458%)' }}
      />
    </div>
  );
}

export function PrintWatermark({
  paperMode = 'colored',
  settings,
}: {
  paperMode?: PrintPaperMode;
  settings?: PrintBrandingSettings;
}) {
  if (paperMode === 'preprinted' || settings?.letterheadImageData) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center z-0 overflow-hidden"
    >
      <div
        className="relative w-[84%] overflow-hidden"
        style={{ aspectRatio: '1280 / 630' }}
      >
        <img
          src={COMPANY_LETTERHEAD_IMAGE}
          alt=""
          className="absolute left-0 top-0 w-full max-w-none h-auto mix-blend-multiply opacity-90"
          style={{ transform: 'translateY(-31.956%)' }}
        />
      </div>
    </div>
  );
}

interface PrintFooterProps {
  settings: PrintBrandingSettings;
  paperMode?: PrintPaperMode;
  bottomMm?: number;
}

export function PrintFooter({ settings, paperMode = 'colored', bottomMm }: PrintFooterProps) {
  const reservedHeight = clampNum(bottomMm ?? settings.preprintedBottomMm, 10, 60, 35);

  if (paperMode === 'preprinted') {
    return (
      <div
        dir="rtl"
        style={{ height: `${reservedHeight}mm` }}
        className="w-full shrink-0 mt-auto flex items-center justify-center border-t border-dashed border-amber-300/90 bg-amber-50/30 print:border-0 print:bg-transparent select-none"
      >
        <span className="no-print text-[10.5px] font-medium text-amber-800 px-3 py-1 rounded bg-white/80 border border-amber-200">
          منطقة التذييل المطبوع مسبقاً ({reservedHeight} مم) — يُترك فارغاً عند الطباعة
        </span>
      </div>
    );
  }

  if (settings.letterheadImageData) {
    return (
      <div
        dir="rtl"
        className="relative z-10 w-full shrink-0 mt-auto bg-white border-t-2 border-[#2d3194] px-6 py-2 text-[9.5px] text-slate-700 leading-relaxed select-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-900">{settings.address}</span>
          <span dir="ltr" className="font-mono text-[#2d3194]">
            {[settings.website, settings.email].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5 text-[9px] text-slate-600">
          <span dir="ltr" className="font-mono">
            {settings.telFax ? `Tel/Fax: ${settings.telFax}` : ''}
          </span>
          <span dir="ltr" className="font-mono">
            {settings.mobiles ? `Mob: ${settings.mobiles}` : ''}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative z-10 w-full shrink-0 mt-auto overflow-hidden bg-white select-none"
      style={{ aspectRatio: '1280 / 210' }}
    >
      <img
        src={COMPANY_LETTERHEAD_IMAGE}
        alt={settings.companyNameAr || 'تذييل الشركة'}
        className="absolute left-0 bottom-0 w-full max-w-none h-auto pointer-events-none"
      />
    </div>
  );
}

export function PrintStamp({
  settings,
  compact = false,
  widthPx,
  opacity,
  visible = true,
}: {
  settings: PrintBrandingSettings;
  paperMode?: PrintPaperMode;
  compact?: boolean;
  widthPx?: number;
  opacity?: number;
  visible?: boolean;
}) {
  if (!visible) return null;
  const baseWidth = clampNum(widthPx ?? settings.stampWidthPx, 70, 320, 176);
  const effectiveWidth = compact ? Math.max(64, Math.round(baseWidth * 0.72)) : baseWidth;
  const effectiveOpacity = clampNum(opacity ?? settings.stampOpacity, 15, 100, 100) / 100;

  return (
    <div className="flex flex-col items-center text-center select-none">
      {!compact && settings.stampLabel && (
        <p className="text-[11px] font-bold text-slate-900 mb-1">{settings.stampLabel}</p>
      )}
      <img
        src={settings.stampImageData || COMPANY_STAMP_IMAGE}
        alt={settings.stampLabel || 'ختم الشركة'}
        style={{ width: `${effectiveWidth}px`, opacity: effectiveOpacity }}
        className="h-auto object-contain mix-blend-multiply pointer-events-none"
      />
    </div>
  );
}

function CoverPhotoSlot({
  src,
  alt,
  fallbackTitle,
  imgClassName,
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  imgClassName: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return (
      <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center p-2 text-center">
        <Zap className="w-6 h-6 text-[#2d3194] mb-1" />
        <span className="text-[10px] font-bold text-slate-700">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={imgClassName}
    />
  );
}

export function PrintCoverProductShowcase({
  coverImages,
}: {
  coverImages?: PrintCoverImageItem[];
}) {
  const resolved = resolveCoverImages(coverImages);
  const byId = new Map(resolved.map((item) => [item.id, item]));
  const row1 = (['disconnector', 'overhead'] as CoverImageSlotId[])
    .map((id) => byId.get(id)!)
    .filter((item) => item.visible);
  const row2 = (['tower', 'poles', 'switchgear'] as CoverImageSlotId[])
    .map((id) => byId.get(id)!)
    .filter((item) => item.visible);

  if (row1.length === 0 && row2.length === 0) return null;

  const getSrc = (item: PrintCoverImageItem) => item.url || DEFAULT_COVER_ASSET_MAP[item.id];

  const getRow2Span = (id: CoverImageSlotId, count: number) => {
    if (count === 1) return 'col-span-12';
    if (count === 2) return 'col-span-6';
    if (id === 'tower') return 'col-span-3';
    if (id === 'poles') return 'col-span-4';
    return 'col-span-5';
  };

  return (
    <div className="my-3 space-y-2.5 select-none">
      {row1.length > 0 && (
        <div className={`grid gap-2.5 ${row1.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {row1.map((item) => (
            <div
              key={item.id}
              className={`border border-slate-300 rounded h-32 overflow-hidden ${
                item.id === 'overhead' ? 'bg-sky-700' : 'bg-slate-100'
              }`}
            >
              <CoverPhotoSlot
                src={getSrc(item)}
                alt={item.label}
                fallbackTitle={item.label}
                imgClassName="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      )}

      {row2.length > 0 && (
        <div className="grid grid-cols-12 gap-2.5 h-44">
          {row2.map((item) => {
            const spanClass = getRow2Span(item.id, row2.length);
            if (item.id === 'poles') {
              return (
                <div
                  key={item.id}
                  className={`${spanClass} bg-white border border-slate-300 rounded p-2 flex flex-col justify-between overflow-hidden`}
                >
                  <div className="text-center leading-tight pb-1 border-b border-slate-100">
                    <p className="text-[10px] font-serif font-bold tracking-wide text-slate-800">
                      AREA AND STREET
                    </p>
                    <p className="text-[10px] font-serif font-bold tracking-wide text-slate-800">
                      LIGHT POLES
                    </p>
                  </div>
                  <div className="flex-1 min-h-0 flex items-center justify-center pt-1">
                    <CoverPhotoSlot
                      src={getSrc(item)}
                      alt={item.label}
                      fallbackTitle={item.label}
                      imgClassName="w-full h-full object-contain"
                    />
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className={`${spanClass} border border-slate-300 rounded overflow-hidden ${
                  item.id === 'tower' ? 'bg-blue-950' : 'bg-slate-100'
                }`}
              >
                <CoverPhotoSlot
                  src={getSrc(item)}
                  alt={item.label}
                  fallbackTitle={item.label}
                  imgClassName="w-full h-full object-cover"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PrintPaperModeToolbarControlsProps {
  paperMode: PrintPaperMode;
  onPaperModeChange: (mode: PrintPaperMode) => void;
  topMm: number;
  bottomMm: number;
  onTopMmChange: (val: number) => void;
  onBottomMmChange: (val: number) => void;
}

export function PrintPaperModeToolbarControls({
  paperMode,
  onPaperModeChange,
  topMm,
  bottomMm,
  onTopMmChange,
  onBottomMmChange,
}: PrintPaperModeToolbarControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
        <button
          type="button"
          onClick={() => onPaperModeChange('colored')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            paperMode === 'colored'
              ? 'bg-[#2d3194] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          <span>ورق الشركة الرسمي</span>
        </button>
        <button
          type="button"
          onClick={() => onPaperModeChange('preprinted')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            paperMode === 'preprinted'
              ? 'bg-[#e67819] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>ورق مطبوع مسبقاً</span>
        </button>
      </div>

      {paperMode === 'preprinted' && (
        <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
          <label className="inline-flex items-center gap-1 whitespace-nowrap">
            <span>فراغ علوي:</span>
            <input
              type="number"
              min={10}
              max={80}
              value={topMm}
              onChange={(e) =>
                onTopMmChange(Math.min(80, Math.max(10, Number(e.target.value) || 38)))
              }
              className="w-12 px-1.5 py-0.5 bg-white border border-amber-300 rounded text-center font-mono text-[11px]"
            />
            <span>مم</span>
          </label>
          <span className="text-amber-300">|</span>
          <label className="inline-flex items-center gap-1 whitespace-nowrap">
            <span>فراغ سفلي:</span>
            <input
              type="number"
              min={10}
              max={60}
              value={bottomMm}
              onChange={(e) =>
                onBottomMmChange(Math.min(60, Math.max(10, Number(e.target.value) || 35)))
              }
              className="w-12 px-1.5 py-0.5 bg-white border border-amber-300 rounded text-center font-mono text-[11px]"
            />
            <span>مم</span>
          </label>
        </div>
      )}
    </div>
  );
}

interface PrintSettingsModalProps {
  workspaceId: string;
  currentSettings?: PrintBrandingSettings;
  onSaved: (saved: PrintBrandingSettings) => void;
  onClose: () => void;
}

export function PrintSettingsModal({
  workspaceId,
  currentSettings,
  onSaved,
  onClose,
}: PrintSettingsModalProps) {
  const [form, setForm] = useState<PrintBrandingSettings>(() =>
    resolvePrintSettings(currentSettings)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const resolved = resolvePrintSettings(form);
    try {
      await updateWorkspacePrintSettings(workspaceId, resolved);
      onSaved(resolved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ إعدادات الطباعة');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-[70] bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">تخصيص الترويسة وإعدادات الورق</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تُطبق هذه البيانات على كافة عروض الأسعار وأوامر البيع ومحاضر الفحص المطبوعة.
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

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <p className="text-rose-700 bg-rose-50 p-3 rounded-lg border border-rose-200">{error}</p>
          )}

          {/* Pre-printed vs Colored Default Mode + Calibrated Margins */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900">وضع الطباعة الافتراضي وهوامش الورق المطبوع</span>
              <div className="inline-flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, defaultPaperMode: 'colored' })}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    form.defaultPaperMode !== 'preprinted'
                      ? 'bg-[#2d3194] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ورق الشركة الرسمي (بالترويسة والعلامة المائية)
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, defaultPaperMode: 'preprinted' })}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                    form.defaultPaperMode === 'preprinted'
                      ? 'bg-[#e67819] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ورق مطبوع مسبقاً (بدون ترويسة)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  الفراغ العلوي المحجوز للترويسة (مم)
                </label>
                <input
                  type="number"
                  min={10}
                  max={80}
                  value={form.preprintedTopMm ?? 38}
                  onChange={(e) =>
                    setForm({ ...form, preprintedTopMm: Number(e.target.value) || 38 })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  الفراغ السفلي المحجوز للتذييل (مم)
                </label>
                <input
                  type="number"
                  min={10}
                  max={60}
                  value={form.preprintedBottomMm ?? 35}
                  onChange={(e) =>
                    setForm({ ...form, preprintedBottomMm: Number(e.target.value) || 35 })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.showCoverShowcase !== false}
                    onChange={(e) => setForm({ ...form, showCoverShowcase: e.target.checked })}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>إظهار صور المنتجات بالغلاف</span>
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">اسم الشركة (عربي)</label>
              <input
                type="text"
                value={form.companyNameAr}
                onChange={(e) => setForm({ ...form, companyNameAr: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">اسم الشركة (إنجليزي)</label>
              <input
                type="text"
                dir="ltr"
                value={form.companyNameEn}
                onChange={(e) => setForm({ ...form, companyNameEn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">النشاط التفصيلي (عربي)</label>
              <input
                type="text"
                value={form.companySubtitleAr}
                onChange={(e) => setForm({ ...form, companySubtitleAr: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">النشاط التفصيلي (إنجليزي)</label>
              <input
                type="text"
                dir="ltr"
                value={form.companySubtitleEn}
                onChange={(e) => setForm({ ...form, companySubtitleEn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">العنوان في التذييل</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">التليفون والفاكس</label>
              <input
                type="text"
                dir="ltr"
                value={form.telFax}
                onChange={(e) => setForm({ ...form, telFax: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">أرقام الموبايل</label>
              <input
                type="text"
                dir="ltr"
                value={form.mobiles}
                onChange={(e) => setForm({ ...form, mobiles: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">الموقع الإلكتروني</label>
              <input
                type="text"
                dir="ltr"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
              <input
                type="text"
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">كود نموذج العرض</label>
              <input
                type="text"
                dir="ltr"
                value={form.quotationFormCode}
                onChange={(e) => setForm({ ...form, quotationFormCode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">كود نموذج أمر البيع</label>
              <input
                type="text"
                dir="ltr"
                value={form.salesOrderFormCode}
                onChange={(e) => setForm({ ...form, salesOrderFormCode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">رقم الإصدار</label>
              <input
                type="text"
                dir="ltr"
                value={form.salesOrderIssueNo}
                onChange={(e) => setForm({ ...form, salesOrderIssueNo: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">اسم الختم والتوقيع</label>
              <input
                type="text"
                value={form.stampLabel}
                onChange={(e) => setForm({ ...form, stampLabel: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setForm({ ...DEFAULT_PRINT_SETTINGS })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>

            <div className="flex items-center gap-2">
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
                className="px-5 py-2 text-xs font-semibold text-white bg-[#2d3194] rounded-lg hover:bg-[#23277a] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
