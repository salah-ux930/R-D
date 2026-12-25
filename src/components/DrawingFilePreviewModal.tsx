import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import {
  copyTextToClipboard,
  formatStoredFileLabel,
  reauthorizeStoredFolder,
  resolveDrawingFile,
  ResolvedDrawingTarget,
} from '../lib/localDrawingsFolder';

interface DrawingFilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  title: string;
  code: string;
  fileUrl: string;
  onRequestLinkFolder?: () => void;
}

export const DrawingFilePreviewModal: React.FC<DrawingFilePreviewModalProps> = ({
  isOpen,
  onClose,
  workspaceId,
  title,
  code,
  fileUrl,
  onRequestLinkFolder,
}) => {
  const [loading, setLoading] = useState(true);
  const [resolved, setResolved] = useState<ResolvedDrawingTarget>({ kind: 'empty' });
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadFile = async () => {
    setLoading(true);
    const res = await resolveDrawingFile(workspaceId, fileUrl);
    setResolved(res);
    if (res.kind === 'file') {
      const mime = res.isPdf
        ? 'application/pdf'
        : res.file.type || undefined;
      const typed = mime && !res.file.type ? new Blob([res.file], { type: mime }) : res.file;
      const nextUrl = URL.createObjectURL(typed);
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } else {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    loadFile();
    return () => {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, workspaceId, fileUrl]);

  if (!isOpen) return null;

  const displayFileLabel = formatStoredFileLabel(fileUrl);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(displayFileLabel || fileUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadBlob = () => {
    if (!blobUrl || resolved.kind !== 'file') return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = resolved.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleReauthorize = async () => {
    const ok = await reauthorizeStoredFolder(workspaceId);
    if (ok) {
      await loadFile();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-md border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span>{code}</span>
              <span>·</span>
              <span className="truncate max-w-md" dir="ltr">
                {displayFileLabel}
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 truncate mt-0.5">{title}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {resolved.kind === 'file' && blobUrl && (resolved.isPdf || resolved.isImage) && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {resolved.isPdf ? 'فتح PDF في تاب جديدة' : 'فتح في تاب جديدة'}
              </a>
            )}
            {resolved.kind === 'url' && (
              <a
                href={resolved.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {resolved.isPdf ? 'فتح PDF في تاب جديدة' : 'فتح في تاب جديدة'}
              </a>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'تم نسخ المسار' : 'نسخ المسار'}
            </button>
            {resolved.kind === 'file' && blobUrl && (
              <button
                type="button"
                onClick={handleDownloadBlob}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                تحميل
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/70"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100/70 p-4 flex items-center justify-center min-h-[420px]">
          {loading ? (
            <div className="text-sm text-slate-500">جاري تجهيز معاينة الملف...</div>
          ) : resolved.kind === 'empty' ? (
            <div className="text-center max-w-md space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700">لا يوجد مسار أو رابط مرفق لهذا الرسم.</p>
            </div>
          ) : resolved.kind === 'file' ? (
            !blobUrl ? (
              <div className="text-sm text-slate-500">جاري تجهيز معاينة الملف...</div>
            ) : resolved.isPdf ? (
              <iframe
                src={blobUrl}
                title={resolved.fileName}
                className="w-full h-[68vh] bg-white border border-slate-200 rounded"
              />
            ) : resolved.isImage ? (
              <img
                src={blobUrl}
                alt={resolved.fileName}
                className="max-w-full max-h-[68vh] object-contain bg-white border border-slate-200 rounded p-2"
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-md p-6 text-center max-w-md space-y-3">
                <FileText className="w-10 h-10 text-indigo-600 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-900">{resolved.fileName}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    صيغة CAD / أوتوكاد ({resolved.ext.toUpperCase() || 'FILE'}) — لا يدعم المتصفح المعاينة المباشرة، يمكنك تحميله وفتحه مباشرة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBlob}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  تحميل وفتح الملف
                </button>
              </div>
            )
          ) : resolved.kind === 'url' ? (
            resolved.isImage ? (
              <img
                src={resolved.url}
                alt={resolved.fileName}
                className="max-w-full max-h-[68vh] object-contain bg-white border border-slate-200 rounded p-2"
              />
            ) : resolved.isPdf ? (
              <div className="w-full space-y-3">
                <iframe
                  src={resolved.url}
                  title={resolved.fileName}
                  className="w-full h-[62vh] bg-white border border-slate-200 rounded"
                />
                <div className="flex justify-center">
                  <a
                    href={resolved.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    فتح في نافذة جديدة
                  </a>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-md p-6 text-center max-w-md space-y-3">
                <ExternalLink className="w-9 h-9 text-indigo-600 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-900">{resolved.fileName}</p>
                  <p className="text-xs text-slate-500 mt-1 break-all" dir="ltr">
                    {resolved.url}
                  </p>
                </div>
                <a
                  href={resolved.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800"
                >
                  <ExternalLink className="w-4 h-4" />
                  فتح الرابط الخارجي
                </a>
              </div>
            )
          ) : (
            <div className="bg-white border border-slate-200 rounded-md p-6 text-center max-w-lg space-y-3">
              <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900">
                  {resolved.reason === 'not_found_local'
                    ? 'هذا الملف محفوظ محلياً على جهاز/متصفح آخر'
                    : resolved.reason === 'no_folder'
                    ? 'لم يتم ربط مجلد الرسومات المحلي بعد'
                    : resolved.reason === 'needs_permission'
                    ? 'المتصفح يتطلب تأكيد صلاحية قراءة المجلد'
                    : 'تعذر العثور على الملف داخل المجلد المرتبط'}
                </p>
                <p className="text-xs text-slate-600 font-mono break-all" dir="ltr">
                  {resolved.path}
                </p>
                <p className="text-xs text-slate-500">
                  {resolved.reason === 'not_found_local'
                    ? 'لأسباب أمنية لا تشارك المتصفحات الملفات المحفوظة على قرص جهاز آخر تلقائياً. أعد اختيار الملف من هذا الجهاز لحفظه هنا أو استخدم رابط Google Drive / HTTPS لمشاركته بين جميع الأجهزة.'
                    : resolved.reason === 'no_folder'
                    ? 'اربط مجلد الرسومات المحلي أو اختر الملف مباشرة من الجهاز لحفظه في المتصفح وفتح PDF في تاب جديدة، أو انسخ المسار لفتحه من مستعرض الملفات.'
                    : 'تأكد من وجود ملف بنفس الاسم داخل المجلد المرتبط، أو أعد إرفاقه من جهازك، أو انسخ المسار لفتحه.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {resolved.reason === 'needs_permission' && (
                  <button
                    type="button"
                    onClick={handleReauthorize}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    تأكيد الوصول للمجلد
                  </button>
                )}
                {onRequestLinkFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestLinkFolder();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    ربط / تغيير المجلد
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'تم النسخ' : 'نسخ المسار'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
