import { useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import {
  Building2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Lock,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { normalizeUsername, usernameToAuthEmail } from '../types/erp';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return 'اسم المستخدم أو كلمة المرور غير صحيحة.';
  }
  if (code === 'auth/user-disabled') {
    return 'تم تعطيل هذا الحساب من نظام المصادقة.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تم تجاوز الحد المسموح لمحاولات الدخول. يرجى الانتظار قليلاً ثم المحاولة.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'تسجيل الدخول بكلمة المرور غير مفعّل بعد في إعدادات Firebase Authentication.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
  }
  if (code === 'auth/popup-blocked') {
    return 'تم حظر نافذة تسجيل الدخول المنبثقة من المتصفح. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم إعادة المحاولة.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `نطاق هذا المتصفح (${host}) غير مضاف بعد في قائمة النطاقات المصرح بها داخل Firebase Console (Authentication → Settings → Authorized domains). يرجى إضافته لتفعيل دخول Google، أو تسجيل الدخول باسم المستخدم وكلمة المرور مؤقتاً.`;
  }
  return err instanceof Error ? err.message : 'تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.';
}

export function AuthGate({ errorMsg }: { errorMsg?: string | null }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed || !password) {
      setLocalError('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }

    const emailToUse = trimmed.includes('@')
      ? trimmed.toLowerCase()
      : usernameToAuthEmail(normalizeUsername(trimmed));

    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithEmailAndPassword(auth, emailToUse, password);
    } catch (err) {
      setLocalError(mapAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setLocalError(mapAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-6">
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-blue-700 font-bold text-lg mb-5">
              <Building2 className="w-6 h-6" />
              <span>منصة إدارة المبيعات والهندسة</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 leading-snug mb-2">
              تسجيل الدخول إلى مساحة العمل
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed mb-6">
              أدخل اسم المستخدم وكلمة المرور المسجلين لك من قِبل مدير النظام للوصول إلى عروض الأسعار وأوامر البيع والرسومات الهندسية.
            </p>

            {(localError || errorMsg) && (
              <div className="mb-5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {localError || errorMsg}
              </div>
            )}

            <form onSubmit={handleUsernameLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  اسم المستخدم
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ahmed.sales"
                    className="w-full pr-9 pl-3 py-2.5 text-sm border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pr-9 pl-10 py-2.5 text-sm border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                <span>{signingIn ? 'جاري التحقق والدخول...' : 'تسجيل الدخول'}</span>
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-500">مالك النظام أو حساب مدعو عبر Google؟</span>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={signingIn}
                className="font-semibold text-blue-700 hover:text-blue-800 hover:underline disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                دخول مالك النظام (Google)
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-900 text-slate-100 p-8 lg:p-10 flex flex-col justify-between border-t lg:border-t-0 lg:border-r border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-4">مزايا النظام التشغيلي</p>
            <div className="space-y-4 text-xs text-slate-200">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">عروض الأسعار والعروض الفنية</p>
                  <p className="text-slate-400 mt-0.5">مواصفات فنية لكل بند، إصدارات متتالية، وطباعة مطابقة للنماذج</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Layers className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">أوامر البيع والرسومات الهندسية</p>
                  <p className="text-slate-400 mt-0.5">ربط مباشر للرسومات بكل بند ونقل تلقائي عند التحويل</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">حسابات مخصصة بصلاحيات دقيقة</p>
                  <p className="text-slate-400 mt-0.5">إنشاء الحسابات وكلمات المرور مباشرة من لوحة المدير</p>
                </div>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-8 pt-6 border-t border-slate-800 leading-relaxed">
            في حال نسيان كلمة المرور أو عدم تفعيل الحساب، يرجى مراجعة مدير النظام في الشركة.
          </p>
        </div>
      </div>
    </div>
  );
}
