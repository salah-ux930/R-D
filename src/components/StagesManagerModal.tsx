import { useState } from 'react';
import type { User } from 'firebase/auth';
import { GitBranch, Pencil, Plus, Trash2, X } from 'lucide-react';
import { STAGE_COLOR_CLASSES, type StageColor, type WorkflowStage } from '../types/erp';
import {
  createWorkflowStage,
  deleteWorkflowStage,
  updateWorkflowStage,
} from '../lib/erpService';

interface StagesManagerModalProps {
  workspaceId: string;
  user: User;
  stages: WorkflowStage[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const COLOR_OPTIONS: { value: StageColor; label: string }[] = [
  { value: 'blue', label: 'أزرق' },
  { value: 'indigo', label: 'نيلي' },
  { value: 'amber', label: 'كهرماني' },
  { value: 'emerald', label: 'أخضر' },
  { value: 'teal', label: 'فيروزي' },
  { value: 'rose', label: 'أحمر' },
  { value: 'slate', label: 'رمادي' },
];

export function StagesManagerModal({
  workspaceId,
  user,
  stages,
  onClose,
  onNotify,
}: StagesManagerModalProps) {
  const [editingStage, setEditingStage] = useState<WorkflowStage | null>(null);
  const [name, setName] = useState('');
  const [order, setOrder] = useState(stages.length + 1);
  const [color, setColor] = useState<StageColor>('blue');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedStages = [...stages].sort((a, b) => a.order - b.order);

  const resetForm = () => {
    setEditingStage(null);
    setName('');
    setOrder(sortedStages.length + 1);
    setColor('blue');
    setDescription('');
    setError(null);
  };

  const handleEdit = (st: WorkflowStage) => {
    setEditingStage(st);
    setName(st.name);
    setOrder(st.order);
    setColor(st.color);
    setDescription(st.description || '');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى كتابة اسم المرحلة أو الحالة.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingStage) {
        await updateWorkflowStage(workspaceId, editingStage.id, {
          name,
          order,
          color,
          description,
        });
        onNotify('تم تحديث المرحلة بنجاح');
      } else {
        await createWorkflowStage(workspaceId, user, {
          name,
          order,
          color,
          description,
        });
        onNotify('تمت إضافة المرحلة الجديدة بنجاح');
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ المرحلة');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (st: WorkflowStage) => {
    if (st.isDefault) {
      setError('لا يمكن حذف المراحل الأساسية الافتراضية، يمكنك تعديل اسمها أو ترتيبها.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await deleteWorkflowStage(workspaceId, st.id);
      onNotify('تم حذف المرحلة المخصصة');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف المرحلة');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <GitBranch className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">إدارة الحالات والمراحل</h2>
              <p className="text-xs text-slate-500">
                تعديل المراحل الأساسية أو إضافة حالات جديدة لتتبع أوامر البيع والرسومات
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingStage ? `تعديل المرحلة: ${editingStage.name}` : 'إضافة حالة / مرحلة جديدة'}
              </h3>
              {editingStage && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">اسم المرحلة</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: جاري التصنيع / جاهز للشحن"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">الترتيب</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">اللون الدلالي</label>
                <select
                  value={color}
                  onChange={(e) => setColor(e.target.value as StageColor)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                >
                  {COLOR_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-12">
                <label className="block text-xs font-medium text-slate-700 mb-1">وصف مختصر (اختياري)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="توضيح متى تنتقل الطلبات لهذه المرحلة..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{editingStage ? 'حفظ التعديلات' : 'إضافة المرحلة'}</span>
              </button>
            </div>
          </form>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-3">
              المراحل الحالية ({sortedStages.length})
            </h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {sortedStages.map((st) => {
                const palette = STAGE_COLOR_CLASSES[st.color] || STAGE_COLOR_CLASSES.slate;
                return (
                  <div
                    key={st.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {String(st.order).padStart(2, '0')}
                        </span>
                        <span className={`text-sm font-semibold ${palette.text}`}>
                          {st.name}
                        </span>
                        <span className="text-xs text-slate-400">
                          {st.isDefault ? 'مرحلة أساسية' : 'مرحلة مخصصة'}
                        </span>
                      </div>
                      {st.description && (
                        <p className="text-xs text-slate-500 mt-1">{st.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(st)}
                        className="p-2 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                        title="تعديل المرحلة"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {!st.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleDelete(st)}
                          className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="حذف المرحلة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
