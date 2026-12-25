import {
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  LogOut,
  PenTool,
  ScrollText,
  Settings,
  ShoppingBag,
  Users,
  Shield,
} from 'lucide-react';
import type { Workspace, WorkspaceMember } from '../types/erp';
import { formatLoginHandle, ROLE_PRESETS } from '../types/erp';

export type NavSection =
  | 'dashboard'
  | 'customers'
  | 'quotations'
  | 'orders'
  | 'drawings'
  | 'inspections'
  | 'activity'
  | 'users'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenStagesManager: () => void;
  canManageStages: boolean;
  canManageUsers: boolean;
  workspace: Workspace;
  member: WorkspaceMember;
  userEmail: string;
  canChangePassword?: boolean;
  onOpenPasswordChange?: () => void;
  onSignOut: () => void;
  counts: {
    customers: number;
    quotations: number;
    orders: number;
    drawings: number;
    inspections: number;
  };
}

export function Sidebar({
  activeSection,
  onSelectSection,
  onOpenStagesManager,
  canManageStages,
  canManageUsers,
  workspace,
  member,
  userEmail,
  canChangePassword,
  onOpenPasswordChange,
  onSignOut,
  counts,
}: SidebarProps) {
  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
    visible: boolean;
  }[] = [
    { id: 'dashboard', label: 'لوحة المتابعة', icon: LayoutDashboard, visible: true },
    { id: 'customers', label: 'العملاء والمشاريع', icon: Users, count: counts.customers, visible: true },
    { id: 'quotations', label: 'عروض الأسعار', icon: FileSpreadsheet, count: counts.quotations, visible: true },
    { id: 'orders', label: 'أوامر البيع', icon: ShoppingBag, count: counts.orders, visible: true },
    { id: 'drawings', label: 'الرسومات الهندسية', icon: PenTool, count: counts.drawings, visible: true },
    { id: 'inspections', label: 'محاضر الفحص', icon: ClipboardCheck, count: counts.inspections, visible: true },
    { id: 'activity', label: 'سجل النشاط والتدقيق', icon: ScrollText, visible: true },
    { id: 'users', label: 'المستخدمون والصلاحيات', icon: Shield, visible: canManageUsers },
    { id: 'settings', label: 'الإعدادات', icon: Settings, visible: true },
  ];

  const roleInfo = ROLE_PRESETS[member.role] || ROLE_PRESETS.custom;
  const loginHandle = formatLoginHandle(userEmail, member.username);

  return (
    <aside className="no-print w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-l border-slate-200 flex flex-col justify-between">
      <div>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{workspace.name}</p>
            <p className="text-xs text-slate-500 truncate">{workspace.companyName || 'المبيعات والهندسة'}</p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

          {canManageStages && (
            <div className="pt-3 mt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onOpenStagesManager}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                <GitBranch className="w-4 h-4 text-slate-500 shrink-0" />
                <span>إدارة الحالات والمراحل</span>
              </button>
            </div>
          )}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2">
        <div className="mb-1">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {member.displayName || loginHandle}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {roleInfo.label} · {loginHandle}
          </p>
        </div>
        {canChangePassword && onOpenPasswordChange && (
          <button
            type="button"
            onClick={onOpenPasswordChange}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>تغيير كلمة المرور</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </aside>
  );
}
