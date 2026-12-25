import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  RotateCcw,
  Save,
  ShoppingBag,
  Type,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_COVER_IMAGES,
  DEFAULT_PRINT_SETTINGS,
  DEFAULT_PRINT_TYPOGRAPHY,
  PRINT_DOC_META,
  PRINT_FONT_OPTIONS,
  PRINT_WEIGHT_OPTIONS,
  type CoverImageSlotId,
  type PrintBrandingSettings,
  type PrintCoverImageItem,
  type PrintDocType,
  type PrintDocumentOverride,
  type PrintFontFamily,
  type PrintPaperMode,
  type PrintTypographySettings,
  type Workspace,
} from '../types/erp';
import { updateWorkspacePrintSettings } from '../lib/erpService';
import {
  compressImageToDataUrl,
  estimatePrintSettingsBytes,
  formatBytesKb,
  MAX_PRINT_SETTINGS_BYTES,
} from '../lib/printImageUtils';
import {
  COMPANY_STAMP_IMAGE,
  DEFAULT_COVER_ASSET_MAP,
  PrintCoverProductShowcase,
  PrintFooter,
  PrintHeader,
  PrintWatermark,
  resolveCoverImages,
  resolveDocPrintSettings,
  resolvePrintSettings,
  resolveTypography,
} from './PrintBrandChrome';

interface SettingsViewProps {
  workspace: Workspace;
  canManageSettings: boolean;
  onNotify: (msg: string) => void;
}

type SettingsTabId = 'general' | 'media' | PrintDocType;

const DOC_TABS: { id: PrintDocType; label: string; icon: typeof FileText }[] = [
  { id: 'quotation', label: 'عرض السعر', icon: FileSpreadsheet },
  { id: 'technicalOffer', label: 'العرض الفني', icon: FileText },
  { id: 'salesOrder', label: 'أمر البيع', icon: ShoppingBag },
  { id: 'inspection', label: 'محضر الفحص', icon: ClipboardCheck },
];

export function SettingsView({ workspace, canManageSettings, onNotify }: SettingsViewProps) {
  const initialSettings = useMemo(
    () => resolvePrintSettings(workspace.printSettings),
    [workspace.printSettings]
  );

  const [form, setForm] = useState<PrintBrandingSettings>(() => initialSettings);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const letterheadInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);
  const coverInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const payloadBytes = useMemo(() => estimatePrintSettingsBytes(form), [form]);
  const payloadRatio = Math.min(100, Math.round((payloadBytes / MAX_PRINT_SETTINGS_BYTES) * 100));
  const payloadNearLimit = payloadBytes > 700_000;
  const payloadOverLimit = payloadBytes > MAX_PRINT_SETTINGS_BYTES;

  const previewDocType: PrintDocType =
    activeTab === 'general' || activeTab === 'media' ? 'quotation' : activeTab;
  const previewCfg = useMemo(
    () => resolveDocPrintSettings(form, previewDocType),
    [form, previewDocType]
  );

  const typography = resolveTypography(form.typography);
  const coverImages = resolveCoverImages(form.coverImages);

  const updateForm = (updater: (prev: PrintBrandingSettings) => PrintBrandingSettings) => {
    setForm((prev) => updater(prev));
    setIsDirty(true);
    setError(null);
  };

  const updateGlobalTypography = (patch: Partial<PrintTypographySettings>) => {
    updateForm((prev) => ({
      ...prev,
      typography: {
        ...resolveTypography(prev.typography),
        ...patch,
      },
    }));
  };

  const updateCoverSlot = (id: CoverImageSlotId, patch: Partial<PrintCoverImageItem>) => {
    updateForm((prev) => ({
      ...prev,
      coverImages: resolveCoverImages(prev.coverImages).map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const updateDocOverride = (
    docType: PrintDocType,
    patch: Partial<PrintDocumentOverride>
  ) => {
    updateForm((prev) => {
      const current = prev.perDocument?.[docType] || { useGlobal: true };
      return {
        ...prev,
        perDocument: {
          ...(prev.perDocument || {}),
          [docType]: {
            ...current,
            ...patch,
          },
        },
      };
    });
  };

  const updateDocTypography = (
    docType: PrintDocType,
    patch: Partial<PrintTypographySettings>
  ) => {
    updateForm((prev) => {
      const current = prev.perDocument?.[docType] || { useGlobal: false };
      return {
        ...prev,
        perDocument: {
          ...(prev.perDocument || {}),
          [docType]: {
            ...current,
            useGlobal: false,
            typography: {
              ...(current.typography || {}),
              ...patch,
            },
          },
        },
      };
    });
  };

  const handleImageUpload = async (
    slotKey: string,
    file: File | undefined,
    options: { maxWidth: number; maxHeight: number; quality: number; preserveAlpha?: boolean },
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (PNG / JPG / WebP).');
      return;
    }
    setUploadingSlot(slotKey);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, options);
      onDone(dataUrl);
      onNotify('تم ضغط الصورة وتجهيزها — اضغط «حفظ الإعدادات» لتطبيقها');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر معالجة الصورة المختارة');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSave = async () => {
    if (!canManageSettings) return;
    if (payloadOverLimit) {
      setError(
        `حجم الإعدادات والصور (${formatBytesKb(payloadBytes)}) يتجاوز الحد الأقصى المسموح (${formatBytesKb(MAX_PRINT_SETTINGS_BYTES)}). يرجى تقليل حجم الصور أو استخدام روابط خارجية.`
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const resolved = resolvePrintSettings(form);
      await updateWorkspacePrintSettings(workspace.id, resolved);
      setForm(resolved);
      setIsDirty(false);
      onNotify('تم حفظ إعدادات الطباعة والمظهر وتطبيقها على كافة المستندات');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ إعدادات الطباعة');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    updateForm(() => resolvePrintSettings(DEFAULT_PRINT_SETTINGS));
    onNotify('تمت استعادة الإعدادات الافتراضية مؤقتاً — اضغط «حفظ الإعدادات» للتأكيد');
  };

  const handleDiscard = () => {
    setForm(resolvePrintSettings(workspace.printSettings));
    setIsDirty(false);
    setError(null);
  };

  const activeDocMeta =
    activeTab !== 'general' && activeTab !== 'media' ? PRINT_DOC_META[activeTab] : null;
  const activeDocOverride: PrintDocumentOverride =
    activeTab !== 'general' && activeTab !== 'media'
      ? form.perDocument?.[activeTab] || { useGlobal: true }
      : { useGlobal: true };
  const activeDocIsCustom = activeDocOverride.useGlobal === false;
  const activeDocTypo =
    activeTab !== 'general' && activeTab !== 'media'
      ? resolveTypography(form.typography, activeDocIsCustom ? activeDocOverride.typography : undefined)
      : typography;

  const isColoredPreview = previewCfg.paperMode === 'colored';

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">إعدادات الطباعة والمظهر</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تحكم في الخط والحجم والتقل والصور والختم والغلاف بشكل عام أو مخصص لكل نوع طباعة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0">
              تغييرات غير محفوظة
            </span>
          )}
          {canManageSettings && isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              تراجع
            </button>
          )}
          {canManageSettings && (
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          )}
          {canManageSettings && (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || payloadOverLimit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</span>
            </button>
          )}
        </div>
      </div>

      {!canManageSettings && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            وضع القراءة فقط: تعديل إعدادات الطباعة متاح لمدير النظام أو أصحاب صلاحية «إدارة المستخدمين والصلاحيات».
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'general'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          <span>الإعدادات العامة والخط</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('media')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'media'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>الصور والغلاف والختم</span>
        </button>

        <span className="h-5 w-px bg-slate-200 mx-1 hidden sm:inline-block" aria-hidden="true" />

        {DOC_TABS.map((tab) => {
          const Icon = tab.icon;
          const isCustom = form.perDocument?.[tab.id]?.useGlobal === false;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {isCustom && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-amber-500'}`}
                  title="له إعدادات مخصصة"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main 2-column layout: Controls + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Controls Column */}
        <fieldset disabled={!canManageSettings} className="xl:col-span-7 space-y-4 min-w-0 disabled:opacity-80">
          {activeTab === 'general' && (
            <>
              {/* Typography Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">الخط والحجم والتقل الافتراضي</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      يُطبق على جميع المطبوعات التي تستخدم الإعدادات العامة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateGlobalTypography({ ...DEFAULT_PRINT_TYPOGRAPHY })}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    إعادة ضبط الخط
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">نوع الخط (Font Family)</label>
                    <select
                      value={typography.fontFamily}
                      onChange={(e) =>
                        updateGlobalTypography({ fontFamily: e.target.value as PrintFontFamily })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {PRINT_FONT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">تقل / سُمك الخط (Weight)</label>
                    <select
                      value={typography.fontWeight}
                      onChange={(e) =>
                        updateGlobalTypography({
                          fontWeight: Number(e.target.value) as 400 | 500 | 600 | 700 | 800,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {PRINT_WEIGHT_OPTIONS.map((w) => (
                        <option key={w.value} value={w.value}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <RangeField
                    label="حجم الخط الأساسي"
                    value={typography.baseFontSizePx}
                    min={9}
                    max={18}
                    step={0.5}
                    unit="px"
                    onChange={(v) => updateGlobalTypography({ baseFontSizePx: v })}
                  />
                  <RangeField
                    label="حجم خط الجداول"
                    value={typography.tableFontSizePx}
                    min={8.5}
                    max={16}
                    step={0.5}
                    unit="px"
                    onChange={(v) => updateGlobalTypography({ tableFontSizePx: v })}
                  />
                  <RangeField
                    label="حجم العناوين الرئيسية"
                    value={typography.headingFontSizePx}
                    min={14}
                    max={30}
                    step={1}
                    unit="px"
                    onChange={(v) => updateGlobalTypography({ headingFontSizePx: v })}
                  />
                  <RangeField
                    label="ارتفاع السطر (Line Height)"
                    value={typography.lineHeight}
                    min={1.15}
                    max={2.2}
                    step={0.05}
                    unit=""
                    onChange={(v) => updateGlobalTypography({ lineHeight: v })}
                  />
                </div>
              </div>

              {/* Paper Mode & Margins Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">وضع الورق والهوامش الافتراضية</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <PaperModeToggle
                    value={form.defaultPaperMode ?? 'colored'}
                    onChange={(mode) => updateForm((prev) => ({ ...prev, defaultPaperMode: mode }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      الفراغ العلوي للورق المطبوع مسبقاً (مم)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={80}
                      value={form.preprintedTopMm ?? 38}
                      onChange={(e) =>
                        updateForm((prev) => ({
                          ...prev,
                          preprintedTopMm: Number(e.target.value) || 38,
                        }))
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      الفراغ السفلي للورق المطبوع مسبقاً (مم)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={60}
                      value={form.preprintedBottomMm ?? 35}
                      onChange={(e) =>
                        updateForm((prev) => ({
                          ...prev,
                          preprintedBottomMm: Number(e.target.value) || 35,
                        }))
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Company Identity & Form Codes Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">بيانات الشركة وأكواد النماذج</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label="اسم الشركة (عربي)"
                    value={form.companyNameAr}
                    onChange={(v) => updateForm((p) => ({ ...p, companyNameAr: v }))}
                  />
                  <TextField
                    label="اسم الشركة (إنجليزي)"
                    dir="ltr"
                    value={form.companyNameEn}
                    onChange={(v) => updateForm((p) => ({ ...p, companyNameEn: v }))}
                  />
                  <TextField
                    label="النشاط التفصيلي (عربي)"
                    value={form.companySubtitleAr}
                    onChange={(v) => updateForm((p) => ({ ...p, companySubtitleAr: v }))}
                  />
                  <TextField
                    label="النشاط التفصيلي (إنجليزي)"
                    dir="ltr"
                    value={form.companySubtitleEn}
                    onChange={(v) => updateForm((p) => ({ ...p, companySubtitleEn: v }))}
                  />
                </div>

                <TextField
                  label="العنوان في التذييل"
                  value={form.address}
                  onChange={(v) => updateForm((p) => ({ ...p, address: v }))}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextField
                    label="التليفون والفاكس"
                    dir="ltr"
                    mono
                    value={form.telFax}
                    onChange={(v) => updateForm((p) => ({ ...p, telFax: v }))}
                  />
                  <TextField
                    label="أرقام الموبايل"
                    dir="ltr"
                    mono
                    value={form.mobiles}
                    onChange={(v) => updateForm((p) => ({ ...p, mobiles: v }))}
                  />
                  <TextField
                    label="الموقع الإلكتروني"
                    dir="ltr"
                    mono
                    value={form.website}
                    onChange={(v) => updateForm((p) => ({ ...p, website: v }))}
                  />
                  <TextField
                    label="البريد الإلكتروني"
                    dir="ltr"
                    mono
                    value={form.email}
                    onChange={(v) => updateForm((p) => ({ ...p, email: v }))}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <TextField
                    label="كود عرض السعر"
                    dir="ltr"
                    mono
                    value={form.quotationFormCode}
                    onChange={(v) => updateForm((p) => ({ ...p, quotationFormCode: v }))}
                  />
                  <TextField
                    label="كود أمر البيع"
                    dir="ltr"
                    mono
                    value={form.salesOrderFormCode}
                    onChange={(v) => updateForm((p) => ({ ...p, salesOrderFormCode: v }))}
                  />
                  <TextField
                    label="رقم الإصدار"
                    dir="ltr"
                    mono
                    value={form.salesOrderIssueNo}
                    onChange={(v) => updateForm((p) => ({ ...p, salesOrderIssueNo: v }))}
                  />
                  <TextField
                    label="كود محضر الفحص"
                    dir="ltr"
                    mono
                    value={form.inspectionFormCode || 'ME-QC-401'}
                    onChange={(v) => updateForm((p) => ({ ...p, inspectionFormCode: v }))}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'media' && (
            <>
              {/* Storage Footprint Meter */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">حجم الصور والإعدادات المحفوظة</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      payloadOverLimit
                        ? 'text-rose-700'
                        : payloadNearLimit
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {formatBytesKb(payloadBytes)} / {formatBytesKb(MAX_PRINT_SETTINGS_BYTES)}
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      payloadOverLimit
                        ? 'bg-rose-600'
                        : payloadNearLimit
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                    }`}
                    style={{ width: `${payloadRatio}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  يتم ضغط الصور المرفوعة تلقائياً للحفاظ على سرعة الطباعة والمزامنة عبر جميع الأجهزة.
                </p>
              </div>

              {/* Letterhead Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">صورة الترويسة (الهيدر)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      عند رفع ترويسة مخصصة تُستخدم أعلى كل صفحة مع تذييل نصي نظيف تلقائياً.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={letterheadInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleImageUpload(
                          'letterhead',
                          file,
                          { maxWidth: 1200, maxHeight: 340, quality: 0.72, preserveAlpha: false },
                          (dataUrl) =>
                            updateForm((p) => ({ ...p, letterheadImageData: dataUrl }))
                        );
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => letterheadInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingSlot === 'letterhead' ? 'جاري الضغط...' : 'رفع صورة'}</span>
                    </button>
                    {form.letterheadImageData && (
                      <button
                        type="button"
                        onClick={() => updateForm((p) => ({ ...p, letterheadImageData: '' }))}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        الافتراضية
                      </button>
                    )}
                  </div>
                </div>

                {form.letterheadImageData ? (
                  <div className="border border-slate-200 rounded-lg p-2 bg-slate-50">
                    <img
                      src={form.letterheadImageData}
                      alt="معاينة الترويسة"
                      className="w-full h-auto max-h-28 object-contain bg-white rounded"
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    يتم حالياً استخدام الترويسة الرسمية الافتراضية والعلامة المائية المدمجة.
                  </p>
                )}
              </div>

              {/* Stamp Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">ختم الشركة والتوقيع</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تحكم في صورة الختم، حجمه، شفافيته، وظهوره الافتراضي.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={stampInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleImageUpload(
                          'stamp',
                          file,
                          { maxWidth: 460, maxHeight: 280, quality: 0.78, preserveAlpha: true },
                          (dataUrl) =>
                            updateForm((p) => ({ ...p, stampImageData: dataUrl }))
                        );
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => stampInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingSlot === 'stamp' ? 'جاري الضغط...' : 'تغيير صورة الختم'}</span>
                    </button>
                    {form.stampImageData && (
                      <button
                        type="button"
                        onClick={() => updateForm((p) => ({ ...p, stampImageData: '' }))}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        الافتراضي
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4 border border-slate-200 rounded-lg bg-slate-50 p-3 flex flex-col items-center justify-center min-h-[110px]">
                    <img
                      src={form.stampImageData || COMPANY_STAMP_IMAGE}
                      alt="معاينة الختم"
                      style={{
                        width: `${Math.min(140, form.stampWidthPx ?? 176)}px`,
                        opacity: (form.stampOpacity ?? 100) / 100,
                      }}
                      className="h-auto object-contain mix-blend-multiply"
                    />
                  </div>
                  <div className="sm:col-span-8 space-y-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-slate-800 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.showStamp !== false}
                          onChange={(e) =>
                            updateForm((p) => ({ ...p, showStamp: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        <span>إظهار الختم افتراضياً في المطبوعات</span>
                      </label>
                    </div>
                    <TextField
                      label="عنوان التوقيع أعلى الختم"
                      value={form.stampLabel}
                      onChange={(v) => updateForm((p) => ({ ...p, stampLabel: v }))}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <RangeField
                        label="عرض الختم"
                        value={form.stampWidthPx ?? 176}
                        min={70}
                        max={320}
                        step={4}
                        unit="px"
                        onChange={(v) => updateForm((p) => ({ ...p, stampWidthPx: v }))}
                      />
                      <RangeField
                        label="درجة الوضوح"
                        value={form.stampOpacity ?? 100}
                        min={15}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => updateForm((p) => ({ ...p, stampOpacity: v }))}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Cover Images Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">صور الغلاف التعريفية (5 خانات)</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      يمكنك رفع صورة مضغوطة أو لصق رابط صورة خارجي أو إخفاء أي خانة من صفحة الغلاف.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-slate-800 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showCoverShowcase !== false}
                      onChange={(e) =>
                        updateForm((p) => ({ ...p, showCoverShowcase: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span>إظهار شبكة الصور بالغلاف</span>
                  </label>
                </div>

                <div className="space-y-3">
                  {coverImages.map((slot) => {
                    const defaultMeta = DEFAULT_COVER_IMAGES.find((d) => d.id === slot.id);
                    const previewSrc = slot.url || DEFAULT_COVER_ASSET_MAP[slot.id];
                    return (
                      <div
                        key={slot.id}
                        className={`border rounded-xl p-3 flex flex-col sm:flex-row gap-3 items-start sm:items-center ${
                          slot.visible ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-slate-50/70 opacity-75'
                        }`}
                      >
                        <div className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <img
                            src={previewSrc}
                            alt={slot.label}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0 w-full space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={slot.label}
                              onChange={(e) => updateCoverSlot(slot.id, { label: e.target.value })}
                              placeholder={defaultMeta?.label}
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() => updateCoverSlot(slot.id, { visible: !slot.visible })}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                                slot.visible
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {slot.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              <span>{slot.visible ? 'ظاهرة' : 'مخفية'}</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="url"
                              dir="ltr"
                              value={slot.url?.startsWith('data:') ? '' : slot.url || ''}
                              onChange={(e) => updateCoverSlot(slot.id, { url: e.target.value })}
                              placeholder={
                                slot.url?.startsWith('data:')
                                  ? 'تم رفع صورة مخصصة من الجهاز (مضغوطة)'
                                  : 'أو الصق رابط صورة HTTPS...'
                              }
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700"
                            />
                            <input
                              ref={(el) => {
                                coverInputRefs.current[slot.id] = el;
                              }}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                void handleImageUpload(
                                  `cover_${slot.id}`,
                                  file,
                                  { maxWidth: 680, maxHeight: 460, quality: 0.68, preserveAlpha: false },
                                  (dataUrl) => updateCoverSlot(slot.id, { url: dataUrl })
                                );
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => coverInputRefs.current[slot.id]?.click()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingSlot === `cover_${slot.id}` ? 'جاري الضغط...' : 'رفع'}</span>
                            </button>
                            {slot.url && (
                              <button
                                type="button"
                                onClick={() => updateCoverSlot(slot.id, { url: '' })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                الافتراضية
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeDocMeta && activeTab !== 'general' && activeTab !== 'media' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    إعدادات طباعة: {activeDocMeta.label}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{activeDocMeta.description}</p>
                </div>

                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={activeDocIsCustom}
                    onChange={(e) => {
                      const useCustom = e.target.checked;
                      updateDocOverride(activeTab, {
                        useGlobal: !useCustom,
                        ...(useCustom
                          ? {
                              paperMode: activeDocOverride.paperMode ?? form.defaultPaperMode ?? 'colored',
                              preprintedTopMm:
                                activeDocOverride.preprintedTopMm ?? form.preprintedTopMm ?? 38,
                              preprintedBottomMm:
                                activeDocOverride.preprintedBottomMm ?? form.preprintedBottomMm ?? 35,
                              showStamp: activeDocOverride.showStamp ?? form.showStamp !== false,
                              stampWidthPx: activeDocOverride.stampWidthPx ?? form.stampWidthPx ?? 176,
                              stampOpacity: activeDocOverride.stampOpacity ?? form.stampOpacity ?? 100,
                              showCoverPage: activeDocOverride.showCoverPage ?? true,
                              showCoverShowcase:
                                activeDocOverride.showCoverShowcase ?? form.showCoverShowcase !== false,
                              hidePricesDefault: activeDocOverride.hidePricesDefault ?? true,
                              includeTechOffersDefault:
                                activeDocOverride.includeTechOffersDefault ?? activeTab === 'quotation',
                              customTitle: activeDocOverride.customTitle ?? activeDocMeta.defaultTitle,
                              formCode:
                                activeDocOverride.formCode ??
                                (activeTab === 'quotation'
                                  ? form.quotationFormCode
                                  : activeTab === 'salesOrder'
                                    ? form.salesOrderFormCode
                                    : activeTab === 'inspection'
                                      ? form.inspectionFormCode || 'ME-QC-401'
                                      : activeDocMeta.defaultFormCode),
                              typography: activeDocOverride.typography ?? { ...typography },
                            }
                          : {}),
                      });
                    }}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span className="font-semibold text-slate-800">تخصيص مستقل لهذا النموذج</span>
                </label>
              </div>

              {!activeDocIsCustom ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2">
                  <Check className="w-6 h-6 text-emerald-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-900">
                    هذا النموذج يستخدم الإعدادات العامة حالياً
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    فعّل خيار «تخصيص مستقل لهذا النموذج» بالأعلى لتحديد خط أو حجم أو هوامش أو عنوان أو خيارات ختم مختلفة لـ «{activeDocMeta.label}» فقط.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Title & Form Code */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextField
                      label="عنوان المستند عند الطباعة"
                      value={activeDocOverride.customTitle ?? activeDocMeta.defaultTitle}
                      onChange={(v) => updateDocOverride(activeTab, { customTitle: v })}
                    />
                    <TextField
                      label="كود النموذج (Form Code)"
                      dir="ltr"
                      mono
                      value={activeDocOverride.formCode ?? activeDocMeta.defaultFormCode}
                      onChange={(v) => updateDocOverride(activeTab, { formCode: v })}
                    />
                  </div>

                  {/* Paper Mode & Margins */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <p className="font-bold text-slate-800">وضع الورق والهوامش</p>
                    <PaperModeToggle
                      value={activeDocOverride.paperMode ?? form.defaultPaperMode ?? 'colored'}
                      onChange={(mode) => updateDocOverride(activeTab, { paperMode: mode })}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">فراغ علوي (مم)</label>
                        <input
                          type="number"
                          min={10}
                          max={80}
                          value={activeDocOverride.preprintedTopMm ?? form.preprintedTopMm ?? 38}
                          onChange={(e) =>
                            updateDocOverride(activeTab, {
                              preprintedTopMm: Number(e.target.value) || 38,
                            })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">فراغ سفلي (مم)</label>
                        <input
                          type="number"
                          min={10}
                          max={60}
                          value={activeDocOverride.preprintedBottomMm ?? form.preprintedBottomMm ?? 35}
                          onChange={(e) =>
                            updateDocOverride(activeTab, {
                              preprintedBottomMm: Number(e.target.value) || 35,
                            })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Per-doc Typography */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <p className="font-bold text-slate-800">الخط والحجم والتقل لهذا النموذج</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">نوع الخط</label>
                        <select
                          value={activeDocTypo.fontFamily}
                          onChange={(e) =>
                            updateDocTypography(activeTab, {
                              fontFamily: e.target.value as PrintFontFamily,
                            })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                        >
                          {PRINT_FONT_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">تقل الخط</label>
                        <select
                          value={activeDocTypo.fontWeight}
                          onChange={(e) =>
                            updateDocTypography(activeTab, {
                              fontWeight: Number(e.target.value) as 400 | 500 | 600 | 700 | 800,
                            })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                        >
                          {PRINT_WEIGHT_OPTIONS.map((w) => (
                            <option key={w.value} value={w.value}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <RangeField
                        label="حجم الخط الأساسي"
                        value={activeDocTypo.baseFontSizePx}
                        min={9}
                        max={18}
                        step={0.5}
                        unit="px"
                        onChange={(v) => updateDocTypography(activeTab, { baseFontSizePx: v })}
                      />
                      <RangeField
                        label="حجم خط الجداول"
                        value={activeDocTypo.tableFontSizePx}
                        min={8.5}
                        max={16}
                        step={0.5}
                        unit="px"
                        onChange={(v) => updateDocTypography(activeTab, { tableFontSizePx: v })}
                      />
                      <RangeField
                        label="حجم العناوين"
                        value={activeDocTypo.headingFontSizePx}
                        min={14}
                        max={30}
                        step={1}
                        unit="px"
                        onChange={(v) => updateDocTypography(activeTab, { headingFontSizePx: v })}
                      />
                      <RangeField
                        label="ارتفاع السطر"
                        value={activeDocTypo.lineHeight}
                        min={1.15}
                        max={2.2}
                        step={0.05}
                        unit=""
                        onChange={(v) => updateDocTypography(activeTab, { lineHeight: v })}
                      />
                    </div>
                  </div>

                  {/* Per-doc Stamp & Specific Flags */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <p className="font-bold text-slate-800">الختم والخيارات الافتراضية للنموذج</p>
                    <div className="flex flex-wrap gap-4">
                      <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeDocOverride.showStamp ?? form.showStamp !== false}
                          onChange={(e) =>
                            updateDocOverride(activeTab, { showStamp: e.target.checked })
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        <span>إظهار الختم</span>
                      </label>

                      {activeTab === 'quotation' && (
                        <>
                          <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeDocOverride.showCoverPage !== false}
                              onChange={(e) =>
                                updateDocOverride('quotation', { showCoverPage: e.target.checked })
                              }
                              className="rounded border-slate-300 text-blue-700"
                            />
                            <span>تضمين صفحة الغلاف افتراضياً</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                activeDocOverride.showCoverShowcase ?? form.showCoverShowcase !== false
                              }
                              onChange={(e) =>
                                updateDocOverride('quotation', {
                                  showCoverShowcase: e.target.checked,
                                })
                              }
                              className="rounded border-slate-300 text-blue-700"
                            />
                            <span>إظهار صور الغلاف</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeDocOverride.includeTechOffersDefault !== false}
                              onChange={(e) =>
                                updateDocOverride('quotation', {
                                  includeTechOffersDefault: e.target.checked,
                                })
                              }
                              className="rounded border-slate-300 text-blue-700"
                            />
                            <span>إرفاق العروض الفنية افتراضياً</span>
                          </label>
                        </>
                      )}

                      {activeTab === 'salesOrder' && (
                        <>
                          <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeDocOverride.hidePricesDefault !== false}
                              onChange={(e) =>
                                updateDocOverride('salesOrder', {
                                  hidePricesDefault: e.target.checked,
                                })
                              }
                              className="rounded border-slate-300 text-blue-700"
                            />
                            <span>إخفاء الأسعار افتراضياً (نموذج المصنع)</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(activeDocOverride.includeTechOffersDefault)}
                              onChange={(e) =>
                                updateDocOverride('salesOrder', {
                                  includeTechOffersDefault: e.target.checked,
                                })
                              }
                              className="rounded border-slate-300 text-blue-700"
                            />
                            <span>إرفاق العروض الفنية افتراضياً</span>
                          </label>
                        </>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <RangeField
                        label="عرض الختم"
                        value={activeDocOverride.stampWidthPx ?? form.stampWidthPx ?? 176}
                        min={70}
                        max={320}
                        step={4}
                        unit="px"
                        onChange={(v) => updateDocOverride(activeTab, { stampWidthPx: v })}
                      />
                      <RangeField
                        label="شفافية الختم"
                        value={activeDocOverride.stampOpacity ?? form.stampOpacity ?? 100}
                        min={15}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => updateDocOverride(activeTab, { stampOpacity: v })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </fieldset>

        {/* Sticky Live Mini A4 Preview Column */}
        <div className="xl:col-span-5 xl:sticky xl:top-5 space-y-3 min-w-0">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  معاينة حية: {PRINT_DOC_META[previewDocType].label}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {previewCfg.usingCustom ? 'تخصيص مستقل مفعل' : 'تطبق الإعدادات العامة'} ·{' '}
                  {previewCfg.paperMode === 'preprinted' ? 'ورق مطبوع مسبقاً' : 'ورق رسمي ملون'}
                </p>
              </div>
              <span className="font-mono text-[10.5px] font-bold text-[#2d3194] bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                {previewCfg.formCode}
              </span>
            </div>

            {/* Live Paper Sheet */}
            <div
              dir="rtl"
              style={previewCfg.pageStyle}
              className="relative bg-white border border-slate-300 rounded-lg overflow-hidden shadow-sm flex flex-col justify-between min-h-[470px]"
            >
              <PrintWatermark paperMode={previewCfg.paperMode} settings={form} />
              <PrintHeader
                settings={form}
                paperMode={previewCfg.paperMode}
                topMm={previewCfg.topMm}
              />

              <div className="relative z-10 flex-1 px-4 py-3 space-y-2.5">
                <div className="text-center">
                  <h4
                    style={previewCfg.headingStyle}
                    className={`underline underline-offset-4 ${
                      isColoredPreview
                        ? 'text-[#2d3194] decoration-[#e67819]'
                        : 'text-slate-900 decoration-slate-900'
                    }`}
                  >
                    {previewCfg.title}
                  </h4>
                  <p className="text-slate-600 mt-1">
                    {form.companyNameAr || 'اسم الشركة'} — معاينة مباشرة للخط والحجم والتباعد.
                  </p>
                </div>

                {/* Mini Sample Table */}
                <table
                  style={previewCfg.tableStyle}
                  className="w-full border-collapse border border-slate-900"
                >
                  <thead>
                    <tr
                      className={
                        isColoredPreview ? 'bg-[#2d3194] text-white' : 'bg-slate-100 text-slate-900'
                      }
                    >
                      <th className="border border-slate-900 px-2 py-1 text-center w-8">م</th>
                      <th className="border border-slate-900 px-2 py-1 text-right">توصيف البند</th>
                      <th className="border border-slate-900 px-2 py-1 text-center w-14">الكمية</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 px-2 py-1 text-center font-mono">1</td>
                      <td className="border border-slate-900 px-2 py-1">
                        لوحة توزيع جهد متوسط 24kV مطابقة للمواصفات
                      </td>
                      <td className="border border-slate-900 px-2 py-1 text-center font-mono tabular-nums">
                        2
                      </td>
                    </tr>
                    <tr className={isColoredPreview ? 'bg-[#faf8f5]' : 'bg-white'}>
                      <td className="border border-slate-900 px-2 py-1 text-center font-mono">2</td>
                      <td className="border border-slate-900 px-2 py-1">
                        مفتاح فصل ثلاثي الأقطاب مع قاطع هوائي
                      </td>
                      <td className="border border-slate-900 px-2 py-1 text-center font-mono tabular-nums">
                        4
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Show live cover images when on Media or Quotation tab */}
                {(activeTab === 'media' || previewDocType === 'quotation') &&
                  previewCfg.showCoverShowcase && (
                    <div className="scale-[0.92] origin-top -mb-4">
                      <PrintCoverProductShowcase coverImages={coverImages} />
                    </div>
                  )}

                {/* Stamp Preview */}
                {previewCfg.showStamp && (
                  <div className="pt-2 flex justify-end pl-2">
                    <div className="flex flex-col items-center text-center">
                      {form.stampLabel && (
                        <p className="text-[9.5px] font-bold text-slate-900 mb-0.5">
                          {form.stampLabel}
                        </p>
                      )}
                      <img
                        src={form.stampImageData || COMPANY_STAMP_IMAGE}
                        alt="ختم"
                        style={{
                          width: `${Math.round(previewCfg.stampWidthPx * 0.62)}px`,
                          opacity: previewCfg.stampOpacity / 100,
                        }}
                        className="h-auto object-contain mix-blend-multiply"
                      />
                    </div>
                  </div>
                )}
              </div>

              <PrintFooter
                settings={form}
                paperMode={previewCfg.paperMode}
                bottomMm={previewCfg.bottomMm}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                الخط: <strong className="text-slate-700">{PRINT_FONT_OPTIONS.find((f) => f.id === previewCfg.typography.fontFamily)?.label}</strong>
              </span>
              <span className="font-mono tabular-nums">
                W:{previewCfg.typography.fontWeight} · B:{previewCfg.typography.baseFontSizePx}px · T:{previewCfg.typography.tableFontSizePx}px · H:{previewCfg.typography.headingFontSizePx}px
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaperModeToggle({
  value,
  onChange,
}: {
  value: PrintPaperMode;
  onChange: (mode: PrintPaperMode) => void;
}) {
  return (
    <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
      <button
        type="button"
        onClick={() => onChange('colored')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          value !== 'preprinted' ? 'bg-[#2d3194] text-white' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Palette className="w-3.5 h-3.5" />
        <span>ورق الشركة الرسمي</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('preprinted')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          value === 'preprinted' ? 'bg-[#e67819] text-white' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span>ورق مطبوع مسبقاً</span>
      </button>
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="font-semibold text-slate-700">{label}</label>
        <span className="font-mono text-[11px] font-bold text-blue-700 tabular-nums">
          {value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-blue-700 cursor-pointer"
      />
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  dir,
  mono,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  dir?: 'rtl' | 'ltr';
  mono?: boolean;
}) {
  return (
    <div>
      <label className="block font-semibold text-slate-700 mb-1">{label}</label>
      <input
        type="text"
        dir={dir}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  );
}
