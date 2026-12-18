import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  CreditCard,
  FileDown,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CURRENCY_LABELS,
  formatMoney,
  getValidityInfo,
  PAYMENT_METHOD_LABELS,
  QUOTATION_STATUS_LABELS,
  todayISO,
  type CurrencyCode,
  type Customer,
  type CustomerPayment,
  type PaymentMethod,
  type Project,
  type ProjectStatus,
  type Quotation,
  type SalesOrder,
} from '../types/erp';
import {
  createCustomer,
  createProject,
  deleteCustomer,
  recordCustomerPayment,
  updateCustomer,
} from '../lib/erpService';
import { exportCustomersToExcel } from '../lib/erpExcelExport';

interface CustomersViewProps {
  workspaceId: string;
  user: User;
  customers: Customer[];
  projects: Project[];
  quotations: Quotation[];
  orders: SalesOrder[];
  payments: CustomerPayment[];
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  searchQuery: string;
  canManageCustomers: boolean;
  canRecordPayments: boolean;
  canDelete: boolean;
  onOpenOrder: (orderId: string) => void;
  onNotify: (msg: string) => void;
}

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'نشط',
  completed: 'مكتمل',
  on_hold: 'متوقف مؤقتاً',
};

export function CustomersView({
  workspaceId,
  user,
  customers,
  projects,
  quotations,
  orders,
  payments,
  selectedCustomerId,
  onSelectCustomer,
  searchQuery,
  canManageCustomers,
  canRecordPayments,
  canDelete,
  onOpenOrder,
  onNotify,
}: CustomersViewProps) {
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'projects' | 'quotations' | 'orders' | 'payments'>('projects');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Customer form state
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cSalesRep, setCSalesRep] = useState('');
  const [cContact, setCContact] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cCurrency, setCCurrency] = useState<CurrencyCode>('EGP');
  const [cNotes, setCNotes] = useState('');

  // Project form state
  const [pName, setPName] = useState('');
  const [pAttention, setPAttention] = useState('');
  const [pSalesRep, setPSalesRep] = useState('');
  const [pLocation, setPLocation] = useState('');
  const [pStatus, setPStatus] = useState<ProjectStatus>('active');
  const [pNotes, setPNotes] = useState('');

  // Payment form state
  const [payOrderId, setPayOrderId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.salesRepName.toLowerCase().includes(q) ||
      (c.contactPerson || '').toLowerCase().includes(q)
    );
  });

  const openCreateCustomer = () => {
    setEditingCustomer(null);
    setCCode(`CL-${Math.floor(1000 + Math.random() * 9000)}`);
    setCName('');
    setCSalesRep(user.displayName || '');
    setCContact('');
    setCPhone('');
    setCEmail('');
    setCAddress('');
    setCCurrency('EGP');
    setCNotes('');
    setError(null);
    setShowCustomerModal(true);
  };

  const openEditCustomer = (cust: Customer) => {
    setEditingCustomer(cust);
    setCCode(cust.code);
    setCName(cust.name);
    setCSalesRep(cust.salesRepName);
    setCContact(cust.contactPerson || '');
    setCPhone(cust.phone || '');
    setCEmail(cust.email || '');
    setCAddress(cust.address || '');
    setCCurrency(cust.currency);
    setCNotes(cust.notes || '');
    setError(null);
    setShowCustomerModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cCode.trim() || !cName.trim() || !cSalesRep.trim()) {
      setError('يرجى إدخال كود العميل واسم العميل وموظف المبيعات المسؤول.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingCustomer) {
        await updateCustomer(
          workspaceId,
          editingCustomer.id,
          {
            code: cCode,
            name: cName,
            salesRepName: cSalesRep,
            contactPerson: cContact,
            phone: cPhone,
            email: cEmail,
            address: cAddress,
            currency: cCurrency,
            notes: cNotes,
          },
          user
        );
        onNotify('تم تحديث بيانات العميل');
      } else {
        const newId = await createCustomer(workspaceId, user, {
          code: cCode,
          name: cName,
          salesRepName: cSalesRep,
          contactPerson: cContact,
          phone: cPhone,
          email: cEmail,
          address: cAddress,
          currency: cCurrency,
          notes: cNotes,
        });
        onNotify('تمت إضافة العميل بنجاح');
        onSelectCustomer(newId);
      }
      setShowCustomerModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenProjectModal = () => {
    if (!selectedCustomer) return;
    setPName('');
    setPAttention(selectedCustomer.contactPerson || '');
    setPSalesRep(selectedCustomer.salesRepName);
    setPLocation('');
    setPStatus('active');
    setPNotes('');
    setError(null);
    setShowProjectModal(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !pName.trim() || !pAttention.trim()) {
      setError('يرجى إدخال اسم المشروع وجهة التواصل (عناية من).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createProject(workspaceId, user, {
        customer: selectedCustomer,
        name: pName,
        attentionTo: pAttention,
        salesRepName: pSalesRep || selectedCustomer.salesRepName,
        location: pLocation,
        status: pStatus,
        notes: pNotes,
      });
      setShowProjectModal(false);
      onNotify('تمت إضافة المشروع لملف العميل');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إضافة المشروع');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPaymentModal = () => {
    if (!selectedCustomer) return;
    setPayOrderId('');
    setPayAmount('');
    setPayDate(todayISO());
    setPayMethod('bank_transfer');
    setPayRef('');
    setPayNotes('');
    setError(null);
    setShowPaymentModal(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const linkedOrder = orders.find((o) => o.id === payOrderId);
      await recordCustomerPayment(workspaceId, user, {
        customer: selectedCustomer,
        salesOrder: linkedOrder,
        amount: amt,
        currency: linkedOrder?.currency || selectedCustomer.currency,
        paymentDate: payDate,
        method: payMethod,
        reference: payRef,
        notes: payNotes,
      });
      setShowPaymentModal(false);
      onNotify('تم تسجيل الدفعة وتحديث رصيد العميل');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدفعة');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustomer = async (cust: Customer) => {
    setSaving(true);
    try {
      await deleteCustomer(workspaceId, cust.id, user);
      if (selectedCustomerId === cust.id) onSelectCustomer(null);
      onNotify('تم حذف ملف العميل');
    } finally {
      setSaving(false);
    }
  };

  // ============================================================================
  // Customer 360° Profile View
  // ============================================================================
  if (selectedCustomer) {
    const cProjects = projects.filter((p) => p.customerId === selectedCustomer.id);
    const cQuotes = quotations.filter((q) => q.customerId === selectedCustomer.id);
    const cOrders = orders.filter((o) => o.customerId === selectedCustomer.id);
    const cPayments = payments.filter((p) => p.customerId === selectedCustomer.id);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectCustomer(null)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى دليل العملاء</span>
          </button>

          <div className="flex items-center gap-2">
            {canManageCustomers && (
              <>
                <button
                  type="button"
                  onClick={() => openEditCustomer(selectedCustomer)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>تعديل الملف</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenProjectModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>إضافة مشروع</span>
                </button>
              </>
            )}
            {canRecordPayments && (
              <button
                type="button"
                onClick={handleOpenPaymentModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>تسجيل دفعة مالية</span>
              </button>
            )}
          </div>
        </div>

        {/* Customer Header Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                <span className="font-mono font-semibold text-blue-700">{selectedCustomer.code}</span>
                <span aria-hidden="true">·</span>
                <span>موظف المبيعات المسؤول: {selectedCustomer.salesRepName}</span>
                {selectedCustomer.contactPerson && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>عناية: {selectedCustomer.contactPerson}</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900">{selectedCustomer.name}</h2>
              <p className="text-xs text-slate-500 mt-1">
                {[selectedCustomer.phone, selectedCustomer.email, selectedCustomer.address]
                  .filter(Boolean)
                  .join(' · ') || 'لا توجد بيانات اتصال إضافية'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 sm:gap-6 shrink-0">
              <div>
                <p className="text-xs text-slate-500 mb-1">إجمالي أوامر البيع</p>
                <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
                  {formatMoney(selectedCustomer.totalOrdersValue, selectedCustomer.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">إجمالي المسدد (الرصيد)</p>
                <p className="text-base font-bold text-emerald-700 font-mono tabular-nums">
                  {formatMoney(selectedCustomer.totalPaid, selectedCustomer.currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">
                  {selectedCustomer.remainingBalance < 0 ? 'رصيد دائن متبقي له' : 'المتبقي للتحصيل'}
                </p>
                <p
                  className={`text-base font-bold font-mono tabular-nums ${
                    selectedCustomer.remainingBalance > 0
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatMoney(Math.abs(selectedCustomer.remainingBalance), selectedCustomer.currency)}
                </p>
              </div>
            </div>
          </div>

          {selectedCustomer.notes && (
            <p className="text-xs text-slate-600 pt-4">{selectedCustomer.notes}</p>
          )}
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'projects', label: `المشاريع (${cProjects.length})` },
              { id: 'quotations', label: `عروض الأسعار (${cQuotes.length})` },
              { id: 'orders', label: `أوامر البيع (${cOrders.length})` },
              { id: 'payments', label: `سجل المدفوعات (${cPayments.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'projects' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {cProjects.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد مشاريع مسجلة لهذا العميل بعد.
              </div>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">اسم المشروع</th>
                    <th className="py-3 px-4 font-semibold">عناية من</th>
                    <th className="py-3 px-4 font-semibold">موظف المبيعات</th>
                    <th className="py-3 px-4 font-semibold">الموقع</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cProjects.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                      <td className="py-3 px-4 text-slate-700">{p.attentionTo}</td>
                      <td className="py-3 px-4 text-slate-700">{p.salesRepName}</td>
                      <td className="py-3 px-4 text-slate-500">{p.location || '—'}</td>
                      <td className="py-3 px-4 text-slate-700">{PROJECT_STATUS_LABELS[p.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'quotations' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {cQuotes.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد عروض أسعار لهذا العميل بعد.
              </div>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">رقم العرض</th>
                    <th className="py-3 px-4 font-semibold">الإصدار</th>
                    <th className="py-3 px-4 font-semibold">المشروع</th>
                    <th className="py-3 px-4 font-semibold">عناية من</th>
                    <th className="py-3 px-4 font-semibold">المنشئ</th>
                    <th className="py-3 px-4 font-semibold">الصلاحية</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                    <th className="py-3 px-4 font-semibold text-left">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cQuotes.map((q) => {
                    const validity = getValidityInfo(q.expiryDate, q.status);
                    return (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">{q.quoteNumber}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">V{q.currentVersion}</td>
                        <td className="py-3 px-4 text-slate-800">{q.projectName}</td>
                        <td className="py-3 px-4 text-slate-600">{q.attentionTo}</td>
                        <td className="py-3 px-4 text-slate-600">{q.createdByName}</td>
                        <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                          {q.expiryDate} · {validity.label}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{QUOTATION_STATUS_LABELS[q.status]}</td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 text-left tabular-nums">
                          {formatMoney(q.totalAmount, q.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {cOrders.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لا توجد أوامر بيع لهذا العميل بعد.
              </div>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">رقم أمر البيع</th>
                    <th className="py-3 px-4 font-semibold">المشروع</th>
                    <th className="py-3 px-4 font-semibold">المرحلة الحالية</th>
                    <th className="py-3 px-4 font-semibold">التاريخ</th>
                    <th className="py-3 px-4 font-semibold text-left">الإجمالي</th>
                    <th className="py-3 px-4 font-semibold text-left">المتبقي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenOrder(o.id)}
                          className="font-mono font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          {o.orderNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-800">{o.projectName}</td>
                      <td className="py-3 px-4 text-slate-700">{o.stageName}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">{o.orderDate}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 text-left tabular-nums">
                        {formatMoney(o.totalAmount, o.currency)}
                      </td>
                      <td className="py-3 px-4 font-mono text-amber-700 text-left tabular-nums">
                        {formatMoney(o.remainingAmount, o.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {cPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                لم يتم تسجيل دفعات مالية لهذا العميل بعد.
              </div>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">التاريخ</th>
                    <th className="py-3 px-4 font-semibold">أمر البيع المرتبط</th>
                    <th className="py-3 px-4 font-semibold">طريقة الدفع</th>
                    <th className="py-3 px-4 font-semibold">المرجع</th>
                    <th className="py-3 px-4 font-semibold">المسجل</th>
                    <th className="py-3 px-4 font-semibold text-left">المبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cPayments.map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">{pay.paymentDate}</td>
                      <td className="py-3 px-4 font-mono text-slate-700">{pay.orderNumber || 'دفعة حساب عام'}</td>
                      <td className="py-3 px-4 text-slate-700">{PAYMENT_METHOD_LABELS[pay.method]}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{pay.reference || '—'}</td>
                      <td className="py-3 px-4 text-slate-600">{pay.createdByName}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-emerald-700 text-left tabular-nums">
                        {formatMoney(pay.amount, pay.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Modals inside Customer Profile */}
        {showCustomerModal && renderCustomerModal()}
        {showProjectModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">إضافة مشروع جديد للعميل</h3>
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveProject} className="p-6 space-y-4">
                {error && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">{error}</p>}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">اسم المشروع *</label>
                  <input
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="مثال: توسعات المصنع الرئيسي"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">عناية من *</label>
                    <input
                      type="text"
                      value={pAttention}
                      onChange={(e) => setPAttention(e.target.value)}
                      placeholder="اسم المهندس / المسؤول"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">موظف المبيعات المسؤول</label>
                    <input
                      type="text"
                      value={pSalesRep}
                      onChange={(e) => setPSalesRep(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">الموقع</label>
                    <input
                      type="text"
                      value={pLocation}
                      onChange={(e) => setPLocation(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">حالة المشروع</label>
                    <select
                      value={pStatus}
                      onChange={(e) => setPStatus(e.target.value as ProjectStatus)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="active">نشط</option>
                      <option value="completed">مكتمل</option>
                      <option value="on_hold">متوقف مؤقتاً</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات</label>
                  <textarea
                    rows={2}
                    value={pNotes}
                    onChange={(e) => setPNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowProjectModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ المشروع'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showPaymentModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">تسجيل دفعة مالية للعميل</h3>
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSavePayment} className="p-6 space-y-4">
                {error && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">{error}</p>}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ربط بأمر بيع (اختياري)</label>
                  <select
                    value={payOrderId}
                    onChange={(e) => setPayOrderId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    <option value="">دفعة عامة على حساب العميل</option>
                    {cOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} — المتبقي {formatMoney(o.remainingAmount, o.currency)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">المبلغ *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">تاريخ السداد</label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">طريقة الدفع</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="bank_transfer">تحويل بنكي</option>
                      <option value="cash">نقدي</option>
                      <option value="cheque">شيك</option>
                      <option value="other">أخرى</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">رقم المرجع / الإيصال</label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات</label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'جاري الحفظ...' : 'تسجيل الدفعة'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderCustomerModal() {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {editingCustomer ? `تعديل ملف العميل (${editingCustomer.code})` : 'إضافة عميل جديد'}
            </h3>
            <button
              type="button"
              onClick={() => setShowCustomerModal(false)}
              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSaveCustomer} className="p-6 overflow-y-auto space-y-4">
            {error && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">{error}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">كود العميل *</label>
                <input
                  type="text"
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value)}
                  placeholder="CL-1001"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">اسم العميل / الشركة *</label>
                <input
                  type="text"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">موظف المبيعات المسؤول *</label>
                <input
                  type="text"
                  value={cSalesRep}
                  onChange={(e) => setCSalesRep(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">عناية من (جهة التواصل)</label>
                <input
                  type="text"
                  value={cContact}
                  onChange={(e) => setCContact(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">الهاتف</label>
                <input
                  type="text"
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">العملة الافتراضية</label>
                <select
                  value={cCurrency}
                  onChange={(e) => setCCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                >
                  {(Object.keys(CURRENCY_LABELS) as CurrencyCode[]).map((cur) => (
                    <option key={cur} value={cur}>
                      {cur} ({CURRENCY_LABELS[cur]})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">العنوان</label>
              <input
                type="text"
                value={cAddress}
                onChange={(e) => setCAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ملاحظات</label>
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomerModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ العميل'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ============================================================================
  // Customers Directory Table
  // ============================================================================
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          إجمالي العملاء المسجلين: <span className="font-mono font-semibold text-slate-900">{filteredCustomers.length}</span> · انقر على اسم العميل لفتح ملفه الشامل والمشاريع والأرصدة
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportCustomersToExcel(filteredCustomers, payments);
              onNotify('تم تصدير دليل العملاء والمدفوعات إلى إكسيل');
            }}
            disabled={filteredCustomers.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>تصدير إكسيل</span>
          </button>
          {canManageCustomers && (
            <button
              type="button"
              onClick={openCreateCustomer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>عميل جديد</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filteredCustomers.length === 0 ? (
          <div className="p-10 text-center">
            <UserCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">لا يوجد عملاء مطابقون</p>
            <p className="text-xs text-slate-500 mt-1">أضف عميلاً جديداً لبدء تسجيل المشاريع وعروض الأسعار.</p>
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">الكود</th>
                <th className="py-3 px-4 font-semibold">اسم العميل</th>
                <th className="py-3 px-4 font-semibold">موظف المبيعات</th>
                <th className="py-3 px-4 font-semibold">المشاريع</th>
                <th className="py-3 px-4 font-semibold">عروض الأسعار</th>
                <th className="py-3 px-4 font-semibold text-left">إجمالي الأوامر</th>
                <th className="py-3 px-4 font-semibold text-left">المدفوع</th>
                <th className="py-3 px-4 font-semibold text-left">المتبقي</th>
                <th className="py-3 px-4 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCustomers.map((cust) => {
                const prjCount = projects.filter((p) => p.customerId === cust.id).length;
                const qtCount = quotations.filter((q) => q.customerId === cust.id).length;
                return (
                  <tr key={cust.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700">{cust.code}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectCustomer(cust.id)}
                        className="font-semibold text-blue-700 hover:underline text-right cursor-pointer"
                      >
                        {cust.name}
                      </button>
                      {cust.contactPerson && (
                        <p className="text-[11px] text-slate-500 mt-0.5">عناية: {cust.contactPerson}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{cust.salesRepName}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{prjCount}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{qtCount}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-900 text-left">
                      {formatMoney(cust.totalOrdersValue, cust.currency)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-emerald-700 text-left">
                      {formatMoney(cust.totalPaid, cust.currency)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums text-amber-700 text-left">
                      {formatMoney(cust.remainingBalance, cust.currency)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectCustomer(cust.id)}
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded cursor-pointer whitespace-nowrap"
                        >
                          ملف العميل
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(cust)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="حذف العميل"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {showCustomerModal && renderCustomerModal()}
    </div>
  );
}
