import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Building2, CheckCircle2, ShieldCheck, Layers, FileSpreadsheet } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

export function AuthGate({ errorMsg }: { errorMsg?: string | null }) {
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google';
      setLocalError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-6">
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-blue-700 font-bold text-lg mb-6">
              <Building2 className="w-6 h-6" />
              <span>منصة إدارة المبيعات والهندسة</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 leading-snug mb-3">
              إدارة أوامر البيع وعروض الأسعار والرسومات ومحاضر الفحص في مكان واحد
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-8">
              سجّل الدخول بحساب Google الخاص بك للوصول إلى مساحة العمل، متابعة ملفات العملاء وأرصدتهم، إدارة إصدارات عروض الأسعار والرسومات، وتتبع مراحل التنفيذ بصلاحيات مخصصة للفريق.
            </p>

            <div className="space-y-3 mb-8 text-sm text-slate-700">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-4 h-4 text-blue-700 shrink-0" />
                <span>تتبع كامل لإصدارات عروض الأسعار وصلاحيتها وربطها بالموظف المنشئ</span>
              </div>
              <div className="flex items-center gap-3">
                <Layers className="w-4 h-4 text-blue-700 shrink-0" />
                <span>متابعة الرسومات المرسلة والمعتمدة ومحاضر الفحص عبر مراحل قابلة للتخصيص</span>
              </div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                <span>نظام صلاحيات متكامل لكل عضو مع ملف مالي شامل لكل عميل ومشروع</span>
              </div>
            </div>
          </div>

          <div>
            {(localError || errorMsg) && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {localError || errorMsg}
              </div>
            )}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{signingIn ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول باستخدام حساب Google'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-900 text-slate-100 p-8 lg:p-10 flex flex-col justify-between border-t lg:border-t-0 lg:border-r border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-4">دورة العمل المتكاملة</p>
            <ol className="space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-blue-300 tabular-nums">01</span>
                <div>
                  <p className="font-semibold text-white">ملفات العملاء والمشاريع</p>
                  <p className="text-xs text-slate-400 mt-0.5">كود العميل · موظف المبيعات · الرصيد والمتبقي · عناية من</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-blue-300 tabular-nums">02</span>
                <div>
                  <p className="font-semibold text-white">عروض الأسعار والإصدارات</p>
                  <p className="text-xs text-slate-400 mt-0.5">تسجيل المنشئ · مدة الصلاحية · مقارنة التعديلات</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-blue-300 tabular-nums">03</span>
                <div>
                  <p className="font-semibold text-white">الرسومات ومحاضر الفحص</p>
                  <p className="text-xs text-slate-400 mt-0.5">المرسلة والمعتمدة · قوائم الفحص · مراحل مخصصة</p>
                </div>
              </li>
            </ol>
          </div>
          <p className="text-xs text-slate-400 mt-8 pt-6 border-t border-slate-800">
            يتم ربط الحسابات المدعوة بالبريد الإلكتروني تلقائياً بصلاحياتها فور تسجيل الدخول.
          </p>
        </div>
      </div>
    </div>
  );
}
