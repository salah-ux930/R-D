import { useState } from 'react';
import { Globe, Mail, MapPin, Phone, RotateCcw, X, Zap } from 'lucide-react';
import { DEFAULT_PRINT_SETTINGS, type PrintBrandingSettings } from '../types/erp';
import { updateWorkspacePrintSettings } from '../lib/erpService';

export function resolvePrintSettings(settings?: PrintBrandingSettings | null): PrintBrandingSettings {
  return {
    ...DEFAULT_PRINT_SETTINGS,
    ...(settings || {}),
  };
}

export function PrintHeader({ settings }: { settings: PrintBrandingSettings }) {
  return (
    <div dir="rtl" className="w-full mb-3 select-none">
      <div className="flex items-center justify-between gap-2">
        {/* Arabic Navy Banner (Right in RTL) */}
        <div
          className="flex-1 bg-[#26317a] text-white px-4 py-2.5 text-center"
          style={{ borderBottomLeftRadius: '18px', borderTopRightRadius: '4px' }}
        >
          <p className="text-[16px] font-extrabold leading-tight tracking-tight">
            {settings.companyNameAr}
          </p>
          <p className="text-[9.5px] text-blue-100 mt-0.5 leading-snug">
            {settings.companySubtitleAr}
          </p>
        </div>

        {/* Center Geometric Emblem */}
        <div className="w-28 shrink-0 flex flex-col items-center justify-center px-1">
          <svg viewBox="0 0 110 72" className="w-20 h-14">
            {/* Gear teeth around central M-bolt mark */}
            <g fill="#26317a">
              <circle cx="55" cy="34" r="24" />
              <rect x="50" y="3" width="10" height="8" rx="1.5" />
              <rect x="50" y="57" width="10" height="8" rx="1.5" />
              <rect x="24" y="29" width="8" height="10" rx="1.5" />
              <rect x="78" y="29" width="8" height="10" rx="1.5" />
              <rect x="33" y="10" width="9" height="9" rx="1.5" transform="rotate(42 37.5 14.5)" />
              <rect x="68" y="10" width="9" height="9" rx="1.5" transform="rotate(-42 72.5 14.5)" />
              <rect x="33" y="49" width="9" height="9" rx="1.5" transform="rotate(-42 37.5 53.5)" />
              <rect x="68" y="49" width="9" height="9" rx="1.5" transform="rotate(42 72.5 53.5)" />
            </g>
            <circle cx="55" cy="34" r="17" fill="#ffffff" />
            {/* Stylized M / Lightning bolt inside emblem */}
            <path
              d="M42 41 L49 23 L55 34 L63 18 L68 41 L62 41 L59 31 L54 41 L49 32 L46 41 Z"
              fill="#26317a"
            />
          </svg>
          <span className="text-[7.5px] font-black tracking-wider text-[#26317a] uppercase -mt-1 whitespace-nowrap">
            {settings.companyNameEn.split(' ').slice(0, 2).join(' ')}
          </span>
        </div>

        {/* English Navy Banner (Left in RTL) */}
        <div
          dir="ltr"
          className="flex-1 bg-[#26317a] text-white px-4 py-2.5 text-center"
          style={{ borderBottomRightRadius: '18px', borderTopLeftRadius: '4px' }}
        >
          <p className="text-[14px] font-extrabold leading-tight tracking-tight">
            {settings.companyNameEn}
          </p>
          <p className="text-[9px] text-blue-100 mt-0.5 leading-snug">
            {settings.companySubtitleEn}
          </p>
        </div>
      </div>
      <div className="h-[2px] bg-[#26317a] mt-1.5" />
    </div>
  );
}

export function PrintFooter({ settings }: { settings: PrintBrandingSettings }) {
  return (
    <div dir="rtl" className="w-full mt-auto pt-3 select-none">
      <div className="relative flex items-stretch bg-[#26317a] text-white overflow-hidden min-h-[46px]">
        {/* Right Yellow Lightning Triangle */}
        <div className="relative w-12 shrink-0 bg-[#26317a] flex items-center justify-center">
          <svg viewBox="0 0 60 60" className="w-full h-full" preserveAspectRatio="none">
            <polygon points="60,0 60,60 8,60" fill="#eab308" />
            <polygon points="60,12 60,60 22,60" fill="#26317a" opacity="0.12" />
          </svg>
          <Zap className="w-3.5 h-3.5 text-[#26317a] fill-[#26317a] absolute bottom-1.5 right-1.5" />
        </div>

        {/* Center Contact Info */}
        <div className="flex-1 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
              <span>{settings.address}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-blue-100 font-mono text-[9px]">
              <span className="inline-flex items-center gap-1">
                <Phone className="w-2.5 h-2.5 text-rose-400" />
                Tel &amp; Fax: {settings.telFax}
              </span>
              <span>Mob.: {settings.mobiles}</span>
            </div>
          </div>

          <div dir="ltr" className="space-y-0.5 text-left font-mono text-[9px] text-blue-100">
            <div className="flex items-center gap-1.5">
              <Globe className="w-3 h-3 text-sky-300 shrink-0" />
              <span>{settings.website}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Mail className="w-3 h-3 text-sky-300 shrink-0" />
              <span>{settings.email}</span>
            </div>
          </div>
        </div>

        {/* Left Yellow Lightning Triangle */}
        <div className="relative w-12 shrink-0 bg-[#26317a] flex items-center justify-center">
          <svg viewBox="0 0 60 60" className="w-full h-full" preserveAspectRatio="none">
            <polygon points="0,0 0,60 52,60" fill="#eab308" />
          </svg>
          <Zap className="w-3.5 h-3.5 text-[#26317a] fill-[#26317a] absolute bottom-1.5 left-1.5" />
        </div>
      </div>
    </div>
  );
}

export function PrintCoverProductShowcase() {
  return (
    <div className="my-4 space-y-2.5 select-none">
      {/* Row 1: Two wide cards */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* 3-Pole Disconnector / DOF Switch Assembly */}
        <div className="bg-slate-200 border border-slate-300 rounded p-2 h-36 flex items-center justify-center overflow-hidden">
          <svg viewBox="0 0 320 140" className="w-full h-full">
            <rect width="320" height="140" fill="#e2e8f0" rx="4" />
            {/* Galvanized steel base rails */}
            <polygon points="35,95 270,35 282,42 47,102" fill="#94a3b8" stroke="#64748b" strokeWidth="1" />
            <polygon points="65,118 295,58 307,65 77,125" fill="#94a3b8" stroke="#64748b" strokeWidth="1" />
            {/* 3 Insulator & copper blade assemblies */}
            {[0, 1, 2].map((idx) => {
              const xOff = idx * 72;
              const yOff = -idx * 18;
              return (
                <g key={idx} transform={`translate(${xOff}, ${yOff})`}>
                  {/* Back post insulator */}
                  <rect x="64" y="56" width="12" height="24" rx="2" fill="#b91c1c" />
                  <ellipse cx="70" cy="61" rx="9" ry="2.5" fill="#dc2626" />
                  <ellipse cx="70" cy="69" rx="9" ry="2.5" fill="#dc2626" />
                  <ellipse cx="70" cy="77" rx="9" ry="2.5" fill="#dc2626" />
                  {/* Front post insulator */}
                  <rect x="96" y="76" width="12" height="24" rx="2" fill="#b91c1c" />
                  <ellipse cx="102" cy="81" rx="9" ry="2.5" fill="#dc2626" />
                  <ellipse cx="102" cy="89" rx="9" ry="2.5" fill="#dc2626" />
                  <ellipse cx="102" cy="97" rx="9" ry="2.5" fill="#dc2626" />
                  {/* Copper Knife Blade */}
                  <line x1="70" y1="54" x2="103" y2="74" stroke="#d97706" strokeWidth="4.5" strokeLinecap="round" />
                  <circle cx="70" cy="54" r="3.5" fill="#92400e" />
                  <circle cx="102" cy="75" r="3.5" fill="#92400e" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Overhead Distribution Line & Technicians */}
        <div className="bg-sky-600 border border-slate-300 rounded h-36 overflow-hidden relative">
          <svg viewBox="0 0 320 140" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#7dd3fc" />
              </linearGradient>
            </defs>
            <rect width="320" height="140" fill="url(#skyGrad)" />
            {/* Lattice Utility Pole */}
            <polygon points="150,140 165,24 176,24 194,140" fill="none" stroke="#cbd5e1" strokeWidth="3" />
            <line x1="154" y1="120" x2="188" y2="100" stroke="#e2e8f0" strokeWidth="2" />
            <line x1="188" y1="120" x2="156" y2="100" stroke="#e2e8f0" strokeWidth="2" />
            <line x1="158" y1="95" x2="184" y2="76" stroke="#e2e8f0" strokeWidth="2" />
            <line x1="184" y1="95" x2="160" y2="76" stroke="#e2e8f0" strokeWidth="2" />
            <line x1="162" y1="70" x2="180" y2="52" stroke="#e2e8f0" strokeWidth="2" />
            {/* Cross Arms */}
            <line x1="120" y1="42" x2="220" y2="42" stroke="#475569" strokeWidth="4" />
            <line x1="128" y1="64" x2="212" y2="64" stroke="#475569" strokeWidth="3.5" />
            {/* Conductors */}
            <path d="M0,25 Q60,46 125,42 T250,42 T320,30" fill="none" stroke="#1e293b" strokeWidth="1.4" />
            <path d="M0,48 Q65,68 132,64 T245,64 T320,52" fill="none" stroke="#1e293b" strokeWidth="1.4" />
            {/* Technicians silhouettes with safety helmets */}
            <circle cx="145" cy="54" r="5" fill="#facc15" />
            <path d="M138,60 Q145,58 151,70 L147,84 L139,78 Z" fill="#1d4ed8" />
            <circle cx="192" cy="70" r="5" fill="#facc15" />
            <path d="M185,76 Q193,74 198,86 L193,100 L186,93 Z" fill="#1e40af" />
          </svg>
        </div>
      </div>

      {/* Row 2: Three cards matching PDF cover */}
      <div className="grid grid-cols-12 gap-2.5 h-52">
        {/* High Voltage Transmission Tower */}
        <div className="col-span-3 bg-blue-900 border border-slate-300 rounded overflow-hidden">
          <svg viewBox="0 0 140 200" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="hvSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e3a8a" />
                <stop offset="100%" stopColor="#60a5fa" />
              </linearGradient>
            </defs>
            <rect width="140" height="200" fill="url(#hvSky)" />
            <polygon points="44,195 66,22 74,22 96,195" fill="none" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="20" y1="54" x2="120" y2="54" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="12" y1="86" x2="128" y2="86" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="24" y1="118" x2="116" y2="118" stroke="#0f172a" strokeWidth="2.5" />
            <line x1="50" y1="150" x2="90" y2="120" stroke="#0f172a" strokeWidth="1.5" />
            <line x1="90" y1="150" x2="50" y2="120" stroke="#0f172a" strokeWidth="1.5" />
            <line x1="46" y1="185" x2="94" y2="152" stroke="#0f172a" strokeWidth="1.5" />
            <line x1="94" y1="185" x2="46" y2="152" stroke="#0f172a" strokeWidth="1.5" />
            <path d="M0,44 L22,58 M140,44 L118,58 M0,78 L14,90 M140,78 L126,90" stroke="#0f172a" strokeWidth="1.2" />
          </svg>
        </div>

        {/* Area and Street Light Poles */}
        <div className="col-span-4 bg-white border border-slate-300 rounded p-2 flex flex-col justify-between">
          <div className="text-center leading-tight">
            <p className="text-[10px] font-serif font-bold tracking-wide text-slate-800">
              AREA AND STREET
            </p>
            <p className="text-[10px] font-serif font-bold tracking-wide text-slate-800">
              LIGHT POLES
            </p>
          </div>
          <svg viewBox="0 0 180 140" className="w-full h-36">
            {/* Pole 1 - Modern Arm */}
            <rect x="14" y="20" width="5" height="112" fill="#334155" />
            <rect x="14" y="16" width="28" height="6" rx="2" fill="#1e293b" />
            <rect x="11" y="126" width="11" height="8" fill="#1e293b" />
            {/* Pole 2 - Tapered */}
            <rect x="52" y="26" width="5" height="106" fill="#475569" />
            <path d="M44,26 L65,26 L60,18 L49,18 Z" fill="#1e293b" />
            <rect x="49" y="126" width="11" height="8" fill="#1e293b" />
            {/* Pole 3 - Classic Lantern */}
            <rect x="86" y="34" width="6" height="98" fill="#1e293b" />
            <polygon points="81,34 97,34 93,20 85,20" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.5" />
            <polygon points="79,20 99,20 89,12" fill="#1e293b" />
            <rect x="82" y="124" width="14" height="10" fill="#1e293b" />
            {/* Pole 4 - Acorn Globe */}
            <rect x="122" y="36" width="5.5" height="96" fill="#334155" />
            <ellipse cx="124.7" cy="24" rx="8" ry="11" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
            <rect x="119" y="125" width="11.5" height="9" fill="#334155" />
            {/* Pole 5 */}
            <rect x="156" y="32" width="5" height="100" fill="#1e293b" />
            <path d="M148,32 L169,32 L164,20 L153,20 Z" fill="#e2e8f0" stroke="#1e293b" strokeWidth="1.5" />
            <rect x="153" y="126" width="11" height="8" fill="#1e293b" />
          </svg>
        </div>

        {/* Multi-Bay Switchgear Cabinets */}
        <div className="col-span-5 bg-slate-100 border border-slate-300 rounded p-2 flex items-center justify-center">
          <svg viewBox="0 0 240 160" className="w-full h-full">
            {[0, 1, 2, 3].map((idx) => {
              const x = 16 + idx * 52;
              const y = 18 - idx * 3;
              return (
                <g key={idx}>
                  {/* Cabinet Body */}
                  <rect
                    x={x}
                    y={y}
                    width="48"
                    height={128 + idx * 2}
                    fill="#e2e8f0"
                    stroke="#64748b"
                    strokeWidth="1.2"
                  />
                  {/* Upper compartment */}
                  <rect
                    x={x + 4}
                    y={y + 6}
                    width="40"
                    height="36"
                    fill="#f8fafc"
                    stroke="#94a3b8"
                    strokeWidth="0.9"
                  />
                  {/* Digital Meter */}
                  <rect x={x + 12} y={y + 12} width="14" height="10" fill="#1e293b" />
                  <circle cx={x + 34} cy={y + 15} r="2.2" fill="#dc2626" />
                  <circle cx={x + 34} cy={y + 22} r="2.2" fill="#16a34a" />
                  <circle cx={x + 34} cy={y + 29} r="2.2" fill="#eab308" />
                  {/* Lower Door */}
                  <rect
                    x={x + 4}
                    y={y + 46}
                    width="40"
                    height="68"
                    fill="#f1f5f9"
                    stroke="#94a3b8"
                    strokeWidth="0.9"
                  />
                  {/* Handle */}
                  <rect x={x + 8} y={y + 72} width="3" height="14" rx="1" fill="#334155" />
                  {/* Plinth */}
                  <rect x={x} y={y + 120 + idx * 2} width="48" height="10" fill="#334155" />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}

interface PrintSettingsModalProps {
  workspaceId: string;
  currentSettings?: PrintBrandingSettings;
  onSaved: () => void;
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
    try {
      await updateWorkspacePrintSettings(workspaceId, form);
      onSaved();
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
            <h3 className="text-base font-bold text-slate-900">تخصيص ترويسة ونماذج الطباعة</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              تُطبق هذه البيانات على كافة عروض الأسعار وأوامر البيع المطبوعة في مساحة العمل.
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
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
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
