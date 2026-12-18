import { useMemo, useState } from 'react';
import { BookOpen, FileSpreadsheet, Plus, Search, Trash2, X } from 'lucide-react';
import { formatMoney, type CatalogItem } from '../types/erp';

interface CatalogPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CatalogItem[];
  loading?: boolean;
  canDelete: boolean;
  currentUid: string;
  onSelect: (item: CatalogItem) => void;
  onDelete: (item: CatalogItem) => Promise<void>;
}

export function CatalogPickerModal({
  isOpen,
  onClose,
  items,
  loading,
  canDelete,
  currentUid,
  onSelect,
  onDelete,
}: CatalogPickerModalProps) {
  const [search, setSearch] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.description.toLowerCase().includes(q) ||
        (it.itemCode || '').toLowerCase().includes(q) ||
        it.unit.toLowerCase().includes(q)
    );
  }, [items, search]);

  if (!isOpen) return null;

  const handleDelete = async (item: CatalogItem) => {
    setDeletingId(item.id);
    try {
      await onDelete(item);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-blue-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">كتالوج البنود والمواصفات الفنية الجاهزة</h3>
              <p className="text-xs text-slate-500">
                اختر بنداً لإدراجه فوراً مع سعره الافتراضي وعرضه الفني المرفق.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 bg-slate-50/70">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في الكتالوج بالكود أو وصف اللوحة / الصنف..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">جاري تحميل كتالوج البنود...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                {items.length === 0 ? 'الكتالوج فارغ حالياً' : 'لا توجد بنود مطابقة للبحث'}
              </p>
              <p className="text-xs text-slate-500">
                يمكنك حفظ أي بند (مع مواصفاته الفنية ومكوناته) من داخل جدول بنود عرض السعر أو أمر البيع بالضغط على زر الحفظ في الكتالوج.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const allowDelete = canDelete || item.createdBy === currentUid;
              return (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {item.itemCode && (
                        <span className="font-mono font-bold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                          {item.itemCode}
                        </span>
                      )}
                      <span className="font-semibold text-slate-900">{item.description}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>الوحدة: {item.unit}</span>
                      <span>·</span>
                      <span className="text-slate-700 font-semibold">
                        السعر الافتراضي: {formatMoney(item.defaultPrice, item.currency)}
                      </span>
                      {item.technicalOffer && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-indigo-700 font-sans font-semibold">
                            <FileSpreadsheet className="w-3 h-3" />
                            يشمل عرض فني ({item.technicalOffer.bomRows.length} مكون)
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إدراج البند</span>
                    </button>
                    {allowDelete && (
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        title="حذف من الكتالوج"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
