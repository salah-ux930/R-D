import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  formatLoginHandle,
  normalizeUsername,
  PERMISSION_LABELS,
  ROLE_PRESETS,
  type PermissionMatrix,
  type UserRole,
  type Workspace,
  type WorkspaceAccess,
  type WorkspaceMember,
} from '../types/erp';
import {
  createPreRegisteredUser,
  inviteWorkspaceMember,
  removeWorkspaceAccess,
  updateMemberAndAccessPermissions,
} from '../lib/erpService';

interface UsersPermissionsViewProps {
  workspace: Workspace;
  user: User;
  members: WorkspaceMember[];
  invites: WorkspaceAccess[];
  onRefreshInvites?: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
  let out = '';
  for (let i = 0; i < 10; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function UsersPermissionsView({
  workspace,
  user,
  members,
  invites,
  onRefreshInvites,
  onNotify,
}: UsersPermissionsViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [editingAccess, setEditingAccess] = useState<WorkspaceAccess | null>(null);
  const [editingMember, setEditingMember] = useState<WorkspaceMember | null>(null);
  const [createMode, setCreateMode] = useState<'username' | 'google'>('username');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('sales');
  const [permissions, setPermissions] = useState<PermissionMatrix>({
    ...ROLE_PRESETS.sales.permissions,
  });
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createdCredentials, setCreatedCredentials] = useState<{
    username: string;
    password: string;
    displayName: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const openCreateModal = () => {
    setEditingAccess(null);
    setEditingMember(null);
    setCreateMode('username');
    setUsername('');
    setPassword(generateStrongPassword());
    setShowPass(true);
    setEmail('');
    setDisplayName('');
    setRole('sales');
    setPermissions({ ...ROLE_PRESETS.sales.permissions });
    setActive(true);
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (accessDoc?: WorkspaceAccess, memberDoc?: WorkspaceMember) => {
    const src = memberDoc || accessDoc;
    if (!src) return;
    setEditingAccess(accessDoc || null);
    setEditingMember(memberDoc || null);
    setUsername(formatLoginHandle(memberDoc?.email || accessDoc?.emailLower, src.username));
    setEmail(memberDoc?.email || accessDoc?.emailLower || '');
    setDisplayName(src.displayName || '');
    setRole(src.role);
    setPermissions({ ...src.permissions });
    setActive(src.active);
    setError(null);
    setShowModal(true);
  };

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setPermissions({ ...ROLE_PRESETS[newRole].permissions });
  };

  const togglePermission = (key: keyof PermissionMatrix) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
    setRole('custom');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingAccess || editingMember) {
        await updateMemberAndAccessPermissions(
          workspace.id,
          {
            accessDoc: editingAccess || undefined,
            memberDoc: editingMember || undefined,
            displayName,
            role,
            permissions,
            active,
          },
          user
        );
        await onRefreshInvites?.();
        onNotify('تم تحديث صلاحيات المستخدم بنجاح');
        setShowModal(false);
      } else if (createMode === 'username') {
        const cleanUser = normalizeUsername(username);
        const rawPass = password;
        await createPreRegisteredUser(workspace, user, {
          username: cleanUser,
          password: rawPass,
          displayName,
          role,
          permissions,
        });
        await onRefreshInvites?.();
        setCreatedCredentials({
          username: cleanUser,
          password: rawPass,
          displayName: displayName || cleanUser,
        });
        setCopiedCreds(false);
        onNotify(`تم إنشاء حساب المستخدم (${cleanUser}) وتفعيله بنجاح`);
        setShowModal(false);
      } else {
        await inviteWorkspaceMember(workspace, user, {
          email,
          displayName,
          role,
          permissions,
        });
        await onRefreshInvites?.();
        onNotify('تمت إضافة دعوة المستخدم عبر Google بنجاح');
        setShowModal(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المستخدم');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (accessId?: string, memberId?: string) => {
    if (memberId === workspace.ownerId) return;
    setSaving(true);
    try {
      await removeWorkspaceAccess(workspace.id, accessId, memberId, user);
      await onRefreshInvites?.();
      onNotify('تمت إزالة صلاحية وصول المستخدم من مساحة العمل');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const text = `بيانات الدخول إلى النظام:\nالاسم: ${createdCredentials.displayName}\nاسم المستخدم: ${createdCredentials.username}\nكلمة المرور: ${createdCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      onNotify('يرجى نسخ بيانات الدخول يدوياً من البطاقة');
    }
  };

  const memberByEmail = new Map(members.map((m) => [m.emailLower.toLowerCase(), m]));
  const memberByUid = new Map(members.map((m) => [m.uid, m]));
  const accessByEmail = new Map(invites.map((a) => [a.emailLower.toLowerCase(), a]));
  const allEmails = Array.from(new Set([...memberByEmail.keys(), ...accessByEmail.keys()]));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">إدارة حسابات الفريق والصلاحيات</h2>
          <p className="text-xs text-slate-500 mt-1">
            أنشئ حسابات الموظفين مسبقاً باسم مستخدم وكلمة مرور مع تحديد الصلاحيات لكل عضو. يرى جميع الأعضاء كل السجلات مع تقييد التعديل والحذف حسب الدور.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>إضافة مستخدم جديد</span>
        </button>
      </div>

      {createdCredentials && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <KeyRound className="w-4 h-4 text-emerald-700" />
              <span>تم إنشاء الحساب بنجاح — يرجى تسليم بيانات الدخول للموظف الآن:</span>
            </div>
            <p className="text-emerald-800">
              الموظف: <strong>{createdCredentials.displayName}</strong> · اسم المستخدم:{' '}
              <strong dir="ltr" className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200">
                {createdCredentials.username}
              </strong>{' '}
              · كلمة المرور:{' '}
              <strong dir="ltr" className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200">
                {createdCredentials.password}
              </strong>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCredentials}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer"
            >
              {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCreds ? 'تم النسخ' : 'نسخ البيانات'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4 font-semibold">الاسم</th>
              <th className="py-3 px-4 font-semibold">اسم المستخدم / الحساب</th>
              <th className="py-3 px-4 font-semibold">الدور الوظيفي</th>
              <th className="py-3 px-4 font-semibold">الصلاحيات المفعّلة</th>
              <th className="py-3 px-4 font-semibold">حالة الحساب</th>
              <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {allEmails.map((em) => {
              const acc = accessByEmail.get(em);
              const m = memberByEmail.get(em) || (acc?.claimedUid ? memberByUid.get(acc.claimedUid) : undefined);
              const src = m || acc!;
              const isOwner = m?.uid === workspace.ownerId;
              const enabledCount = Object.values(src.permissions || {}).filter(Boolean).length;
              const loginHandle = formatLoginHandle(em, src.username);

              return (
                <tr key={em} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {src.displayName || loginHandle}
                    {isOwner && (
                      <span className="text-[11px] font-normal text-blue-700 mr-2">· مالك مساحة العمل</span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700" dir="ltr">
                    <span className="block text-right">{loginHandle}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {ROLE_PRESETS[src.role]?.label || 'مخصص'}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                    {enabledCount} / {PERMISSION_LABELS.length}
                  </td>
                  <td className="py-3 px-4">
                    {!src.active ? (
                      <span className="text-rose-700 font-medium">موقوف</span>
                    ) : m ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>نشط ومفعّل</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">بانتظار أول دخول</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {!isOwner ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc, m)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                          title="تعديل الصلاحيات والحالة"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(acc?.id, m?.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="إزالة المستخدم"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-blue-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingAccess || editingMember
                    ? `تعديل صلاحيات: ${username}`
                    : 'تسجيل مستخدم جديد وتعيين الصلاحيات'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-5">
              {error && (
                <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                  {error}
                </p>
              )}

              {!(editingAccess || editingMember) && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setCreateMode('username')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      createMode === 'username'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    اسم مستخدم وكلمة مرور
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('google')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      createMode === 'google'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    دعوة عبر بريد Google
                  </button>
                </div>
              )}

              {editingAccess || editingMember ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الحساب / اسم المستخدم</label>
                    <input
                      type="text"
                      disabled
                      dir="ltr"
                      value={username}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono bg-slate-100 text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              ) : createMode === 'username' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">اسم المستخدم *</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="ahmed.sales"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700">كلمة المرور *</label>
                      <button
                        type="button"
                        onClick={() => setPassword(generateStrongPassword())}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>توليد</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        dir="ltr"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل للموظف *</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثال: م. خالد محمود"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني (Google) *</label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@company.com"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثال: م. خالد محمود"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">قالب الدور الوظيفي</label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    {(Object.keys(ROLE_PRESETS) as UserRole[]).map((rKey) => (
                      <option key={rKey} value={rKey}>
                        {ROLE_PRESETS[rKey].label}
                      </option>
                    ))}
                  </select>
                </div>

                {(editingAccess || editingMember) && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span>الحساب نشط ويسمح له بالدخول</span>
                  </label>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-800 mb-2.5">
                  مصفوفة الصلاحيات التفصيلية
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  {PERMISSION_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={permissions[item.key]}
                        onChange={() => togglePermission(item.key)}
                        className="rounded border-slate-300 text-blue-700"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ العضو والصلاحيات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
