import * as XLSX from 'xlsx';
import {
  ActivityLog,
  ACTIVITY_ENTITY_LABELS,
  Customer,
  CustomerPayment,
  PAYMENT_METHOD_LABELS,
  Quotation,
  QUOTATION_STATUS_LABELS,
  SalesOrder,
} from '../types/erp';

function setRtlSheet(wb: XLSX.WorkBook, ws: XLSX.WorkSheet, name: string, colWidths: number[]) {
  ws['!cols'] = colWidths.map((wch) => ({ wch }));
  if (!wb.Workbook) wb.Workbook = {};
  if (!wb.Workbook.Views) wb.Workbook.Views = [{ RTL: true }];
  ws['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
}

function downloadWorkbook(wb: XLSX.WorkBook, fileName: string) {
  XLSX.writeFile(wb, fileName);
}

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function exportCustomersToExcel(customers: Customer[], payments: CustomerPayment[]) {
  const wb = XLSX.utils.book_new();
  const customerNameMap = new Map(customers.map((c) => [c.id, c.name]));

  const customerRows = customers.map((c) => ({
    'كود العميل': c.code,
    'اسم العميل': c.name,
    'مسؤول المبيعات': c.salesRepName || '—',
    'جهة الاتصال': c.contactPerson || '—',
    'الهاتف': c.phone || '—',
    'البريد الإلكتروني': c.email || '—',
    'العنوان': c.address || '—',
    'العملة': c.currency,
    'إجمالي أوامر البيع': c.totalOrdersValue,
    'إجمالي المدفوع': c.totalPaid,
    'الرصيد المتبقي': c.remainingBalance,
    'ملاحظات': c.notes || '',
  }));

  const ws1 = XLSX.utils.json_to_sheet(
    customerRows.length ? customerRows : [{ 'كود العميل': 'لا توجد بيانات عملاء' }]
  );
  setRtlSheet(wb, ws1, 'العملاء', [14, 26, 20, 20, 16, 26, 26, 10, 18, 16, 16, 30]);

  const paymentRows = payments.map((p) => ({
    'رقم المرجع': p.reference || p.id,
    'العميل': customerNameMap.get(p.customerId) || p.customerId,
    'أمر البيع': p.orderNumber || '—',
    'تاريخ الدفع': p.paymentDate,
    'المبلغ': p.amount,
    'العملة': p.currency,
    'طريقة الدفع': PAYMENT_METHOD_LABELS[p.method] || p.method,
    'بواسطة': p.createdByName || '—',
    'ملاحظات': p.notes || '',
  }));

  const ws2 = XLSX.utils.json_to_sheet(
    paymentRows.length ? paymentRows : [{ 'رقم المرجع': 'لا توجد مدفوعات مسجلة' }]
  );
  setRtlSheet(wb, ws2, 'المدفوعات', [18, 24, 18, 14, 16, 10, 16, 20, 30]);

  downloadWorkbook(wb, `العملاء_والمدفوعات_${todayStamp()}.xlsx`);
}

export function exportQuotationsToExcel(quotations: Quotation[]) {
  const wb = XLSX.utils.book_new();

  const summaryRows = quotations.map((q) => {
    const taxAmount = Number(((q.subtotal * (q.taxRate || 0)) / 100).toFixed(2));
    return {
      'رقم العرض': q.quoteNumber,
      'الإصدار': `Rev.${q.currentVersion}`,
      'العميل': q.customerName,
      'المشروع': q.projectName,
      'عناية': q.attentionTo,
      'تاريخ الإصدار': q.issueDate,
      'ساري حتى': q.expiryDate,
      'عدد البنود': q.items.length,
      'قبل الضريبة': q.subtotal,
      'الضريبة (%)': q.taxRate,
      'قيمة الضريبة': taxAmount,
      'الإجمالي النهائي': q.totalAmount,
      'العملة': q.currency,
      'الحالة': QUOTATION_STATUS_LABELS[q.status] || q.status,
      'مسؤول المبيعات': q.salesRepName || q.createdByName || '—',
      'ملاحظات': q.notes || '',
    };
  });

  const ws1 = XLSX.utils.json_to_sheet(
    summaryRows.length ? summaryRows : [{ 'رقم العرض': 'لا توجد عروض أسعار' }]
  );
  setRtlSheet(wb, ws1, 'عروض الأسعار', [16, 10, 24, 26, 20, 14, 14, 12, 16, 12, 16, 18, 10, 18, 20, 30]);

  const itemRows: Record<string, string | number>[] = [];
  quotations.forEach((q) => {
    q.items.forEach((item, idx) => {
      itemRows.push({
        'رقم العرض': q.quoteNumber,
        'العميل': q.customerName,
        'م': idx + 1,
        'كود البند': item.itemCode || '—',
        'الوصف': item.description,
        'الوحدة': item.unit,
        'الكمية': item.quantity,
        'سعر الوحدة': item.unitPrice,
        'الإجمالي': item.total,
        'العملة': q.currency,
        'يحتوي عرض فني': item.technicalOffer ? 'نعم' : 'لا',
      });
    });
  });

  const ws2 = XLSX.utils.json_to_sheet(
    itemRows.length ? itemRows : [{ 'رقم العرض': 'لا توجد بنود' }]
  );
  setRtlSheet(wb, ws2, 'تفاصيل البنود', [16, 22, 6, 16, 36, 12, 10, 16, 16, 10, 14]);

  downloadWorkbook(wb, `عروض_الأسعار_${todayStamp()}.xlsx`);
}

export function exportSalesOrdersToExcel(orders: SalesOrder[]) {
  const wb = XLSX.utils.book_new();

  const orderRows = orders.map((o) => ({
    'رقم أمر البيع': o.orderNumber,
    'الإصدار': `Rev.${o.currentVersion}`,
    'عرض السعر المرتبط': o.quotationNumber || '—',
    'العميل': o.customerName,
    'المشروع': o.projectName,
    'عناية': o.attentionTo,
    'تاريخ الأمر': o.orderDate,
    'تاريخ التسليم': o.deliveryDate || '—',
    'المرحلة الحالية': o.stageName,
    'قبل الضريبة': o.subtotal,
    'الضريبة (%)': o.taxRate,
    'الإجمالي': o.totalAmount,
    'المدفوع': o.paidAmount,
    'المتبقي': o.remainingAmount,
    'العملة': o.currency,
    'ملاحظات': o.notes || '',
  }));

  const ws1 = XLSX.utils.json_to_sheet(
    orderRows.length ? orderRows : [{ 'رقم أمر البيع': 'لا توجد أوامر بيع' }]
  );
  setRtlSheet(wb, ws1, 'أوامر البيع', [16, 10, 18, 24, 26, 20, 14, 16, 20, 16, 12, 16, 16, 16, 10, 30]);

  const itemRows: Record<string, string | number>[] = [];
  orders.forEach((o) => {
    o.items.forEach((item, idx) => {
      itemRows.push({
        'رقم أمر البيع': o.orderNumber,
        'العميل': o.customerName,
        'م': idx + 1,
        'كود البند': item.itemCode || '—',
        'الوصف': item.description,
        'الوحدة': item.unit,
        'الكمية': item.quantity,
        'سعر الوحدة': item.unitPrice,
        'الإجمالي': item.total,
        'العملة': o.currency,
        'يحتوي عرض فني': item.technicalOffer ? 'نعم' : 'لا',
      });
    });
  });

  const ws2 = XLSX.utils.json_to_sheet(
    itemRows.length ? itemRows : [{ 'رقم أمر البيع': 'لا توجد بنود' }]
  );
  setRtlSheet(wb, ws2, 'بنود الأوامر', [16, 22, 6, 16, 36, 12, 10, 16, 16, 10, 14]);

  downloadWorkbook(wb, `أوامر_البيع_${todayStamp()}.xlsx`);
}

export function exportActivityLogsToExcel(logs: ActivityLog[]) {
  const wb = XLSX.utils.book_new();

  const rows = logs.map((log) => {
    const dt = log.createdAt?.toDate ? log.createdAt.toDate() : null;
    return {
      'التاريخ والوقت': dt ? dt.toLocaleString('ar-EG') : '—',
      'المستخدم': log.actorName,
      'البريد الإلكتروني': log.actorEmail || '—',
      'القسم': ACTIVITY_ENTITY_LABELS[log.entityType] || log.entityType,
      'السجل / الكود': log.entityLabel,
      'الإجراء': log.action,
      'التفاصيل': log.details || '—',
    };
  });

  const ws = XLSX.utils.json_to_sheet(
    rows.length ? rows : [{ 'التاريخ والوقت': 'لا توجد سجلات نشاط' }]
  );
  setRtlSheet(wb, ws, 'سجل النشاط والتدقيق', [22, 22, 26, 18, 24, 24, 40]);

  downloadWorkbook(wb, `سجل_النشاط_${todayStamp()}.xlsx`);
}
