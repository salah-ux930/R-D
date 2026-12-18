import { useMemo, useState } from 'react';
import { FileDown, RefreshCw, ScrollText } from 'lucide-react';
import {
  ACTIVITY_ENTITY_LABELS,
  type ActivityEntityType,
  type ActivityLog,
} from '../types/erp';
import { exportActivityLogsToExcel } from '../lib/erpExcelExport';

interface ActivityLogViewProps {
  logs: ActivityLog[];
  loading: boolean;
  searchQuery: string;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

const ENTITY_OPTIONS: { id: 'all' | ActivityEntityType; label: string }[] = [
  { id: 'all', label: 'كل الأقسام' },
  { id: 'quotation', label: 'عروض الأسعار' },
  { id: 'sales_order', label: 'أوامر البيع' },
  { id: 'drawing', label: 'الرسومات الهندسية' },
  { id: 'inspection', label: 'محاضر الفحص' },
  { id: 'customer', label: 'العملاء' },
  { id: 'project', label: 'المشاريع' },
  { id: 'payment', label: 'المدفوعات' },
  { id: 'catalog', label: 'كتالوج البنود' },
  { id: 'user', label: 'المستخدمون' },
  { id: 'stage', label: 'مراحل العمل' },
];

export function ActivityLogView({
  logs,
  loading,
  searchQuery,
  onRefresh,
  onNotify,
}: ActivityLogViewProps) {
  const [entityFilter, setEntityFilter] = useState<'all' | ActivityEntityType>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');

  const actors = useMemo(() => {
    const map = new Map<string, string>();
    logs.forEach((l) => {
      if (l.actorUid && !map.has(l.actorUid)) {
        map.set(l.actorUid, l.actorName || l.actorEmail);
      }
    });
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [logs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;
      if (actorFilter !== 'all' && log.actorUid !== actorFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.entityLabel.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q)
      );
    });
  }, [logs, entityFilter, actorFilter, searchQuery]);

  const handleExport = () => {
    exportActivityLogsToExcel(filtered);
    onNotify('تم تصدير سجل النشاط والتدقيق إلى ملف إكسيل');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value as 'all' | ActivityEntityType)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
          >
            {ENTITY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-600"
          >
            <option value="all">كل المستخدمين</option>
            {actors.map((a) => (
              <option key={a.uid} value={a.uid}>
                {a.name}
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {filtered.length} سجل
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>تصدير إكسيل</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث السجل</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading && logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">جاري تحميل سجل النشاط...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <ScrollText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">لا توجد حركات مسجلة مطابقة</p>
            <p className="text-xs text-slate-500 mt-1">
              يتم توثيق كافة عمليات الإنشاء والتعديل والاعتماد والتحويل والحذف تلقائياً هنا.
            </p>
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">التاريخ والوقت</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">المستخدم</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">القسم</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">الإجراء</th>
                <th className="py-3 px-4 font-semibold">السجل المرتبط</th>
                <th className="py-3 px-4 font-semibold">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((log) => {
                const dt = log.createdAt?.toDate ? log.createdAt.toDate() : null;
                const formattedDt = dt
                  ? `${dt.toISOString().slice(0, 10)} ${dt.toTimeString().slice(0, 5)}`
                  : 'الآن';
                return (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap" dir="ltr">
                      {formattedDt}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{log.actorName}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                      {ACTIVITY_ENTITY_LABELS[log.entityType] || log.entityType}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-semibold text-blue-800">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {log.entityLabel}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-md">{log.details || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
