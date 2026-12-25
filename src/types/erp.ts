import type { Timestamp } from 'firebase/firestore';

export type CurrencyCode = 'EGP' | 'SAR' | 'USD' | 'EUR';

export type StageColor = 'blue' | 'emerald' | 'amber' | 'indigo' | 'rose' | 'slate' | 'teal';

export type UserRole = 'admin' | 'sales' | 'engineering' | 'quality' | 'finance' | 'custom';

export interface PermissionMatrix {
  canManageUsers: boolean;
  canManageStages: boolean;
  canManageCustomers: boolean;
  canCreateEditQuotes: boolean;
  canApproveQuotes: boolean;
  canCreateEditOrders: boolean;
  canManageDrawings: boolean;
  canManageInspections: boolean;
  canRecordPayments: boolean;
  canDeleteRecords: boolean;
}

export const FULL_ADMIN_PERMISSIONS: PermissionMatrix = {
  canManageUsers: true,
  canManageStages: true,
  canManageCustomers: true,
  canCreateEditQuotes: true,
  canApproveQuotes: true,
  canCreateEditOrders: true,
  canManageDrawings: true,
  canManageInspections: true,
  canRecordPayments: true,
  canDeleteRecords: true,
};

export const ROLE_PRESETS: Record<UserRole, { label: string; description: string; permissions: PermissionMatrix }> = {
  admin: {
    label: 'مدير النظام',
    description: 'صلاحيات كاملة لإدارة المستخدمين والمراحل والاعتماد والحذف',
    permissions: { ...FULL_ADMIN_PERMISSIONS },
  },
  sales: {
    label: 'مسؤول مبيعات',
    description: 'إدارة العملاء والمشاريع وعروض الأسعار وأوامر البيع',
    permissions: {
      canManageUsers: false,
      canManageStages: false,
      canManageCustomers: true,
      canCreateEditQuotes: true,
      canApproveQuotes: false,
      canCreateEditOrders: true,
      canManageDrawings: false,
      canManageInspections: false,
      canRecordPayments: false,
      canDeleteRecords: false,
    },
  },
  engineering: {
    label: 'مكتب فني / رسومات',
    description: 'إدارة الرسومات المرسلة والمعتمدة وإصداراتها وتحديث مرحلة الرسومات',
    permissions: {
      canManageUsers: false,
      canManageStages: false,
      canManageCustomers: false,
      canCreateEditQuotes: false,
      canApproveQuotes: false,
      canCreateEditOrders: false,
      canManageDrawings: true,
      canManageInspections: false,
      canRecordPayments: false,
      canDeleteRecords: false,
    },
  },
  quality: {
    label: 'مهندس جودة / فحص',
    description: 'إصدار وتحديث محاضر الفحص وإصداراتها وقوائم الكميات المفحوصة',
    permissions: {
      canManageUsers: false,
      canManageStages: false,
      canManageCustomers: false,
      canCreateEditQuotes: false,
      canApproveQuotes: false,
      canCreateEditOrders: false,
      canManageDrawings: false,
      canManageInspections: true,
      canRecordPayments: false,
      canDeleteRecords: false,
    },
  },
  finance: {
    label: 'محاسبة وتحصيل',
    description: 'تسجيل دفعات العملاء ومتابعة الأرصدة والمتبقي',
    permissions: {
      canManageUsers: false,
      canManageStages: false,
      canManageCustomers: false,
      canCreateEditQuotes: false,
      canApproveQuotes: true,
      canCreateEditOrders: false,
      canManageDrawings: false,
      canManageInspections: false,
      canRecordPayments: true,
      canDeleteRecords: false,
    },
  },
  custom: {
    label: 'صلاحيات مخصصة',
    description: 'تحديد الصلاحيات يدوياً لكل إجراء في النظام',
    permissions: {
      canManageUsers: false,
      canManageStages: false,
      canManageCustomers: true,
      canCreateEditQuotes: true,
      canApproveQuotes: false,
      canCreateEditOrders: false,
      canManageDrawings: false,
      canManageInspections: false,
      canRecordPayments: false,
      canDeleteRecords: false,
    },
  },
};

export const PERMISSION_LABELS: { key: keyof PermissionMatrix; label: string }[] = [
  { key: 'canManageUsers', label: 'إدارة المستخدمين والصلاحيات' },
  { key: 'canManageStages', label: 'إدارة وتعديل حالات/مراحل العمل' },
  { key: 'canManageCustomers', label: 'إضافة وتعديل العملاء والمشاريع' },
  { key: 'canCreateEditQuotes', label: 'إنشاء وتعديل عروض الأسعار وإصداراتها' },
  { key: 'canApproveQuotes', label: 'اعتماد عروض الأسعار وتغيير حالتها' },
  { key: 'canCreateEditOrders', label: 'إنشاء وتعديل أوامر البيع وإصداراتها' },
  { key: 'canManageDrawings', label: 'إدارة الرسومات المرسلة والمعتمدة وإصداراتها' },
  { key: 'canManageInspections', label: 'إدارة محاضر الفحص وإصداراتها' },
  { key: 'canRecordPayments', label: 'تسجيل المدفوعات وتحديث أرصدة العملاء' },
  { key: 'canDeleteRecords', label: 'حذف السجلات والمستندات' },
];

export const INTERNAL_AUTH_DOMAIN = 'erp-ops.local';

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '');
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,40}$/.test(username);
}

export function usernameToAuthEmail(username: string): string {
  return `${normalizeUsername(username)}@${INTERNAL_AUTH_DOMAIN}`;
}

export function formatLoginHandle(email?: string | null, username?: string | null): string {
  if (username) return username;
  if (!email) return '';
  const lower = email.toLowerCase();
  if (lower.endsWith(`@${INTERNAL_AUTH_DOMAIN}`)) {
    return lower.slice(0, -(INTERNAL_AUTH_DOMAIN.length + 1));
  }
  return email;
}

export type PrintPaperMode = 'colored' | 'preprinted';

export type PrintDocType = 'quotation' | 'technicalOffer' | 'salesOrder' | 'inspection';

export type PrintFontFamily = 'ibm_plex' | 'cairo' | 'tajawal' | 'readex_pro' | 'amiri';

export const PRINT_FONT_OPTIONS: {
  id: PrintFontFamily;
  label: string;
  cssFamily: string;
  weights: number[];
}[] = [
  {
    id: 'ibm_plex',
    label: 'IBM Plex Sans Arabic (الافتراضي)',
    cssFamily: '"IBM Plex Sans Arabic", "Plus Jakarta Sans", system-ui, sans-serif',
    weights: [400, 500, 600, 700],
  },
  {
    id: 'cairo',
    label: 'Cairo (كايرو)',
    cssFamily: '"Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif',
    weights: [400, 500, 600, 700, 800],
  },
  {
    id: 'tajawal',
    label: 'Tajawal (تجوال)',
    cssFamily: '"Tajawal", "IBM Plex Sans Arabic", system-ui, sans-serif',
    weights: [400, 500, 700, 800],
  },
  {
    id: 'readex_pro',
    label: 'Readex Pro (ريديكس)',
    cssFamily: '"Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif',
    weights: [400, 500, 600, 700],
  },
  {
    id: 'amiri',
    label: 'Amiri (أميري كلاسيك)',
    cssFamily: '"Amiri", Georgia, serif',
    weights: [400, 700],
  },
];

export const PRINT_WEIGHT_OPTIONS: { value: 400 | 500 | 600 | 700 | 800; label: string }[] = [
  { value: 400, label: 'عادي (400)' },
  { value: 500, label: 'متوسط (500)' },
  { value: 600, label: 'شبه عريض (600)' },
  { value: 700, label: 'عريض (700)' },
  { value: 800, label: 'سميك جداً (800)' },
];

export interface PrintTypographySettings {
  fontFamily: PrintFontFamily;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  baseFontSizePx: number;
  tableFontSizePx: number;
  headingFontSizePx: number;
  lineHeight: number;
}

export const DEFAULT_PRINT_TYPOGRAPHY: PrintTypographySettings = {
  fontFamily: 'ibm_plex',
  fontWeight: 500,
  baseFontSizePx: 12,
  tableFontSizePx: 11.5,
  headingFontSizePx: 20,
  lineHeight: 1.5,
};

export type CoverImageSlotId = 'disconnector' | 'overhead' | 'tower' | 'poles' | 'switchgear';

export interface PrintCoverImageItem {
  id: CoverImageSlotId;
  label: string;
  url?: string;
  visible: boolean;
}

export const DEFAULT_COVER_IMAGES: PrintCoverImageItem[] = [
  { id: 'disconnector', label: 'مفاتيح الفصل (يمين أعلى)', visible: true },
  { id: 'overhead', label: 'خطوط التوزيع الهوائية (يسار أعلى)', visible: true },
  { id: 'tower', label: 'أبراج نقل الطاقة (يمين أسفل)', visible: true },
  { id: 'poles', label: 'أعمدة الإنارة (الوسط أسفل)', visible: true },
  { id: 'switchgear', label: 'لوحات التوزيع والـ Switchgear (يسار أسفل)', visible: true },
];

export interface PrintDocumentOverride {
  useGlobal: boolean;
  paperMode?: PrintPaperMode;
  preprintedTopMm?: number;
  preprintedBottomMm?: number;
  showStamp?: boolean;
  stampWidthPx?: number;
  stampOpacity?: number;
  showCoverPage?: boolean;
  showCoverShowcase?: boolean;
  hidePricesDefault?: boolean;
  includeTechOffersDefault?: boolean;
  customTitle?: string;
  formCode?: string;
  typography?: Partial<PrintTypographySettings>;
}

export const PRINT_DOC_META: Record<
  PrintDocType,
  { label: string; description: string; defaultTitle: string; defaultFormCode: string }
> = {
  quotation: {
    label: 'عرض السعر',
    description: 'صفحة الغلاف والعرض المالي والشروط العامة لعروض الأسعار.',
    defaultTitle: 'عرض أسعار',
    defaultFormCode: 'ME-TS-301',
  },
  technicalOffer: {
    label: 'العرض الفني',
    description: 'صفحات المواصفات الفنية وجداول المكونات (BOM) المرفقة بالعروض أو الأوامر.',
    defaultTitle: 'العرض الفني',
    defaultFormCode: 'ME-TS-301-T',
  },
  salesOrder: {
    label: 'أمر البيع',
    description: 'نموذج التشغيل وأمر البيع للمصنع والمبيعات مع خيارات الأسعار والعروض الفنية.',
    defaultTitle: 'أمر بيع',
    defaultFormCode: 'ME-TS-306.1',
  },
  inspection: {
    label: 'محضر الفحص',
    description: 'تقرير الفحص واختبار الجودة والاستلام الفني للبنود.',
    defaultTitle: 'محضر فحص واختبار واستلام فني',
    defaultFormCode: 'ME-QC-401',
  },
};

export interface PrintBrandingSettings {
  companyNameAr: string;
  companySubtitleAr: string;
  companyNameEn: string;
  companySubtitleEn: string;
  address: string;
  telFax: string;
  mobiles: string;
  website: string;
  email: string;
  quotationFormCode: string;
  salesOrderFormCode: string;
  salesOrderIssueNo: string;
  inspectionFormCode?: string;
  stampLabel: string;
  showStamp?: boolean;
  stampWidthPx?: number;
  stampOpacity?: number;
  letterheadImageData?: string;
  stampImageData?: string;
  defaultPaperMode?: PrintPaperMode;
  preprintedTopMm?: number;
  preprintedBottomMm?: number;
  showCoverShowcase?: boolean;
  typography?: PrintTypographySettings;
  coverImages?: PrintCoverImageItem[];
  perDocument?: Partial<Record<PrintDocType, PrintDocumentOverride>>;
}

export const DEFAULT_PRINT_SETTINGS: PrintBrandingSettings = {
  companyNameAr: 'شركة ميريكو اليكتريك',
  companySubtitleAr: 'لتصنيع مكونات الكهرباء والطاقة المتجددة وتشكيل المعادن ش.ذ.م.م',
  companyNameEn: 'Mereco Electric Company',
  companySubtitleEn: 'electrical components renewable energy and metal forming',
  address: 'الإسماعيلية - المنطقة الصناعية الأولى - ش شهداء الجيش الثاني الميداني',
  telFax: '064/3486490',
  mobiles: '01093016307 - 01091342948 - 01067553556',
  website: 'www.mereco-co.net',
  email: 'info@mereco-co.net',
  quotationFormCode: 'ME-TS-301',
  salesOrderFormCode: 'ME-TS-306.1',
  salesOrderIssueNo: 'Issue No.1',
  inspectionFormCode: 'ME-QC-401',
  stampLabel: 'شركة ميريكو أليكتريك',
  showStamp: true,
  stampWidthPx: 170,
  stampOpacity: 100,
  defaultPaperMode: 'colored',
  preprintedTopMm: 38,
  preprintedBottomMm: 35,
  showCoverShowcase: true,
  typography: { ...DEFAULT_PRINT_TYPOGRAPHY },
  coverImages: DEFAULT_COVER_IMAGES.map((item) => ({ ...item })),
  perDocument: {},
};

export const DEFAULT_QUOTATION_TERMS: string[] = [
  'الأسعار بالجنيه المصري (ولا تشمل أي ضرائب أو استقطاعات).',
  'مدة الارتباط 3 أيام من تاريخ العرض.',
  'الشركة تخضع لنظام الدفعات المقدمة ولا يجوز خصم (أ.ت.ص) 1%.',
  'تم دراسة الأسعار على أساس سعر العملة الحالي وسعر الخامات في السوق (الأسعار مرتبطة بأسعار شركات الحديد والصلب المصرية وأي زيادة في سعر الحديد أو الزنك أو أسعار الصرف يتم تطبيقها بنفس النسبة في مدة سريان العرض وحتى استلام الشيك) وأي تغيير فيهما سيتم تعديل سعر المنتجات تلقائياً دون قيد أو شرط.',
  'مكان الاستلام مصنع ميريكو اليكتريك بالمنطقة الصناعية الأولى بالإسماعيلية.',
  'طريقة الدفع 50% دفعة مقدمة و50% عند الفحص والاستلام بتحويل على حسابات الشركة باسم شركة ميريكو اليكتريك.',
  'التوريد: عن طريق جدول زمني يتفق عليه عند التعاقد.',
  'تضمن الشركة المهمات لمدة 12 شهراً من تاريخ التسليم وذلك بشهادة ضمان معتمدة من شركتنا ضد عيوب الصناعة وليس سوء الاستخدام.',
  'يتم الدفع عن طريق التحويل البنكي على حسابات الشركة أو تحرر الشيكات باسم شركة ميريكو اليكتريك لتصنيع مكونات الكهرباء والطاقة المتجددة.',
];

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  companyName?: string;
  defaultCurrency: CurrencyCode;
  printSettings?: PrintBrandingSettings;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  uid: string;
  email: string;
  emailLower: string;
  username?: string;
  displayName?: string;
  role: UserRole;
  permissions: PermissionMatrix;
  active: boolean;
  accessId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkspaceAccess {
  id: string;
  workspaceId: string;
  workspaceOwnerId: string;
  workspaceName: string;
  emailLower: string;
  username?: string;
  displayName?: string;
  role: UserRole;
  permissions: PermissionMatrix;
  active: boolean;
  invitedBy: string;
  invitedByName?: string;
  claimedUid?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkflowStage {
  id: string;
  workspaceId: string;
  name: string;
  order: number;
  color: StageColor;
  isDefault: boolean;
  description?: string;
  createdBy: string;
}

export interface Customer {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  salesRepName: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  currency: CurrencyCode;
  totalOrdersValue: number;
  totalPaid: number;
  remainingBalance: number;
  createdBy: string;
}

export type ProjectStatus = 'active' | 'completed' | 'on_hold';

export interface Project {
  id: string;
  workspaceId: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  name: string;
  attentionTo: string;
  salesRepName: string;
  location?: string;
  status: ProjectStatus;
  notes?: string;
  createdBy: string;
}

export interface TechSpecRow {
  label: string;
  value: string;
}

export interface TechBomRow {
  qty: string;
  description: string;
  type: string;
  brand: string;
  isHeader?: boolean;
}

export interface TechnicalOffer {
  leftTitle: string;
  rightTitle: string;
  leftSpecs: TechSpecRow[];
  rightSpecs: TechSpecRow[];
  bomTitle?: string;
  bomRows: TechBomRow[];
}

export interface LineItem {
  id: string;
  itemCode?: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  technicalOffer?: TechnicalOffer;
}

export type QuotationStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'expired' | 'converted';

export interface Quotation {
  id: string;
  workspaceId: string;
  quoteNumber: string;
  currentVersion: number;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerPhone?: string;
  customerFax?: string;
  customerEmail?: string;
  projectId?: string;
  projectName: string;
  attentionTo: string;
  salesRepName: string;
  currency: CurrencyCode;
  issueDate: string;
  validityDays: number;
  expiryDate: string;
  status: QuotationStatus;
  items: LineItem[];
  subtotal: number;
  taxRate: number;
  totalAmount: number;
  generalTerms?: string[];
  lastModificationNote?: string;
  notes?: string;
  convertedOrderId?: string;
  createdBy: string;
  createdByName: string;
  createdByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QuotationRevision {
  id: string;
  workspaceId: string;
  quotationId: string;
  versionNumber: number;
  changeReason: string;
  items: LineItem[];
  subtotal: number;
  taxRate: number;
  totalAmount: number;
  validityDays: number;
  expiryDate: string;
  editedBy: string;
  editedByName: string;
  editedByEmail: string;
  createdAt?: Timestamp;
}

export interface SalesOrder {
  id: string;
  workspaceId: string;
  orderNumber: string;
  currentVersion: number;
  quotationId?: string;
  quotationNumber?: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  projectId?: string;
  projectName: string;
  attentionTo: string;
  salesRepName: string;
  stageId: string;
  stageName: string;
  currency: CurrencyCode;
  orderDate: string;
  deliveryDate?: string;
  deliveryLocation?: string;
  deliveryNote?: string;
  items: LineItem[];
  subtotal: number;
  taxRate: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  lastModificationNote?: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SalesOrderRevision {
  id: string;
  workspaceId: string;
  orderId: string;
  versionNumber: number;
  changeNote: string;
  items: LineItem[];
  subtotal: number;
  taxRate: number;
  totalAmount: number;
  editedBy: string;
  editedByName: string;
  editedByEmail: string;
  createdAt?: Timestamp;
}

export type DrawingStatus = 'pending' | 'sent' | 'revision_needed' | 'approved';

export interface EngineeringDrawing {
  id: string;
  workspaceId: string;
  quotationId?: string;
  quoteNumber?: string;
  salesOrderId?: string;
  orderNumber?: string;
  lineItemId: string;
  lineItemDescription: string;
  customerId: string;
  customerName: string;
  projectName: string;
  drawingCode: string;
  title: string;
  currentVersion: number;
  revision: string;
  status: DrawingStatus;
  sentDate?: string;
  approvedDate?: string;
  approvedBy?: string;
  fileUrl?: string;
  lastModificationNote?: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DrawingRevision {
  id: string;
  workspaceId: string;
  drawingId: string;
  versionNumber: number;
  revisionLabel: string;
  status: DrawingStatus;
  sentDate?: string;
  approvedDate?: string;
  fileUrl?: string;
  changeNote: string;
  editedBy: string;
  editedByName: string;
  editedByEmail: string;
  createdAt?: Timestamp;
}

export type InspectionResult = 'pending' | 'passed' | 'conditional' | 'failed';

export interface ChecklistItem {
  id: string;
  itemName: string;
  orderedQty: number;
  inspectedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  status: 'passed' | 'failed' | 'pending';
  remarks?: string;
}

export interface InspectionReport {
  id: string;
  workspaceId: string;
  salesOrderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  projectName: string;
  reportNumber: string;
  currentVersion: number;
  inspectorName: string;
  inspectionDate: string;
  result: InspectionResult;
  checklistItems: ChecklistItem[];
  attachmentUrl?: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InspectionRevision {
  id: string;
  workspaceId: string;
  reportId: string;
  versionNumber: number;
  changeNote: string;
  result: InspectionResult;
  checklistItems: ChecklistItem[];
  inspectorName: string;
  editedBy: string;
  editedByName: string;
  editedByEmail: string;
  createdAt?: Timestamp;
}

export type PaymentMethod = 'bank_transfer' | 'cash' | 'cheque' | 'other';

export interface CustomerPayment {
  id: string;
  workspaceId: string;
  customerId: string;
  salesOrderId?: string;
  orderNumber?: string;
  amount: number;
  currency: CurrencyCode;
  paymentDate: string;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

export interface CatalogItem {
  id: string;
  workspaceId: string;
  itemCode?: string;
  description: string;
  unit: string;
  defaultPrice: number;
  currency: CurrencyCode;
  technicalOffer?: TechnicalOffer;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ActivityEntityType =
  | 'customer'
  | 'project'
  | 'payment'
  | 'quotation'
  | 'sales_order'
  | 'drawing'
  | 'inspection'
  | 'catalog'
  | 'user'
  | 'stage'
  | 'workspace';

export interface ActivityLog {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  entityType: ActivityEntityType;
  entityId: string;
  entityLabel: string;
  action: string;
  details: string;
  createdAt?: Timestamp;
}

export const ACTIVITY_ENTITY_LABELS: Record<ActivityEntityType, string> = {
  customer: 'العملاء',
  project: 'المشاريع',
  payment: 'المدفوعات',
  quotation: 'عروض الأسعار',
  sales_order: 'أوامر البيع',
  drawing: 'الرسومات الهندسية',
  inspection: 'محاضر الفحص',
  catalog: 'كتالوج البنود',
  user: 'المستخدمون',
  stage: 'مراحل العمل',
  workspace: 'إعدادات النظام',
};

// ============================================================================
// Formatting & Domain Helpers
// ============================================================================
export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  USD: '$',
  EUR: '€',
};

export function formatMoney(amount: number, currency: CurrencyCode = 'EGP'): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
  return `${formatted} ${CURRENCY_LABELS[currency] || currency}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysISO(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function getValidityInfo(expiryDate: string, status: QuotationStatus): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
  daysLeft: number;
} {
  if (status === 'converted') return { label: 'محوّل لأمر بيع', tone: 'emerald', daysLeft: 0 };
  if (status === 'rejected') return { label: 'مرفوض', tone: 'rose', daysLeft: 0 };
  const today = new Date(`${todayISO()}T00:00:00Z`).getTime();
  const exp = new Date(`${expiryDate}T00:00:00Z`).getTime();
  const diffDays = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0 || status === 'expired') {
    return { label: `منتهي منذ ${Math.abs(diffDays)} يوم`, tone: 'rose', daysLeft: diffDays };
  }
  if (diffDays === 0) {
    return { label: 'ينتهي اليوم', tone: 'amber', daysLeft: 0 };
  }
  if (diffDays <= 5) {
    return { label: `ينتهي خلال ${diffDays} أيام`, tone: 'amber', daysLeft: diffDays };
  }
  return { label: `ساري (${diffDays} يوم)`, tone: 'emerald', daysLeft: diffDays };
}

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'مسودة',
  sent: 'تم إرسال عرض السعر',
  approved: 'تمت الموافقة',
  rejected: 'مرفوض',
  expired: 'منتهي الصلاحية',
  converted: 'تم التحويل لأمر بيع',
};

export const DRAWING_STATUS_LABELS: Record<DrawingStatus, string> = {
  pending: 'قيد التجهيز',
  sent: 'تم إرسال الرسومات',
  revision_needed: 'مطلوب تعديل',
  approved: 'تم اعتماد الرسومات',
};

export const INSPECTION_RESULT_LABELS: Record<InspectionResult, string> = {
  pending: 'قيد الفحص',
  passed: 'مقبول بالكامل',
  conditional: 'مقبول بشروط',
  failed: 'مرفوض',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'تحويل بنكي',
  cash: 'نقدي',
  cheque: 'شيك',
  other: 'أخرى',
};

export const STAGE_COLOR_CLASSES: Record<StageColor, { dot: string; border: string; text: string; bg: string }> = {
  blue: { dot: 'bg-blue-600', border: 'border-blue-200', text: 'text-blue-700', bg: 'bg-blue-50' },
  emerald: { dot: 'bg-emerald-600', border: 'border-emerald-200', text: 'text-emerald-700', bg: 'bg-emerald-50' },
  amber: { dot: 'bg-amber-600', border: 'border-amber-200', text: 'text-amber-700', bg: 'bg-amber-50' },
  indigo: { dot: 'bg-indigo-600', border: 'border-indigo-200', text: 'text-indigo-700', bg: 'bg-indigo-50' },
  rose: { dot: 'bg-rose-600', border: 'border-rose-200', text: 'text-rose-700', bg: 'bg-rose-50' },
  slate: { dot: 'bg-slate-600', border: 'border-slate-200', text: 'text-slate-700', bg: 'bg-slate-50' },
  teal: { dot: 'bg-teal-600', border: 'border-teal-200', text: 'text-teal-700', bg: 'bg-teal-50' },
};

export function hasPerm(
  member: WorkspaceMember | null,
  workspaceOwnerId: string | undefined,
  currentUid: string | undefined,
  perm: keyof PermissionMatrix
): boolean {
  if (!currentUid) return false;
  if (workspaceOwnerId && currentUid === workspaceOwnerId) return true;
  if (!member || !member.active) return false;
  if (member.role === 'admin') return true;
  return Boolean(member.permissions?.[perm]);
}
