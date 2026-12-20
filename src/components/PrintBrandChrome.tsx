import { useState } from 'react';
import { Layers, Palette, RotateCcw, X, Zap } from 'lucide-react';
import {
  DEFAULT_PRINT_SETTINGS,
  type PrintBrandingSettings,
  type PrintPaperMode,
} from '../types/erp';
import { updateWorkspacePrintSettings } from '../lib/erpService';
import disconnectorImg from '../assets/images/mereco_disconnector_switch_1797618938008.jpg';
import overheadLineImg from '../assets/images/mereco_overhead_line_1797618935783.jpg';
import transmissionTowerImg from '../assets/images/mereco_transmission_tower_1797618936366.jpg';
import lightingPolesImg from '../assets/images/mereco_lighting_poles_1797618949071.jpg';
import switchgearImg from '../assets/images/mereco_switchgear_cabinets_1797618949101.jpg';

export const COMPANY_LETTERHEAD_IMAGE = '/assets/aistudio/image_4688962a.png';
export const COMPANY_STAMP_IMAGE = '/assets/aistudio/image_a6d4b613.png';

export function resolvePrintSettings(settings?: PrintBrandingSettings | null): PrintBrandingSettings {
  return {
    ...DEFAULT_PRINT_SETTINGS,
    ...(settings || {}),
    defaultPaperMode: settings?.defaultPaperMode === 'preprinted' ? 'preprinted' : 'colored',
    preprintedTopMm: Math.min(80, Math.max(10, Number(settings?.preprintedTopMm ?? 38) || 38)),
    preprintedBottomMm: Math.min(60, Math.max(10, Number(settings?.preprintedBottomMm ?? 35) || 35)),
    showCoverShowcase: settings?.showCoverShowcase !== false,
  };
}

interface PrintHeaderProps {
  settings: PrintBrandingSettings;
  paperMode?: PrintPaperMode;
  topMm?: number;
}

export function PrintHeader({ settings, paperMode = 'colored', topMm }: PrintHeaderProps) {
  const reservedHeight = Math.min(80, Math.max(10, Number(topMm ?? settings.preprintedTopMm ?? 38) || 38));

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

export function PrintWatermark({ paperMode = 'colored' }: { paperMode?: PrintPaperMode }) {
  if (paperMode === 'preprinted') return null;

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
  const reservedHeight = Math.min(60, Math.max(10, Number(bottomMm ?? settings.preprintedBottomMm ?? 35) || 35));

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
}: {
  settings: PrintBrandingSettings;
  paperMode?: PrintPaperMode;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col items-center text-center select-none">
      {!compact && settings.stampLabel && (
        <p className="text-[11px] font-bold text-slate-900 mb-1">{settings.stampLabel}</p>
      )}
      <img
        src={COMPANY_STAMP_IMAGE}
        alt={settings.stampLabel || 'ختم الشركة'}
        className={`${compact ? 'w-32' : 'w-44'} h-auto object-contain mix-blend-multiply pointer-events-none`}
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
  const [failed, setFailed] = useState(false);

  if (failed) {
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
      onError={() => setFailed(true)}
      className={imgClassName}
    />
  );
}

export function PrintCoverProductShowcase() {
  return (
    <div className="my-3 space-y-2.5 select-none">
      {/* Row 1: Two wide cards matching ME-TS-301 Page 1 */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-slate-100 border border-slate-300 rounded h-32 overflow-hidden">
          <CoverPhotoSlot
            src={disconnectorImg}
            alt="Three-pole medium voltage disconnector switch assembly"
            fallbackTitle="Disconnector Switches"
            imgClassName="w-full h-full object-cover"
          />
        </div>

        <div className="bg-sky-700 border border-slate-300 rounded h-32 overflow-hidden">
          <CoverPhotoSlot
            src={overheadLineImg}
            alt="Overhead electrical distribution lines and utility engineers"
            fallbackTitle="Overhead Power Lines"
            imgClassName="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Row 2: Three cards matching ME-TS-301 Page 1 */}
      <div className="grid grid-cols-12 gap-2.5 h-44">
        <div className="col-span-3 bg-blue-950 border border-slate-300 rounded overflow-hidden">
          <CoverPhotoSlot
            src={transmissionTowerImg}
            alt="High voltage steel lattice transmission tower"
            fallbackTitle="Transmission Towers"
            imgClassName="w-full h-full object-cover"
          />
        </div>

        <div className="col-span-4 bg-white border border-slate-300 rounded p-2 flex flex-col justify-between overflow-hidden">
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
              src={lightingPolesImg}
              alt="Area and street light poles catalog"
              fallbackTitle="Area & Street Light Poles"
              imgClassName="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="col-span-5 bg-slate-100 border border-slate-300 rounded overflow-hidden">
          <CoverPhotoSlot
            src={switchgearImg}
            alt="Multi-bay industrial electrical switchgear panels"
            fallbackTitle="Switchgear Panels"
            imgClassName="w-full h-full object-cover"
          />
        </div>
      </div>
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
