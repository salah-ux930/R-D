import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GripVertical,
  PenTool,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react';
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
  userId: string;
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

type KpiCardId =
  | 'orders_total'
  | 'customers_balance'
  | 'active_quotes'
  | 'pending_drawings'
  | 'collected_total'
  | 'inspections_summary';

interface KpiCardDefinition {
  id: KpiCardId;
  title: string;
  value: string;
  subtitle: string;
  icon: ReactNode;
}

interface DashboardKpiPrefs {
  order: KpiCardId[];
  hiddenIds: KpiCardId[];
}

const ALL_CARD_IDS: KpiCardId[] = [
  'orders_total',
  'customers_balance',
  'active_quotes',
  'pending_drawings',
  'collected_total',
  'inspections_summary',
];

const DEFAULT_PREFS: DashboardKpiPrefs = {
  order: [...ALL_CARD_IDS],
  hiddenIds: ['collected_total', 'inspections_summary'],
};

function getPrefsStorageKey(userId: string): string {
  return `erp_dashboard_kpi_prefs_${userId || 'default'}`;
}

function sanitizePrefs(raw: unknown): DashboardKpiPrefs {
  if (!raw || typeof raw !== 'object') {
    return { order: [...DEFAULT_PREFS.order], hiddenIds: [...DEFAULT_PREFS.hiddenIds] };
  }
  const obj = raw as { order?: unknown; hiddenIds?: unknown };
  const validSet = new Set<KpiCardId>(ALL_CARD_IDS);

  const seenOrder: KpiCardId[] = [];
  if (Array.isArray(obj.order)) {
    for (const id of obj.order) {
      if (typeof id === 'string' && validSet.has(id as KpiCardId) && !seenOrder.includes(id as KpiCardId)) {
        seenOrder.push(id as KpiCardId);
      }
    }
  }
  for (const fallbackId of ALL_CARD_IDS) {
    if (!seenOrder.includes(fallbackId)) {
      seenOrder.push(fallbackId);
    }
  }

  const hiddenSet = new Set<KpiCardId>();
  if (Array.isArray(obj.hiddenIds)) {
    for (const id of obj.hiddenIds) {
      if (typeof id === 'string' && validSet.has(id as KpiCardId)) {
        hiddenSet.add(id as KpiCardId);
      }
    }
  }

  return {
    order: seenOrder,
    hiddenIds: Array.from(hiddenSet),
  };
}

function loadPrefs(userId: string): DashboardKpiPrefs {
  try {
    const raw = localStorage.getItem(getPrefsStorageKey(userId));
    if (!raw) {
      return { order: [...DEFAULT_PREFS.order], hiddenIds: [...DEFAULT_PREFS.hiddenIds] };
    }
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return { order: [...DEFAULT_PREFS.order], hiddenIds: [...DEFAULT_PREFS.hiddenIds] };
  }
}

export function DashboardView({
  userId,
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
  const [seedError, setSeedError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<DashboardKpiPrefs>(() => loadPrefs(userId));
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [draggedId, setDraggedId] = useState<KpiCardId | null>(null);
  const [dragOverId, setDragOverId] = useState<KpiCardId | null>(null);

  useEffect(() => {
    setPrefs(loadPrefs(userId));
  }, [userId]);

  const updatePrefs = (updater: (prev: DashboardKpiPrefs) => DashboardKpiPrefs) => {
    setPrefs((prev) => {
      const next = sanitizePrefs(updater(prev));
      try {
        localStorage.setItem(getPrefsStorageKey(userId), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const totalOrdersValue = orders.reduce((s, o) => s + o.totalAmount, 0);
  const totalRemainingBalance = customers.reduce((s, c) => s + c.remainingBalance, 0);
  const totalCollected = customers.reduce((s, c) => s + (c.totalPaid || 0), 0);
  const activeQuotes = quotations.filter((q) => {
    const v = getValidityInfo(q.expiryDate, q.status);
    return q.status !== 'converted' && q.status !== 'rejected' && v.daysLeft >= 0;
  });
  const expiringQuotes = quotations.filter((q) => {
    const v = getValidityInfo(q.expiryDate, q.status);
    return q.status !== 'converted' && q.status !== 'rejected' && v.daysLeft <= 5;
  });
  const pendingDrawings = drawings.filter((d) => d.status !== 'approved');
  const passedInspections = inspections.filter((r) => r.result === 'passed').length;
  const sortedStages = [...stages].sort((a, b) => a.order - b.order);

  const cardMap = useMemo<Record<KpiCardId, KpiCardDefinition>>(
    () => ({
      orders_total: {
        id: 'orders_total',
        title: 'إجمالي أوامر البيع',
        value: formatMoney(totalOrdersValue, defaultCurrency),
        subtitle: `${orders.length} أمر بيع مسجل`,
        icon: <ShoppingBag className="w-4 h-4 text-blue-700" />,
      },
      customers_balance: {
        id: 'customers_balance',
        title: 'إجمالي المتبقي لدى العملاء',
        value: formatMoney(totalRemainingBalance, defaultCurrency),
        subtitle: `عبر ${customers.length} عميل نشط`,
        icon: <Users className="w-4 h-4 text-amber-600" />,
      },
      active_quotes: {
        id: 'active_quotes',
        title: 'عروض أسعار سارية',
        value: String(activeQuotes.length),
        subtitle: `${expiringQuotes.length} عرض قريب الانتهاء أو منتهي`,
        icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600" />,
      },
      pending_drawings: {
        id: 'pending_drawings',
        title: 'رسومات بانتظار الاعتماد',
        value: String(pendingDrawings.length),
        subtitle: `${inspections.length} محضر فحص مسجل`,
        icon: <PenTool className="w-4 h-4 text-indigo-600" />,
      },
      collected_total: {
        id: 'collected_total',
        title: 'إجمالي التحصيلات من العملاء',
        value: formatMoney(totalCollected, defaultCurrency),
        subtitle: `من أصل ${formatMoney(totalOrdersValue, defaultCurrency)}`,
        icon: <Wallet className="w-4 h-4 text-teal-600" />,
      },
      inspections_summary: {
        id: 'inspections_summary',
        title: 'محاضر الفحص المعتمدة',
        value: String(passedInspections),
        subtitle: `من إجمالي ${inspections.length} محضر فحص`,
        icon: <ClipboardCheck className="w-4 h-4 text-emerald-700" />,
      },
    }),
    [
      totalOrdersValue,
      defaultCurrency,
      orders.length,
      totalRemainingBalance,
      customers.length,
      activeQuotes.length,
      expiringQuotes.length,
      pendingDrawings.length,
      inspections.length,
      totalCollected,
      passedInspections,
    ]
  );

  const orderedCards = prefs.order.map((id) => cardMap[id]);
  const visibleCards = orderedCards.filter((c) => !prefs.hiddenIds.includes(c.id));

  const reorderCards = (sourceId: KpiCardId, targetId: KpiCardId) => {
    if (sourceId === targetId) return;
    updatePrefs((prev) => {
      const nextOrder = [...prev.order];
      const fromIdx = nextOrder.indexOf(sourceId);
      const toIdx = nextOrder.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, sourceId);
      return { ...prev, order: nextOrder };
    });
  };

  const moveCardStep = (id: KpiCardId, direction: 'prev' | 'next', onlyAmongVisible = false) => {
    updatePrefs((prev) => {
      const nextOrder = [...prev.order];
      if (!onlyAmongVisible) {
        const idx = nextOrder.indexOf(id);
        const swapIdx = direction === 'prev' ? idx - 1 : idx + 1;
        if (idx === -1 || swapIdx < 0 || swapIdx >= nextOrder.length) return prev;
        [nextOrder[idx], nextOrder[swapIdx]] = [nextOrder[swapIdx], nextOrder[idx]];
        return { ...prev, order: nextOrder };
      }

      const visibleOrder = nextOrder.filter((cid) => !prev.hiddenIds.includes(cid));
      const vIdx = visibleOrder.indexOf(id);
      const targetVisibleIdx = direction === 'prev' ? vIdx - 1 : vIdx + 1;
      if (vIdx === -1 || targetVisibleIdx < 0 || targetVisibleIdx >= visibleOrder.length) {
        return prev;
      }
      const partnerId = visibleOrder[targetVisibleIdx];
      const fullIdx = nextOrder.indexOf(id);
      const partnerFullIdx = nextOrder.indexOf(partnerId);
      nextOrder.splice(fullIdx, 1);
      nextOrder.splice(partnerFullIdx, 0, id);
      return { ...prev, order: nextOrder };
    });
  };

  const toggleCardVisibility = (id: KpiCardId) => {
    updatePrefs((prev) => {
      const isHidden = prev.hiddenIds.includes(id);
      return {
        ...prev,
        hiddenIds: isHidden
          ? prev.hiddenIds.filter((h) => h !== id)
          : [...prev.hiddenIds, id],
      };
    });
  };

  const resetPrefs = () => {
    updatePrefs(() => ({
      order: [...DEFAULT_PREFS.order],
      hiddenIds: [...DEFAULT_PREFS.hiddenIds],
    }));
  };

  const isDefaultPrefs =
    prefs.order.every((id, i) => id === DEFAULT_PREFS.order[i]) &&
    prefs.hiddenIds.length === DEFAULT_PREFS.hiddenIds.length &&
    DEFAULT_PREFS.hiddenIds.every((id) => prefs.hiddenIds.includes(id));

  const kpiGridCols =
    visibleCards.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleCards.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  const handleSeed = async () => {
    setSeeding(true);
    setSeedError(null);
    try {
      await onSeedDemo();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setSeedError('ليست لديك جميع الصلاحيات اللازمة لتحميل البيانات التجريبية الكاملة. يرجى مراجعة مدير النظام.');
      } else {
        setSeedError('تعذر تحميل البيانات التجريبية. يرجى المحاولة مرة أخرى.');
      }
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {customers.length === 0 && quotations.length === 0 && orders.length === 0 && canSeedDemo && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
          {seedError && (
            <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
              {seedError}
            </p>
          )}
        </div>
      )}

      {/* KPI Section Header & Customization Panel */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <h2 className="text-sm font-bold text-slate-900">المؤشرات الإحصائية</h2>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {visibleCards.length} / {orderedCards.length} ظاهرة
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">اسحب أي بطاقة لتغيير ترتيبها</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isDefaultPrefs && (
              <button
                type="button"
                onClick={resetPrefs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الافتراضي</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCustomizing((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isCustomizing
                  ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {isCustomizing ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>حفظ التخصيص</span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>تخصيص البطاقات</span>
                </>
              )}
            </button>
          </div>
        </div>

        {isCustomizing && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
              <p className="text-xs text-slate-600">
                اسحب العناصر أو استخدم الأسهم لإعادة الترتيب، واضغط على أيقونة العين لإظهار أو إخفاء البطاقة (يُحفظ تلقائياً لحسابك).
              </p>
              <div className="flex items-center gap-2 shrink-0 text-xs">
                <button
                  type="button"
                  onClick={() => updatePrefs((prev) => ({ ...prev, hiddenIds: [] }))}
                  className="text-blue-700 hover:underline font-medium cursor-pointer whitespace-nowrap"
                >
                  إظهار الكل
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={resetPrefs}
                  className="text-slate-600 hover:text-slate-900 hover:underline font-medium cursor-pointer whitespace-nowrap"
                >
                  الوضع الافتراضي
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {orderedCards.map((card, idx) => {
                const isVisible = !prefs.hiddenIds.includes(card.id);
                const isDragTarget = dragOverId === card.id && draggedId !== card.id;
                return (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedId(card.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', card.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverId !== card.id) setDragOverId(card.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const src = (draggedId || e.dataTransfer.getData('text/plain')) as KpiCardId;
                      if (src) reorderCards(src, card.id);
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border transition-colors cursor-grab active:cursor-grabbing ${
                      draggedId === card.id
                        ? 'opacity-50 border-blue-400 bg-blue-50/40'
                        : isDragTarget
                        ? 'border-blue-600 bg-blue-50/60'
                        : isVisible
                        ? 'border-slate-200 bg-slate-50/60'
                        : 'border-slate-200 bg-white opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="shrink-0">{card.icon}</span>
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {card.title}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCardStep(card.id, 'prev', false)}
                        title="تقديم"
                        aria-label={`تقديم ${card.title}`}
                        className="p-1 text-slate-500 hover:text-slate-900 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedCards.length - 1}
                        onClick={() => moveCardStep(card.id, 'next', false)}
                        title="تأخير"
                        aria-label={`تأخير ${card.title}`}
                        className="p-1 text-slate-500 hover:text-slate-900 hover:bg-white rounded disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCardVisibility(card.id)}
                        title={isVisible ? 'إخفاء البطاقة' : 'إظهار البطاقة'}
                        aria-label={isVisible ? `إخفاء ${card.title}` : `إظهار ${card.title}`}
                        className={`p-1 rounded cursor-pointer ${
                          isVisible
                            ? 'text-blue-700 hover:bg-blue-50'
                            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* KPI Strip */}
        {visibleCards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-2">
            <p className="text-xs font-medium text-slate-600">
              تم إخفاء جميع البطاقات الإحصائية حالياً بناءً على تفضيلاتك.
            </p>
            <button
              type="button"
              onClick={resetPrefs}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>إظهار البطاقات الافتراضية</span>
            </button>
          </div>
        ) : (
          <div className={`grid ${kpiGridCols} gap-4`}>
            {visibleCards.map((card, vIdx) => {
              const isDragging = draggedId === card.id;
              const isDragTarget = dragOverId === card.id && draggedId !== card.id;
              return (
                <div
                  key={card.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedId(card.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', card.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverId !== card.id) setDragOverId(card.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === card.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const src = (draggedId || e.dataTransfer.getData('text/plain')) as KpiCardId;
                    if (src) reorderCards(src, card.id);
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`group bg-white border rounded-xl p-5 transition-colors select-none cursor-grab active:cursor-grabbing ${
                    isDragging
                      ? 'opacity-45 border-blue-400'
                      : isDragTarget
                      ? 'border-blue-600 bg-blue-50/30'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-slate-500 text-xs mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GripVertical
                        className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-opacity ${
                          isCustomizing ? 'opacity-100' : 'opacity-35 group-hover:opacity-100'
                        }`}
                      />
                      <span className="truncate">{card.title}</span>
                    </div>
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      {isCustomizing ? (
                        <>
                          <button
                            type="button"
                            disabled={vIdx === 0}
                            onClick={() => moveCardStep(card.id, 'prev', true)}
                            title="تحريك لليمين"
                            aria-label={`تحريك ${card.title} لليمين`}
                            className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={vIdx === visibleCards.length - 1}
                            onClick={() => moveCardStep(card.id, 'next', true)}
                            title="تحريك لليسار"
                            aria-label={`تحريك ${card.title} لليسار`}
                            className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCardVisibility(card.id)}
                            title="إخفاء البطاقة"
                            aria-label={`إخفاء ${card.title}`}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        card.icon
                      )}
                    </div>
                  </div>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                    {card.value}
                  </p>
                  <p className="text-xs text-slate-500 mt-1.5">{card.subtitle}</p>
                </div>
              );
            })}
          </div>
        )}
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
