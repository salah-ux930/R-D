import { Plus, Search } from 'lucide-react';
import type { NavSection } from './Sidebar';

interface TopBarProps {
  activeSection: NavSection;
  breadcrumbSub?: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  primaryAction?: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
  } | null;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'لوحة المتابعة التنفيذية',
  customers: 'دليل العملاء والمشاريع والأرصدة',
  quotations: 'إدارة عروض الأسعار والإصدارات',
  orders: 'إدارة أوامر البيع والمراحل',
  drawings: 'الرسومات الهندسية المرسلة والمعتمدة',
  inspections: 'محاضر الفحص والجودة',
  activity: 'سجل النشاط والتدقيق ومتابعة العمليات',
  users: 'إدارة المستخدمين والصلاحيات',
  settings: 'إعدادات الطباعة والمظهر',
};

export function TopBar({
  activeSection,
  breadcrumbSub,
  searchQuery,
  onSearchChange,
  primaryAction,
}: TopBarProps) {
  return (
    <header className="no-print bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-2 text-sm min-w-0">
        <span className="font-semibold text-slate-900 truncate">
          {SECTION_TITLES[activeSection]}
        </span>
        {breadcrumbSub && (
          <>
            <span className="text-slate-400" aria-hidden="true">/</span>
            <span className="text-slate-600 font-medium truncate">{breadcrumbSub}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 flex-1 sm:flex-initial justify-end">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="بحث بالكود، المشروع، العميل..."
            className="w-full pr-9 pl-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
          />
        </div>

        {primaryAction && (
          <button
            type="button"
            onClick={primaryAction.onClick}
            disabled={primaryAction.disabled}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{primaryAction.label}</span>
          </button>
        )}
      </div>
    </header>
  );
}
