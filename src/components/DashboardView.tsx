import { useState } from 'react';
import { ArrowLeft, Database, FileSpreadsheet, PenTool, ShoppingBag, Users } from 'lucide-react';
import type {
  CurrencyCode,
  Customer,
  EngineeringDrawing,
  InspectionReport,
  Quotation,
  SalesOrder,
  WorkflowStage,
} from '../types/erp';
import { formatMoney, getValidityInfo } from '../types/erp';
import type { NavSection } from './Sidebar';

interface DashboardViewProps {
  defaultCurrency: CurrencyCode;
  customers: Customer[];
  quotations: Quotation[];
  orders: SalesOrder[];
  drawings: EngineeringDrawing[];
  inspections: InspectionReport[];
  stages: WorkflowStage[];
  canSeedDemo: boolean;
  onSeedDemo: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onOpenCustomer: (customerId: string) => void;
  onOpenOrder: (orderId: string) => void;
}

export function DashboardView({
  defaultCurrency,
  customers,
  quotations,
  orders,
  drawings,
  inspections,
  stages,
  canSeedDemo,
  onSeedDemo,
  onNavigate,
  onOpenCustomer,
  onOpenOrder,
}: DashboardViewProps) {
  const [seeding, setSeeding] = useState(false);

  const totalOrdersValue = orders.reduce((s, o) => s + o.totalAmount, 0);
  const totalRemainingBalance = customers.reduce((s, c) => s + c.remainingBalance, 0);
  const activeQuotes = quotations.filter((q) => {
    const v = getValidityInfo(q.expiryDate, q.status);
    return q.status !== 'converted' && q.status !== 'rejected' && v.daysLeft >= 0;
  });
  const expiringQuotes = quotations.filter((q) => {
    const v = getValidityInfo(q.expiryDate, q.status);
    return q.status !== 'converted' && q.status !== 'rejected' && v.daysLeft <= 5;
  });
  const pendingDrawings = drawings.filter((d) => d.status !== 'approved');
  const sortedStages = [...stages].sort((a, b) => a.order - b.order);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedDemo();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {customers.length === 0 && quotations.length === 0 && orders.length === 0 && canSeedDemo && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">مرحباً بك في مساحة العمل الجديدة</h2>
            <p className="text-sm text-slate-600 mt-1">
              يمكنك البدء بإضافة عملائك وعروض الأسعار مباشرة، أو تحميل بيانات تجريبية متكاملة لاستعراض كل الشاشات والإصدارات.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'جاري تحميل البيانات...' : 'تحميل بيانات تجريبية للبدء'}</span>
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span>إجمالي أوامر البيع</span>
            <ShoppingBag className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatMoney(totalOrdersValue, defaultCurrency)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {orders.length} أمر بيع مسجل
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span>إجمالي المتبقي لدى العملاء</span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatMoney(totalRemainingBalance, defaultCurrency)}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            عبر {customers.length} عميل نشط
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span>عروض أسعار سارية</span>
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {activeQuotes.length}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {expiringQuotes.length} عرض قريب الانتهاء أو منتهي
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span>رسومات بانتظار الاعتماد</span>
            <PenTool className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {pendingDrawings.length}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">
            {inspections.length} محضر فحص مسجل
          </p>
        </div>
      </div>

      {/* Stage Distribution */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900">توزيع أوامر البيع حسب المرحلة</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            <span>عرض لوحة المراحل</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {sortedStages.map((stage) => {
            const stageOrders = orders.filter((o) => o.stageId === stage.id);
            const stageValue = stageOrders.reduce((s, o) => s + o.totalAmount, 0);
            return (
              <div
                key={stage.id}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {stage.name}
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                    {stageOrders.length}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatMoney(stageValue, defaultCurrency)}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Two-Column Operational Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">عروض الأسعار ومتابعة الصلاحية</h3>
            <button
              type="button"
              onClick={() => onNavigate('quotations')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              عرض الكل
            </button>
          </div>
          {quotations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              لا توجد عروض أسعار مسجلة حتى الآن.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {quotations.slice(0, 5).map((q) => {
                const validity = getValidityInfo(q.expiryDate, q.status);
                const toneClass =
                  validity.tone === 'emerald'
                    ? 'text-emerald-700'
                    : validity.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-rose-700';
                return (
                  <div key={q.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900">{q.quoteNumber}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-500">V{q.currentVersion}</span>
                        <span className="text-slate-400">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(q.customerId)}
                          className="text-blue-700 hover:underline truncate cursor-pointer"
                        >
                          {q.customerName}
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 truncate">
                        {q.projectName} · المنشئ: {q.createdByName}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                        {formatMoney(q.totalAmount, q.currency)}
                      </p>
                      <p className={`text-xs font-medium mt-0.5 ${toneClass}`}>
                        {validity.label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">أحدث أوامر البيع</h3>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              عرض الكل
            </button>
          </div>
          {orders.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              لا توجد أوامر بيع مسجلة حتى الآن.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {orders.slice(0, 5).map((order) => (
                <div
                  key={order.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(order.id)}
                        className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        {order.orderNumber}
                      </button>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700 font-medium truncate">{order.customerName}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 truncate">
                      {order.projectName} · عناية: {order.attentionTo}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <p className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                      {formatMoney(order.totalAmount, order.currency)}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{order.stageName}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
