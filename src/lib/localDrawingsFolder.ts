// Local & network drawings folder management with File System Access API + IndexedDB persistence
// and seamless cross-origin iframe / non-Chromium fallback via webkitdirectory in-memory File map.

const DB_NAME = 'erp_drawings_folder_db';
const STORE_NAME = 'handles';
const FILES_STORE_NAME = 'files';
const DB_VERSION = 2;
const LOCAL_FILE_PREFIX = 'local://';

export interface LinkedFolderState {
  workspaceId: string;
  folderName: string;
  mode: 'handle' | 'session';
  fileCount: number;
  linkedAt: string;
  needsPermission?: boolean;
}

export interface FolderFileEntry {
  relativePath: string;
  name: string;
  size: number;
  ext: string;
}

export type ResolvedDrawingTarget =
  | { kind: 'url'; url: string; fileName: string; isPdf: boolean; isImage: boolean; ext: string }
  | { kind: 'file'; file: File; path: string; fileName: string; isPdf: boolean; isImage: boolean; ext: string; source: 'local_saved' | 'folder' | 'session' }
  | { kind: 'path'; path: string; fileName: string; isPdf: boolean; isImage: boolean; ext: string; reason: 'no_folder' | 'needs_permission' | 'not_found' | 'not_found_local' }
  | { kind: 'empty' };

type Listener = () => void;

interface StoredHandleRecord {
  workspaceId: string;
  folderName: string;
  handle: FileSystemDirectoryHandle;
  linkedAt: string;
}

interface StoredLocalFileRecord {
  id: string;
  workspaceId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  savedAt: string;
}

// Module-level session store for webkitdirectory / single-file fallback (works inside cross-origin iframes)
const sessionFolderByWorkspace = new Map<
  string,
  {
    folderName: string;
    linkedAt: string;
    byPath: Map<string, File>;
    byNameLower: Map<string, File>;
    entries: FolderFileEntry[];
  }
>();

const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeLocalFolderChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isDirectoryPickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getExtension(pathOrName: string): string {
  const clean = pathOrName.split('?')[0].split('#')[0];
  const base = clean.split(/[\\/]/).pop() || '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx + 1).toLowerCase();
}

export function getFileName(pathOrUrl: string): string {
  const clean = pathOrUrl.trim().split('?')[0].split('#')[0];
  const parts = clean.split(/[\\/]/).filter(Boolean);
  return parts.pop() || clean || 'drawing';
}

export function isPdfExt(ext: string): boolean {
  return ext === 'pdf';
}

export function isImageExt(ext: string): boolean {
  return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext);
}

export function isLocalFileRef(raw?: string | null): boolean {
  return Boolean(raw && raw.trim().startsWith(LOCAL_FILE_PREFIX));
}

export function parseLocalFileRef(raw: string): { id: string; fileName: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith(LOCAL_FILE_PREFIX)) return null;
  const rest = trimmed.slice(LOCAL_FILE_PREFIX.length);
  const slashIdx = rest.indexOf('/');
  if (slashIdx <= 0) {
    return { id: rest, fileName: rest };
  }
  const id = rest.slice(0, slashIdx).trim();
  const fileName = rest.slice(slashIdx + 1).trim() || id;
  return { id, fileName };
}

export function formatStoredFileLabel(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const parsed = parseLocalFileRef(trimmed);
  if (parsed) {
    return parsed.fileName;
  }
  return trimmed;
}

export function isPdfPathOrUrl(raw?: string | null): boolean {
  if (!raw) return false;
  return isPdfExt(getExtension(formatStoredFileLabel(raw)));
}

export function openUrlInNewTab(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function normalizePathSlashes(input: string): string {
  return input.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'workspaceId' });
      }
      if (!db.objectStoreNames.contains(FILES_STORE_NAME)) {
        const fs = db.createObjectStore(FILES_STORE_NAME, { keyPath: 'id' });
        fs.createIndex('workspaceId', 'workspaceId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function getStoredLocalFileById(id: string): Promise<StoredLocalFileRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(FILES_STORE_NAME, 'readonly');
      const req = tx.objectStore(FILES_STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredLocalFileRecord) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function findStoredLocalFileByName(
  workspaceId: string,
  fileName: string
): Promise<StoredLocalFileRecord | null> {
  try {
    const targetLower = fileName.trim().toLowerCase();
    if (!targetLower) return null;
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(FILES_STORE_NAME, 'readonly');
      const idx = tx.objectStore(FILES_STORE_NAME).index('workspaceId');
      const req = idx.getAll(workspaceId);
      req.onsuccess = () => {
        const all = (req.result as StoredLocalFileRecord[]) || [];
        const matches = all.filter((r) => r.fileName.toLowerCase() === targetLower);
        if (matches.length === 0) {
          resolve(null);
          return;
        }
        matches.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        resolve(matches[0]);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function recordToFile(rec: StoredLocalFileRecord): File {
  const ext = getExtension(rec.fileName);
  const mime =
    rec.mimeType ||
    (isPdfExt(ext)
      ? 'application/pdf'
      : ext === 'png'
      ? 'image/png'
      : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
      ? 'image/webp'
      : 'application/octet-stream');
  return new File([rec.blob], rec.fileName, { type: mime });
}

export async function saveLocalFile(
  workspaceId: string,
  file: File
): Promise<{
  ref: string;
  fileName: string;
  size: number;
  isPdf: boolean;
  isImage: boolean;
  ext: string;
  persisted: boolean;
}> {
  const ext = getExtension(file.name);
  const safeName = file.name
    .trim()
    .replace(/[\\/#?%]+/g, '_')
    .slice(0, 180) || `file.${ext || 'bin'}`;
  const id = `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = `${LOCAL_FILE_PREFIX}${id}/${safeName}`;
  const mimeType =
    file.type || (isPdfExt(ext) ? 'application/pdf' : '');

  // Always register in session map for instant opening even if IndexedDB is restricted
  registerSessionFiles(workspaceId, [file]);

  let persisted = false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FILES_STORE_NAME, 'readwrite');
      const req = tx.objectStore(FILES_STORE_NAME).put({
        id,
        workspaceId,
        fileName: file.name,
        mimeType,
        size: file.size,
        blob: file,
        savedAt: new Date().toISOString(),
      } satisfies StoredLocalFileRecord);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to save file locally'));
    });
    persisted = true;
  } catch {
    persisted = false;
  }

  notifyListeners();
  return {
    ref: persisted ? ref : file.name,
    fileName: file.name,
    size: file.size,
    isPdf: isPdfExt(ext),
    isImage: isImageExt(ext),
    ext,
    persisted,
  };
}

async function getStoredHandleRecord(workspaceId: string): Promise<StoredHandleRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(workspaceId);
      req.onsuccess = () => resolve((req.result as StoredHandleRecord) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function putStoredHandleRecord(record: StoredHandleRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to save folder handle'));
  });
}

async function deleteStoredHandleRecord(workspaceId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(workspaceId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function queryHandleReadPermission(handle: FileSystemDirectoryHandle): Promise<'granted' | 'prompt' | 'denied'> {
  const h = handle as FileSystemDirectoryHandle & {
    queryPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'prompt' | 'denied'>;
  };
  if (typeof h.queryPermission !== 'function') return 'granted';
  try {
    return await h.queryPermission({ mode: 'read' });
  } catch {
    return 'prompt';
  }
}

export async function verifyHandlePermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const current = await queryHandleReadPermission(handle);
  if (current === 'granted') return true;
  const h = handle as FileSystemDirectoryHandle & {
    requestPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'prompt' | 'denied'>;
  };
  if (typeof h.requestPermission !== 'function') return false;
  try {
    const next = await h.requestPermission({ mode: 'read' });
    notifyListeners();
    return next === 'granted';
  } catch {
    return false;
  }
}

export async function listHandleFiles(handle: FileSystemDirectoryHandle, max = 500): Promise<FolderFileEntry[]> {
  const entries: FolderFileEntry[] = [];

  async function walk(dir: FileSystemDirectoryHandle, prefix: string) {
    if (entries.length >= max) return;
    const iterable = dir as FileSystemDirectoryHandle & {
      entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    if (typeof iterable.entries !== 'function') return;
    for await (const [name, child] of iterable.entries()) {
      if (entries.length >= max) break;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (child.kind === 'file') {
        try {
          const file = await (child as FileSystemFileHandle).getFile();
          entries.push({
            relativePath: rel,
            name,
            size: file.size,
            ext: getExtension(name),
          });
        } catch {
          entries.push({
            relativePath: rel,
            name,
            size: 0,
            ext: getExtension(name),
          });
        }
      } else if (child.kind === 'directory') {
        await walk(child as FileSystemDirectoryHandle, rel);
      }
    }
  }

  await walk(handle, '');
  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'ar'));
  return entries;
}

export async function linkDirectoryViaPicker(
  workspaceId: string
): Promise<{ status: 'linked'; state: LinkedFolderState } | { status: 'cancelled' } | { status: 'fallback_required'; reason: string }> {
  if (!isDirectoryPickerSupported()) {
    return { status: 'fallback_required', reason: 'unsupported' };
  }
  try {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts: { mode: 'read' }) => Promise<FileSystemDirectoryHandle>;
    }).showDirectoryPicker;
    const handle = await picker({ mode: 'read' });
    const granted = await verifyHandlePermission(handle);
    if (!granted) {
      return { status: 'cancelled' };
    }
    const linkedAt = new Date().toISOString();
    await putStoredHandleRecord({
      workspaceId,
      folderName: handle.name,
      handle,
      linkedAt,
    });
    sessionFolderByWorkspace.delete(workspaceId);
    const files = await listHandleFiles(handle, 500);
    const state: LinkedFolderState = {
      workspaceId,
      folderName: handle.name,
      mode: 'handle',
      fileCount: files.length,
      linkedAt,
      needsPermission: false,
    };
    notifyListeners();
    return { status: 'linked', state };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') {
      return { status: 'cancelled' };
    }
    // SecurityError inside cross-origin iframes (like AI Studio preview) triggers fallback input
    return { status: 'fallback_required', reason: name || 'blocked' };
  }
}

export function registerSessionFiles(workspaceId: string, fileList: FileList | File[], folderLabel?: string): LinkedFolderState {
  const files = Array.from(fileList);
  const existing = sessionFolderByWorkspace.get(workspaceId);
  const byPath = existing ? new Map(existing.byPath) : new Map<string, File>();
  const byNameLower = existing ? new Map(existing.byNameLower) : new Map<string, File>();

  let detectedFolder = folderLabel || existing?.folderName || 'مجلد الرسومات المحلي';

  files.forEach((file) => {
    const relRaw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const relNorm = normalizePathSlashes(relRaw);
    if (!folderLabel && relNorm.includes('/')) {
      detectedFolder = relNorm.split('/')[0];
    }
    // Strip top folder prefix so both "Folder/A.pdf" and "A.pdf" resolve smoothly
    const parts = relNorm.split('/');
    const subPath = parts.length > 1 ? parts.slice(1).join('/') : relNorm;
    byPath.set(relNorm.toLowerCase(), file);
    byPath.set(subPath.toLowerCase(), file);
    byNameLower.set(file.name.toLowerCase(), file);
  });

  const seenPaths = new Set<string>();
  const entries: FolderFileEntry[] = [];
  byPath.forEach((file, key) => {
    // Prefer the shortest non-duplicate representation or filename
    if (seenPaths.has(file.name + '::' + file.size)) return;
    seenPaths.add(file.name + '::' + file.size);
    const relRaw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const relNorm = normalizePathSlashes(relRaw);
    const parts = relNorm.split('/');
    const subPath = parts.length > 1 ? parts.slice(1).join('/') : relNorm;
    entries.push({
      relativePath: subPath || key,
      name: file.name,
      size: file.size,
      ext: getExtension(file.name),
    });
  });
  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath, 'ar'));

  const linkedAt = new Date().toISOString();
  sessionFolderByWorkspace.set(workspaceId, {
    folderName: detectedFolder,
    linkedAt,
    byPath,
    byNameLower,
    entries,
  });

  const state: LinkedFolderState = {
    workspaceId,
    folderName: detectedFolder,
    mode: 'session',
    fileCount: entries.length,
    linkedAt,
    needsPermission: false,
  };
  notifyListeners();
  return state;
}

export async function unlinkLocalFolder(workspaceId: string): Promise<void> {
  sessionFolderByWorkspace.delete(workspaceId);
  await deleteStoredHandleRecord(workspaceId);
  notifyListeners();
}

export async function getLinkedFolderStatus(workspaceId: string): Promise<{
  state: LinkedFolderState | null;
  files: FolderFileEntry[];
}> {
  const session = sessionFolderByWorkspace.get(workspaceId);
  if (session) {
    return {
      state: {
        workspaceId,
        folderName: session.folderName,
        mode: 'session',
        fileCount: session.entries.length,
        linkedAt: session.linkedAt,
        needsPermission: false,
      },
      files: session.entries,
    };
  }

  const record = await getStoredHandleRecord(workspaceId);
  if (!record) {
    return { state: null, files: [] };
  }

  const perm = await queryHandleReadPermission(record.handle);
  if (perm !== 'granted') {
    return {
      state: {
        workspaceId,
        folderName: record.folderName,
        mode: 'handle',
        fileCount: 0,
        linkedAt: record.linkedAt,
        needsPermission: true,
      },
      files: [],
    };
  }

  const files = await listHandleFiles(record.handle, 500);
  return {
    state: {
      workspaceId,
      folderName: record.folderName,
      mode: 'handle',
      fileCount: files.length,
      linkedAt: record.linkedAt,
      needsPermission: false,
    },
    files,
  };
}

export async function reauthorizeStoredFolder(workspaceId: string): Promise<boolean> {
  const record = await getStoredHandleRecord(workspaceId);
  if (!record) return false;
  return verifyHandlePermission(record.handle);
}

async function findFileInDirectoryHandle(
  root: FileSystemDirectoryHandle,
  targetPath: string
): Promise<File | null> {
  const normalized = normalizePathSlashes(targetPath);
  const parts = normalized.split('/').filter(Boolean);
  const targetFileNameLower = (parts[parts.length - 1] || normalized).toLowerCase();

  // 1. Try direct relative path traversal first
  if (parts.length > 0) {
    try {
      let currentDir: FileSystemDirectoryHandle = root;
      for (let i = 0; i < parts.length - 1; i++) {
        currentDir = await currentDir.getDirectoryHandle(parts[i]);
      }
      const fh = await currentDir.getFileHandle(parts[parts.length - 1]);
      return await fh.getFile();
    } catch {
      // Fall through to basename search inside folder (helpful for C:\Full\Path\Drawing.pdf -> matches Drawing.pdf inside linked folder)
    }
  }

  // 2. Recursive basename search (bounded)
  let visited = 0;
  async function searchByName(dir: FileSystemDirectoryHandle): Promise<File | null> {
    if (visited > 600) return null;
    const iterable = dir as FileSystemDirectoryHandle & {
      entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    if (typeof iterable.entries !== 'function') return null;
    for await (const [name, child] of iterable.entries()) {
      visited++;
      if (visited > 600) return null;
      if (child.kind === 'file' && name.toLowerCase() === targetFileNameLower) {
        return await (child as FileSystemFileHandle).getFile();
      }
      if (child.kind === 'directory') {
        const found = await searchByName(child as FileSystemDirectoryHandle);
        if (found) return found;
      }
    }
    return null;
  }

  return searchByName(root);
}

export async function resolveDrawingFile(workspaceId: string, rawPathOrUrl: string): Promise<ResolvedDrawingTarget> {
  const raw = (rawPathOrUrl || '').trim();
  if (!raw) return { kind: 'empty' };

  const localParsed = parseLocalFileRef(raw);
  const displayName = localParsed ? localParsed.fileName : getFileName(raw);
  const ext = getExtension(displayName);
  const isPdf = isPdfExt(ext);
  const isImage = isImageExt(ext);

  if (isSafeHttpUrl(raw)) {
    return { kind: 'url', url: raw, fileName: displayName, isPdf, isImage, ext };
  }

  // 1. Check persisted IndexedDB local files store first (survives page reloads on the same device)
  if (localParsed) {
    const byId = await getStoredLocalFileById(localParsed.id);
    if (byId) {
      const file = recordToFile(byId);
      const mExt = getExtension(file.name);
      return {
        kind: 'file',
        file,
        path: byId.fileName,
        fileName: file.name,
        isPdf: isPdfExt(mExt),
        isImage: isImageExt(mExt),
        ext: mExt,
        source: 'local_saved',
      };
    }
  }

  const bySavedName = await findStoredLocalFileByName(workspaceId, displayName);
  if (bySavedName) {
    const file = recordToFile(bySavedName);
    const mExt = getExtension(file.name);
    return {
      kind: 'file',
      file,
      path: bySavedName.fileName,
      fileName: file.name,
      isPdf: isPdfExt(mExt),
      isImage: isImageExt(mExt),
      ext: mExt,
      source: 'local_saved',
    };
  }

  // 2. Check session in-memory map (fallback / picked file)
  const session = sessionFolderByWorkspace.get(workspaceId);
  if (session) {
    const norm = normalizePathSlashes(localParsed ? localParsed.fileName : raw).toLowerCase();
    const baseLower = displayName.toLowerCase();
    const matched = session.byPath.get(norm) || session.byNameLower.get(baseLower);
    if (matched) {
      const mExt = getExtension(matched.name);
      return {
        kind: 'file',
        file: matched,
        path: displayName,
        fileName: matched.name,
        isPdf: isPdfExt(mExt),
        isImage: isImageExt(mExt),
        ext: mExt,
        source: 'session',
      };
    }
  }

  // 3. Check persisted IndexedDB FileSystemDirectoryHandle
  const record = await getStoredHandleRecord(workspaceId);
  if (record) {
    const perm = await queryHandleReadPermission(record.handle);
    if (perm !== 'granted') {
      const granted = await verifyHandlePermission(record.handle);
      if (!granted) {
        return { kind: 'path', path: displayName, fileName: displayName, isPdf, isImage, ext, reason: 'needs_permission' };
      }
    }
    const matched = await findFileInDirectoryHandle(record.handle, localParsed ? localParsed.fileName : raw);
    if (matched) {
      const mExt = getExtension(matched.name);
      return {
        kind: 'file',
        file: matched,
        path: displayName,
        fileName: matched.name,
        isPdf: isPdfExt(mExt),
        isImage: isImageExt(mExt),
        ext: mExt,
        source: 'folder',
      };
    }
    return {
      kind: 'path',
      path: localParsed ? localParsed.fileName : raw,
      fileName: displayName,
      isPdf,
      isImage,
      ext,
      reason: localParsed ? 'not_found_local' : 'not_found',
    };
  }

  return {
    kind: 'path',
    path: localParsed ? localParsed.fileName : raw,
    fileName: displayName,
    isPdf,
    isImage,
    ext,
    reason: localParsed ? 'not_found_local' : session ? 'not_found' : 'no_folder',
  };
}

export async function openSavedFileInNewTab(
  workspaceId: string,
  rawPathOrUrl: string
): Promise<{ status: 'opened' | 'fallback_modal'; reason?: string }> {
  const res = await resolveDrawingFile(workspaceId, rawPathOrUrl);
  if (res.kind === 'url') {
    openUrlInNewTab(res.url);
    return { status: 'opened' };
  }
  if (res.kind === 'file' && (res.isPdf || res.isImage)) {
    const mime = res.isPdf
      ? 'application/pdf'
      : res.file.type || 'image/*';
    const typedBlob = res.file.type ? res.file : new Blob([res.file], { type: mime });
    const url = URL.createObjectURL(typedBlob);
    openUrlInNewTab(url);
    // Give the new tab plenty of time to load before revoking the object URL
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    return { status: 'opened' };
  }
  return { status: 'fallback_modal', reason: res.kind };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
